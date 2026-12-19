export type MemberTier = "NONE" | "SILVER" | "GOLD";

export interface CategoryItem {
  id: number;
  name: string;
}

export interface ProductItem {
  id: number;
  name: string;
  description?: string | null;
  price: number;
  stock: number;
  category_id: number;
  is_active?: boolean;
  image_url?: string | null;
}

export interface CartItemView {
  product_id: number;
  product_name: string;
  image_url?: string | null;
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

export const API_BASE =
  process.env.NEXT_PUBLIC_API_URL || "http://localhost:8000";

const GUEST_CART_KEY = "shopsphere_guest_cart_v1";
const CHECKOUT_PRICING_KEY = "shopsphere_checkout_pricing_v1";

export const MOCK_CATEGORIES: CategoryItem[] = [
  { id: 1, name: "Home & Living" },
  { id: 2, name: "Workspace & Tech" },
  { id: 3, name: "Kitchen & Dining" },
];

export const MOCK_PRODUCTS: ProductItem[] = [
  {
    id: 11,
    name: "Ceramic Mug",
    description:
      "Hand-glazed stoneware mug suitable for daily coffee or tea. Microwave and dishwasher safe.",
    price: 45.0,
    stock: 48,
    category_id: 3,
    is_active: true,
    image_url: "/products/ceramicmug.png",
  },
  {
    id: 14,
    name: "Mechanical Keyboard",
    description:
      "Compact tactile mechanical keyboard with hot-swappable switches and clean keycaps for daily coding and typing.",
    price: 215.0,
    stock: 15,
    category_id: 2,
    is_active: true,
    image_url: "/products/mechanicalkeyboard.png",
  },
  {
    id: 19,
    name: "USB-C Hub",
    description:
      "7-in-1 aluminum USB-C hub with HDMI, USB-A ports, SD card reader, and pass-through charging.",
    price: 68.0,
    stock: 22,
    category_id: 2,
    is_active: true,
    image_url: "/products/usbchub.jpg",
  },
  {
    id: 27,
    name: "Desk Lamp",
    description:
      "Warm and neutral LED study lamp with adjustable brightness and weighted base.",
    price: 90.0,
    stock: 9,
    category_id: 1,
    is_active: true,
    image_url: "/products/desk-lamp.png",
  },
  {
    id: 31,
    name: "Linen Cushion Cover",
    description:
      "Soft woven 45x45cm cushion cover with hidden zipper for sofa or reading nook.",
    price: 38.0,
    stock: 30,
    category_id: 1,
    is_active: true,
    image_url: "/products/cushioncover.png",
  },
  {
    id: 35,
    name: "Glass Pour-Over Carafe",
    description:
      "Heat-resistant borosilicate coffee server with measurement markings.",
    price: 64.0,
    stock: 0,
    category_id: 3,
    is_active: true,
    image_url: "/products/carafe.png",
  },
];

export function formatRM(value: number): string {
  return `RM ${Number(value || 0).toFixed(2)}`;
}

export function getAccessToken(): string | null {
  if (typeof window === "undefined") return null;
  return window.localStorage.getItem("access_token");
}

interface GuestStoredEntry {
  product_id: number;
  quantity: number;
}

export function readGuestCartEntries(): GuestStoredEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(GUEST_CART_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw);
    return Array.isArray(parsed) ? parsed : [];
  } catch {
    return [];
  }
}

export function writeGuestCartEntries(entries: GuestStoredEntry[]): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(GUEST_CART_KEY, JSON.stringify(entries));
}

export function buildCartFromGuestEntries(
  entries: GuestStoredEntry[],
  catalog: ProductItem[] = MOCK_PRODUCTS
): CartResponse {
  const items: CartItemView[] = [];
  for (const entry of entries) {
    const prod = catalog.find((p) => p.id === entry.product_id);
    if (!prod) continue;
    const clampedQty = Math.max(
      1,
      Math.min(entry.quantity, Math.max(1, prod.stock))
    );
    const subtotal = Number((prod.price * clampedQty).toFixed(2));
    items.push({
      product_id: prod.id,
      product_name: prod.name,
      image_url: prod.image_url ?? null,
      unit_price: prod.price,
      quantity: clampedQty,
      subtotal,
      stock: prod.stock,
      is_available: prod.stock >= clampedQty && prod.stock > 0,
    });
  }
  const total_items = items.reduce((acc, i) => acc + i.quantity, 0);
  const total_amount = Number(
    items.reduce((acc, i) => acc + i.subtotal, 0).toFixed(2)
  );
  return { items, total_items, total_amount };
}

