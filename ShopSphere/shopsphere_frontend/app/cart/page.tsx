"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  API_BASE,
  buildCartFromGuestEntries,
  calculatePriceBreakdown,
  CartResponse,
  formatRM,
  getAccessToken,
  MemberTier,
  readGuestCartEntries,
  saveCheckoutPricing,
  writeGuestCartEntries,
} from "@/lib/shop";

const EMPTY_CART: CartResponse = {
  items: [],
  total_items: 0,
  total_amount: 0,
};

export default function CartPage() {
  const [cart, setCart] = useState<CartResponse>(EMPTY_CART);
  const [isLoggedIn, setIsLoggedIn] = useState<boolean>(false);
  const [usingMock, setUsingMock] = useState<boolean>(true);
  const [memberTier, setMemberTier] = useState<MemberTier>("NONE");
  const [voucherCode, setVoucherCode] = useState<string>("");
  const [appliedVoucher, setAppliedVoucher] = useState<string>("");
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [busyProductId, setBusyProductId] = useState<number | null>(null);

  const loadCart = useCallback(async () => {
    const token = getAccessToken();
    setIsLoggedIn(Boolean(token));

    if (token) {
      try {
        const [cartRes, meRes] = await Promise.all([
          fetch(`${API_BASE}/api/v1/cart/`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
          fetch(`${API_BASE}/api/v1/users/me`, {
            headers: { Authorization: `Bearer ${token}` },
          }),
        ]);

        if (cartRes.ok) {
          const data: CartResponse = await cartRes.json();
          setCart({
            items: Array.isArray(data?.items) ? data.items : [],
            total_items: Number(data?.total_items ?? 0),
            total_amount: Number(data?.total_amount ?? 0),
          });
          setUsingMock(false);
        }

        if (meRes.ok) {
          const me = await meRes.json();
          if (
            me?.member_tier === "SILVER" ||
            me?.member_tier === "GOLD" ||
            me?.member_tier === "NONE"
          ) {
            setMemberTier(me.member_tier);
          }
        }
        return;
      } catch {
        // Fall through to guest/local cart
      }
    }

    setCart(buildCartFromGuestEntries(readGuestCartEntries()));
    setUsingMock(true);
  }, []);

  useEffect(() => {
    loadCart();
  }, [loadCart]);

  async function handleUpdateQty(
    productId: number,
    nextQty: number,
    maxStock: number
  ) {
    setStatusMessage(null);
    if (nextQty <= 0) {
      await handleRemoveItem(productId);
      return;
    }
    if (nextQty > maxStock) {
      setStatusMessage(`Cannot exceed available stock (${maxStock}).`);
      return;
    }

    setBusyProductId(productId);
    const token = getAccessToken();

    if (token && !usingMock) {
      try {
        const res = await fetch(`${API_BASE}/api/v1/cart/items/${productId}`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({ quantity: nextQty }),
        });
        const data = await res.json().catch(() => ({}));
        if (!res.ok) {
          setStatusMessage(data?.detail || "Could not update quantity.");
        } else {
          setCart(data);
        }
      } catch {
        setStatusMessage("Network error while updating cart.");
      } finally {
        setBusyProductId(null);
      }
      return;
    }

    const updated = readGuestCartEntries().map((entry) =>
      entry.product_id === productId ? { ...entry, quantity: nextQty } : entry
    );
    writeGuestCartEntries(updated);
    setCart(buildCartFromGuestEntries(updated));
    setBusyProductId(null);
  }

  async function handleRemoveItem(productId: number) {
    setStatusMessage(null);
    setBusyProductId(productId);
    const token = getAccessToken();

    if (token && !usingMock) {
      try {
        const res = await fetch(`${API_BASE}/api/v1/cart/items/${productId}`, {
          method: "DELETE",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (res.ok) {
          const data = await res.json().catch(() => null);
          if (data?.items) {
            setCart(data);
          } else {
            await loadCart();
          }
        }
      } catch {
        setStatusMessage("Could not remove item.");
      } finally {
        setBusyProductId(null);
      }
      return;
    }

    const updated = readGuestCartEntries().filter(
      (entry) => entry.product_id !== productId
    );
    writeGuestCartEntries(updated);
    setCart(buildCartFromGuestEntries(updated));
    setBusyProductId(null);
  }

  const breakdown = useMemo(
    () => calculatePriceBreakdown(cart.total_amount, memberTier, appliedVoucher),
    [cart.total_amount, memberTier, appliedVoucher]
  );

  useEffect(() => {
    saveCheckoutPricing(breakdown);
  }, [breakdown]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black">
            Shopping Cart
          </h1>
          <p className="mt-1 text-sm text-black">
            Adjust item quantities, apply a voucher code, and preview discounts
            and shipping.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="badge tier-none">
            {isLoggedIn ? "Account Cart" : "Guest Cart (Browser)"}
          </span>
          <span className="badge tier-none">
            Client Strategy Pricing (No Backend Endpoint)
          </span>
        </div>
      </div>

      {!isLoggedIn && (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 text-xs sm:flex sm:items-center sm:justify-between">
          <p className="text-[var(--foreground)]/80">
            <strong>BR1 Notice:</strong> Guests can browse and keep a cart in
            the browser, but you must log in before checking out.
          </p>
          <Link
            href="/login"
            className="mt-2 inline-block rounded-md bg-[var(--accent)] px-3 py-1.5 font-medium text-[var(--accent-foreground)] sm:mt-0"
          >
            Log In to Checkout
          </Link>
        </div>
      )}

      {statusMessage && (
        <div
          role="status"
          className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 text-xs"
        >
          {statusMessage}
        </div>
      )}

      {cart.items.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium">Your cart is currently empty.</p>
          <Link
            href="/products"
            className="mt-4 inline-block rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)]"
          >
            Browse Products
          </Link>
        </div>
      ) : (
        <div className="grid gap-6 lg:grid-cols-3">
          <div className="space-y-3 lg:col-span-2">
            {cart.items.map((item) => {
              const isBusy = busyProductId === item.product_id;
              return (
                <article
                  key={item.product_id}
                  className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center"
                >
                  <div className="space-y-1">
                    <Link
                      href={`/products/${item.product_id}`}
                      className="text-base font-semibold hover:underline"
                    >
                      {item.product_name}
                    </Link>
                    <p className="text-xs text-[var(--foreground)]/70">
                      Unit price: {formatRM(item.unit_price)} • Stock:{" "}
                      {item.stock}
                    </p>
                    {!item.is_available && (
                      <p className="text-xs font-medium text-red-600 dark:text-red-400">
                        Requested quantity exceeds available stock
                      </p>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-4 sm:justify-end">
                    <div className="flex items-center gap-1.5">
                      <button
                        type="button"
                        disabled={isBusy || item.quantity <= 1}
                        onClick={() =>
                          handleUpdateQty(
                            item.product_id,
                            item.quantity - 1,
                            item.stock
                          )
                        }
                        aria-label={`Decrease quantity of ${item.product_name}`}
                        className="h-8 w-8 rounded-md border border-[var(--border)] bg-[var(--background)] text-sm font-bold disabled:opacity-40"
                      >
                        -
                      </button>
                      <span className="w-8 text-center font-mono text-sm font-semibold">
                        {item.quantity}
                      </span>
                      <button
                        type="button"
                        disabled={isBusy || item.quantity >= item.stock}
                        onClick={() =>
                          handleUpdateQty(
                            item.product_id,
                            item.quantity + 1,
                            item.stock
                          )
                        }
                        aria-label={`Increase quantity of ${item.product_name}`}
                        className="h-8 w-8 rounded-md border border-[var(--border)] bg-[var(--background)] text-sm font-bold disabled:opacity-40"
                      >
                        +
                      </button>
                    </div>

                    <div className="w-24 text-right text-sm font-bold">
                      {formatRM(item.subtotal)}
                    </div>

                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRemoveItem(item.product_id)}
                      className="rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50"
                    >
                      Remove
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          <aside className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 h-fit">
            <h2 className="text-base font-bold">Order Summary</h2>

            {/* Demo Member Tier selector when backend /users/me isn't connected */}
            {usingMock && (
              <div>
                <label htmlFor="tierSelect" className="block text-xs font-medium">
                  Member Tier Preview (BR4)
                </label>
                <select
                  id="tierSelect"
                  value={memberTier}
                  onChange={(e) => setMemberTier(e.target.value as MemberTier)}
                  className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-xs outline-none"
                >
                  <option value="NONE">NONE (0%)</option>
                  <option value="SILVER">SILVER (5% from RM 500+)</option>
                  <option value="GOLD">GOLD (10% from RM 2,000+)</option>
                </select>
              </div>
            )}

            {/* Single Voucher Input (BR3) */}
            <div className="space-y-2 border-b border-[var(--border)] pb-4">
              <label
                htmlFor="voucherInput"
                className="block text-xs font-medium"
              >
                Voucher Code (try <span className="font-mono">RAYA10</span>,{" "}
                <span className="font-mono">SAVE15</span>,{" "}
                <span className="font-mono">VIP10</span>)
              </label>
              <div className="flex gap-2">
                <input
                  id="voucherInput"
                  type="text"
                  value={voucherCode}
                  onChange={(e) => setVoucherCode(e.target.value)}
                  placeholder="Enter code"
                  className="flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm uppercase outline-none focus:ring-2"
                />
                <button
                  type="button"
                  onClick={() => setAppliedVoucher(voucherCode.trim())}
                  className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-semibold hover:bg-[var(--surface-muted)]"
                >
                  Apply
                </button>
              </div>
              {breakdown.voucher_message && (
                <p className="text-xs text-[var(--foreground)]/75">
                  {breakdown.voucher_message}
                </p>
              )}
              {appliedVoucher && (
                <div className="flex items-center justify-between text-xs text-[var(--foreground)]/70">
                  <span>Active input: {appliedVoucher.toUpperCase()}</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAppliedVoucher("");
                      setVoucherCode("");
                    }}
                    className="underline"
                  >
                    Clear
                  </button>
                </div>
              )}
            </div>

            <div className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-[var(--foreground)]/75">
                  Subtotal ({cart.total_items} items)
                </span>
                <span className="font-medium">
                  {formatRM(breakdown.subtotal)}
                </span>
              </div>

              {breakdown.discounts.map((d) => (
                <div
                  key={d.label}
                  className="flex justify-between text-xs text-emerald-700 dark:text-emerald-400"
                >
                  <span>{d.label}</span>
                  <span>-{formatRM(d.amount)}</span>
                </div>
              ))}

              <div className="flex justify-between">
                <span className="text-[var(--foreground)]/75">
                  Shipping (BR5)
                </span>
                <span className="font-medium">
                  {breakdown.shipping_fee === 0
                    ? "FREE"
                    : formatRM(breakdown.shipping_fee)}
                </span>
              </div>

              <div className="flex justify-between border-t border-[var(--border)] pt-3 text-base font-bold">
                <span>Estimated Total</span>
                <span>{formatRM(breakdown.total)}</span>
              </div>
            </div>

            {isLoggedIn ? (
              <Link
                href="/checkout"
                className="block w-full rounded-md bg-[var(--accent)] px-4 py-2.5 text-center text-sm font-semibold text-[var(--accent-foreground)] transition hover:opacity-90"
              >
                Proceed to Checkout
              </Link>
            ) : (
              <Link
                href="/login"
                className="block w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-4 py-2.5 text-center text-sm font-semibold transition hover:bg-[var(--surface-muted)]"
              >
                Login Required to Checkout
              </Link>
            )}
          </aside>
        </div>
      )}
    </section>
  );
}