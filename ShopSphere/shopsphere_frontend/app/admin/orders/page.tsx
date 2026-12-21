"use client";

import { useState } from "react";
import {
  LoginRequired,
  Notice,
  panelClass,
  primaryButtonClass,
  secondaryButtonClass,
  StatePanel,
  StatusBadge,
} from "@/components/ui";
import { useOrders } from "@/components/useOrders";
import { api, errorMessage, useAccessToken } from "@/lib/api";
import { formatDateTime, formatRM, OrderStatus, OrderView } from "@/lib/shop";

const FILTERS = ["all", "pending", "paid", "shipped", "delivered", "cancelled"] as const;

/** The next step an admin can take (BR7). Customers pay for pending orders themselves. */
const NEXT_STEP: Partial<Record<OrderStatus, { status: OrderStatus; label: string }>> = {
  paid: { status: "shipped", label: "Mark Shipped" },
  shipped: { status: "delivered", label: "Mark Delivered" },
};

export default function AdminOrdersPage() {
  const token = useAccessToken();
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("all");
  const { orders, count, error, loadMore, loadingMore, replaceOrder } = useOrders(
    `/orders/admin/all${filter === "all" ? "" : `?status=${filter}`}`,
    Boolean(token)
  );
  const [busyId, setBusyId] = useState<number | null>(null);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);

  async function changeStatus(order: OrderView, status: OrderStatus) {
    setBusyId(order.id);
    setMessage(null);
    try {
      replaceOrder(
        await api<OrderView>(`/orders/${order.id}/status`, { method: "PATCH", body: { status } })
      );
      setMessage({ kind: "success", text: `Order #${order.id} is now ${status}.` });
    } catch (err) {
      setMessage({ kind: "error", text: errorMessage(err) });
    } finally {
      setBusyId(null);
    }
  }

  if (token === undefined) return <StatePanel>Loading orders...</StatePanel>;
  if (token === null) return <LoginRequired next="/admin/orders" action="manage orders" />;

  return (
    <section className="space-y-6">
      <h1 className="border-b border-[var(--border)] pb-4 text-2xl font-bold tracking-tight text-black">
        Manage Orders
      </h1>

      <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter orders by status">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            aria-pressed={filter === f}
            onClick={() => setFilter(f)}
            className={`rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-medium capitalize ${
              filter === f
                ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                : "bg-[var(--background)]"
            }`}
          >
            {f}
          </button>
        ))}
      </div>

      {message && <Notice kind={message.kind}>{message.text}</Notice>}
      {error && <Notice kind="error">{error}</Notice>}

      {!orders ? (
        !error && <StatePanel>Loading orders...</StatePanel>
      ) : orders.length === 0 ? (
        <StatePanel>No orders here.</StatePanel>
      ) : (
        <div className="space-y-3">
          {orders.map((order) => {
            const next = NEXT_STEP[order.status];
            return (
              <article
                key={order.id}
                className={`${panelClass} flex flex-col justify-between gap-4 p-4 text-sm sm:flex-row sm:items-center`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono font-semibold">Order #{order.id}</span>
                    <StatusBadge status={order.status} />
                    <span className="text-xs">
                      {formatDateTime(order.created_at)} •{" "}
                      {order.user_id ? `Customer #${order.user_id}` : "Deleted account"}
                    </span>
                  </div>
                  <p>{order.items.map((i) => `${i.product_name} ×${i.quantity}`).join(", ")}</p>
                  <p className="text-xs">Ship to: {order.shipping_address}</p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  <span className="font-bold">{formatRM(order.total_amount)}</span>
                  {next && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => changeStatus(order, next.status)}
                      className={primaryButtonClass}
                    >
                      {next.label}
                    </button>
                  )}
                  {(order.status === "pending" || order.status === "paid") && (
                    <button
                      type="button"
                      disabled={busyId === order.id}
                      onClick={() => changeStatus(order, "cancelled")}
                      className={secondaryButtonClass}
                    >
                      Cancel
                    </button>
                  )}
                </div>
              </article>
            );
          })}
          {orders.length < count && (
            <button
              type="button"
              onClick={loadMore}
              disabled={loadingMore}
              className={secondaryButtonClass}
            >
              {loadingMore ? "Loading..." : `Load more (${orders.length} of ${count})`}
            </button>
          )}
        </div>
      )}
    </section>
  );
}
