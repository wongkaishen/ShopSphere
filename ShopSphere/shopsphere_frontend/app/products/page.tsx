"use client";

import { FormEvent, Suspense, useEffect, useState } from "react";
import Link from "next/link";
import { useSearchParams } from "next/navigation";
import {
  API_BASE,
  CategoryItem,
  formatRM,
  getAccessToken,
  MOCK_CATEGORIES,
  MOCK_PRODUCTS,
  ProductItem,
} from "@/lib/shop";

type SortOption = "newest" | "price_asc" | "price_desc" | "name";

const PAGE_SIZE = 8;

function ProductsContent() {
  const searchParams = useSearchParams();
  const initialCategory = searchParams.get("category_id") || "";

  const [categories, setCategories] = useState<CategoryItem[]>(MOCK_CATEGORIES);
  const [products, setProducts] = useState<ProductItem[]>(MOCK_PRODUCTS);
  const [totalCount, setTotalCount] = useState<number>(MOCK_PRODUCTS.length);
  const [usingMock, setUsingMock] = useState<boolean>(true);
  const [loading, setLoading] = useState<boolean>(false);

  const [searchInput, setSearchInput] = useState<string>("");
  const [searchTerm, setSearchTerm] = useState<string>("");
  const [categoryId, setCategoryId] = useState<string>(initialCategory);
  const [minPrice, setMinPrice] = useState<string>("");
  const [maxPrice, setMaxPrice] = useState<string>("");
  const [inStockOnly, setInStockOnly] = useState<boolean>(false);
  const [sortBy, setSortBy] = useState<SortOption>("newest");
  const [page, setPage] = useState<number>(0);

  useEffect(() => {
    setCategoryId(searchParams.get("category_id") || "");
    setPage(0);
  }, [searchParams]);

  useEffect(() => {
    let active = true;
    fetch(`${API_BASE}/api/v1/categories/`)
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => {
        if (active && Array.isArray(data) && data.length > 0) {
          setCategories(data);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  useEffect(() => {
    let active = true;
    setLoading(true);

    const params = new URLSearchParams();
    params.set("skip", String(page * PAGE_SIZE));
    params.set("limit", String(PAGE_SIZE));
    params.set("sort", sortBy);
    if (categoryId) params.set("category_id", categoryId);
    if (searchTerm.trim()) params.set("search", searchTerm.trim());
    if (minPrice !== "") params.set("min_price", minPrice);
    if (maxPrice !== "") params.set("max_price", maxPrice);
    if (inStockOnly) params.set("in_stock", "true");

    const token = getAccessToken();
    const headers: HeadersInit = token
      ? { Authorization: `Bearer ${token}` }
      : {};

    fetch(`${API_BASE}/api/v1/products/?${params.toString()}`, { headers })
      .then((res) =>
        res.ok ? res.json() : Promise.reject(new Error("API error"))
      )
      .then((payload) => {
        if (!active) return;
        if (Array.isArray(payload?.data)) {
          setProducts(payload.data);
          setTotalCount(Number(payload.count ?? payload.data.length));
          setUsingMock(false);
        }
      })
      .catch(() => {
        if (!active) return;
        let list = [...MOCK_PRODUCTS];
        if (categoryId) {
          list = list.filter((p) => String(p.category_id) === categoryId);
        }
        if (searchTerm.trim()) {
          const q = searchTerm.trim().toLowerCase();
          list = list.filter(
            (p) =>
              p.name.toLowerCase().includes(q) ||
              (p.description || "").toLowerCase().includes(q)
          );
        }
        if (minPrice !== "" && !Number.isNaN(Number(minPrice))) {
          list = list.filter((p) => p.price >= Number(minPrice));
        }
        if (maxPrice !== "" && !Number.isNaN(Number(maxPrice))) {
          list = list.filter((p) => p.price <= Number(maxPrice));
        }
        if (inStockOnly) {
          list = list.filter((p) => p.stock > 0);
        }
        if (sortBy === "price_asc") list.sort((a, b) => a.price - b.price);
        if (sortBy === "price_desc") list.sort((a, b) => b.price - a.price);
        if (sortBy === "name") list.sort((a, b) => a.name.localeCompare(b.name));

        setTotalCount(list.length);
        setProducts(list.slice(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE));
        setUsingMock(true);
      })
      .finally(() => {
        if (active) setLoading(false);
      });

    return () => {
      active = false;
    };
  }, [page, sortBy, categoryId, searchTerm, minPrice, maxPrice, inStockOnly]);

  function handleSearchSubmit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setPage(0);
    setSearchTerm(searchInput);
  }

  function handleResetFilters() {
    setSearchInput("");
    setSearchTerm("");
    setCategoryId("");
    setMinPrice("");
    setMaxPrice("");
    setInStockOnly(false);
    setSortBy("newest");
    setPage(0);
  }

  const categoryNameMap = new Map(categories.map((c) => [c.id, c.name]));
  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));

  return (
    <section className="space-y-6">
      <div className="flex flex-col justify-between gap-4 border-b border-[var(--border)] pb-4 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-bold tracking-tight text-black">
            Products
          </h1>
          <p className="mt-1 text-sm text-black">
            Search, filter by category or price, and check live stock
            availability.
          </p>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-xs text-[var(--foreground)]/70">
            {totalCount} {totalCount === 1 ? "product" : "products"}
          </span>
          {usingMock && (
            <span className="badge tier-none">Sample Prototype Data</span>
          )}
        </div>
      </div>

      <div className="space-y-4 rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4">
        <form
          onSubmit={handleSearchSubmit}
          className="flex flex-col gap-2 sm:flex-row"
        >
          <input
            type="search"
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
            placeholder="Search products by name..."
            aria-label="Search products"
            className="flex-1 rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-2 text-sm outline-none focus:ring-2"
          />
          <button
            type="submit"
            className="rounded-md bg-[var(--accent)] px-4 py-2 text-sm font-medium text-[var(--accent-foreground)] transition hover:opacity-90"
          >
            Search
          </button>
        </form>

        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
          <div>
            <label htmlFor="catFilter" className="block text-xs font-medium">
              Category
            </label>
            <select
              id="catFilter"
              value={categoryId}
              onChange={(e) => {
                setCategoryId(e.target.value);
                setPage(0);
              }}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-sm outline-none"
            >
              <option value="">All Categories</option>
              {categories.map((cat) => (
                <option key={cat.id} value={String(cat.id)}>
                  {cat.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label htmlFor="minPrice" className="block text-xs font-medium">
              Min Price (RM)
            </label>
            <input
              id="minPrice"
              type="number"
              min="0"
              step="0.01"
              value={minPrice}
              onChange={(e) => {
                setMinPrice(e.target.value);
                setPage(0);
              }}
              placeholder="0.00"
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-sm outline-none"
            />
          </div>

          <div>
            <label htmlFor="maxPrice" className="block text-xs font-medium">
              Max Price (RM)
            </label>
            <input
              id="maxPrice"
              type="number"
              min="0"
              step="0.01"
              value={maxPrice}
              onChange={(e) => {
                setMaxPrice(e.target.value);
                setPage(0);
              }}
              placeholder="Any"
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-sm outline-none"
            />
          </div>

          <div>
            <label htmlFor="sortBy" className="block text-xs font-medium">
              Sort By
            </label>
            <select
              id="sortBy"
              value={sortBy}
              onChange={(e) => {
                setSortBy(e.target.value as SortOption);
                setPage(0);
              }}
              className="mt-1 w-full rounded-md border border-[var(--border)] bg-[var(--background)] px-2.5 py-1.5 text-sm outline-none"
            >
              <option value="newest">Newest</option>
              <option value="price_asc">Price: Low to High</option>
              <option value="price_desc">Price: High to Low</option>
              <option value="name">Name (A–Z)</option>
            </select>
          </div>

          <div className="flex flex-col justify-end gap-2">
            <label className="inline-flex items-center gap-2 text-xs font-medium">
              <input
                type="checkbox"
                checked={inStockOnly}
                onChange={(e) => {
                  setInStockOnly(e.target.checked);
                  setPage(0);
                }}
                className="rounded border-[var(--border)]"
              />
              In stock only
            </label>
            <button
              type="button"
              onClick={handleResetFilters}
              className="rounded-md border border-[var(--border)] bg-[var(--background)] px-3 py-1.5 text-xs font-medium hover:bg-[var(--surface-muted)]"
            >
              Reset Filters
            </button>
          </div>
        </div>
      </div>

      {loading ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm text-[var(--foreground)]/70">
          Loading products...
        </div>
      ) : products.length === 0 ? (
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center">
          <p className="text-sm font-medium">No products match your filters.</p>
          <button
            type="button"
            onClick={handleResetFilters}
            className="mt-3 rounded-md bg-[var(--accent)] px-4 py-1.5 text-xs font-medium text-[var(--accent-foreground)]"
          >
            Clear All Filters
          </button>
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {products.map((prod) => (
            <article
              key={prod.id}
              className="flex flex-col justify-between rounded-lg border border-[var(--border)] bg-[var(--surface)] p-4"
            >
              <div className="space-y-2">
                <div className="flex items-center justify-center overflow-hidden rounded-md border border-[var(--border)] bg-[var(--background)] text-xs font-mono text-[var(--foreground)]/55">
                  {prod.image_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={prod.image_url}
                      alt={prod.name}
                      className="block h-auto w-full rounded-md object-contain"
                    />
                  ) : (
                    <span className="p-8">{prod.name}</span>
                  )}
                </div>

                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-medium text-[var(--foreground)]/60">
                    {categoryNameMap.get(prod.category_id) ||
                      `Category #${prod.category_id}`}
                  </span>
                  <span className="text-sm font-bold">
                    {formatRM(prod.price)}
                  </span>
                </div>

                <h2 className="text-base font-semibold">{prod.name}</h2>

                {prod.description && (
                  <p className="line-clamp-2 text-xs text-[var(--foreground)]/70">
                    {prod.description}
                  </p>
                )}
              </div>

              <div className="mt-4 flex items-center justify-between border-t border-[var(--border)] pt-3">
                <span
                  className={
                    prod.stock > 0
                      ? "badge status-delivered"
                      : "badge status-cancelled"
                  }
                >
                  {prod.stock > 0 ? `${prod.stock} left` : "Out of stock"}
                </span>

                <Link
                  href={`/products/${prod.id}`}
                  className="rounded-md bg-[var(--accent)] px-3 py-1.5 text-xs font-medium text-[var(--accent-foreground)] transition hover:opacity-90"
                >
                  View Product
                </Link>
              </div>
            </article>
          ))}
        </div>
      )}

      {totalCount > PAGE_SIZE && (
        <div className="flex items-center justify-between border-t border-[var(--border)] pt-4 text-xs">
          <span className="text-[var(--foreground)]/70">
            Page {page + 1} of {totalPages}
          </span>
          <div className="flex gap-2">
            <button
              type="button"
              disabled={page === 0}
              onClick={() => setPage((p) => Math.max(0, p - 1))}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Previous
            </button>
            <button
              type="button"
              disabled={page + 1 >= totalPages}
              onClick={() => setPage((p) => p + 1)}
              className="rounded-md border border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 font-medium disabled:opacity-40"
            >
              Next
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

export default function ProductsPage() {
  return (
    <Suspense
      fallback={
        <div className="rounded-lg border border-[var(--border)] bg-[var(--surface)] p-8 text-center text-sm">
          Loading catalogue...
        </div>
      }
    >
      <ProductsContent />
    </Suspense>
  );
}