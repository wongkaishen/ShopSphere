"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useRouter, useSearchParams } from "next/navigation";
import {
  inputClass,
  LoginRequired,
  Notice,
  panelClass,
  PriceSummary,
  primaryButtonClass,
  StatePanel,
} from "@/components/ui";
import { api, errorMessage, useAccessToken } from "@/lib/api";
import { CartResponse, formatRM, OrderView, PriceBreakdownView } from "@/lib/shop";

function CheckoutContent() {
  const router = useRouter();
  const voucher = useSearchParams().get("voucher") ?? "";
  const token = useAccessToken();

  const [cart, setCart] = useState<CartResponse | null>(null);
  const [price, setPrice] = useState<PriceBreakdownView | null>(null);
  const [address, setAddress] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    Promise.all([
      api<CartResponse>("/cart/"),
      api<PriceBreakdownView>(`/cart/pricing?${new URLSearchParams({ voucher_code: voucher })}`),
    ])
      .then(([cartData, priceData]) => {
        if (!active) return;
        setCart(cartData);
        setPrice(priceData);
      })
      .catch((err) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [token, voucher]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      const order = await api<OrderView>("/orders/", {
        method: "POST",
        body: { shipping_address: address, voucher_code: price?.applied_voucher ?? null },
      });
      router.push(`/orders/${order.id}`); // payment happens on the order page
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  }

  if (token === undefined) return <StatePanel>Loading checkout...</StatePanel>;
  if (token === null) {
    const next = voucher ? `/checkout?${new URLSearchParams({ voucher })}` : "/checkout";
    return <LoginRequired next={next} action="check out" />;
  }
  if (!cart || !price) {
    return <StatePanel>{error ?? "Loading checkout..."}</StatePanel>;
  }
  if (cart.items.length === 0) {
    return (
      <StatePanel>
        <p className="font-medium">Your cart is empty.</p>
        <Link href="/products" className={`inline-block ${primaryButtonClass}`}>
          Browse Products
        </Link>
      </StatePanel>
    );
  }

  const unavailable = cart.items.some((item) => !item.is_available);
  return (
    <section className="space-y-6">
      <h1 className="border-b border-[var(--border)] pb-4 text-2xl font-bold tracking-tight text-black">
        Checkout
      </h1>
      {error && <Notice kind="error">{error}</Notice>}
      {unavailable && (
        <Notice kind="error">
          Some items are no longer available in the quantity you chose.{" "}
          <Link href="/cart" className="font-semibold underline">
            Update your cart
          </Link>
        </Notice>
      )}

      <form onSubmit={handleSubmit} className="grid gap-6 lg:grid-cols-3">
        <div className={`${panelClass} space-y-5 p-5 lg:col-span-2`}>
          <label className="block text-sm font-semibold">
            Shipping address
            <textarea
              required
              minLength={5}
              maxLength={500}
              rows={3}
              autoComplete="street-address"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              className={`${inputClass} font-normal`}
            />
          </label>
          <div>
            <h2 className="text-sm font-semibold">Items</h2>
            <ul className="mt-2 divide-y divide-[var(--border)] text-sm">
              {cart.items.map((item) => (
                <li key={item.product_id} className="flex justify-between gap-4 py-2">
                  <span>
                    {item.product_name} × {item.quantity}
                  </span>
                  <span className="font-medium">{formatRM(item.subtotal)}</span>
                </li>
              ))}
            </ul>
          </div>
        </div>

        <aside className={`${panelClass} h-fit space-y-4 p-5`}>
          <h2 className="text-base font-bold">Order Summary</h2>
          {voucher && price.voucher_message && <p className="text-xs">{price.voucher_message}</p>}
          <PriceSummary price={price} itemCount={cart.total_items} />
          <button
            type="submit"
            disabled={submitting || unavailable}
            className={`w-full ${primaryButtonClass}`}
          >
            {submitting ? "Placing order..." : "Place Order"}
          </button>
          <p className="text-xs">
            You choose how to pay on the next page. Unpaid orders are cancelled after 30 minutes.
          </p>
        </aside>
      </form>
    </section>
  );
}

export default function CheckoutPage() {
  return (
    <Suspense fallback={<StatePanel>Loading checkout...</StatePanel>}>
      <CheckoutContent />
    </Suspense>
  );
}
