"use client";

import { useState } from "react";
import Link from "next/link";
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
import { useAccessToken } from "@/lib/api";
import { formatDate, formatRM } from "@/lib/shop";

const STATUS_FILTERS = ["all", "pending", "paid", "shipped", "delivered", "cancelled"] as const;

function OrderList() {
  const { orders, count, error, loadMore, loadingMore } = useOrders("/orders/", true);
  const [statusFilter, setStatusFilter] = useState<(typeof STATUS_FILTERS)[number]>("all");
  const [searchQuery, setSearchQuery] = useState("");

  if (!orders) return <StatePanel>{error ?? "Loading your orders..."}</StatePanel>;
  if (count === 0) {
    return (
      <StatePanel>
        <p className="font-medium">You haven&apos;t placed any orders yet.</p>
        <Link href="/products" className={`inline-block ${primaryButtonClass}`}>
          Browse Products
        </Link>
      </StatePanel>
    );
  }

  const q = searchQuery.trim().toLowerCase();
  const filteredOrders = orders.filter(
    (order) =>
      (statusFilter === "all" || order.status === statusFilter) &&
      (!q ||
        String(order.id).includes(q) ||
        order.items.some((item) => item.product_name.toLowerCase().includes(q)))
  );

  return (
    <>
      <div
        className={`${panelClass} flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between`}
      >
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter orders by status">
          {STATUS_FILTERS.map((st) => (
            <button
              key={st}
              type="button"
              aria-pressed={statusFilter === st}
              onClick={() => setStatusFilter(st)}
              className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition ${
                statusFilter === st
                  ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                  : "bg-[var(--background)] text-[var(--foreground)]/80 hover:bg-[var(--surface-muted)]"
              }`}
            >
              {st}
            </button>
          ))}
        </div>
        <input
          type="search"
          value={searchQuery}
          onChange={(e) => setSearchQuery(e.target.value)}
          placeholder="Search by Order # or item..."
          aria-label="Search orders"
          className="w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-sm outline-none focus:ring-2 sm:w-64"
        />
      </div>

      {error && <Notice kind="error">{error}</Notice>}

      {filteredOrders.length === 0 ? (
        <StatePanel>
          <p className="font-medium">No orders match the current filter.</p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setSearchQuery("");
            }}
            className={secondaryButtonClass}
          >
            Reset Filters
          </button>
        </StatePanel>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
            return (
              <article
                key={order.id}
                className={`${panelClass} flex flex-col justify-between gap-4 p-4 sm:flex-row sm:items-center`}
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold">Order #{order.id}</span>
                    <StatusBadge status={order.status} />
                    <span className="text-xs text-[var(--foreground)]/65">
                      Placed {formatDate(order.created_at)}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--foreground)]/85">
                    {order.items.map((i) => `${i.product_name} ×${i.quantity}`).join(", ")}
                  </p>
                  <p className="text-xs text-[var(--foreground)]/65">
                    Ship to: {order.shipping_address}
                  </p>
                </div>

                <div className="flex shrink-0 items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <div className="text-right">
                    <p className="text-base font-bold">{formatRM(order.total_amount)}</p>
                    <p className="text-xs text-[var(--foreground)]/65">
                      {itemCount} {itemCount === 1 ? "item" : "items"}
                    </p>
                  </div>
                  <Link href={`/orders/${order.id}`} className={primaryButtonClass}>
                    {order.status === "pending" ? "Pay or Track" : "Track Order"}
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {orders.length < count && (
        <div className={`${panelClass} flex items-center justify-between p-4 text-xs`}>
          <span>
            Showing and searching your latest {orders.length} of {count} orders
          </span>
          <button
            type="button"
            onClick={loadMore}
            disabled={loadingMore}
            className={secondaryButtonClass}
          >
            {loadingMore ? "Loading..." : "Load more"}
          </button>
        </div>
      )}
    </>
  );
}

export default function OrdersPage() {
  const token = useAccessToken();
  return (
    <section className="space-y-6">
      <div className="border-b border-[var(--border)] pb-4">
        <h1 className="text-2xl font-bold tracking-tight text-black">Order History</h1>
        <p className="mt-1 text-sm text-black">
          Review your past and active ShopSphere orders and open any order to track its status.
        </p>
      </div>
      {token === undefined ? (
        <StatePanel>Loading your orders...</StatePanel>
      ) : token === null ? (
        <LoginRequired next="/orders" action="see your orders" />
      ) : (
        <OrderList key={token} />
      )}
    </section>
  );
}
