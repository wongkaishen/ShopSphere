"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";

type OrderStatusValue = "pending" | "paid" | "shipped" | "delivered" | "cancelled";

interface OrderItemDetail {
  product_id: number | null;
  product_name: string;
  unit_price: number;
  quantity: number;
}

interface StatusHistoryEntry {
  id: number;
  from_status: string | null;
  to_status: OrderStatusValue;
  changed_by_label: string;
  changed_at: string;
  note?: string;
}

interface OrderDetail {
  id: number;
  user_id: number;
  status: OrderStatusValue;
  total_amount: number;
  shipping_address: string;
  created_at: string;
  updated_at: string;
  items: OrderItemDetail[];
  history: StatusHistoryEntry[];
}

const FORWARD_STEPS: OrderStatusValue[] = ["pending", "paid", "shipped", "delivered"];

const MOCK_ORDER_DETAILS: Record<number, OrderDetail> = {
  5001: {
    id: 5001,
    user_id: 101,
    status: "paid",
    total_amount: 1134.0,
    shipping_address: "12 Jalan Ampang, 50450 Kuala Lumpur, Malaysia",
    created_at: "2026-12-10T09:30:00Z",
    updated_at: "2026-12-10T09:35:00Z",
    items: [
      { product_id: 12, product_name: "Nova Lite 5G Smartphone (128GB)", unit_price: 1099.0, quantity: 1 },
      { product_id: 55, product_name: "Tempered Glass Screen Protector (2-pack)", unit_price: 35.0, quantity: 1 },
    ],
    history: [
      {
        id: 1,
        from_status: null,
        to_status: "pending",
        changed_by_label: "Customer #101",
        changed_at: "2026-12-10T09:30:00Z",
        note: "Order placed; stock reserved.",
      },
      {
        id: 2,
        from_status: "pending",
        to_status: "paid",
        changed_by_label: "FPX Sandbox",
        changed_at: "2026-12-10T09:35:00Z",
        note: "Payment confirmed (Ref: FPX-7781).",
      },
    ],
  },
  5002: {
    id: 5002,
    user_id: 101,
    status: "delivered",
    total_amount: 449.0,
    shipping_address: "12 Jalan Ampang, 50450 Kuala Lumpur, Malaysia",
    created_at: "2026-11-28T14:15:00Z",
    updated_at: "2026-12-01T11:20:00Z",
    items: [
      { product_id: 41, product_name: "AirBeat Pro ANC Wireless Earbuds", unit_price: 449.0, quantity: 1 },
    ],
    history: [
      {
        id: 10,
        from_status: null,
        to_status: "pending",
        changed_by_label: "Customer #101",
        changed_at: "2026-11-28T14:15:00Z",
      },
      {
        id: 11,
        from_status: "pending",
        to_status: "paid",
        changed_by_label: "Card Sandbox",
        changed_at: "2026-11-28T14:17:00Z",
      },
      {
        id: 12,
        from_status: "paid",
        to_status: "shipped",
        changed_by_label: "Admin",
        changed_at: "2026-11-29T10:00:00Z",
      },
      {
        id: 13,
        from_status: "shipped",
        to_status: "delivered",
        changed_by_label: "Admin",
        changed_at: "2026-12-01T11:20:00Z",
        note: "Loyalty points credited on delivery.",
      },
    ],
  },
  5003: {
    id: 5003,
    user_id: 101,
    status: "pending",
    total_amount: 86.0,
    shipping_address: "12 Jalan Ampang, 50450 Kuala Lumpur, Malaysia",
    created_at: "2026-12-13T03:10:00Z",
    updated_at: "2026-12-13T03:10:00Z",
    items: [
      { product_id: 53, product_name: "Braided USB-C to USB-C Cable (1m, 60W)", unit_price: 39.0, quantity: 2 },
    ],
    history: [
      {
        id: 20,
        from_status: null,
        to_status: "pending",
        changed_by_label: "Customer #101",
        changed_at: "2026-12-13T03:10:00Z",
        note: "Awaiting payment; unpaid orders auto-cancel after 30 minutes.",
      },
    ],
  },
};

