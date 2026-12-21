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
  { id: 1, name: "Smartphones" },
  { id: 2, name: "Tablets" },
  { id: 3, name: "Wearables" },
  { id: 4, name: "Audio" },
  { id: 5, name: "Accessories & Power" },
];

export const MOCK_PRODUCTS: ProductItem[] = [
  {
    id: 11,
    name: "Nova X 5G Smartphone (256GB)",
    description:
      "6.7-inch 120Hz AMOLED display, 50MP triple camera, 5000mAh battery with 45W fast charging. 1-year manufacturer warranty.",
    price: 2499.00,
    stock: 18,
    category_id: 1,
    is_active: true,
    image_url: null,
  },
  {
    id: 41,
    name: "AirBeat Pro ANC Wireless Earbuds",
    description:
      "Active noise cancellation, transparency mode, Bluetooth 5.3, and up to 30 hours total playtime with the charging case.",
    price: 449.00,
    stock: 40,
    category_id: 4,
    is_active: true,
    image_url: null,
  },
  {
    id: 31,
    name: "Pulse Smartwatch 2 (GPS)",
    description:
      "1.4-inch always-on AMOLED, built-in GPS, heart-rate and SpO2 tracking, 5ATM water resistance, up to 10 days battery.",
    price: 799.00,
    stock: 25,
    category_id: 3,
    is_active: true,
    image_url: null,
  },
  {
    id: 21,
    name: "TabPro 11-inch Tablet (128GB, Wi-Fi)",
    description:
      "11-inch 2.5K display, octa-core processor, quad speakers, and stylus support for notes and sketching.",
    price: 1899.00,
    stock: 12,
    category_id: 2,
    is_active: true,
    image_url: null,
  },
  {
    id: 51,
    name: "65W GaN USB-C Fast Charger",
    description:
      "Compact dual-port (USB-C + USB-A) GaN charger with PD 3.0 and PPS support for phones, tablets, and laptops.",
    price: 129.00,
    stock: 60,
    category_id: 5,
    is_active: true,
    image_url: null,
  },
  {
    id: 52,
    name: "20,000mAh Power Bank (22.5W)",
    description:
      "High-capacity power bank with USB-C in/out and 22.5W fast charging. Charges most phones 4 times. Flight-safe.",
    price: 119.00,
    stock: 35,
    category_id: 5,
    is_active: true,
    image_url: null,
  },
  {
    id: 12,
    name: "Nova Lite 5G Smartphone (128GB)",
    description:
      "6.5-inch 90Hz display, 50MP dual camera, 5000mAh battery, and expandable storage up to 1TB.",
    price: 1099.00,
    stock: 6,
    category_id: 1,
    is_active: true,
    image_url: null,
  },
  {
    id: 42,
    name: "BassGo Portable Bluetooth Speaker",
    description:
      "IPX7 waterproof speaker with deep bass, 12-hour battery, and stereo pairing for two speakers.",
    price: 229.00,
    stock: 6,
    category_id: 4,
    is_active: true,
    image_url: null,
  },
  {
    id: 32,
    name: "FitBand 5 Fitness Tracker",
    description:
      "Slim fitness band with 1.1-inch AMOLED, sleep and stress tracking, 100+ workout modes, and 14-day battery.",
    price: 199.00,
    stock: 0,
    category_id: 3,
    is_active: true,
    image_url: null,
  },
  {
    id: 53,
    name: "Braided USB-C to USB-C Cable (1m, 60W)",
    description:
      "Nylon-braided cable supporting 60W fast charging and 480Mbps data transfer, tested for 20,000+ bends.",
    price: 39.00,
    stock: 120,
    category_id: 5,
    is_active: true,
    image_url: null,
  },
  {
    id: 54,
    name: "Magnetic Clear Phone Case",
    description:
      "Shock-absorbing clear case with built-in magnet ring for wireless charging and magnetic mounts. Anti-yellowing.",
    price: 59.00,
    stock: 45,
    category_id: 5,
    is_active: true,
    image_url: null,
  },
  {
    id: 55,
    name: "Tempered Glass Screen Protector (2-pack)",
    description:
      "9H hardness, 0.33mm tempered glass with oleophobic coating and easy-install alignment frame.",
    price: 35.00,
    stock: 90,
    category_id: 5,
    is_active: true,
    image_url: null,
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