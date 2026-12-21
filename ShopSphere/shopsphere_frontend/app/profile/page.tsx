"use client";

import { FormEvent, useEffect, useState } from "react";
import { LoginRequired, Notice, StatePanel } from "@/components/ui";
import { api, errorMessage, useAccessToken } from "@/lib/api";
import { formatDate, formatRM, MemberTier, UserProfile } from "@/lib/shop";

function getTierDiscountLabel(tier: MemberTier): string {
  switch (tier) {
    case "SILVER":
      return "5% member discount";
    case "GOLD":
      return "10% member discount";
    case "NONE":
      return "0% member discount (reach RM 500 lifetime spend for Silver)";
  }
}

function ProfileContent({ initial }: { initial: UserProfile }) {
  const [profile, setProfile] = useState<UserProfile>(initial);
  const [fullName, setFullName] = useState<string>(initial.full_name ?? "");
  const [email, setEmail] = useState<string>(initial.email);
  const [message, setMessage] = useState<{ kind: "success" | "error"; text: string } | null>(null);
  const [saving, setSaving] = useState<boolean>(false);

  async function handleSaveProfile(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    try {
      const updated = await api<UserProfile>("/users/me", {
        method: "PATCH",
        body: { full_name: fullName.trim() || null, email: email.trim() },
      });
      setProfile(updated);
      setFullName(updated.full_name ?? "");
      setEmail(updated.email);
      setMessage({ kind: "success", text: "Profile updated." });
    } catch (err) {
      setMessage({ kind: "error", text: errorMessage(err) });
    } finally {
      setSaving(false);
    }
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
          <span className={`badge tier-${profile.member_tier.toLowerCase()}`}>
            {profile.member_tier} Tier
          </span>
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

          {message && <Notice kind={message.kind}>{message.text}</Notice>}

          <div>
            <label htmlFor="fullName" className="block text-xs font-medium">
              Full Name
            </label>
            <input
              id="fullName"
              type="text"
              maxLength={255}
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

function ProfileLoader() {
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    api<UserProfile>("/users/me")
      .then((data) => active && setProfile(data))
      .catch((err) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, []);

  if (!profile) return <StatePanel>{error ?? "Loading your profile..."}</StatePanel>;
  return <ProfileContent initial={profile} />;
}

export default function ProfilePage() {
  const token = useAccessToken();
  if (token === undefined) return <StatePanel>Loading your profile...</StatePanel>;
  if (token === null) return <LoginRequired next="/profile" action="see your profile" />;
  return <ProfileLoader key={token} />;
}
