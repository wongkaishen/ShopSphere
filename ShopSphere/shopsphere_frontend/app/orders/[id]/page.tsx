"use client";

import { Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import PaymentForm from "@/components/PaymentForm";
import { LoginRequired, Notice, panelClass, StatePanel, StatusBadge } from "@/components/ui";
import { api, errorMessage, useAccessToken } from "@/lib/api";
import { formatDateTime, formatRM, OrderStatus, OrderView, UserProfile } from "@/lib/shop";

const FORWARD_STEPS: OrderStatus[] = ["pending", "paid", "shipped", "delivered"];

function OrderTracking({ id }: { id: string }) {
  const [order, setOrder] = useState<OrderView | null>(null);
  const [userId, setUserId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [cancelling, setCancelling] = useState(false);

  useEffect(() => {
    let active = true;
    Promise.all([
      api<OrderView>(`/orders/${encodeURIComponent(id)}`),
      api<UserProfile>("/users/me"),
    ])
      .then(([orderData, me]) => {
        if (!active) return;
        setOrder(orderData);
        setUserId(me.id);
      })
      .catch((err) => active && setLoadError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [id]);

  async function handleCancelOrder() {
    if (!order) return;
    const wasPaid = order.status === "paid";
    setCancelling(true);
    setMessage(null);
    try {
      setOrder(await api<OrderView>(`/orders/${order.id}/cancel`, { method: "POST" }));
      setMessage({
        kind: "success",
        text: wasPaid ? "Order cancelled. A refund has been requested." : "Order cancelled.",
      });
    } catch (err) {
      setMessage({ kind: "error", text: errorMessage(err) });
    } finally {
      setCancelling(false);
    }
  }

  if (!order) return <StatePanel>{loadError ?? "Loading order..."}</StatePanel>;

  const canCancel = order.status === "pending" || order.status === "paid";
  const currentStepIndex = FORWARD_STEPS.indexOf(order.status);

  return (
    <>
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center">
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight text-black">Order #{order.id}</h1>
          <StatusBadge status={order.status} />
        </div>
        {canCancel && (
          <button
            type="button"
            onClick={handleCancelOrder}
            disabled={cancelling}
            className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 transition hover:bg-red-100 disabled:opacity-50"
          >
            {cancelling ? "Cancelling..." : "Cancel Order"}
          </button>
        )}
      </div>

      {message && <Notice kind={message.kind}>{message.text}</Notice>}

      {order.status === "pending" && order.user_id === userId && (
        <PaymentForm
          order={order}
          onPaid={(paid) => {
            setOrder(paid);
            setMessage({ kind: "success", text: "Payment received. Thank you!" });
          }}
        />
      )}

      <div className={`${panelClass} p-5`}>
        <h2 className="text-sm font-semibold">Order Progress</h2>
        {order.status === "cancelled" ? (
          <p className="mt-2 text-sm text-red-700 dark:text-red-300">This order was cancelled.</p>
        ) : (
          <ol className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FORWARD_STEPS.map((step, index) => {
              const isCurrent = currentStepIndex === index;
              return (
                <li
                  key={step}
                  aria-current={isCurrent ? "step" : undefined}
                  className={`rounded-md border p-3 text-xs ${
                    isCurrent
                      ? "border-[var(--accent)] bg-[var(--background)] font-semibold"
                      : currentStepIndex > index
                        ? "border-[var(--border)] bg-[var(--background)]"
                        : "border-[var(--border)] opacity-55"
                  }`}
                >
                  <p className="uppercase tracking-wide">Step {index + 1}</p>
                  <p className="mt-1 text-sm capitalize">{step}</p>
                </li>
              );
            })}
          </ol>
        )}
      </div>

      <div className="grid gap-6 lg:grid-cols-3">
        <div className={`${panelClass} space-y-4 p-5 lg:col-span-2`}>
          <h2 className="text-sm font-semibold">Order Items</h2>
          <div className="divide-y divide-[var(--border)]">
            {order.items.map((item, idx) => (
              <div key={idx} className="flex items-center justify-between py-3 text-sm">
                <div>
                  <p className="font-medium">{item.product_name}</p>
                  <p className="text-xs text-[var(--foreground)]/65">
                    {formatRM(item.unit_price)} &times; {item.quantity}
                  </p>
                </div>
                <p className="font-semibold">{formatRM(item.unit_price * item.quantity)}</p>
              </div>
            ))}
          </div>

          <div className="space-y-1.5 border-t border-[var(--border)] pt-3 text-sm">
            <div className="flex justify-between">
              <span>Subtotal</span>
              <span>{formatRM(order.subtotal)}</span>
            </div>
            {order.discount_total > 0 && (
              <div className="flex justify-between">
                <span>Discounts{order.voucher_code && ` (incl. ${order.voucher_code})`}</span>
                <span>-{formatRM(order.discount_total)}</span>
              </div>
            )}
            <div className="flex justify-between">
              <span>Shipping</span>
              <span>{order.shipping_fee === 0 ? "FREE" : formatRM(order.shipping_fee)}</span>
            </div>
            <div className="flex justify-between font-bold">
              <span>Total</span>
              <span>{formatRM(order.total_amount)}</span>
            </div>
            {order.payment_reference && (
              <p className="text-xs">
                Paid by {order.payment_method} (Ref: {order.payment_reference})
              </p>
            )}
            <p className="pt-2 text-xs text-[var(--foreground)]/70">
              <span className="font-semibold text-[var(--foreground)]">Shipping Address:</span>{" "}
              {order.shipping_address}
            </p>
          </div>
        </div>

        <div className={`${panelClass} space-y-3 p-5`}>
          <h2 className="text-sm font-semibold">Status History</h2>
          <ol className="space-y-3 text-xs">
            {order.history.map((entry) => (
              <li
                key={entry.id}
                className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold capitalize">
                    {entry.from_status
                      ? `${entry.from_status} → ${entry.to_status}`
                      : entry.to_status}
                  </span>
                  <span className="text-[var(--foreground)]/60">
                    {formatDateTime(entry.changed_at)}
                  </span>
                </div>
                <p className="mt-1 text-[var(--foreground)]/75">By: {entry.changed_by_label}</p>
                {entry.note && <p className="mt-1 text-[var(--foreground)]/65">{entry.note}</p>}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </>
  );
}

function OrderPageContent() {
  const { id } = useParams<{ id: string }>();
  const token = useAccessToken();
  if (token === undefined) return <StatePanel>Loading order...</StatePanel>;
  if (token === null) return <LoginRequired next={`/orders/${id}`} action="see this order" />;
  return <OrderTracking key={`${id}:${token}`} id={id} />;
}

export default function OrderTrackingPage() {
  return (
    <section className="space-y-6">
      <Link href="/orders" className="text-xs font-medium text-black hover:underline">
        &larr; Back to Order History
      </Link>
      <Suspense fallback={<StatePanel>Loading order...</StatePanel>}>
        <OrderPageContent />
      </Suspense>
    </section>
  );
}
