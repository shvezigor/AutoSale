'use client';

import { useContext, useLayoutEffect, useRef, type RefObject } from 'react';
import { InboxStorage, onInboxLeave, readList, saveList, type ListBookmark } from './inbox-bookmarks';
import type { useConversationTriage } from './conversation-triage-context';

function visibleRow(list: HTMLElement): ListBookmark | null {
  if (list.scrollTop <= 0) return null;
  const top = list.getBoundingClientRect().top;
  const rows = list.children;
  let low = 0, high = rows.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    if (rows[mid]!.getBoundingClientRect().bottom <= top) low = mid + 1;
    else high = mid;
  }
  const row = rows[low] as HTMLElement | undefined;
  const id = row?.dataset.conversationId;
  if (!row || !id) return null;
  const neighbor = (rows[low + 1] ?? rows[low - 1]) as HTMLElement | undefined;
  return {
    id, index: low, top: list.scrollTop, offset: row.getBoundingClientRect().top - top,
    neighbor: neighbor?.dataset.conversationId ?? null,
    neighborOffset: neighbor ? neighbor.getBoundingClientRect().top - top : 0,
  };
}

export function useListBookmark(ref: RefObject<HTMLElement | null>, filtering: boolean, triage: ReturnType<typeof useConversationTriage>) {
  const scope = useContext(InboxStorage);
  const { status, items, loading, hasMore, loadingMore, moreFailed, rebuilding, loadMore } = triage;
  const pending = useRef<ListBookmark | null>(null);
  const ready = !loading && items.length > 0 && !filtering;
  useLayoutEffect(() => {
    const list = ref.current;
    if (!scope || !ready || !list) return;
    pending.current = readList(scope, status);
    let latest: ListBookmark | null | undefined;
    const scroll = () => {
      if (!list.clientHeight) return;
      if (pending.current && !list.scrollTop) return;
      pending.current = null;
      latest = visibleRow(list);
    };
    list.addEventListener('scroll', scroll, { passive: true });
    const unsubscribe = onInboxLeave(leavingDocument => {
      if (pending.current) return;
      if (leavingDocument && list.clientHeight) latest = visibleRow(list);
      if (latest !== undefined) saveList(scope, status, latest);
    });
    return () => {
      list.removeEventListener('scroll', scroll);
      unsubscribe();
      pending.current = null;
    };
  }, [ref, scope, status, ready]);

  useLayoutEffect(() => {
    const list = ref.current;
    const saved = pending.current;
    if (!saved || !list || !ready) return;
    function restore() {
      if (!list?.clientHeight || !saved || pending.current !== saved) return;
      const index = items.findIndex(item => item.id === saved.id);
      const moved = index < 0 || (index === 0 && saved.index > 0);
      const target = moved ? items.findIndex(item => item.id === saved.neighbor) : index;
      const row = list.children[target];
      const offset = moved ? saved.neighborOffset : saved.offset;
      const top = row ? list.scrollTop + row.getBoundingClientRect().top - list.getBoundingClientRect().top - offset : saved.top;
      // Rebuild only the window needed to reach this row and fill the viewport.
      // A missing row must not drain the whole inbox.
      if (hasMore && (row ? top + list.clientHeight > list.scrollHeight + 1 : items.length <= saved.index + 1)) {
        if (!loadingMore && !moreFailed && !rebuilding) void loadMore();
        return;
      }
      pending.current = null;
      list.scrollTop = top;
    }
    if (list.clientHeight) { restore(); return; }
    // A reload inside a mobile thread initially hides the whole sidebar.
    if (typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(restore);
    observer.observe(list);
    return () => observer.disconnect();
  }, [ref, status, ready, items, hasMore, loadingMore, moreFailed, rebuilding, loadMore]);
}
