import type { ConversationDetailResponse as Detail } from '../../../../packages/contracts/src/conversations';
import { unchangedSnapshot } from './inbox-refresh';

// Older pages never replace current draft, channel or delivery metadata.
export function prependHistory(current: Detail, page: Detail, cursor: string): Detail {
  if (current.id !== page.id || current.olderCursor !== cursor) return current;
  const present = new Set(current.messages.map(m => m.id));
  return {
    ...current, olderCursor: page.olderCursor ?? null,
    messages: [...page.messages.filter(m => !present.has(m.id)), ...current.messages],
  };
}

export function intersectsHistory(current: Detail, latest: Detail) {
  return !latest.olderCursor || !current.messages.length ||
    current.messages.some(m => m.id === latest.messages[0]?.id);
}

export function updateHistory(current: Detail, next: Detail): Detail {
  if (next.id !== current.id) return next;
  const first = next.messages[0]?.id;
  if (next.olderCursor && first) {
    const index = current.messages.findIndex(m => m.id === first);
    if (index > 0) {
      const tail = current.messages.slice(index);
      if (unchangedSnapshot(tail, next.messages)) {
        const merged = { ...next, messages: current.messages, olderCursor: current.olderCursor ?? null };
        return unchangedSnapshot({ ...current, messages: [] }, { ...merged, messages: [] }) ? current : merged;
      }
      return { ...next, messages: [...current.messages.slice(0, index), ...next.messages],
        olderCursor: current.olderCursor ?? null };
    }
  }
  // A periodic reconciliation includes edits, attachments and late messages
  // outside the live page. Keep only the part the reader has opened.
  if (next.olderCursor === undefined && current.olderCursor && current.messages.length) {
    const start = next.messages.findIndex(m => m.id === current.messages[0]?.id);
    if (start > 0) next = { ...next, messages: next.messages.slice(start), olderCursor: current.olderCursor,
      latestInboundId: next.messages.findLast(m => m.direction === 'INBOUND')?.id ?? null };
  }
  return unchangedSnapshot(current, next) ? current : next;
}
