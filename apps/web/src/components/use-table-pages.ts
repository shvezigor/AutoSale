'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

type TableQuery<T> = {
  initial: T[];
  page: number;
  pageSize: number;
  total: number;
  endpoint: '/orders/rows' | '/api/catalogue';
  url: string;
  sort: string;
  direction: string;
  keyOf: (row: T) => string;
};

type WindowState<T> = {
  items: T[];
  lastPage: number;
  total: number;
  state: 'ready' | 'pending' | 'failed';
};

export function useTablePages<T>({ initial, page, pageSize, total, endpoint, url, sort, direction, keyOf }: TableQuery<T>) {
  const records = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const [result, setResult] = useState<WindowState<T>>({ items: initial, lastPage: page, total, state: 'ready' });

  useLayoutEffect(() => {
    setResult({ items: initial, lastPage: page, total, state: 'ready' });
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [initial, url, page, pageSize, total, sort, direction]);

  const hasMore = result.lastPage * pageSize < result.total && result.items.length > 0;
  const load = useCallback(async () => {
    if (pending.current || !hasMore) return;
    const controller = new AbortController();
    pending.current = controller;
    const next = result.lastPage + 1;
    const params = new URLSearchParams(url.split('?')[1]);
    params.set('page', String(next));
    params.set('pageSize', String(pageSize));
    // Browser URLs can omit natural sort directions. The API defaults differ.
    params.set('sort', sort);
    params.set('direction', direction);
    setResult(current => ({ ...current, state: 'pending' }));
    try {
      const response = await fetch(endpoint + '?' + params, { signal: controller.signal, cache: 'no-store' });
      if (!response.ok) throw new Error('Page unavailable');
      const data: { page: number; pageSize: number; total: number; items: T[] } = await response.json();
      if (controller.signal.aborted) return;
      if (data.page !== next || data.pageSize !== pageSize || !Number.isSafeInteger(data.total) ||
          data.total < 0 || !Array.isArray(data.items) || data.items.length > pageSize) throw new Error('Invalid page');
      const seen = new Set(result.items.map(keyOf));
      const additions = data.items.filter(item => {
        const key = keyOf(item);
        if (!key) throw new Error('Invalid row');
        if (seen.has(key)) return false;
        seen.add(key);
        return true;
      });
      if (!additions.length && (next - 1) * pageSize < data.total) throw new Error('Page did not advance');
      setResult({ items: [...result.items, ...additions], lastPage: next, total: data.total, state: 'ready' });
    } catch {
      if (!controller.signal.aborted) setResult(current => ({ ...current, state: 'failed' }));
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [hasMore, result.lastPage, result.items, endpoint, url, pageSize, sort, direction, keyOf]);

  useEffect(() => {
    if (!hasMore || result.state !== 'ready' || typeof IntersectionObserver === 'undefined') return;
    let active = true;
    const observers: IntersectionObserver[] = [];
    const observe = (target: Element | null | undefined, root: Element | null) => {
      if (!target) return;
      const observer = new IntersectionObserver(entries => {
        if (active && document.visibilityState !== 'hidden' && entries.some(entry => entry.isIntersecting)) {
          void load();
        }
      }, { root, rootMargin: '0px 0px 960px 0px' });
      observer.observe(target);
      observers.push(observer);
    };
    const sync = () => {
      observers.splice(0).forEach(observer => observer.disconnect());
      if (document.visibilityState === 'hidden') return;
      observe(records.current?.querySelector('tbody > tr:last-child'), records.current);
      observe(cards.current?.lastElementChild, null);
    };
    sync();
    document.addEventListener('visibilitychange', sync);
    return () => {
      active = false;
      observers.forEach(observer => observer.disconnect());
      document.removeEventListener('visibilitychange', sync);
    };
  }, [hasMore, result.state, load]);

  return { records, cards, rows: result.items, pagination: {
    total: result.total, lastPage: result.lastPage, pending: result.state === 'pending',
    retry: result.state === 'failed' ? load : undefined,
  } };
}
