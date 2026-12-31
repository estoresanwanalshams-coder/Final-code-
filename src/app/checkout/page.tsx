import { Suspense } from "react";
import { CheckoutForm } from "@/components/CheckoutForm";
import { InquiryOrderSummary } from "@/components/InquiryOrderSummary";

export const dynamic = "force-dynamic";

export default function CheckoutPage() {
  return (
    <section className="checkout-shell">
      <div className="mx-auto max-w-6xl px-3 py-3 sm:px-6 sm:py-6 lg:px-8 lg:py-8">
        <div className="content-reveal checkout-card">
          <div className="grid items-start gap-0 lg:grid-cols-[0.85fr_1.15fr]">
            <aside className="checkout-summary-panel min-w-0 p-4 sm:p-6 lg:p-8">
              <p className="text-xs font-bold uppercase tracking-[0.18em] text-hm-orange">
                Secure Checkout
              </p>
              <h1 className="mt-2 text-xl font-bold tracking-tight text-zinc-950 sm:text-2xl">
                Checkout
              </h1>
              <p className="mt-3 text-sm leading-7 text-zinc-600">
                Enter your delivery details to place your order.
              </p>
              <InquiryOrderSummary />
            </aside>

            <Suspense
              fallback={
                <div className="checkout-form-panel p-8">
                  Loading checkout...
                </div>
              }
            >
              <CheckoutForm />
            </Suspense>
          </div>
        </div>
      </div>
    </section>
  );
}
