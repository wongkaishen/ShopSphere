import { api, ApiError } from "@/lib/api";

export type MemberTier = "NONE" | "SILVER" | "GOLD";
export type OrderStatus = "pending" | "paid" | "shipped" | "delivered" | "cancelled";

export interface CategoryItem {
  id: number;
  name: string;
}

export interface ProductItem {
  id: number;
  name: string;
  description: string | null;
  price: number;
  stock: number;
  category_id: number | null;
  is_active: boolean;
  image_url: string | null;
}

export interface CartItemView {
  product_id: number;
  product_name: string;
  image_url: string | null;
  unit_price: number;
  quantity: number;
  subtotal: number;
  stock: number;
  is_available: boolean;
}

export interface CartResponse {
  items: CartItemView[];
  total_items: number;
  total_amount: number;
}

export interface PriceBreakdownView {
  subtotal: number;
  discounts: Array<{ label: string; amount: number }>;
  discount_total: number;
  shipping_fee: number;
  total: number;
  applied_voucher: string | null;
  voucher_message: string | null;
  member_tier: MemberTier;
}

export interface OrderView {
  id: number;
  user_id: number | null;
  status: OrderStatus;
  subtotal: number;
  discount_total: number;
  shipping_fee: number;
  total_amount: number;
  voucher_code: string | null;
  payment_method: string | null;
  payment_reference: string | null;
  shipping_address: string;
  created_at: string;
  updated_at: string;
  items: Array<{
    product_id: number | null;
    product_name: string;
    unit_price: number;
    quantity: number;
  }>;
  history: Array<{
    id: number;
    from_status: OrderStatus | null;
    to_status: OrderStatus;
    changed_by_label: string;
    changed_at: string;
    note: string | null;
  }>;
}

export interface Page<T> {
  data: T[];
  count: number;
}

export interface UserProfile {
  id: number;
  email: string;
  full_name: string | null;
  is_active: boolean;
  is_superuser: boolean;
  created_at: string;
  member_tier: MemberTier;
  lifetime_spend: number;
  loyalty_points: number;
}

/** Same limit as MAX_CART_QUANTITY in the backend. */
export const MAX_CART_QUANTITY = 99;

export function maxQuantity(stock: number): number {
  return Math.max(0, Math.min(stock, MAX_CART_QUANTITY));
}

// ---------- Formatting ----------
export function formatRM(value: number): string {
  return `RM ${value.toFixed(2)}`;
}

export function formatDate(iso: string): string {
  return new Date(iso).toLocaleDateString("en-MY", { dateStyle: "medium" });
}

export function formatDateTime(iso: string): string {
  return new Date(iso).toLocaleString("en-MY", {
    dateStyle: "medium",
    timeStyle: "short",
  });
}

// ---------- Guest cart (kept in the browser until the customer signs in) ----------
const GUEST_CART_KEY = "shopsphere_guest_cart_v1";

interface GuestEntry {
  product_id: number;
  quantity: number;
}

export function readGuestCart(): GuestEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const parsed = JSON.parse(window.localStorage.getItem(GUEST_CART_KEY) ?? "[]");
    if (!Array.isArray(parsed)) return [];
    return parsed.filter(
      (e) => Number.isInteger(e?.product_id) && Number.isInteger(e?.quantity) && e.quantity > 0
    );
  } catch {
    return [];
  }
}

export function writeGuestCart(entries: GuestEntry[]): void {
  window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(entries));
}

/** Look up the guest's items in the live catalogue. Products no longer sold are dropped. */
export async function loadGuestCart(): Promise<CartResponse> {
  const entries = readGuestCart();
  const products = await Promise.all(
    entries.map((entry) =>
      api<ProductItem>(`/products/${entry.product_id}`).catch((error) => {
        if (error instanceof ApiError && error.status === 404) return null;
        throw error;
      })
    )
  );

  const items = entries.flatMap<CartItemView>((entry, i) => {
    const product = products[i];
    if (!product) return [];
    return {
      product_id: product.id,
      product_name: product.name,
      image_url: product.image_url,
      unit_price: product.price,
      quantity: entry.quantity,
      subtotal: Number((product.price * entry.quantity).toFixed(2)),
      stock: product.stock,
      is_available: product.stock >= entry.quantity,
    };
  });
  if (items.length < entries.length) {
    const sold = new Set(items.map((item) => item.product_id));
    writeGuestCart(readGuestCart().filter((entry) => sold.has(entry.product_id)));
  }
  return {
    items,
    total_items: items.reduce((sum, item) => sum + item.quantity, 0),
    total_amount: Number(items.reduce((sum, item) => sum + item.subtotal, 0).toFixed(2)),
  };
}

/**
 * Move the guest cart into the account after signing in. Items that can't be
 * added stay in the browser; the reasons are returned so they can be shown.
 */
export async function mergeGuestCart(): Promise<string[]> {
  const problems: string[] = [];
  for (const entry of readGuestCart()) {
    try {
      await api("/cart/items", { method: "POST", body: entry });
    } catch (error) {
      if (!(error instanceof ApiError && error.status === 404)) {
        problems.push(error instanceof Error ? error.message : "Could not add an item");
        continue;
      }
    }
    writeGuestCart(readGuestCart().filter((e) => e.product_id !== entry.product_id));
  }
  return problems;
}

// ---------- Price preview for guests ----------
interface VoucherRule {
  minSpend: number;
  discount: (subtotal: number) => number;
}

const VOUCHERS: Record<string, VoucherRule> = {
  RAYA10: { minSpend: 100, discount: () => 10 },
  SAVE15: { minSpend: 120, discount: () => 15 },
  VIP10: { minSpend: 50, discount: (subtotal) => Math.min(subtotal * 0.1, 30) },
};

/**
 * Guests have no server cart to price, so this mirrors BR3 and BR5 from
 * app/patterns/discount for the preview. Signed-in customers always get their
 * prices from GET /cart/pricing, and the server decides what an order costs.
 */
export function previewGuestPrice(subtotal: number, voucher: string): PriceBreakdownView {
  const code = voucher.trim().toUpperCase();
  const rule = Object.hasOwn(VOUCHERS, code) ? VOUCHERS[code] : undefined;
  const discounts: PriceBreakdownView["discounts"] = [];
  let message: string | null = null;

  if (code && !rule) {
    message = `Voucher "${code}" is invalid. Try ${Object.keys(VOUCHERS).join(", ")}.`;
  } else if (rule && subtotal < rule.minSpend) {
    message = `Voucher ${code} requires a minimum subtotal of ${formatRM(rule.minSpend)}.`;
  } else if (rule) {
    discounts.push({
      label: `Voucher ${code}`,
      amount: Number(rule.discount(subtotal).toFixed(2)),
    });
    message = `Applied voucher ${code}.`;
  }

  const discount_total = discounts.reduce((sum, d) => sum + d.amount, 0);
  const afterDiscount = Number((subtotal - discount_total).toFixed(2));
  const shipping_fee = afterDiscount === 0 || afterDiscount >= 150 ? 0 : 8;
  return {
    subtotal,
    discounts,
    discount_total,
    shipping_fee,
    total: Number((afterDiscount + shipping_fee).toFixed(2)),
    applied_voucher: discounts.length > 0 ? code : null,
    voucher_message: message,
    member_tier: "NONE",
  };
}
