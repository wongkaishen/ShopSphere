"use client";

import { useEffect, useState } from "react";
import Image from "next/image";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { api, setAccessToken, useAccessToken } from "@/lib/api";
import { UserProfile } from "@/lib/shop";

const navLinks = [
  { href: "/", label: "Home" },
  { href: "/products", label: "Products" },
  { href: "/cart", label: "Cart" },
  { href: "/orders", label: "Order History" },
  { href: "/profile", label: "Profile" },
];

const linkClass =
  "rounded-md px-2.5 py-1.5 text-sm font-medium text-[var(--foreground)]/85 transition hover:bg-[var(--surface-muted)] hover:text-[var(--foreground)]";
const accountClass =
  "rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 font-medium text-[var(--foreground)] transition hover:bg-[var(--surface-muted)]";

export default function Header() {
  const router = useRouter();
  const token = useAccessToken();
  const [adminToken, setAdminToken] = useState<string | null>(null);

  useEffect(() => {
    if (!token) return;
    let active = true;
    api<UserProfile>("/users/me")
      .then((me) => active && setAdminToken(me.is_superuser ? token : null))
      .catch(() => {}); // the pages themselves report connection problems
    return () => {
      active = false;
    };
  }, [token]);

  const isAdmin = Boolean(token) && adminToken === token;

  return (
    <header className="border-b border-[var(--border)] bg-[var(--surface)]">
      <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-4 py-3.5 sm:px-6">
        <Link href="/" className="shrink-0">
          <Image
            src="/branding/shopsphere-logo.png"
            alt="ShopSphere"
            width={112}
            height={48}
            priority
            className="h-10 w-auto sm:h-12"
          />
        </Link>

        <nav aria-label="Main navigation" className="flex flex-wrap items-center gap-2 sm:gap-4">
          {navLinks.map((item) => (
            <Link key={item.href} href={item.href} className={linkClass}>
              {item.label}
            </Link>
          ))}
          {isAdmin && (
            <Link href="/admin/orders" className={linkClass}>
              Manage Orders
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2 text-sm">
          {token ? (
            <button
              type="button"
              onClick={() => {
                setAccessToken(null);
                router.push("/");
              }}
              className={accountClass}
            >
              Log Out
            </button>
          ) : (
            <Link href="/login" className={accountClass}>
              Login / Register
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