interface DemoVoucherRule {
  code: string;
  type: "FIXED" | "PERCENT";
  value: number;
  minSpend: number;
  maxDiscount?: number;
}

const DEMO_VOUCHERS: Record<string, DemoVoucherRule> = {
  RAYA10: {
    code: "RAYA10",
    type: "FIXED",
    value: 10.0,
    minSpend: 100.0,
  },
  SAVE15: {
    code: "SAVE15",
    type: "FIXED",
    value: 15.0,
    minSpend: 120.0,
  },
  VIP10: {
    code: "VIP10",
    type: "PERCENT",
    value: 0.1,
    minSpend: 50.0,
    maxDiscount: 30.0,
  },
};

/**
 * Strategy pricing breakdown (BR3–BR5) without needing a backend endpoint yet:
 * - Member tier: SILVER = 5%, GOLD = 10%, NONE = 0%
 * - Single voucher code (RAYA10, SAVE15, VIP10)
 * - Total discount capped at subtotal
 * - Free shipping if after-discount >= RM 150, otherwise RM 8.00 flat fee
 */
export function calculatePriceBreakdown(
  subtotal: number,
  tier: MemberTier = "NONE",
  rawVoucherCode = ""
): PriceBreakdownView {
  const cleanSub = Math.max(0, Number(subtotal || 0));
  const discounts: Array<{ label: string; amount: number }> = [];

  if (cleanSub > 0) {
    if (tier === "SILVER") {
      discounts.push({
        label: "Member discount (SILVER 5%)",
        amount: Number((cleanSub * 0.05).toFixed(2)),
      });
    } else if (tier === "GOLD") {
      discounts.push({
        label: "Member discount (GOLD 10%)",
        amount: Number((cleanSub * 0.1).toFixed(2)),
      });
    }
  }

  const trimmedCode = rawVoucherCode.trim().toUpperCase();
  let appliedVoucher: string | null = null;
  let voucher_message: string | null = null;

  if (trimmedCode) {
    const rule = DEMO_VOUCHERS[trimmedCode];
    if (!rule) {
      voucher_message = `Voucher "${trimmedCode}" is invalid. Try RAYA10, SAVE15, or VIP10.`;
    } else if (cleanSub < rule.minSpend) {
      voucher_message = `Voucher ${rule.code} requires a minimum subtotal of ${formatRM(rule.minSpend)}.`;
    } else {
      appliedVoucher = rule.code;
      const voucherAmount =
        rule.type === "FIXED"
          ? rule.value
          : Math.min(
              Number((cleanSub * rule.value).toFixed(2)),
              rule.maxDiscount ?? Number.POSITIVE_INFINITY
            );
      discounts.push({
        label: `Voucher ${rule.code}`,
        amount: Number(voucherAmount.toFixed(2)),
      });
      voucher_message = `Applied voucher ${rule.code}.`;
    }
  }

  const rawDiscount = discounts.reduce((sum, d) => sum + d.amount, 0);
  const discount_total = Number(Math.min(rawDiscount, cleanSub).toFixed(2));
  const afterDiscount = Math.max(0, cleanSub - discount_total);
  const shipping_fee =
    afterDiscount === 0 ? 0 : afterDiscount >= 150 ? 0 : 8.0;
  const total = Number((afterDiscount + shipping_fee).toFixed(2));

  return {
    subtotal: Number(cleanSub.toFixed(2)),
    discounts,
    discount_total,
    shipping_fee,
    total,
    applied_voucher: appliedVoucher,
    voucher_message,
    member_tier: tier,
  };
}

export function saveCheckoutPricing(breakdown: PriceBreakdownView): void {
  if (typeof window === "undefined") return;
  window.localStorage.setItem(CHECKOUT_PRICING_KEY, JSON.stringify(breakdown));
}

export function readCheckoutPricing(): PriceBreakdownView | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(CHECKOUT_PRICING_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as PriceBreakdownView;
  } catch {
    return null;
  }
}