import Image from "next/image";
import Link from "next/link";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Products" },
  { href: "/cart", label: "Cart" },
  { href: "/checkout", label: "Checkout" },
  { href: "/orders", label: "Order History" },
  { href: "/profile", label: "Profile" },
];

export default function Header() {
  return (
    <header className="border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <div className="flex items-center gap-3">
          <Link
            href="/"
            className="shrink-0"
          >
            <Image
              src="/branding/shopsphere-logo.png"
              alt="ShopSphere"
              width={112}
              height={48}
              priority
              className="h-10 w-auto sm:h-12"
            />
          </Link>
          <span className="badge tier-none">HTML Prototype</span>
        </div>

        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-2 sm:gap-4">
          {navLinks.map((item) => (
            <Link
              key={item.href}
              href={item.href}
              className="rounded-md px-2.5 py-1.5 text-sm font-medium text-[var(--foreground)]/85 transition hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]"
            >
              {item.label}
            </Link>
          ))}
        </nav>

        <div className="flex items-center gap-2 text-sm">
          <Link
            href="/login"
            className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]"
          >
            Login / Register
          </Link>
        </div>
      </div>
    </header>
  );
}