"use client";

import { FormEvent, Suspense, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { inputClass, Notice, panelClass, primaryButtonClass, StatePanel } from "@/components/ui";
import { api, errorMessage, setAccessToken, useAccessToken } from "@/lib/api";
import { mergeGuestCart } from "@/lib/shop";

/** Only follow links inside this site, so ?next= can't send people elsewhere. */
function safeNext(next: string | null): string {
  if (!next) return "/";
  const url = new URL(next, "http://internal");
  return next.startsWith("/") && url.origin === "http://internal"
    ? url.pathname + url.search
    : "/";
}

function LoginContent() {
  const router = useRouter();
  const next = safeNext(useSearchParams().get("next"));
  const token = useAccessToken();

  const [mode, setMode] = useState<"login" | "register">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [fullName, setFullName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [cartProblems, setCartProblems] = useState<string[]>([]);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setSubmitting(true);
    setError(null);
    try {
      if (mode === "register") {
        await api("/users/signup", {
          method: "POST",
          body: { email: email.trim(), password, full_name: fullName.trim() || null },
        });
        setMode("login"); // the account exists now, so a retry should only log in
      }
      const { access_token } = await api<{ access_token: string }>("/login/access-token", {
        method: "POST",
        body: new URLSearchParams({ username: email.trim(), password }),
      });
      setAccessToken(access_token);
      const problems = await mergeGuestCart();
      if (problems.length === 0) router.push(next);
      else setCartProblems(problems);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setSubmitting(false);
    }
  }

  if (token && !submitting) {
    return (
      <StatePanel>
        <p className="font-medium">You are logged in.</p>
        {cartProblems.length > 0 && (
          <Notice kind="error">
            Some items from your guest cart could not be added: {cartProblems.join("; ")}
          </Notice>
        )}
        <button type="button" onClick={() => router.push(next)} className={primaryButtonClass}>
          Continue
        </button>
      </StatePanel>
    );
  }

  const registering = mode === "register";
  return (
    <section className="mx-auto max-w-md space-y-4">
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Log in or register">
        {(["login", "register"] as const).map((m) => (
          <button
            key={m}
            type="button"
            aria-pressed={mode === m}
            onClick={() => {
              setMode(m);
              setError(null);
            }}
            className={`rounded-md border border-[var(--border)] px-4 py-2 text-sm font-semibold ${
              mode === m
                ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                : "bg-[var(--surface)]"
            }`}
          >
            {m === "login" ? "Log In" : "Register"}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} className={`${panelClass} space-y-4 p-6`}>
        <h1 className="text-xl font-bold">{registering ? "Create an account" : "Welcome back"}</h1>
        {error && <Notice kind="error">{error}</Notice>}
        {registering && (
          <label className="block text-xs font-medium">
            Full name (optional)
            <input
              type="text"
              autoComplete="name"
              maxLength={255}
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className={inputClass}
            />
          </label>
        )}
        <label className="block text-xs font-medium">
          Email address
          <input
            type="email"
            required
            autoComplete="email"
            value={email}
            onChange={(e) => setEmail(e.target.value)}
            className={inputClass}
          />
        </label>
        <label className="block text-xs font-medium">
          Password{registering && " (at least 8 characters)"}
          <input
            type="password"
            required
            minLength={registering ? 8 : undefined}
            maxLength={128}
            autoComplete={registering ? "new-password" : "current-password"}
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
        <button type="submit" disabled={submitting} className={`w-full ${primaryButtonClass}`}>
          {submitting ? "Please wait..." : registering ? "Create Account" : "Log In"}
        </button>
      </form>
    </section>
  );
}

export default function LoginPage() {
  return (
    <Suspense fallback={<StatePanel>Loading...</StatePanel>}>
      <LoginContent />
    </Suspense>
  );
}
