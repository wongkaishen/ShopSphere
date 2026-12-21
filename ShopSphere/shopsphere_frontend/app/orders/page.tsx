"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";

type OrderStatusValue = "pending" | "paid" | "shipped" | "delivered" | "cancelled";

interface OrderItemSummary {
  product_id: number | null;
  product_name: string;
  unit_price: number;
  quantity: number;
}

interface OrderSummary {
  id: number;
  user_id: number;
  status: OrderStatusValue;
  total_amount: number;
  shipping_address: string;
  created_at: string;
  updated_at: string;
  items: OrderItemSummary[];
}

const STATUS_FILTERS: Array<"all" | OrderStatusValue> = [
  "all",
  "pending",
  "paid",
  "shipped",
  "delivered",
  "cancelled",
];

const MOCK_ORDERS: OrderSummary[] = [
  {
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
  },
  {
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
  },
  {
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
  },
];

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

function formatDate(iso: string): string {
  const parsed = new Date(iso);
  if (Number.isNaN(parsed.getTime())) return iso;
  return parsed.toLocaleDateString("en-MY", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export default function OrdersPage() {
  const [orders, setOrders] = useState<OrderSummary[]>(MOCK_ORDERS);
  const [usingMockData, setUsingMockData] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<"all" | OrderStatusValue>("all");
  const [searchQuery, setSearchQuery] = useState<string>("");

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const token =
      typeof window !== "undefined" ? window.localStorage.getItem("access_token") : null;

    if (!token) return;

    let active = true;
    fetch(`${apiBase}/api/v1/orders/`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) => (res.ok ? res.json() : Promise.reject(new Error("API unavailable"))))
      .then((payload) => {
        if (!active) return;
        const list = Array.isArray(payload?.data) ? payload.data : Array.isArray(payload) ? payload : null;
        if (list && list.length > 0) {
          setOrders(list);
          setUsingMockData(false);
        }
      })
      .catch(() => {
        // Keep MOCK_ORDERS for prototype viewing when backend isn't running or token is absent
      });

    return () => {
      active = false;
    };
  }, []);

  const filteredOrders = useMemo(() => {
    return orders.filter((order) => {
      const matchesStatus = statusFilter === "all" || order.status === statusFilter;
      const q = searchQuery.trim().toLowerCase();
      const matchesQuery =
        !q ||
        String(order.id).includes(q) ||
        order.items.some((item) => item.product_name.toLowerCase().includes(q));
      return matchesStatus && matchesQuery;
    });
  }, [orders, statusFilter, searchQuery]);

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black">Order History</h1>
          <p className="mt-1 text-sm text-black">
            Review your past and active ShopSphere orders and open any order to track its status.
          </p>
        </div>

        {usingMockData && (
          <span className="badge tier-none">Sample Prototype Data</span>
        )}
      </div>

      {/* Filter & Search Controls */}
      <div className="flex flex-col gap-3 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Filter orders by status">
          {STATUS_FILTERS.map((st) => {
            const active = statusFilter === st;
            return (
              <button
                key={st}
                type="button"
                onClick={() => setStatusFilter(st)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium capitalize transition ${
                  active
                    ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                    : "bg-[var(--background)] text-[var(--foreground)]/80 hover:bg-[var(--surface-muted)]"
                }`}
              >
                {st}
              </button>
            );
          })}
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

      {/* Orders List */}
      {filteredOrders.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium">No orders match the current filter.</p>
          <button
            type="button"
            onClick={() => {
              setStatusFilter("all");
              setSearchQuery("");
            }}
            className="mt-3 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
          >
            Reset Filters
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredOrders.map((order) => {
            const itemCount = order.items.reduce((sum, item) => sum + item.quantity, 0);
            const itemPreview = order.items
              .map((item) => `${item.product_name} ×${item.quantity}`)
              .join(", ");

            return (
              <article
                key={order.id}
                className="flex flex-col justify-between gap-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4 sm:flex-row sm:items-center"
              >
                <div className="space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2.5">
                    <span className="font-mono text-sm font-semibold">Order #{order.id}</span>
                    <span className={getStatusBadgeClass(order.status)}>{order.status}</span>
                    <span className="text-xs text-[var(--foreground)]/65">
                      Placed {formatDate(order.created_at)}
                    </span>
                  </div>
                  <p className="text-sm text-[var(--foreground)]/85">
                    {itemPreview || `${itemCount} item(s)`}
                  </p>
                  <p className="text-xs text-[var(--foreground)]/65">
                    Ship to: {order.shipping_address}
                  </p>
                </div>

                <div className="flex items-center justify-between gap-4 sm:flex-col sm:items-end">
                  <div className="text-right">
                    <p className="text-base font-bold">{formatRM(order.total_amount)}</p>
                    <p className="text-xs text-[var(--foreground)]/65">
                      {itemCount} {itemCount === 1 ? "item" : "items"}
                    </p>
                  </div>

                  <Link
                    href={`/orders/${order.id}`}
                    className="rounded-md bg-[var(--accent)] px-3.5 py-1.5 text-xs font-medium text-[var(--accent-foreground)] transition hover:opacity-90"
                  >
                    Track Order
                  </Link>
                </div>
              </article>
            );
          })}
        </div>
      )}
    </section>
  );
}