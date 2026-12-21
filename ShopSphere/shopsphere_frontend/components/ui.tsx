import type { ReactNode } from "react";
import Link from "next/link";
import { formatRM, OrderStatus, PriceBreakdownView } from "@/lib/shop";

export const panelClass = "rounded-lg border border-[var(--border)] bg-[var(--surface)]";
export const inputClass =
  "mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:ring-2";
export const primaryButtonClass =
  "rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-semibold text-[var(--accent-foreground)] transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50";
export const secondaryButtonClass =
  "rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)] disabled:opacity-50";

const NOTICE_STYLES = {
  info: "border-[var(--border)] bg-[var(--surface)]",
  success: "border-emerald-300 bg-emerald-50 text-emerald-900",
  error: "border-red-300 bg-red-50 text-red-900",
};

export function Notice({
  kind = "info",
  children,
}: {
  kind?: keyof typeof NOTICE_STYLES;
  children: ReactNode;
}) {
  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={`rounded-md border px-4 py-2.5 text-sm ${NOTICE_STYLES[kind]}`}
    >
      {children}
    </div>
  );
}

/** Centred panel for loading, empty and error states. */
export function StatePanel({ children }: { children: ReactNode }) {
  return <div className={`${panelClass} space-y-4 p-8 text-center text-sm`}>{children}</div>;
}

export function LoginRequired({ next, action }: { next: string; action: string }) {
  return (
    <StatePanel>
      <p className="font-medium">Please log in to {action}.</p>
      <Link
        href={`/login?next=${encodeURIComponent(next)}`}
        className={`inline-block ${primaryButtonClass}`}
      >
        Log In or Register
      </Link>
    </StatePanel>
  );
}

export function StatusBadge({ status }: { status: OrderStatus }) {
  return <span className={`badge status-${status}`}>{status}</span>;
}

export function PriceSummary({
  price,
  itemCount,
}: {
  price: PriceBreakdownView;
  itemCount: number;
}) {
  return (
    <div className="space-y-2 text-sm">
      <div className="flex justify-between">
        <span>
          Subtotal ({itemCount} {itemCount === 1 ? "item" : "items"})
        </span>
        <span className="font-medium">{formatRM(price.subtotal)}</span>
      </div>
      {price.discounts.map((d) => (
        <div
          key={d.label}
          className="flex justify-between text-xs text-emerald-700 dark:text-emerald-300"
        >
          <span>{d.label}</span>
          <span>-{formatRM(d.amount)}</span>
        </div>
      ))}
      <div className="flex justify-between">
        <span>Shipping</span>
        <span className="font-medium">
          {price.shipping_fee === 0 ? "FREE" : formatRM(price.shipping_fee)}
        </span>
      </div>
      <div className="flex justify-between border-t border-[var(--border)] pt-3 text-base font-bold">
        <span>Total</span>
        <span>{formatRM(price.total)}</span>
      </div>
    </div>
  );
}
