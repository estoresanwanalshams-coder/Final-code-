"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { isAdminEmail } from "@/lib/auth-role";
import {
  getApplicableShippingCharge,
  isProductAvailableForPurchase,
  resolveCheckoutItems,
  saveCartItems,
  type CartItem,
} from "@/lib/cart";
import type { Product } from "@/lib/products";
import {
  createNextOrderNumber,
  createSupabaseOrder,
} from "@/lib/supabase-orders";
import { fetchCustomerProfileByAuthUserId } from "@/lib/supabase-customers";
import { supabase } from "@/lib/supabase";
import { defaultSiteSettings, fetchSiteSettings } from "@/lib/site-settings";
import { isValidPhoneNumber, normalizePhoneInput } from "@/lib/phone";
import { fetchSupabaseProductBySlug } from "@/lib/supabase-products";
import { trackPurchase } from "@/lib/analytics";

type CheckoutFormProps = {
  fallbackProduct?: Product | null;
  initialQuantity?: number;
  buyNow?: boolean;
};

export function CheckoutForm({
  fallbackProduct,
  initialQuantity = 1,
  buyNow = false,
}: CheckoutFormProps) {
  const router = useRouter();
  const [items, setItems] = useState<CartItem[]>([]);
  const [hasLoadedItems, setHasLoadedItems] = useState(false);
  const [fullName, setFullName] = useState("");
  const [email, setEmail] = useState("");
  const [phone, setPhone] = useState("");
  const [emirate, setEmirate] = useState("");
  const [area, setArea] = useState("");
  const [building, setBuilding] = useState("");
  const [unit, setUnit] = useState("");
  const [street, setStreet] = useState("");
  const [landmark, setLandmark] = useState("");
  const [additionalNotes, setAdditionalNotes] = useState("");
  const [baseShippingCharge, setBaseShippingCharge] = useState(
    defaultSiteSettings.shippingCharge,
  );
  const [message, setMessage] = useState("");
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [isAdminAccount, setIsAdminAccount] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setItems(
        resolveCheckoutItems({
          buyNow,
          fallbackProduct,
          initialQuantity,
        }),
      );
      setHasLoadedItems(true);
    }, 0);

    return () => window.clearTimeout(timer);
  }, [buyNow, fallbackProduct, initialQuantity]);

  useEffect(() => {
    async function loadAuthenticatedCustomer() {
      const {
        data: { user },
      } = await supabase.auth.getUser();
      if (!user?.email) {
        setIsAuthenticated(false);
        setIsAdminAccount(false);
        return;
      }

      const adminUser = isAdminEmail(user.email);
      setIsAdminAccount(adminUser);
      setIsAuthenticated(true);

      const profile = await fetchCustomerProfileByAuthUserId(user.id).catch(
        () => null,
      );

      const metadataName =
        (user.user_metadata?.full_name as string | undefined) ?? "";
      const metadataPhone =
        (user.user_metadata?.phone as string | undefined) ?? "";

      setFullName((current) => current || profile?.fullName || metadataName);
      setEmail((current) => current || profile?.email || user.email || "");
      setPhone((current) => current || profile?.phone || metadataPhone);
    }

    const timer = window.setTimeout(() => {
      void loadAuthenticatedCustomer();
    }, 0);

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange(() => {
      void loadAuthenticatedCustomer();
    });

    return () => {
      window.clearTimeout(timer);
      subscription.unsubscribe();
    };
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      const settings = await fetchSiteSettings().catch(
        () => defaultSiteSettings,
      );
      setBaseShippingCharge(settings.shippingCharge);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const total = useMemo(
    () =>
      items.reduce((sum, item) => sum + item.product.price * item.quantity, 0),
    [items],
  );
  const shippingCharge = useMemo(
    () => getApplicableShippingCharge(items, baseShippingCharge),
    [items, baseShippingCharge],
  );
  const shippingMethod =
    shippingCharge === 0 && items.length > 0
      ? "Free Shipping"
      : "Standard Shipping";
  const grandTotal = total + shippingCharge;

  async function handleSubmit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (
      email.trim() &&
      !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())
    ) {
      setMessage("Please enter a valid email address or leave it blank.");
      return;
    }
    if (!isValidPhoneNumber(phone)) {
      setMessage("Please enter a valid phone number (7 to 15 digits).");
      return;
    }
    if (isAdminAccount) {
      setMessage("Admin account cannot place customer orders.");
      return;
    }

    if (items.length === 0) {
      setMessage("Your cart is empty.");
      return;
    }

    setIsSubmitting(true);
    setMessage("");

    try {
      const latestProducts = await Promise.all(
        items.map((item) => fetchSupabaseProductBySlug(item.product.slug)),
      );

      const unavailableItems = items.filter((item, index) => {
        const latestProduct = latestProducts[index];

        return !latestProduct || !isProductAvailableForPurchase(latestProduct);
      });

      if (unavailableItems.length > 0) {
        const names = unavailableItems
          .map((item) => item.product.name)
          .join(", ");

        setMessage(
          `Some products are no longer available: ${names}. Please return to your cart before placing the order.`,
        );

        return;
      }
      const refreshedItems: CartItem[] = items.map((item, index) => ({
        product: latestProducts[index]!,
        quantity: item.quantity,
      }));

      const refreshedSubtotal = refreshedItems.reduce(
        (sum, item) => sum + item.product.price * item.quantity,
        0,
      );

      const refreshedShippingCharge = getApplicableShippingCharge(
        refreshedItems,
        baseShippingCharge,
      );

      const refreshedGrandTotal = refreshedSubtotal + refreshedShippingCharge;

      const refreshedShippingMethod =
        refreshedShippingCharge === 0 && refreshedItems.length > 0
          ? "Free Shipping"
          : "Standard Shipping";

      if (refreshedGrandTotal !== grandTotal) {
        setItems(refreshedItems);
        window.dispatchEvent(
          new CustomEvent("checkout:items-refreshed", {
            detail: { items: refreshedItems, buyNow },
          }),
        );
        if (!buyNow) {
          saveCartItems(refreshedItems);
        }

        setMessage(
          "A product price or shipping charge has changed. We updated your order with the latest total. Please review it and place your order again.",
        );

        return;
      }

      const addressLine1 = [
        building.trim(),
        unit.trim() ? `Unit: ${unit.trim()}` : "",
        street.trim(),
      ]
        .filter(Boolean)
        .join(", ");

      const addressLine2 = [
        area.trim(),
        landmark.trim() ? `Landmark: ${landmark.trim()}` : "",
      ]
        .filter(Boolean)
        .join(", ");

      const city = emirate;
      const normalizedEmail = email.trim().toLowerCase();
      const orderItems = refreshedItems.map((item) => ({
        slug: item.product.slug,
        quantity: item.quantity,
      }));

      let orderNumber = "";

      const createResponse = await fetch("/api/orders/create", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          fullName,
          email: normalizedEmail,
          phone,
          emirate,
          area,
          building,
          unit,
          street,
          landmark,
          additionalNotes,
          items: orderItems,
        }),
      }).catch(() => null);

      if (createResponse?.ok) {
        const created = (await createResponse.json()) as {
          orderNumber?: string;
        };
        orderNumber = created.orderNumber?.trim() ?? "";
      } else if (createResponse?.status === 503) {
        orderNumber = await createNextOrderNumber();
        await createSupabaseOrder({
          orderNumber,
          fullName,
          email: normalizedEmail,
          phone,
          addressLine1,
          addressLine2,
          city,
          shippingMethod: refreshedShippingMethod,
          additionalNotes,
          items: refreshedItems,
          total: refreshedGrandTotal,
        });
      } else {
        const created = createResponse
          ? ((await createResponse.json().catch(() => null)) as {
              error?: string;
            } | null)
          : null;

        throw new Error(created?.error ?? "Unable to place order.");
      }

      if (!orderNumber) {
        throw new Error("Unable to place order.");
      }

      trackPurchase(
        orderNumber,
        refreshedItems,
        refreshedSubtotal,
        refreshedShippingCharge,
        refreshedGrandTotal,
      );

      await fetch("/api/orders/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          orderNumber,
          email: normalizedEmail,
          phone: phone.trim(),
        }),
      }).catch(() => null);

      if (!buyNow) {
        saveCartItems([]);
      }

      router.push(`/order-success?order=${encodeURIComponent(orderNumber)}`);
    } catch (error) {
      const detail =
        error && typeof error === "object" && "message" in error
          ? String(error.message)
          : "";
      if (detail.toLowerCase().includes("row-level security")) {
        setMessage(
          "Unable to place this order right now. Please try again, or contact us if the problem continues.",
        );
      } else {
        setMessage(
          detail ||
            "Unable to place order. Please check your details and try again.",
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  }

  if (!hasLoadedItems) {
    return (
      <div className="checkout-form-panel p-8">Loading checkout...</div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="checkout-form-panel flex flex-col items-start justify-center gap-3 p-6 sm:p-8 lg:p-10">
        <p className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
          Checkout
        </p>
        <h2 className="text-2xl font-bold text-zinc-950">Your cart is empty</h2>
        <p className="text-sm leading-6 text-zinc-600">
          Add products to your cart before placing an order.
        </p>
        <Link href="/products" className="btn-soft mt-2">
          Continue shopping
        </Link>
      </div>
    );
  }

  if (isAdminAccount) {
    return (
      <div className="checkout-form-panel flex flex-col items-start justify-center gap-3 p-6 sm:p-8 lg:p-10">
        <p className="text-sm font-semibold uppercase tracking-wider text-zinc-500">
          Customer checkout
        </p>

        <h2 className="text-2xl font-bold text-zinc-950">
          Admin account cannot place orders
        </h2>

        <p className="text-sm leading-6 text-zinc-600">
          Please use a customer account or sign out to place an order as a
          guest.
        </p>
      </div>
    );
  }
  return (
    <>
      <form
        onSubmit={handleSubmit}
        className="checkout-form checkout-form-panel grid min-w-0 gap-x-4 gap-y-3 p-4 sm:p-6 lg:p-8 md:grid-cols-2"
      >
        <div className="border-b border-zinc-100 pb-3 md:col-span-2">
          <p className="text-base font-bold text-zinc-950">
            Contact Information
          </p>
          <p className="mt-1 text-sm text-zinc-500">
            We’ll use these details to confirm and deliver your order.
          </p>
        </div>

        <label className="form-field md:col-span-2">
          Full Name*
          <input
            value={fullName}
            onChange={(event) => setFullName(event.target.value)}
            type="text"
            placeholder="Enter your full name"
            autoComplete="name"
            required
          />
        </label>

        <label className="form-field">
          Mobile / WhatsApp Number*
          <input
            value={phone}
            onChange={(event) =>
              setPhone(normalizePhoneInput(event.target.value))
            }
            type="text"
            inputMode="tel"
            autoComplete="tel"
            pattern="[0-9+()\\-\\s]{7,20}"
            title="Enter a valid phone number"
            placeholder="+971 50 123 4567"
            required
          />
        </label>

        <label className="form-field">
          Email (Optional)
          <input
            value={email}
            onChange={(event) => setEmail(event.target.value)}
            type="email"
            autoComplete="email"
            placeholder="Email for order updates"
            readOnly={isAuthenticated}
          />
        </label>
        <div className="md:col-span-2 mt-1">
          <p className="text-base font-bold text-zinc-950">Delivery Address</p>
          <p className="mt-1 text-sm text-zinc-500">
            Enter the address where you want your order delivered.
          </p>
        </div>
        <label className="form-field">
          Emirate*
          <select
            value={emirate}
            onChange={(event) => setEmirate(event.target.value)}
            required
          >
            <option value="">Select emirate</option>
            <option value="Abu Dhabi">Abu Dhabi</option>
            <option value="Dubai">Dubai</option>
            <option value="Sharjah">Sharjah</option>
            <option value="Ajman">Ajman</option>
            <option value="Umm Al Quwain">Umm Al Quwain</option>
            <option value="Ras Al Khaimah">Ras Al Khaimah</option>
            <option value="Fujairah">Fujairah</option>
          </select>
        </label>

        <label className="form-field">
          Area*
          <input
            value={area}
            onChange={(event) => setArea(event.target.value)}
            placeholder="e.g. Deira, Al Nahda"
            required
          />
        </label>

        <label className="form-field md:col-span-2">
          Complete Delivery Address*
          <textarea
            value={building}
            onChange={(event) => setBuilding(event.target.value)}
            placeholder="Building / villa, flat number, street and nearest landmark"
            autoComplete="street-address"
            rows={3}
            required
          />
        </label>
        <div className="rounded-xl border border-orange-200 bg-orange-50/60 p-3 md:col-span-2">
          <div className="flex items-center gap-3">
            <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-orange-100 font-bold text-hm-orange">
              &#10003;
            </div>
            <div className="min-w-0">
              <p className="font-bold text-zinc-950">Cash on Delivery</p>
              <p className="text-xs text-zinc-600">
                Pay when you receive your order.
              </p>
            </div>
          </div>
        </div>

        <div className="space-y-2 rounded-xl border border-zinc-200 p-3 text-sm md:col-span-2">
          <div className="flex justify-between text-zinc-600">
            <span>Subtotal</span>
            <span>AED {total.toFixed(2)}</span>
          </div>
          <div className="flex justify-between text-zinc-600">
            <span>Delivery</span>
            <span>{shippingCharge === 0 ? "Free" : `AED ${shippingCharge.toFixed(2)}`}</span>
          </div>
          <div className="flex items-center justify-between border-t border-zinc-200 pt-2 font-bold text-zinc-950">
            <span>Total to pay</span>
            <span className="text-xl">AED {grandTotal.toFixed(2)}</span>
          </div>
        </div>

        <button
          type="submit"
          disabled={isSubmitting}
          className="animated-button checkout-submit md:col-span-2 disabled:cursor-not-allowed disabled:opacity-70"
        >
          {isSubmitting
            ? "Placing Order..."
            : `Place Order | AED ${grandTotal.toFixed(2)}`}
        </button>
        <p className="mt-3 text-center text-xs leading-5 text-zinc-500 md:col-span-2">
          By placing your order, you confirm that your contact and delivery
          details are correct.
        </p>
        {message ? (
          <p className="md:col-span-2 text-sm font-bold text-red-600">
            {message}
          </p>
        ) : null}
      </form>
    </>
  );
}
