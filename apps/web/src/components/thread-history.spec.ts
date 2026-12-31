import { describe, expect, it } from 'vitest';
import type { ConversationDetailResponse as Detail } from '../../../../packages/contracts/src/conversations';
import { intersectsHistory, prependHistory, updateHistory } from './thread-history';

function snapshot(ids: string[], olderCursor?: string | null): Detail {
  return {
    id: 'chat', channel: 'INSTAGRAM', workflowStatus: 'ACTIVE', statusVersion: 0,
    participantName: null, participantUsername: null, participantAvatarUrl: null,
    replyCapability: { enabled: true, aiDraftSendAllowed: true, reason: null },
    ...(olderCursor !== undefined && { olderCursor }),
    messages: ids.map(id => ({ id, text: id, attachments: [], delivery: null, direction: 'INBOUND',
      senderId: 'customer', sourceTimestamp: '2026-12-31T10:00:00Z' })),
  };
}

describe('loaded message history', () => {
  it('does not drop older pages or re-render an unchanged tail on a poll', () => {
    const loaded = snapshot(['a', 'b', 'c', 'd'], 'a');
    expect(updateHistory(loaded, snapshot(['c', 'd'], 'c'))).toBe(loaded);
    const newer = snapshot(['d', 'e'], 'd');
    newer.messages[0]!.text = 'edited';
    const updated = updateHistory(loaded, newer);
    expect(updated.messages.map(m => m.text)).toEqual(['a', 'b', 'c', 'edited', 'e']);
    expect(updated.olderCursor).toBe('a');
    expect(intersectsHistory(updated, snapshot(['x', 'y'], 'x'))).toBe(false);
  });

  it('allows a poll during prefetch and drops repeated or unrelated pages', () => {
    const newest = snapshot(['b', 'c'], 'b');
    const polled = updateHistory(newest, snapshot(['c', 'd'], 'c'));
    const older = snapshot(['a', 'b'], null);
    const loaded = prependHistory(polled, older, 'b');
    expect(loaded.messages.map(m => m.id)).toEqual(['a', 'b', 'c', 'd']);
    expect(prependHistory(loaded, older, 'b')).toBe(loaded);
    expect(prependHistory(newest, { ...older, id: 'other' }, 'b')).toBe(newest);
  });

  it('reconciles delayed edits and insertions without mounting unrequested pages', () => {
    const expanded = snapshot(['b', 'd', 'e'], 'b');
    const complete = snapshot(['a', 'b', 'c', 'd', 'e']);
    complete.messages[1]!.text = 'edited';
    const result = updateHistory(expanded, complete);
    expect(result.messages.map(m => m.text)).toEqual(['edited', 'c', 'd', 'e']);
    expect(result.olderCursor).toBe('b');
  });
});
