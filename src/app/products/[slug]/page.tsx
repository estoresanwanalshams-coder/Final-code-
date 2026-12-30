import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ProductCard } from "@/components/ProductCard";
import { ProductActionBar } from "@/components/ProductActionBar";
import { ProductMediaGallery } from "@/components/ProductMediaGallery";
import { ProductSummary } from "@/components/ProductSummary";
import { categories, getCategoryBySlug } from "@/lib/categories";
import { fetchMergedCategories } from "@/lib/supabase-categories";
import {
  fetchSupabaseProductBySlug,
  fetchSupabaseRelatedProducts,
} from "@/lib/supabase-products";
import { ProductTrustPanel } from "@/components/ProductTrustPanel";
import { ProductViewTracker } from "@/components/ProductViewTracker";

type ProductPageProps = {
  params: Promise<{
    slug: string;
  }>;
};

export const revalidate = 120;

export async function generateMetadata({
  params,
}: ProductPageProps): Promise<Metadata> {
  const { slug } = await params;
  const product = await fetchSupabaseProductBySlug(slug).catch(() => null);

  if (!product) {
    return {
      title: "Product not found",
    };
  }

  return {
    title: product.name,
    description: product.summary || product.details?.slice(0, 160),
    alternates: {
      canonical: `/products/${product.slug}`,
    },
    openGraph: {
      title: product.name,
      description: product.summary || product.details?.slice(0, 160),
      url: `/products/${product.slug}`,
      images: [
        {
          url: product.imageUrl,
          alt: product.name,
        },
      ],
    },
  };
}