function getStatusBadgeClass(status: OrderStatusValue): string {
  switch (status) {
    case "pending":
      return "badge status-pending";
    case "paid":
      return "badge status-paid";
    case "shipped":
      return "badge status-shipped";
    case "delivered":
      return "badge status-delivered";
    case "cancelled":
      return "badge status-cancelled";
  }
}

function formatRM(amount: number): string {
  return `RM ${amount.toFixed(2)}`;
}

function formatDateTime(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleString("en-MY", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "2-digit",
    minute: "2-digit",
  });
}

function OrderTrackingContent() {
  const params = useParams<{ id: string }>();
  const numericId = Number(params?.id);
  const fallbackOrder = useMemo(() => {
    if (!Number.isNaN(numericId) && MOCK_ORDER_DETAILS[numericId]) {
      return MOCK_ORDER_DETAILS[numericId];
    }
    return {
      ...MOCK_ORDER_DETAILS[5001],
      id: Number.isNaN(numericId) ? 5001 : numericId,
    };
  }, [numericId]);

  const [order, setOrder] = useState<OrderDetail>(fallbackOrder);
  const [usingMockData, setUsingMockData] = useState<boolean>(true);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState<boolean>(false);

  useEffect(() => {
    setOrder(fallbackOrder);
    setActionMessage(null);

    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const token =
      typeof window !== "undefined" ? window.localStorage.getItem("access_token") : null;
    if (!token || Number.isNaN(numericId)) return;

    let active = true;
    fetch(`${apiBase}/api/v1/orders/${numericId}`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API unavailable"))))
      .then((data) => {
        if (!active || !data?.id) return;
        setOrder({
          ...data,
          history: Array.isArray(data.history) ? data.history : fallbackOrder.history,
        });
        setUsingMockData(false);
      })
      .catch(() => {
        // Keep fallbackOrder for prototype viewing
      });

    return () => {
      active = false;
    };
  }, [fallbackOrder, numericId]);

  const canCancel = order.status === "pending" || order.status === "paid";
  const canReview = order.status === "delivered";
  const currentStepIndex = FORWARD_STEPS.indexOf(order.status);

  async function handleCancelOrder() {
    if (!canCancel || submitting) return;
    setSubmitting(true);
    setActionMessage(null);

    const wasPaid = order.status === "paid";
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const token =
      typeof window !== "undefined" ? window.localStorage.getItem("access_token") : null;

    if (!usingMockData && token) {
      try {
        const res = await fetch(`${apiBase}/api/v1/orders/${order.id}/cancel`, {
          method: "POST",
          headers: { Authorization: `Bearer ${token}` },
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setActionMessage(err?.detail || "Unable to cancel this order.");
          setSubmitting(false);
          return;
        }
        const updated = await res.json();
        setOrder((prev) => ({
          ...prev,
          ...updated,
          history: [
            ...prev.history,
            {
              id: Date.now(),
              from_status: order.status,
              to_status: "cancelled",
              changed_by_label: "Customer",
              changed_at: new Date().toISOString(),
              note: wasPaid
                ? "Cancelled while paid; refund request triggered."
                : "Cancelled before payment; reserved stock released.",
            },
          ],
        }));
        setActionMessage(
          wasPaid
            ? "Order cancelled. A refund request has been triggered."
            : "Order cancelled and reserved stock released."
        );
        setSubmitting(false);
        return;
      } catch {
        // Fall through to local prototype state update
      }
    }

    const nowIso = new Date().toISOString();
    setOrder((prev) => ({
      ...prev,
      status: "cancelled",
      updated_at: nowIso,
      history: [
        ...prev.history,
        {
          id: Date.now(),
          from_status: prev.status,
          to_status: "cancelled",
          changed_by_label: "Customer (Prototype)",
          changed_at: nowIso,
          note: wasPaid
            ? "Paid order cancelled; refund request triggered."
            : "Pending order cancelled; reserved stock released.",
        },
      ],
    }));
    setActionMessage(
      wasPaid
        ? "Prototype: Order marked as cancelled and refund request noted."
        : "Prototype: Pending order marked as cancelled and stock release noted."
    );
    setSubmitting(false);
  }

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-center">
        <div>
          <Link
            href="/orders"
            className="text-xs font-medium text-[var(--foreground)]/70 hover:text-[var(--foreground)] hover:underline"
          >
            &larr; Back to Order History
          </Link>
          <div className="mt-1 flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight">Order #{order.id}</h1>
            <span className={getStatusBadgeClass(order.status)}>{order.status}</span>
            {usingMockData && <span className="badge tier-none">Sample Prototype Data</span>}
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {canCancel && (
            <button
              type="button"
              onClick={handleCancelOrder}
              disabled={submitting}
              className="rounded-md border border-red-300 bg-red-50 px-3.5 py-2 text-xs font-semibold text-red-800 transition hover:bg-red-100 disabled:opacity-50"
            >
              {submitting ? "Cancelling..." : "Cancel Order"}
            </button>
          )}
          {canReview && (
            <button
              type="button"
              onClick={() =>
                setActionMessage("Review form ready for delivered items (one review per product).")
              }
              className="rounded-md bg-[var(--accent)] px-3.5 py-2 text-xs font-semibold text-[var(--accent-foreground)] transition hover:opacity-90"
            >
              Write Product Review
            </button>
          )}
        </div>
      </div>

      {actionMessage && (
        <div
          role="status"
          className="rounded-lg border border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-sm"
        >
          {actionMessage}
        </div>
      )}

      {/* Forward Lifecycle Stepper */}
      <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
        <h2 className="text-sm font-semibold">Order Progress</h2>
        {order.status === "cancelled" ? (
          <p className="mt-2 text-sm text-red-700 dark:text-red-400">
            This order was cancelled (allowed only from pending or paid).
          </p>
        ) : (
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            {FORWARD_STEPS.map((step, index) => {
              const reached = currentStepIndex >= index;
              const isCurrent = currentStepIndex === index;
              return (
                <div
                  key={step}
                  className={`rounded-md border p-3 text-xs ${
                    isCurrent
                      ? "border-[var(--accent)] bg-[var(--background)] font-semibold"
                      : reached
                      ? "border-[var(--border)] bg-[var(--surface-muted)]"
                      : "border-[var(--border)] opacity-55"
                  }`}
                >
                  <p className="uppercase tracking-wide">Step {index + 1}</p>
                  <p className="mt-1 text-sm capitalize">{step}</p>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Items, Shipping & Status History */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2">
          <h2 className="text-sm font-semibold">Order Items</h2>
          <div className="divide-y divide-[var(--border)]">
            {order.items.map((item, idx) => (
              <div
                key={`${item.product_id ?? "item"}-${idx}`}
                className="flex items-center justify-between py-3 text-sm"
              >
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

          <div className="border-t border-[var(--border)] pt-3 text-sm">
            <div className="flex items-center justify-between font-bold">
              <span>Total Paid / Payable</span>
              <span>{formatRM(order.total_amount)}</span>
            </div>
            <p className="mt-3 text-xs text-[var(--foreground)]/70">
              <span className="font-semibold text-[var(--foreground)]">Shipping Address:</span>{" "}
              {order.shipping_address}
            </p>
          </div>
        </div>

        <div className="space-y-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5">
          <h2 className="text-sm font-semibold">Status History</h2>
          <ol className="space-y-3 text-xs">
            {order.history.map((entry) => (
              <li
                key={entry.id}
                className="rounded-md border border-[var(--border)] bg-[var(--background)] p-3"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold capitalize">
                    {entry.from_status ? `${entry.from_status} → ${entry.to_status}` : entry.to_status}
                  </span>
                  <span className="text-[var(--foreground)]/60">
                    {formatDateTime(entry.changed_at)}
                  </span>
                </div>
                <p className="mt-1 text-[var(--foreground)]/75">By: {entry.changed_by_label}</p>
                {entry.note && (
                  <p className="mt-1 text-[var(--foreground)]/65">{entry.note}</p>
                )}
              </li>
            ))}
          </ol>
        </div>
      </div>
    </section>
  );
}

export default function OrderTrackingPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-6 text-sm text-[var(--foreground)]/75">
          Loading order tracking...
        </div>
      }
    >
      <OrderTrackingContent />
    </Suspense>
  );
}