'use client';

import { createContext, type ReactNode } from 'react';
import type { ReadingPosition } from './thread-reading-memory';
import type { ConversationWorkflowStatus as Status } from '../../../../packages/contracts/src/conversations';

export const InboxStorage = createContext<string | null>(null);
export function InboxScope({ value, children }: { value: string | null; children: ReactNode }) {
  return <InboxStorage.Provider value={value ? 'sales-aito:inbox:v1:' + value : null}>{children}</InboxStorage.Provider>;
}

function read(key: string): unknown {
  try { return JSON.parse(sessionStorage.getItem(key) ?? 'null'); }
  catch { return null; }
}
function write(key: string, value: unknown) {
  try {
    if (value === null) sessionStorage.removeItem(key);
    else sessionStorage.setItem(key, JSON.stringify(value));
  } catch { /* Storage can be blocked or full. In-memory navigation still works. */ }
}

const validId = (id: unknown): id is string => typeof id === 'string' && /^[\w-]{1,128}$/.test(id);
const pixels = (value: unknown): value is number => typeof value === 'number' && Math.abs(value) < 1e8;

function bookmarks(scope: string) {
  const entries = read(scope + ':threads');
  const result = new Map<string, ReadingPosition>();
  if (Array.isArray(entries)) for (const item of entries.slice(-100)) {
    if (!Array.isArray(item)) continue;
    const [id, messageId, offset, timestamp] = item;
    if (validId(id) && validId(messageId) && pixels(offset) && typeof timestamp === 'string'
        && timestamp.length <= 40 && Number.isFinite(Date.parse(timestamp))) {
      result.set(id, { messageId, offset, timestamp });
    }
  }
  return result;
}

export function readThread(scope: string | null, id: string) {
  return scope ? bookmarks(scope).get(id) : undefined;
}

export function saveThread(scope: string | null, id: string, point: ReadingPosition | null) {
  if (!scope) return;
  const all = bookmarks(scope);
  all.delete(id);
  if (point) all.set(id, point);
  // Never serialize the memory cache. It can contain full conversation history.
  write(scope + ':threads', all.size ? Array.from(all, ([key, p]) =>
    [key, p.messageId, p.offset, p.timestamp]).slice(-100) : null);
}

export type ListBookmark = {
  id: string; index: number; offset: number; top: number;
  neighbor: string | null; neighborOffset: number;
};

export function readList(scope: string, status: Status): ListBookmark | null {
  const value = read(scope + ':' + status) as Partial<ListBookmark> | null;
  if (!value || !validId(value.id) || !pixels(value.offset) || !pixels(value.top) || value.top < 0 ||
      !pixels(value.index) || !Number.isInteger(value.index) || value.index < 0 ||
      !(value.neighbor === null || validId(value.neighbor)) || !pixels(value.neighborOffset)) return null;
  return value as ListBookmark;
}
export function saveList(scope: string, status: Status, point: ListBookmark | null) {
  write(scope + ':' + status, point);
}

export function lastStatus(scope: string) {
  const status = read(scope + ':status');
  return status === 'INACTIVE' || status === 'CLOSED' ? status : 'ACTIVE';
}
export function rememberStatus(scope: string, status: Status) {
  write(scope + ':status', status);
}

// A document reload may skip React cleanup, especially in a mobile browser.
export function onInboxLeave(save: (leavingDocument: boolean) => void) {
  const flush = () => save(true);
  const visibility = () => { if (document.visibilityState === 'hidden') flush(); };
  window.addEventListener('pagehide', flush);
  document.addEventListener('visibilitychange', visibility);
  return () => {
    window.removeEventListener('pagehide', flush);
    document.removeEventListener('visibilitychange', visibility);
    save(false);
  };
}
