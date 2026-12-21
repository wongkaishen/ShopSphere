"use client";

import { FormEvent, useEffect, useState } from "react";

type MemberTierValue = "NONE" | "SILVER" | "GOLD";

interface UserProfileData {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  is_superuser: boolean;
  created_at: string;
  member_tier: MemberTierValue;
  lifetime_spend: number;
  loyalty_points: number;
}

const MOCK_PROFILE: UserProfileData = {
  id: 101,
  email: "aina.customer@example.com",
  full_name: "Aina Customer",
  is_active: true,
  is_superuser: false,
  created_at: "2026-08-15T08:00:00Z",
  member_tier: "SILVER",
  lifetime_spend: 820.0,
  loyalty_points: 640,
};

function getTierBadgeClass(tier: MemberTierValue): string {
  switch (tier) {
    case "SILVER":
      return "badge tier-silver";
    case "GOLD":
      return "badge tier-gold";
    case "NONE":
      return "badge tier-none";
  }
}

function getTierDiscountLabel(tier: MemberTierValue): string {
  switch (tier) {
    case "SILVER":
      return "5% member discount";
    case "GOLD":
      return "10% member discount";
    case "NONE":
      return "0% member discount (reach RM 500 lifetime spend for Silver)";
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

export default function ProfilePage() {
  const [profile, setProfile] = useState<UserProfileData>(MOCK_PROFILE);
  const [usingMockData, setUsingMockData] = useState<boolean>(true);
  const [fullName, setFullName] = useState<string>(
    MOCK_PROFILE.full_name ?? "",
  );
  const [email, setEmail] = useState<string>(MOCK_PROFILE.email);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  useEffect(() => {
    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("access_token")
        : null;
    if (!token) return;

    let active = true;
    fetch(`${apiBase}/api/v1/users/me`, {
      headers: { Authorization: `Bearer ${token}` },
    })
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error("API unavailable")),
      )
      .then((data) => {
        if (!active || !data?.email) return;
        const merged: UserProfileData = {
          id: data.id ?? MOCK_PROFILE.id,
          email: data.email,
          full_name: data.full_name ?? null,
          is_active: Boolean(data.is_active ?? true),
          is_superuser: Boolean(data.is_superuser ?? false),
          created_at: data.created_at ?? MOCK_PROFILE.created_at,
          member_tier: data.member_tier ?? "NONE",
          lifetime_spend: Number(data.lifetime_spend ?? 0),
          loyalty_points: Number(data.loyalty_points ?? 0),
        };
        setProfile(merged);
        setFullName(merged.full_name ?? "");
        setEmail(merged.email);
        setUsingMockData(false);
      })
      .catch(() => {
        // Keep MOCK_PROFILE for prototype viewing
      });

    return () => {
      active = false;
    };
  }, []);

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (saving) return;
    setSaving(true);
    setStatusMessage(null);

    const apiBase = process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";
    const token =
      typeof window !== "undefined"
        ? window.localStorage.getItem("access_token")
        : null;

    if (!usingMockData && token) {
      try {
        const res = await fetch(`${apiBase}/api/v1/users/me`, {
          method: "PATCH",
          headers: {
            "Content-Type": "application/json",
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            full_name: fullName.trim() || null,
            email: email.trim(),
          }),
        });
        if (!res.ok) {
          const err = await res.json().catch(() => ({}));
          setStatusMessage(err?.detail || "Could not update profile.");
          setSaving(false);
          return;
        }
        const updated = await res.json();
        setProfile((prev) => ({
          ...prev,
          full_name: updated.full_name ?? fullName.trim(),
          email: updated.email ?? email.trim(),
        }));
        setStatusMessage("Profile updated.");
        setSaving(false);
        return;
      } catch {
        // Fall through to local prototype update
      }
    }

    setProfile((prev) => ({
      ...prev,
      full_name: fullName.trim() || null,
      email: email.trim(),
    }));
    setStatusMessage("Prototype: Profile details updated locally.");
    setSaving(false);
  }

  const nextTierThreshold =
    profile.member_tier === "NONE"
      ? 500
      : profile.member_tier === "SILVER"
        ? 2000
        : null;
  const remainingForNextTier =
    nextTierThreshold !== null
      ? Math.max(0, nextTierThreshold - profile.lifetime_spend)
      : 0;

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black">
            Member Profile
          </h1>
          <p className="mt-1 text-sm text-black">
            View your account details, membership tier, lifetime spend, and
            loyalty points.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className={getTierBadgeClass(profile.member_tier)}>
            {profile.member_tier} Tier
          </span>
          {usingMockData && (
            <span className="badge tier-none">Sample Prototype Data</span>
          )}
        </div>
      </div>

      {/* Membership & Loyalty Summary Cards */}
      <div className="grid gap-4 sm:grid-cols-3">
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs font-medium text-[var(--foreground)]/65">
            Member Tier Benefit
          </p>
          <p className="mt-1.5 text-base font-bold">
            {getTierDiscountLabel(profile.member_tier)}
          </p>
          <p className="mt-1 text-xs text-[var(--foreground)]/65">
            {nextTierThreshold !== null
              ? `${formatRM(remainingForNextTier)} more spend to reach ${
                  nextTierThreshold === 500 ? "SILVER" : "GOLD"
                }`
              : "Highest tier unlocked (Gold: RM 2,000+)"}
          </p>
        </div>

        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs font-medium text-[var(--foreground)]/65">
            Lifetime Spend
          </p>
          <p className="mt-1.5 text-base font-bold">
            {formatRM(profile.lifetime_spend)}
          </p>
          <p className="mt-1 text-xs text-[var(--foreground)]/65">
            Silver from RM 500 &bull; Gold from RM 2,000
          </p>
        </div>

        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="text-xs font-medium text-[var(--foreground)]/65">
            Loyalty Points
          </p>
          <p className="mt-1.5 text-base font-bold">
            {profile.loyalty_points} pts
          </p>
          <p className="mt-1 text-xs text-[var(--foreground)]/65">
            1 point per RM 1 spent, credited on delivered orders
          </p>
        </div>
      </div>

      {/* Account Information & Edit Form */}
      <div className="grid gap-6 lg:grid-cols-3">
        <div className="space-y-2 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 text-sm">
          <h2 className="font-semibold">Account Status</h2>
          <p className="text-xs text-[var(--foreground)]/70">
            User ID: <span className="font-mono">{profile.id}</span>
          </p>
          <p className="text-xs text-[var(--foreground)]/70">
            Role:{" "}
            <span className="font-medium">
              {profile.is_superuser ? "Administrator" : "Customer"}
            </span>
          </p>
          <p className="text-xs text-[var(--foreground)]/70">
            Account Active:{" "}
            <span className="font-medium">
              {profile.is_active ? "Yes" : "No"}
            </span>
          </p>
          <p className="text-xs text-[var(--foreground)]/70">
            Member Since:{" "}
            <span className="font-medium">
              {formatDate(profile.created_at)}
            </span>
          </p>
        </div>

        <form
          onSubmit={handleSaveProfile}
          className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-5 lg:col-span-2"
        >
          <h2 className="text-sm font-semibold">Edit Profile Details</h2>

          {statusMessage && (
            <div
              role="status"
              className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3.5 py-2 text-xs"
            >
              {statusMessage}
            </div>
          )}

          <div>
            <label htmlFor="fullName" className="block text-xs font-medium">
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Enter your full name"
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:ring-2"
            />
          </div>

          <div>
            <label htmlFor="email" className="block text-xs font-medium">
              Email Address
            </label>
            <input
              id="email"
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:ring-2"
            />
          </div>

          <button
            type="submit"
            disabled={saving}
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-xs font-semibold text-[var(--accent-foreground)] transition hover:opacity-90 disabled:opacity-50"
          >
            {saving ? "Saving..." : "Save Changes"}
          </button>
        </form>
      </div>
    </section>
  );
}
