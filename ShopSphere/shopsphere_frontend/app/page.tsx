"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  API_BASE,
  CategoryItem,
  formatRM,
  MOCK_CATEGORIES,
  MOCK_PRODUCTS,
  ProductItem,
} from "@/lib/shop";

export default function HomePage() {
  const [categories, setCategories] = useState<CategoryItem[]>(MOCK_CATEGORIES);
  const [featured, setFeatured] = useState<ProductItem[]>(
    MOCK_PRODUCTS.slice(0, 6)
  );
  const [usingMock, setUsingMock] = useState<boolean>(true);

  useEffect(() => {
    let active = true;

    Promise.all([
      fetch(`${API_BASE}/api/v1/categories/`).then((r) =>
        r.ok ? r.json() : null
      ),
      fetch(`${API_BASE}/api/v1/products/?limit=6&sort=newest`).then((r) =>
        r.ok ? r.json() : null
      ),
    ])
      .then(([catsPayload, prodsPayload]) => {
        if (!active) return;
        let gotLive = false;
        if (Array.isArray(catsPayload) && catsPayload.length > 0) {
          setCategories(catsPayload);
          gotLive = true;
        }
        if (Array.isArray(prodsPayload?.data) && prodsPayload.data.length > 0) {
          setFeatured(prodsPayload.data);
          gotLive = true;
        }
        if (gotLive) setUsingMock(false);
      })
      .catch(() => {
        // Keep prototype sample data when backend isn't running
      });

    return () => {
      active = false;
    };
  }, []);

  return (
    <section className="space-y-10">
      <div className="rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 sm:p-10">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="badge status-paid">ShopSphere Storefront</span>
          {usingMock && (
            <span className="badge tier-none">Sample Prototype Data</span>
          )}
        </div>

        <h1 className="mt-4 max-w-2xl text-3xl font-bold tracking-tight sm:text-4xl">
          The latest phones, wearables, and accessories in one place.
        </h1>
        <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[var(--foreground)]/75 sm:text-base">
          Browse curated products, preview member tier and voucher discounts in
          your cart, check out with Card, FPX, or E-Wallet, and track every
          order live.
        </p>

        <div className="mt-6 flex flex-wrap items-center gap-3">
          <Link
            href="/products"
            className="rounded-md border border-black bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-foreground)] transition hover:opacity-90"
          >
            Browse All Products
          </Link>
          <Link
            href="/cart"
            className="rounded-md border border-[var(--border)] bg-[var(--background)] px-5 py-2.5 text-sm font-medium transition hover:bg-[var(--surface-muted)]"
          >
            View Cart
          </Link>
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight text-black">
            Shop by Category
          </h2>
          <Link
            href="/products"
            className="text-xs font-medium text-[var(--foreground)]/75 hover:text-[var(--foreground)] hover:underline"
          >
            See full catalogue →
          </Link>
        </div>

        <div className="grid gap-3 sm:grid-cols-3">
          {categories.map((cat) => (
            <Link
              key={cat.id}
              href={`/products?category_id=${cat.id}`}
              className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 transition hover:bg-[var(--surface-muted)]/50"
            >
              <p className="text-sm font-semibold">{cat.name}</p>
              <p className="mt-1 text-xs text-[var(--foreground)]/65">
                Explore {cat.name.toLowerCase()} items
              </p>
            </Link>
          ))}
        </div>
      </div>

      <div className="space-y-4">
        <div className="flex items-center justify-between">
          <h2 className="text-xl font-bold tracking-tight text-black">
            Featured Products
          </h2>
          <Link
            href="/products"
            className="text-xs font-medium text-[var(--foreground)]/75 hover:text-[var(--foreground)] hover:underline"
          >
            View all
          </Link>
        </div>

        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {featured.map((prod) => (
            <article
              key={prod.id}
              className="flex flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-center overflow-hidden rounded-md border border-[var(--border)] bg-[var(--background)] text-xs font-mono text-[var(--foreground)]/55">
                  {prod.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={prod.image_url}
                      alt={prod.name}
                      className="block h-auto w-full rounded-md object-contain"
                    />
                  ) : (
                    <span className="p-8">{prod.name}</span>
                  )}
                </div>

                <div className="flex items-start justify-between gap-2">
                  <h3 className="text-sm font-semibold">{prod.name}</h3>
                  <span className="text-sm font-bold">
                    {formatRM(prod.price)}
                  </span>
                </div>

                {prod.description && (
                  <p className="line-clamp-2 text-xs text-[var(--foreground)]/70">
                    {prod.description}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3">
                <span
                  className={
                    prod.stock > 0
                      ? "badge status-delivered"
                      : "badge status-cancelled"
                  }
                >
                  {prod.stock > 0 ? `${prod.stock} in stock` : "Out of stock"}
                </span>

                <Link
                  href={`/products/${prod.id}`}
                  className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-foreground)] transition hover:opacity-90"
                >
                  Details
                </Link>
              </div>
            </article>
          ))}
        </div>
      </div>

      <div className="grid gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 sm:grid-cols-3">
        <div>
          <p className="text-sm font-semibold">Member Tiers (BR4)</p>
          <p className="mt-1 text-xs text-[var(--foreground)]/70">
            Silver (RM 500+ spend) gets 5% off; Gold (RM 2,000+ spend) gets
            10% off.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold">Free Shipping from RM 150 (BR5)</p>
          <p className="mt-1 text-xs text-[var(--foreground)]/70">
            Orders of RM 150 or more after discount ship free; otherwise RM 8.00
            flat rate.
          </p>
        </div>
        <div>
          <p className="text-sm font-semibold">Loyalty Points (BR9)</p>
          <p className="mt-1 text-xs text-[var(--foreground)]/70">
            Earn 1 loyalty point for every RM 1 spent once your order is
            delivered.
          </p>
        </div>
      </div>
    </section>
  );
}