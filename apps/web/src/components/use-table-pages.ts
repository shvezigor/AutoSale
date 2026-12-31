'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type RefObject } from 'react';

type TableQuery<T> = {
  memory?: RefObject<TableBookmark<T> | null> | null;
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

export type TableBookmark<T> = {
  url: string;
  items: T[];
  lastPage: number;
  index: number;
  top: number;
  left: number;
  mobile: boolean;
};

export function useTablePages<T>({ initial, page, pageSize, total, endpoint, url, sort, direction, keyOf, memory }: TableQuery<T>) {
  const records = useRef<HTMLDivElement>(null);
  const cards = useRef<HTMLDivElement>(null);
  const pending = useRef<AbortController | null>(null);
  const retryFrom = useRef<{ start: WindowState<T>; through: number } | null>(null);
  const local = useRef<TableBookmark<T> | null>(null);
  const bookmark = memory ?? local;
  const [result, setResult] = useState<WindowState<T>>({ items: initial, lastPage: page, total, state: 'ready' });
  const [anchor, setAnchor] = useState<TableBookmark<T> | null>(null);

  const remember = useCallback((target: Element) => {
    const mobile = !!cards.current?.contains(target);
    const parent = mobile ? cards.current : records.current?.querySelector('tbody');
    if (!parent) return;
    const index = Array.from(parent.children).findIndex(row => row.contains(target));
    const row = parent.children.item(index);
    if (!row || !result.items[index]) return;
    bookmark.current = {
      url, items: result.items, lastPage: result.lastPage, index, mobile,
      top: row.getBoundingClientRect().top, left: records.current?.scrollLeft ?? 0,
    };
  }, [bookmark, url, result.items, result.lastPage]);

  const readPage = useCallback(async (next: number, signal: AbortSignal) => {
    const params = new URLSearchParams(url.split('?')[1]);
    params.set('page', String(next));
    params.set('pageSize', String(pageSize));
    // Browser URLs can omit natural sort directions. The API defaults differ.
    params.set('sort', sort);
    params.set('direction', direction);
    const response = await fetch(endpoint + '?' + params, { signal, cache: 'no-store' });
    if (!response.ok) throw new Error('Page unavailable');
    const data: { page: number; pageSize: number; total: number; items: T[] } = await response.json();
    if (data.page !== next || data.pageSize !== pageSize || !Number.isSafeInteger(data.total) ||
        data.total < 0 || !Array.isArray(data.items) || data.items.length > pageSize) throw new Error('Invalid page');
    return data;
  }, [endpoint, url, pageSize, sort, direction]);

  const extend = useCallback(async (start: WindowState<T>, through: number) => {
    if (pending.current) return;
    const controller = new AbortController();
    pending.current = controller;
    retryFrom.current = null;
    const seen = new Set(start.items.map(keyOf));
    const items = [...start.items];
    let lastPage = start.lastPage;
    let count = start.total;
    try {
      while (lastPage < through && lastPage * pageSize < count) {
        const data = await readPage(lastPage + 1, controller.signal);
        if (controller.signal.aborted) return;
        const additions = data.items.filter(item => {
          const key = keyOf(item);
          if (!key) throw new Error('Invalid row');
          if (seen.has(key)) return false;
          seen.add(key);
          return true;
        });
        if (!additions.length && lastPage * pageSize < data.total) throw new Error('Page did not advance');
        items.push(...additions);
        lastPage++;
        count = data.total;
      }
      setResult({ items, lastPage, total: count, state: 'ready' });
    } catch {
      if (!controller.signal.aborted) {
        retryFrom.current = { start: { items, lastPage, total: count, state: 'ready' }, through };
        setResult(current => ({ ...current, state: 'failed' }));
      }
    } finally {
      if (pending.current === controller) pending.current = null;
    }
  }, [keyOf, pageSize, readPage]);

  useLayoutEffect(() => {
    if (records.current) records.current.scrollTop = 0;
  }, [url]);

  useLayoutEffect(() => {
    retryFrom.current = null;
    const saved = bookmark.current;
    const start: WindowState<T> = { items: initial, lastPage: page, total, state: 'ready' };
    if (saved && saved.url === url && initial.length) {
      setAnchor(saved);
      if (saved.lastPage > page && total > page * pageSize) {
        // Keep the loaded window mounted while refreshing it in the original sort order.
        setResult({ items: saved.items, lastPage: saved.lastPage, total, state: 'pending' });
        void extend(start, saved.lastPage);
      } else setResult(start);
    } else {
      bookmark.current = null;
      setAnchor(null);
      setResult(start);
    }
    return () => {
      pending.current?.abort();
      pending.current = null;
    };
  }, [bookmark, initial, url, page, pageSize, total, extend]);

  useLayoutEffect(() => {
    if (!anchor || anchor.url !== url) return;
    if (bookmark.current === anchor) bookmark.current = null;
    const mobile = !!cards.current?.getClientRects().length;
    const region = records.current;
    const parent = mobile ? cards.current : region?.querySelector('tbody');
    const row = parent?.children.item(Math.min(anchor.index, parent.children.length - 1));
    if (!row || !region) return;
    const align = () => {
      const top = mobile === anchor.mobile ? anchor.top : 120;
      const delta = row.getBoundingClientRect().top - top;
      if (mobile) {
        if (delta) window.scrollBy({ top: delta, behavior: 'instant' });
      } else {
        region.scrollLeft = anchor.left;
        region.scrollTop += delta;
      }
    };
    align();
    // The router can apply its own document scroll after child layout effects.
    const frame = requestAnimationFrame(() => {
      align();
      setAnchor(null);
    });
    return () => cancelAnimationFrame(frame);
  }, [anchor, bookmark, url]);

  const hasMore = result.lastPage * pageSize < result.total && result.items.length > 0;
  const load = useCallback(() => {
    const retry = retryFrom.current;
    if (pending.current || (!retry && !hasMore)) return;
    setResult(current => ({ ...current, state: 'pending' }));
    return retry ? extend(retry.start, retry.through) : extend(result, result.lastPage + 1);
  }, [extend, hasMore, result]);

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

  return { records, cards, remember, rows: result.items, pagination: {
    total: result.total, lastPage: result.lastPage, pending: result.state === 'pending',
    retry: result.state === 'failed' ? load : undefined,
  } };
}
