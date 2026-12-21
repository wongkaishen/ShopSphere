import { useEffect, useState } from "react";
import { api, errorMessage } from "@/lib/api";
import { OrderView, Page } from "@/lib/shop";

const PAGE_SIZE = 20;

/** Orders from a paged endpoint, 20 at a time. Changing `path` starts again from the top. */
export function useOrders(path: string, enabled: boolean) {
  const [state, setState] = useState<{ path: string; orders: OrderView[]; count: number }>();
  const [error, setError] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const current = state?.path === path ? state : undefined;

  function fetchPage(skip: number) {
    const separator = path.includes("?") ? "&" : "?";
    return api<Page<OrderView>>(`${path}${separator}skip=${skip}&limit=${PAGE_SIZE}`);
  }

  useEffect(() => {
    if (!enabled) return;
    let active = true;
    const separator = path.includes("?") ? "&" : "?";
    api<Page<OrderView>>(`${path}${separator}limit=${PAGE_SIZE}`)
      .then((page) => {
        if (!active) return;
        setState({ path, orders: page.data, count: page.count });
        setError(null);
      })
      .catch((err) => active && setError(errorMessage(err)));
    return () => {
      active = false;
    };
  }, [path, enabled]);

  async function loadMore() {
    if (!current) return;
    setLoadingMore(true);
    try {
      const page = await fetchPage(current.orders.length);
      setState((prev) => {
        if (prev?.path !== path) return prev;
        // New orders may have shifted the pages, so skip any we already have
        const known = new Set(prev.orders.map((o) => o.id));
        const added = page.data.filter((o) => !known.has(o.id));
        return { path, orders: [...prev.orders, ...added], count: page.count };
      });
      setError(null);
    } catch (err) {
      setError(errorMessage(err));
    } finally {
      setLoadingMore(false);
    }
  }

  function replaceOrder(order: OrderView) {
    setState(
      (prev) =>
        prev && { ...prev, orders: prev.orders.map((o) => (o.id === order.id ? order : o)) }
    );
  }

  return {
    orders: current?.orders,
    count: current?.count ?? 0,
    error,
    loadMore,
    loadingMore,
    replaceOrder,
  };
}
