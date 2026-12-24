import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import * as _ORDER_SERVICES from '../services/OrderService';
import {
  hasMoreOrderPages,
  normalizeOrdersList,
  ORDER_PAGE_SIZE,
} from '../services/OrderService';
import {
  mapOrderToListItem,
  mapOrdersToRecentProducts,
  OrderListItem,
} from '../utils/orderUtils';
import { shouldRunThrottled } from '../utils/fetchThrottle';

export function useOrders(options?: {
  pageSize?: number;
  enabled?: boolean;
  /** Debounced search string — hits GET order/?search= */
  search?: string;
  /** Recent orders only. Adds buy_again=true. Order history leaves this off. */
  buyAgain?: boolean;
}) {
  const pageSize = options?.pageSize ?? ORDER_PAGE_SIZE;
  const enabled = options?.enabled !== false;
  const search = String(options?.search || '').trim();
  const buyAgain = options?.buyAgain === true;

  const [orders, setOrders] = useState<any[]>([]);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadingLockRef = useRef(false);
  const hasMoreRef = useRef(true);
  const pageRef = useRef(1);
  const requestIdRef = useRef(0);
  const hasOrdersRef = useRef(false);
  hasOrdersRef.current = orders.length > 0;

  const fetchPage = useCallback(
    async (
      pageToLoad: number,
      mode: 'replace' | 'append' | 'refresh' | 'silent',
    ) => {
      if (!enabled) {
        setLoading(false);
        return;
      }

      // Only block pagination while another request is in flight.
      // Refresh / replace / silent must always be allowed.
      if (loadingLockRef.current && mode === 'append') {
        return;
      }

      const requestId = ++requestIdRef.current;
      loadingLockRef.current = true;

      try {
        if (mode === 'replace') {
          setLoading(true);
        } else if (mode === 'append') {
          setLoadingMore(true);
        } else if (mode === 'refresh') {
          setRefreshing(true);
        }
        // silent: keep existing rows visible — no spinner flash
        setError(null);

        const response = await _ORDER_SERVICES.getOrders({
          page: pageToLoad,
          page_size: pageSize,
          ...(search ? { search } : {}),
          ...(buyAgain ? { buy_again: true } : {}),
        });

        // Ignore stale responses (e.g. focus refresh finished after a newer tap)
        if (requestId !== requestIdRef.current) {
          return;
        }

        const list = normalizeOrdersList(response);
        let more = hasMoreOrderPages(response, list.length, pageSize);

        setOrders(prev => {
          if (mode !== 'append') {
            return list;
          }
          const seen = new Set(prev.map((o: any) => String(o?.id)));
          const unique = list.filter((o: any) => {
            const id = String(o?.id);
            if (!id || seen.has(id)) return false;
            seen.add(id);
            return true;
          });
          if (unique.length === 0) {
            more = false;
          }
          return [...prev, ...unique];
        });
        setPage(pageToLoad);
        pageRef.current = pageToLoad;
        setHasMore(more);
        hasMoreRef.current = more;
      } catch {
        if (requestId !== requestIdRef.current) {
          return;
        }
        setError('Unable to load orders');
        if (mode !== 'append' && mode !== 'silent' && mode !== 'refresh') {
          setOrders([]);
          setHasMore(false);
          hasMoreRef.current = false;
        }
      } finally {
        if (requestId === requestIdRef.current) {
          setLoading(false);
          setLoadingMore(false);
          setRefreshing(false);
          loadingLockRef.current = false;
        }
      }
    },
    [enabled, pageSize, search, buyAgain],
  );

  useEffect(() => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    setPage(1);
    setHasMore(true);
    // Keep painted rows when search/filter refetch — avoid skeleton flash
    fetchPage(1, hasOrdersRef.current ? 'silent' : 'replace');
  }, [fetchPage]);

  const loadMore = useCallback(() => {
    if (
      !enabled ||
      loadingLockRef.current ||
      !hasMoreRef.current ||
      loading ||
      refreshing
    ) {
      return;
    }
    fetchPage(pageRef.current + 1, 'append');
  }, [enabled, fetchPage, loading, refreshing]);

  const onRefresh = useCallback(() => {
    pageRef.current = 1;
    hasMoreRef.current = true;
    setHasMore(true);
    fetchPage(1, 'refresh');
  }, [fetchPage]);

  /** Soft revalidate after Order Details — keep list painted, no pull spinner. */
  const silentRefresh = useCallback(() => {
    if (!enabled) return;
    if (
      !shouldRunThrottled(
        `orders-silent:${search || 'all'}`,
        12_000,
      )
    ) {
      return;
    }
    pageRef.current = 1;
    hasMoreRef.current = true;
    setHasMore(true);
    fetchPage(1, hasOrdersRef.current ? 'silent' : 'replace');
  }, [enabled, fetchPage, search]);

  const orderListItems = useMemo(
    (): OrderListItem[] => orders.map(mapOrderToListItem),
    [orders],
  );

  const recentProducts = useMemo(
    () => mapOrdersToRecentProducts(orders, 8),
    [orders],
  );

  return {
    orders,
    orderListItems,
    recentProducts,
    loading,
    loadingMore,
    refreshing,
    error,
    hasMore,
    page,
    refresh: onRefresh,
    silentRefresh,
    loadMore,
  };
}
