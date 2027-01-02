import { afterEach, describe, expect, it, vi } from 'vitest';
import { readThread, saveThread, readList, lastStatus, rememberStatus } from './inbox-bookmarks';

const point = { messageId: 'message-1', offset: -14, timestamp: '2026-01-01T00:00:00Z' };

afterEach(() => { vi.restoreAllMocks(); sessionStorage.clear(); });

describe('inbox tab storage', () => {
  it('stores only bounded coordinates and never serializes cached history', () => {
    const saved = { ...point, history: { messages: [{ text: 'fictional private content' }] } };
    for (let n = 0; n <= 100; n++) saveThread('demo', String(n), saved);
    expect(readThread('demo', '0')).toBeUndefined();
    expect(readThread('demo', '100')).toEqual(point);
    expect(sessionStorage.getItem('demo:threads')).not.toContain('private');
    rememberStatus('demo', 'CLOSED');
    expect(lastStatus('demo')).toBe('CLOSED');
    expect(lastStatus('another')).toBe('ACTIVE');
  });

  it('ignores malformed or inaccessible storage', () => {
    sessionStorage.setItem('demo:threads', '[[1],["a","b",0,"broken"]]');
    sessionStorage.setItem('demo:ACTIVE', '{');
    expect(readThread('demo', 'a')).toBeUndefined();
    expect(readList('demo', 'ACTIVE')).toBeNull();
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => { throw new Error('unavailable'); });
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new Error('full'); });
    expect(() => saveThread('demo', '1', point)).not.toThrow();
    expect(readThread('demo', '1')).toBeUndefined();
  });
});
