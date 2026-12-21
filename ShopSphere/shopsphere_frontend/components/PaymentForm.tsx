"use client";

import { FormEvent, useState } from "react";
import { inputClass, Notice, panelClass, primaryButtonClass } from "@/components/ui";
import { api, errorMessage } from "@/lib/api";
import { formatRM, OrderView } from "@/lib/shop";

const METHODS = [
  { value: "card", label: "Card" },
  { value: "fpx", label: "FPX" },
  { value: "ewallet", label: "E-Wallet" },
] as const;

const BANKS = ["Maybank2u", "CIMB Clicks", "Public Bank", "RHB Now", "Hong Leong Connect"];
const WALLETS = [
  { value: "tng", label: "Touch 'n Go" },
  { value: "grabpay", label: "GrabPay" },
  { value: "boost", label: "Boost" },
];

export default function PaymentForm({
  order,
  onPaid,
}: {
  order: OrderView;
  onPaid: (order: OrderView) => void;
}) {
  const [method, setMethod] = useState<(typeof METHODS)[number]["value"]>("card");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    // The inputs are named after the keys each gateway expects in `details`
    const details = Object.fromEntries(new FormData(e.currentTarget));
    setSubmitting(true);
    setError(null);
    try {
      onPaid(
        await api<OrderView>(`/orders/${order.id}/pay`, {
          method: "POST",
          body: { method, details },
        })
      );
    } catch (err) {
      setError(errorMessage(err));
      setSubmitting(false);
    }
  }

  return (
    <form onSubmit={handleSubmit} className={`${panelClass} space-y-4 p-5`}>
      <div>
        <h2 className="text-sm font-semibold">Pay for this order</h2>
        <p className="mt-1 text-xs">
          Sandbox only: no real money is charged, so don&apos;t enter a real card. Test card: 4111
          1111 1111 1111.
        </p>
      </div>
      {error && <Notice kind="error">{error}</Notice>}

      <div className="flex flex-wrap gap-2" role="group" aria-label="Payment method">
        {METHODS.map((m) => (
          <button
            key={m.value}
            type="button"
            aria-pressed={method === m.value}
            onClick={() => {
              setMethod(m.value);
              setError(null);
            }}
            className={`rounded-md border border-[var(--border)] px-3 py-1.5 text-xs font-semibold ${
              method === m.value
                ? "bg-[var(--accent)] text-[var(--accent-foreground)]"
                : "bg-[var(--background)]"
            }`}
          >
            {m.label}
          </button>
        ))}
      </div>

      <div className="max-w-sm space-y-3">
        {method === "card" && (
          <label className="block text-xs font-medium">
            Card number (16 digits)
            <input
              name="card_number"
              required
              inputMode="numeric"
              autoComplete="off"
              pattern="(\d ?){16}"
              title="16 digits"
              className={inputClass}
            />
          </label>
        )}
        {method === "fpx" && (
          <label className="block text-xs font-medium">
            Bank
            <select name="bank" required defaultValue="" className={inputClass}>
              <option value="" disabled>
                Choose your bank
              </option>
              {BANKS.map((bank) => (
                <option key={bank}>{bank}</option>
              ))}
            </select>
          </label>
        )}
        {method === "ewallet" && (
          <>
            <label className="block text-xs font-medium">
              Wallet
              <select name="wallet" className={inputClass}>
                {WALLETS.map((w) => (
                  <option key={w.value} value={w.value}>
                    {w.label}
                  </option>
                ))}
              </select>
            </label>
            <label className="block text-xs font-medium">
              Phone number
              <input name="phone" type="tel" required className={inputClass} />
            </label>
          </>
        )}
      </div>

      <button type="submit" disabled={submitting} className={primaryButtonClass}>
        {submitting ? "Processing..." : `Pay ${formatRM(order.total_amount)}`}
      </button>
    </form>
  );
}
