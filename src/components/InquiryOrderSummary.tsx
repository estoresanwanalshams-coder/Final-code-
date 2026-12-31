"use client";

import { SafeProductImage } from "@/components/SafeProductImage";
import Link from "next/link";
import { useEffect, useMemo, useState } from "react";
import {
  type CartItem,
  getApplicableShippingCharge,
  resolveCheckoutItems,
} from "@/lib/cart";
import type { Product } from "@/lib/products";
import { defaultSiteSettings, fetchSiteSettings } from "@/lib/site-settings";

type InquiryOrderSummaryProps = {
  fallbackProduct?: Product | null;
  initialQuantity?: number;
  buyNow?: boolean;
};

export function InquiryOrderSummary({
  fallbackProduct,
  initialQuantity = 1,
  buyNow = false,
}: InquiryOrderSummaryProps) {
  const [cartItems, setCartItems] = useState<CartItem[]>([]);
  const [hasLoadedItems, setHasLoadedItems] = useState(false);
  const [baseShippingCharge, setBaseShippingCharge] = useState(
    defaultSiteSettings.shippingCharge,
  );

  useEffect(() => {
    function loadCart() {
      setCartItems(
        resolveCheckoutItems({
          buyNow,
          fallbackProduct,
          initialQuantity,
        }),
      );
      setHasLoadedItems(true);
    }

    const timer = window.setTimeout(loadCart, 0);

    function updateCheckoutItems(event: Event) {
      const detail = (
        event as CustomEvent<{
          items: CartItem[];
          buyNow: boolean;
        }>
      ).detail;

      if (detail && detail.buyNow === buyNow) {
        setCartItems(detail.items);
      }
    }

    window.addEventListener(
      "checkout:items-refreshed",
      updateCheckoutItems,
    );
    window.addEventListener("cart:updated", loadCart);
    window.addEventListener("storage", loadCart);

    return () => {
      window.clearTimeout(timer);
      window.removeEventListener(
        "checkout:items-refreshed",
        updateCheckoutItems,
      );
      window.removeEventListener("cart:updated", loadCart);
      window.removeEventListener("storage", loadCart);
    };
  }, [buyNow, fallbackProduct, initialQuantity]);

  useEffect(() => {
    const timer = window.setTimeout(async () => {
      const settings = await fetchSiteSettings().catch(
        () => defaultSiteSettings,
      );
      setBaseShippingCharge(settings.shippingCharge);
    }, 0);

    return () => window.clearTimeout(timer);
  }, []);

  const items = cartItems;

  const subtotal = useMemo(
    () =>
      items.reduce(
        (total, item) => total + item.product.price * item.quantity,
        0,
      ),
    [items],
  );
  const shippingCharge = useMemo(
    () => getApplicableShippingCharge(items, baseShippingCharge),
    [items, baseShippingCharge],
  );
  const total = subtotal + shippingCharge;

  if (!hasLoadedItems) {
    return (
      <div className="checkout-order-summary">
        <p className="text-sm font-bold text-zinc-900">Your items</p>
        <p className="mt-4 text-sm text-zinc-600">Loading items...</p>
      </div>
    );
  }

  if (items.length === 0) {
    return (
      <div className="checkout-order-summary">
        <p className="text-sm font-bold text-zinc-900">Your items</p>
        <p className="mt-4 text-sm leading-6 text-zinc-600">
          Your cart is empty. Add products before checking out.
        </p>
        <Link
          href="/products"
          className="mt-4 inline-flex text-sm font-bold text-hm-orange"
        >
          Continue shopping
        </Link>
      </div>
    );
  }

  return (
    <div className="checkout-order-summary">
      <details className="group">
        <summary className="flex cursor-pointer list-none items-center justify-between gap-3 text-sm font-bold text-zinc-900">
          <span>Order summary ({items.reduce((count, item) => count + item.quantity, 0)})</span>
          <span className="flex shrink-0 items-center gap-2">
            AED {total}
            <span className="transition-transform group-open:rotate-180" aria-hidden="true">
              &#9662;
            </span>
          </span>
        </summary>
        <ul className="mt-3 space-y-2">
        {items.map((item) => (
          <li
            key={item.product.slug}
            className="flex items-center gap-3 rounded-xl border border-zinc-200 bg-zinc-50 p-2"
          >
            <span className="relative h-16 w-16 shrink-0 overflow-hidden rounded-xl border border-zinc-100 bg-white">
              <SafeProductImage
                src={item.product.imageUrl}
                alt={item.product.name}
                fill
                sizes="64px"
                loading="lazy"
                className="object-contain p-1"
              />
            </span>
            <span className="min-w-0 flex-1 text-sm font-semibold text-zinc-900">
              {item.product.name}
              {item.quantity > 1 ? ` \u00D7 ${item.quantity}` : ""}
            </span>
            <span className="text-sm font-bold text-zinc-700">
              AED {item.product.price * item.quantity}
            </span>
          </li>
        ))}
      </ul>
      </details>
      <div className="mt-3 space-y-1 border-t border-zinc-200 pt-3 text-sm text-zinc-700">
        <div className="flex justify-between">
          <span>Subtotal</span>
          <span>AED {subtotal}</span>
        </div>
        <div className="flex justify-between">
          <span>Shipping</span>
          <span>{shippingCharge === 0 ? "Free" : `AED ${shippingCharge}`}</span>
        </div>
      </div>
      <div className="mt-3 flex items-center justify-between border-t border-zinc-100 pt-3 text-zinc-950">
        <span className="font-bold">Total</span>
        <span className="text-2xl font-extrabold tracking-tight">
          AED {total}
        </span>
      </div>
    </div>
  );
}
