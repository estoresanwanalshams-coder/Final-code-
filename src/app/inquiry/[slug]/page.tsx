import { Suspense } from "react";
import { notFound } from "next/navigation";
import { CheckoutForm } from "@/components/CheckoutForm";
import { InquiryOrderSummary } from "@/components/InquiryOrderSummary";
import { fetchSupabaseProductBySlug } from "@/lib/supabase-products";

type InquiryPageProps = {
  params: Promise<{
    slug: string;
  }>;
  searchParams: Promise<{
    qty?: string;
    buyNow?: string;
  }>;
};

export const dynamic = "force-dynamic";

export default async function InquiryPage({
  params,
  searchParams,
}: InquiryPageProps) {
  const { slug } = await params;
  const { qty, buyNow: buyNowParam } = await searchParams;
  const initialQuantity = Math.max(1, Number(qty ?? "1") || 1);
  const buyNow = buyNowParam === "1" || buyNowParam === "true";
  const product = await fetchSupabaseProductBySlug(slug).catch(() => null);

  if (!product || product.status === "draft") {
    notFound();
  }

  return (
    <section className="checkout-shell">
      <div className="mx-auto max-w-6xl px-3 py-3 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <div className="content-reveal checkout-card">
          <div className="grid items-start gap-0 lg:grid-cols-[0.85fr_1.15fr]">
            <aside className="checkout-summary-panel min-w-0 p-4 sm:p-6 lg:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-hm-orange">
                Secure Checkout
              </p>
              <h1 className="mt-2 text-2xl font-bold tracking-tight text-zinc-950">
                Checkout
              </h1>
              <p className="mt-3 text-sm leading-7 text-zinc-600">
                Enter your delivery details to place your order.
              </p>
              <InquiryOrderSummary
                fallbackProduct={product}
                initialQuantity={initialQuantity}
                buyNow={buyNow}
              />
            </aside>

            <Suspense
              fallback={
                <div className="checkout-form-panel p-8">
                  Loading checkout...
                </div>
              }
            >
              <CheckoutForm
                fallbackProduct={product}
                initialQuantity={initialQuantity}
                buyNow={buyNow}
              />
            </Suspense>
          </div>
        </div>
      </div>
    </section>
  );
}
