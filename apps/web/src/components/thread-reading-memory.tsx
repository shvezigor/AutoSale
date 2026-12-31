'use client';

import { createContext, useState, type ReactNode } from 'react';
import type { ConversationDetailResponse as Detail } from '../../../../packages/contracts/src/conversations';
import { updateHistory } from './thread-history';

export type ReadingPosition = {
  messageId: string;
  offset: number;
  timestamp: string;
};
type History = Pick<Detail, 'messages' | 'olderCursor'>;
type Memory = Map<string, ReadingPosition & { history?: History }>;
export const ThreadReadingMemory = createContext<Memory | null>(null);

export function ThreadReadingProvider({ children }: { children: ReactNode }) {
  const [memory] = useState<Memory>(() => new Map());
  return <ThreadReadingMemory.Provider value={memory}>{children}</ThreadReadingMemory.Provider>;
}

// Keep only message pages, never draft text, permissions or pending actions.
// Older bookmarks can be recovered through the regular cursor even after eviction.
export function rememberThread(memory: Memory, id: string, position: ReadingPosition, history: History) {
  memory.delete(id);
  memory.set(id, { ...position, history });
  let remaining = 1000;
  for (const entry of Array.from(memory.values()).reverse()) {
    if (!entry.history) continue;
    if (entry.history.messages.length > remaining) delete entry.history;
    else remaining -= entry.history.messages.length;
  }
}

export function resumeThread(initial: Detail, memory: Memory | null): Detail {
  const history = memory?.get(initial.id)?.history;
  if (!history || !initial.olderCursor) return initial;
  return updateHistory({ ...initial, ...history }, initial);
}

// Direct children include day separators. Binary search avoids scanning a long
// thread on every scroll. All row offsets are relative to the thread scroller.
export function readingPosition(thread: HTMLElement): ReadingPosition | null {
  const rows = thread.querySelector('.message-thread')?.children;
  if (!rows?.length) return null;
  const top = thread.scrollTop;
  let low = 0;
  let high = rows.length;
  while (low < high) {
    const mid = (low + high) >>> 1;
    const row = rows[mid] as HTMLElement;
    if (row.offsetTop + row.offsetHeight <= top) low = mid + 1;
    else high = mid;
  }
  const row = rows[low] as HTMLElement | undefined;
  const message = row?.dataset.messageId ? row : row?.nextElementSibling as HTMLElement | null;
  if (!message?.dataset.messageId || !message.dataset.timestamp) return null;
  return { messageId: message.dataset.messageId, timestamp: message.dataset.timestamp, offset: message.offsetTop - top };
}
