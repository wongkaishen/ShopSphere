"use client";

import { FormEvent, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import {
  API_BASE,
  formatRM,
  getAccessToken,
  MOCK_PRODUCTS,
  ProductItem,
  readGuestCartEntries,
  writeGuestCartEntries,
} from "@/lib/shop";

export default function ProductDetailPage() {
  const params = useParams<{ id: string }>();
  const productId = Number(params?.id);

  const fallbackProd =
    MOCK_PRODUCTS.find((p) => p.id === productId) || MOCK_PRODUCTS[0];

  const [product, setProduct] = useState<ProductItem>(fallbackProd);
  const [usingMock, setUsingMock] = useState<boolean>(true);
  const [quantity, setQuantity] = useState<number>(
    fallbackProd.stock > 0 ? 1 : 0
  );
  const [submitting, setSubmitting] = useState<boolean>(false);
  const [feedback, setFeedback] = useState<{
    type: "success" | "error";
    message: string;
  } | null>(null);

  useEffect(() => {
    if (!Number.isFinite(productId)) return;
    let active = true;
    const token = getAccessToken();

    fetch(`${API_BASE}/api/v1/products/${productId}`, {
      headers: token ? { Authorization: `Bearer ${token}` } : {},
    })
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error("Not found"))
      )
      .then((data) => {
        if (!active || !data?.id) return;
        setProduct(data);
        setUsingMock(false);
        setQuantity(data.stock > 0 ? 1 : 0);
      })
      .catch(() => {
        if (!active) return;
        const found = MOCK_PRODUCTS.find((p) => p.id === productId);
        if (found) {
          setProduct(found);
          setUsingMock(true);
          setQuantity(found.stock > 0 ? 1 : 0);
        }
      });

    return () => {
      active = false;
    };
  }, [productId]);

  const maxSelectable = Math.max(0, product.stock);

  async function handleAddToCart(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setFeedback(null);

    if (maxSelectable <= 0 || quantity <= 0) {
      setFeedback({
        type: "error",
        message: "This product is currently out of stock.",
      });
      return;
    }

    if (quantity > maxSelectable) {
      setFeedback({
        type: "error",
        message: `Quantity cannot exceed available stock (${maxSelectable} left).`,
      });
      return;
    }

    setSubmitting(true);
    const token = getAccessToken();

    if (token) {
      try {
        const res = await fetch(`${API_BASE}/api/v1/cart/items`, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            product_id: product.id,
            quantity,
          }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setFeedback({
            type: "error",
            message: data?.detail || "Could not add item to cart.",
          });
          setSubmitting(false);
          return;
        }
        setFeedback({
          type: "success",
          message: `Added ${quantity} × ${product.name} to your cart.`,
        });
        setSubmitting(false);
        return;
      } catch {
        // Fall through to guest/localStorage fallback if backend unreachable
      }
    }

    const entries = readGuestCartEntries();
    const existing = entries.find((item) => item.product_id === product.id);
    const nextQty = Math.min(
      maxSelectable,
      (existing?.quantity || 0) + quantity
    );
    const updated = existing
      ? entries.map((item) =>
          item.product_id === product.id ? { ...item, quantity: nextQty } : item
        )
      : [...entries, { product_id: product.id, quantity: nextQty }];

    writeGuestCartEntries(updated);
    setFeedback({
      type: "success",
      message: `Added ${quantity} × ${product.name} to guest cart (sign in before checkout per BR1).`,
    });
    setSubmitting(false);
  }

  return (
    <section className="space-y-6">
      <div className="flex items-center justify-between">
        <Link
          href="/products"
          className="text-xs font-medium text-[var(--foreground)]/75 hover:text-[var(--foreground)] hover:underline"
        >
          ← Back to Products
        </Link>
        {usingMock && (
          <span className="badge tier-none">Sample Prototype Data</span>
        )}
      </div>

      <div className="grid gap-8 rounded-xl border border-[var(--border)] bg-[var(--surface)] p-6 md:grid-cols-2">
        <div className="flex min-h-64 items-center justify-center rounded-lg border border-[var(--border)] bg-[var(--background)] p-6 text-sm font-mono text-[var(--foreground)]/60">
          {product.image_url ? (
            // eslint-disable-next-line @next/next/no-img-element
            <img
              src={product.image_url}
              alt={product.name}
              className="max-h-72 w-full rounded-md object-contain"
            />
          ) : (
            <span>{product.name}</span>
          )}
        </div>

        <div className="flex flex-col justify-between space-y-6">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={
                  maxSelectable > 0
                    ? "badge status-delivered"
                    : "badge status-cancelled"
                }
              >
                {maxSelectable > 0
                  ? `${maxSelectable} in stock`
                  : "Out of stock"}
              </span>
              <span className="text-xs font-mono text-[var(--foreground)]/60">
                SKU #{product.id}
              </span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              {product.name}
            </h1>

            <p className="text-2xl font-bold">{formatRM(product.price)}</p>

            <p className="text-sm leading-relaxed text-[var(--foreground)]/80">
              {product.description ||
                "Quality retail item available on ShopSphere."}
            </p>
          </div>

          <form
            onSubmit={handleAddToCart}
            className="space-y-4 border-t border-[var(--border)] pt-5"
          >
            {feedback && (
              <div
                role="status"
                className={`rounded-md border px-3.5 py-2.5 text-xs ${
                  feedback.type === "success"
                    ? "border-emerald-300 bg-emerald-50 text-emerald-900 dark:border-emerald-800 dark:bg-emerald-950 dark:text-emerald-200"
                    : "border-red-300 bg-red-50 text-red-900 dark:border-red-800 dark:bg-red-950 dark:text-red-200"
                }`}
              >
                <p>{feedback.message}</p>
                {feedback.type === "success" && (
                  <Link
                    href="/cart"
                    className="mt-1 inline-block font-semibold underline"
                  >
                    Go to Cart →
                  </Link>
                )}
              </div>
            )}

            <div className="flex flex-wrap items-end gap-4">
              <div>
                <label htmlFor="qtyInput" className="block text-xs font-medium">
                  Quantity (max {maxSelectable})
                </label>
                <input
                  id="qtyInput"
                  type="number"
                  min={maxSelectable > 0 ? 1 : 0}
                  max={maxSelectable}
                  disabled={maxSelectable <= 0}
                  value={quantity}
                  onChange={(e) => {
                    const val = Number(e.target.value);
                    if (Number.isNaN(val)) return;
                    setQuantity(Math.max(0, Math.min(maxSelectable, val)));
                  }}
                  className="mt-1 w-28 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:ring-2 disabled:opacity-50"
                />
              </div>

              <button
                type="submit"
                disabled={submitting || maxSelectable <= 0 || quantity <= 0}
                className="rounded-md bg-[var(--accent)] px-5 py-2.5 text-sm font-semibold text-[var(--accent-foreground)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {maxSelectable <= 0
                  ? "Out of Stock"
                  : submitting
                    ? "Adding..."
                    : "Add to Cart"}
              </button>
            </div>
          </form>
        </div>
      </div>
    </section>
  );
}