export default async function ProductPage({ params }: ProductPageProps) {
  const { slug } = await params;
  const [product, allCategories] = await Promise.all([
    fetchSupabaseProductBySlug(slug).catch(() => null),
    fetchMergedCategories().catch(() => categories),
  ]);

  if (!product || product.status === "draft") {
    notFound();
  }

  const category = getCategoryBySlug(product.categorySlug, allCategories);
  const productUrl = `https://www.hmshoponline.com/products/${product.slug}`;

  const productJsonLd = {
    "@context": "https://schema.org",
    "@type": "Product",
    name: product.name,
    description: product.summary || product.details,
    image:
      product.imageUrls && product.imageUrls.length > 0
        ? product.imageUrls
        : [product.imageUrl],
    url: productUrl,
    ...(product.sku ? { sku: product.sku } : {}),
    ...(product.brand
      ? {
          brand: {
            "@type": "Brand",
            name: product.brand,
          },
        }
      : {}),
    offers: {
      "@type": "Offer",
      url: productUrl,
      priceCurrency: "AED",
      price: product.price,
      availability:
        product.stockStatus === "out_of_stock"
          ? "https://schema.org/OutOfStock"
          : "https://schema.org/InStock",
      itemCondition: "https://schema.org/NewCondition",
      ...(product.freeShipping
        ? {
            shippingDetails: {
              "@type": "OfferShippingDetails",
              shippingRate: {
                "@type": "MonetaryAmount",
                value: 0,
                currency: "AED",
              },
              shippingDestination: {
                "@type": "DefinedRegion",
                addressCountry: "AE",
              },
            },
          }
        : {}),
      hasMerchantReturnPolicy: {
        "@type": "MerchantReturnPolicy",
        applicableCountry: "AE",
        returnPolicyCountry: "AE",
        returnPolicyCategory:
          "https://schema.org/MerchantReturnFiniteReturnWindow",
        merchantReturnDays: 7,
        merchantReturnLink: "https://www.hmshoponline.com/return-policy",
      },
    },
  };
  const relatedProducts = await fetchSupabaseRelatedProducts(
    product.categorySlug,
    product.slug,
    4,
  ).catch(() => []);

  return (
    <section className="page-shell bg-zinc-50">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{
          __html: JSON.stringify(productJsonLd).replace(/</g, "\\u003c"),
        }}
      />
      <div className="mx-auto max-w-7xl px-4 py-6 sm:px-6 sm:py-10 lg:px-8 lg:py-12">
        <div className="grid min-w-0 grid-cols-1 items-start gap-6 sm:gap-8 lg:grid-cols-[minmax(0,1.05fr)_minmax(380px,0.95fr)] lg:gap-10">
          <ProductMediaGallery
            images={product.imageUrls ?? [product.imageUrl]}
            videoUrl={product.videoUrl}
            productName={product.name}
          />

          <div className="flex min-w-0 flex-col">
            <div className="rounded-[24px] border border-zinc-200 bg-white p-5 shadow-sm sm:p-6 lg:p-7">
              {category?.name ? (
                <p className="text-xs font-bold uppercase tracking-[0.16em] text-hm-orange">
                  {category.name}
                </p>
              ) : null}

              <h1 className="mt-3 text-2xl font-bold leading-[1.2] tracking-tight text-zinc-950 sm:text-3xl lg:text-[2rem]">
                {product.name}
              </h1>

              {product.sku ? (
                <p className="mt-2 text-xs font-medium tracking-wide text-zinc-500">
                  SKU: {product.sku}
                </p>
              ) : null}

              {product.summary ? (
                <ProductSummary summary={product.summary} />
              ) : null}

              <div className="mt-6 border-t border-zinc-100 pt-5">
                {product.actualPrice && product.actualPrice > product.price ? (
                  <div className="mb-1 flex flex-wrap items-center gap-3">
                    <span className="text-sm text-zinc-500 line-through">
                      AED {product.actualPrice}
                    </span>

                    <span className="rounded-md bg-orange-50 px-2 py-1 text-xs font-bold text-orange-700">
                      Save AED{" "}
                      {(product.actualPrice - product.price).toFixed(0)}
                    </span>
                  </div>
                ) : null}

                <p className="text-3xl font-extrabold tracking-tight text-zinc-950 sm:text-[2rem]">
                  AED {product.price}
                </p>

                {product.freeShipping ? (
                  <p className="mt-3 inline-flex rounded-lg bg-emerald-50 px-3 py-1.5 text-xs font-bold uppercase tracking-wide text-emerald-700">
                    Free Shipping
                  </p>
                ) : null}
              </div>

              <ProductActionBar product={product} />
              <ProductTrustPanel />
              <ProductViewTracker product={product} />
            </div>
          </div>
        </div>

        <div className="mt-8 overflow-hidden rounded-[24px] border border-zinc-200 bg-white shadow-sm sm:mt-10">
          <div className="border-b border-zinc-100 px-5 py-5 sm:px-7">
            <p className="text-xs font-bold uppercase tracking-[0.16em] text-hm-orange">
              About this product
            </p>

            <h2 className="mt-1 text-xl font-bold text-zinc-950 sm:text-2xl">
              Product Details
            </h2>
          </div>

          <div className="px-5 py-5 sm:px-7 sm:py-6">
            <p className="max-w-5xl whitespace-pre-line text-[13px] leading-6 text-zinc-700 sm:text-sm sm:leading-7">
              {product.details}
            </p>
          </div>

          <div className="grid border-t border-zinc-100 bg-zinc-50/60 sm:grid-cols-3">
            <div className="border-b border-zinc-100 px-5 py-4 sm:border-b-0 sm:border-r sm:px-7">
              <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                Delivery Area
              </p>

              <p className="mt-1 text-sm font-semibold text-zinc-900">
                Across the UAE
              </p>
            </div>

            <div className="border-b border-zinc-100 px-5 py-4 sm:border-b-0 sm:border-r sm:px-7">
              <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                Payment Method
              </p>

              <p className="mt-1 text-sm font-semibold text-zinc-900">
                Cash on Delivery
              </p>
            </div>

            <div className="px-5 py-4 sm:px-7">
              <p className="text-xs font-bold uppercase tracking-wide text-zinc-500">
                Returns
              </p>

              <p className="mt-1 text-sm font-semibold text-zinc-900">
                Subject to our return policy
              </p>
            </div>
          </div>
        </div>

        {relatedProducts.length > 0 ? (
          <div className="mt-12 sm:mt-14">
            <p className="text-xs font-bold uppercase tracking-[0.18em] text-hm-orange">
              You may also like
            </p>

            <div className="mt-1 flex items-end justify-between gap-4">
              <h2 className="text-2xl font-bold tracking-tight text-zinc-950 sm:text-3xl">
                Related Products
              </h2>
            </div>
            <div className="mt-7 grid grid-cols-2 gap-4 lg:grid-cols-4">
              {relatedProducts.map((relatedProduct, index) => (
                <ProductCard
                  key={relatedProduct.slug}
                  product={relatedProduct}
                  index={index + 1}
                />
              ))}
            </div>
          </div>
        ) : null}
      </div>
    </section>
  );
}
