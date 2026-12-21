"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { inputClass, Notice, primaryButtonClass, StatePanel } from "@/components/ui";
import { api, ApiError, errorMessage, getAccessToken } from "@/lib/api";
import { formatRM, maxQuantity, ProductItem, readGuestCart, writeGuestCart } from "@/lib/shop";

function ProductDetail({ id }: { id: string }) {
  const [product, setProduct] = useState<ProductItem | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [quantity, setQuantity] = useState("1");
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ kind: "success" | "error"; text: string } | null>(
    null
  );

  useEffect(() => {
    let active = true;
    api<ProductItem>(`/products/${encodeURIComponent(id)}`)
      .then((data) => active && setProduct(data))
      .catch((err) => {
        if (!active) return;
        const missing = err instanceof ApiError && (err.status === 404 || err.status === 422);
        setLoadError(missing ? "We couldn't find this product." : errorMessage(err));
      });
    return () => {
      active = false;
    };
  }, [id]);

  if (!product) return <StatePanel>{loadError ?? "Loading product..."}</StatePanel>;

  const max = maxQuantity(product.stock);

  async function handleAddToCart(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!product) return;
    const amount = Number(quantity); // the input only allows whole numbers from 1 to max
    setSubmitting(true);
    setFeedback(null);
    try {
      if (getAccessToken()) {
        await api("/cart/items", {
          method: "POST",
          body: { product_id: product.id, quantity: amount },
        });
      } else {
        const entries = readGuestCart();
        const inCart = entries.find((entry) => entry.product_id === product.id)?.quantity ?? 0;
        if (inCart + amount > max) {
          throw new Error(`You can order at most ${max}, and ${inCart} are already in your cart.`);
        }
        writeGuestCart([
          ...entries.filter((entry) => entry.product_id !== product.id),
          { product_id: product.id, quantity: inCart + amount },
        ]);
      }
      setFeedback({ kind: "success", text: `Added ${amount} × ${product.name} to your cart.` });
    } catch (err) {
      setFeedback({ kind: "error", text: errorMessage(err) });
    } finally {
      setSubmitting(false);
    }
  }

  return (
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
              className={max > 0 ? "badge status-delivered" : "badge status-cancelled"}
            >
              {max > 0 ? `${product.stock} in stock` : "Out of stock"}
            </span>
            <span className="text-xs font-mono text-[var(--foreground)]/60">SKU #{product.id}</span>
          </div>
          <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">{product.name}</h1>
          <p className="text-2xl font-bold">{formatRM(product.price)}</p>
          {product.description && (
            <p className="text-sm leading-relaxed text-[var(--foreground)]/80">
              {product.description}
            </p>
          )}
        </div>

        <form
          onSubmit={handleAddToCart}
          className="space-y-4 border-t border-[var(--border)] pt-5"
        >
          {feedback && (
            <Notice kind={feedback.kind}>
              {feedback.text}{" "}
              {feedback.kind === "success" && (
                <Link href="/cart" className="font-semibold underline">
                  Go to Cart →
                </Link>
              )}
            </Notice>
          )}
          <div className="flex flex-wrap items-end gap-4">
            <label className="block w-28 text-xs font-medium">
              Quantity (max {max})
              <input
                type="number"
                required
                min={1}
                max={max}
                step={1}
                disabled={max === 0}
                value={quantity}
                onChange={(e) => setQuantity(e.target.value)}
                className={`${inputClass} disabled:opacity-50`}
              />
            </label>
            <button type="submit" disabled={submitting || max === 0} className={primaryButtonClass}>
              {max === 0 ? "Out of Stock" : submitting ? "Adding..." : "Add to Cart"}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}

function ProductPageContent() {
  const { id } = useParams<{ id: string }>();
  return <ProductDetail key={id} id={id} />;
}

export default function ProductDetailPage() {
  return (
    <section className="space-y-6">
      <Link href="/products" className="text-xs font-medium text-black hover:underline">
        ← Back to Products
      </Link>
      <Suspense fallback={<StatePanel>Loading product...</StatePanel>}>
        <ProductPageContent />
      </Suspense>
    </section>
  );
}
