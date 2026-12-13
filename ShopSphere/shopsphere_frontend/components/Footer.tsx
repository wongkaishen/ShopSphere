import Link from "next/link";

export default function Footer() {
  return (
    <footer className="mt-auto border-t border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex max-w-6xl flex-col gap-4 px-4 py-6 text-sm text-[var(--foreground)]/75 sm:flex-row sm:items-center sm:justify-between sm:px-6">
        <div>
          <p className="font-semibold text-[var(--foreground)]">ShopSphere Prototype</p>
          <p className="text-xs">
            CSE 6234 Software Design — E-Commerce Prototype (Strategy, Factory Method &amp; Observer)
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-4 text-xs sm:text-sm">
          <Link href="/orders" className="hover:text-[var(--foreground)] hover:underline">
            Order History &amp; Tracking
          </Link>
          <Link href="/profile" className="hover:text-[var(--foreground)] hover:underline">
            Member Profile
          </Link>
          <span>Currency: MYR (RM)</span>
        </div>
      </div>
    </footer>
  );
}