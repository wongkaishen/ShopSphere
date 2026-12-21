"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  inputClass,
  Notice,
  panelClass,
  PriceSummary,
  primaryButtonClass,
  secondaryButtonClass,
  StatePanel,
} from "@/components/ui";
import { api, errorMessage, useAccessToken } from "@/lib/api";
import {
  CartItemView,
  CartResponse,
  formatRM,
  loadGuestCart,
  maxQuantity,
  previewGuestPrice,
  PriceBreakdownView,
  readGuestCart,
  writeGuestCart,
} from "@/lib/shop";

const stepButtonClass =
  "h-8 w-8 rounded-md border border-[var(--border)] bg-[var(--background)] text-sm font-bold disabled:opacity-40";

function CartContent({ signedIn }: { signedIn: boolean }) {
  const [cart, setCart] = useState<CartResponse | null>(null);
  const [serverPrice, setServerPrice] = useState<PriceBreakdownView | null>(null);
  const [voucherInput, setVoucherInput] = useState("");
  const [voucher, setVoucher] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    (signedIn ? api<CartResponse>("/cart/") : loadGuestCart())
      .then((data) => active && setCart(data))
      .catch((err) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [signedIn]);

  // The server prices account carts, including the member discount
  useEffect(() => {
    if (!signedIn || !cart) return;
    let active = true;
    api<PriceBreakdownView>(`/cart/pricing?${new URLSearchParams({ voucher_code: voucher })}`)
      .then((data) => active && setServerPrice(data))
      .catch((err) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [signedIn, cart, voucher]);

  async function setQuantity(item: CartItemView, quantity: number) {
    setBusy(true);
    setError(null);
    try {
      if (signedIn) {
        const path = `/cart/items/${item.product_id}`;
        setCart(
          quantity === 0
            ? await api<CartResponse>(path, { method: "DELETE" })
            : await api<CartResponse>(path, { method: "PATCH", body: { quantity } })
        );
      } else {
        writeGuestCart(
          readGuestCart()
            .map((e) => (e.product_id === item.product_id ? { ...e, quantity } : e))
            .filter((e) => e.quantity > 0)
        );
        setCart(await loadGuestCart());
      }
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setBusy(false);
    }
  }

  if (!cart) return <StatePanel>{error ?? "Loading your cart..."}</StatePanel>;
  if (cart.items.length === 0) {
    return (
      <StatePanel>
        <p className="font-medium">Your cart is currently empty.</p>
        <Link href="/products" className={`inline-block ${primaryButtonClass}`}>
          Browse Products
        </Link>
      </StatePanel>
    );
  }

  const price = signedIn ? serverPrice : previewGuestPrice(cart.total_amount, voucher);
  const unavailable = cart.items.some((item) => !item.is_available);
  const checkout = price?.applied_voucher
    ? `/checkout?${new URLSearchParams({ voucher: price.applied_voucher })}`
    : "/checkout";

  return (
    <>
      {error && <Notice kind="error">{error}</Notice>}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-3 lg:col-span-2">
          {cart.items.map((item) => {
            const max = maxQuantity(item.stock);
            return (
              <article
                key={item.product_id}
                className={`${panelClass} flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center`}
              >
                <div className="space-y-1">
                  <Link
                    href={`/products/${item.product_id}`}
                    className="text-base font-semibold hover:underline"
                  >
                    {item.product_name}
                  </Link>
                  <p className="text-xs text-[var(--foreground)]/70">
                    Unit price: {formatRM(item.unit_price)} • Stock: {item.stock}
                  </p>
                  {!item.is_available && (
                    <p className="text-xs font-medium text-red-600 dark:text-red-300">
                      {item.stock > 0 && item.quantity > item.stock
                        ? `Only ${item.stock} left. Please reduce the quantity.`
                        : "No longer available. Please remove it to check out."}
                    </p>
                  )}
                </div>

                <div className="flex items-center justify-between gap-4 sm:justify-end">
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      disabled={busy || item.quantity <= 1 || max === 0}
                      // If stock has dropped, go straight down to what is left
                      onClick={() => setQuantity(item, Math.min(item.quantity - 1, max))}
                      aria-label={`Decrease quantity of ${item.product_name}`}
                      className={stepButtonClass}
                    >
                      -
                    </button>
                    <span className="w-8 text-center font-mono text-sm font-semibold">
                      {item.quantity}
                    </span>
                    <button
                      type="button"
                      disabled={busy || item.quantity >= max}
                      onClick={() => setQuantity(item, item.quantity + 1)}
                      aria-label={`Increase quantity of ${item.product_name}`}
                      className={stepButtonClass}
                    >
                      +
                    </button>
                  </div>
                  <div className="w-24 text-right text-sm font-bold">{formatRM(item.subtotal)}</div>
                  <button
                    type="button"
                    disabled={busy}
                    onClick={() => setQuantity(item, 0)}
                    aria-label={`Remove ${item.product_name}`}
                    className={secondaryButtonClass}
                  >
                    Remove
                  </button>
                </div>
              </article>
            );
          })}
        </div>

        <aside className={`${panelClass} h-fit space-y-4 p-5`}>
          <h2 className="text-base font-bold">Order Summary</h2>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              setVoucher(voucherInput.trim());
            }}
            className="space-y-2 border-b border-[var(--border)] pb-4"
          >
            <label htmlFor="voucherInput" className="block text-xs font-medium">
              Voucher code
            </label>
            <div className="flex items-center gap-2">
              <input
                id="voucherInput"
                type="text"
                maxLength={50}
                value={voucherInput}
                onChange={(e) => setVoucherInput(e.target.value)}
                placeholder="e.g. RAYA10"
                className={`${inputClass} uppercase`}
              />
              <button type="submit" className={secondaryButtonClass}>
                Apply
              </button>
            </div>
            {voucher && (
              <p className="flex justify-between gap-2 text-xs">
                <span role="status">{price?.voucher_message}</span>
                <button
                  type="button"
                  onClick={() => {
                    setVoucher("");
                    setVoucherInput("");
                  }}
                  className="underline"
                >
                  Clear
                </button>
              </p>
            )}
          </form>

          {price ? (
            <PriceSummary price={price} itemCount={cart.total_items} />
          ) : (
            <p className="text-sm">Calculating total...</p>
          )}

          {unavailable ? (
            <p className="text-xs font-medium">Update the items marked above to check out.</p>
          ) : (
            <Link
              href={signedIn ? checkout : `/login?next=${encodeURIComponent(checkout)}`}
              className={`block text-center ${primaryButtonClass}`}
            >
              {signedIn ? "Proceed to Checkout" : "Log In to Checkout"}
            </Link>
          )}
        </aside>
      </div>
    </>
  );
}

export default function CartPage() {
  const token = useAccessToken();
  return (
    <section className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-black">Shopping Cart</h1>
        <p className="mt-1 text-sm text-black">
          Adjust item quantities, apply a voucher code, and preview discounts and shipping.
        </p>
      </div>
      {token === undefined ? (
        <StatePanel>Loading your cart...</StatePanel>
      ) : (
        <CartContent key={token ?? "guest"} signedIn={Boolean(token)} />
      )}
    </section>
  );
}
