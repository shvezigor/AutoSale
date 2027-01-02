'use client';

import { useCallback, useContext, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { ConversationDetailResponse as Detail } from '../../../../packages/contracts/src/conversations';
import { refreshConversation } from '../api/conversation-replies';
import { readingPosition, rememberThread, ThreadReadingMemory, type ReadingPosition } from './thread-reading-memory';
import { InboxStorage, onInboxLeave, readThread, saveThread } from './inbox-bookmarks';
import { prependHistory } from './thread-history';

export function useThreadScroll(conversation: Detail, setConversation: Dispatch<SetStateAction<Detail>>, collapsed: boolean) {
  const { id, olderCursor, messages } = conversation;
  const memory = useContext(ThreadReadingMemory);
  const scope = useContext(InboxStorage);
  const restoring = useRef<ReadingPosition | null>(null);
  const position = useRef<ReadingPosition | null>(null);
  const restored = useRef<{ row: HTMLElement; offset: number; top: number } | null>(null);
  const history = useRef(conversation);
  const threadRef = useRef<HTMLDivElement>(null);
  const olderRef = useRef<HTMLButtonElement>(null);
  const keepThreadAtBottom = useRef(true);
  const lastBottom = useRef(0);
  const anchor = useRef<{ node: HTMLElement; top: number } | null>(null);
  const request = useRef<symbol | null>(null);
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [showLatest, setShowLatest] = useState(false);

  const followLatest = useCallback(() => {
    const thread = threadRef.current;
    if (!thread || !keepThreadAtBottom.current) return;
    thread.scrollTop = thread.scrollHeight;
    lastBottom.current = thread.scrollTop;
    setShowLatest(false);
  }, []);

  const jump = () => {
    restoring.current = null;
    restored.current = null;
    position.current = null;
    keepThreadAtBottom.current = true;
    followLatest();
    threadRef.current?.focus({ preventScroll: true });
  };

  const onScroll = () => {
    const thread = threadRef.current;
    if (!thread || !thread.clientHeight || restoring.current) return;
    if (restored.current?.top === thread.scrollTop) return;
    restored.current = null;
    const bottom = thread.scrollHeight - thread.clientHeight;
    const gap = bottom - thread.scrollTop;
    // Media can grow before ResizeObserver delivers its callback.
    if (gap < 96) {
      keepThreadAtBottom.current = true;
      lastBottom.current = bottom;
    } else if (thread.scrollTop < lastBottom.current - 1) {
      keepThreadAtBottom.current = false;
    }
    if (memory && !keepThreadAtBottom.current) position.current = readingPosition(thread);
    const away = gap > Math.max(160, thread.clientHeight / 2);
    if (away !== showLatest) setShowLatest(away);
  };

  useLayoutEffect(() => {
    const thread = threadRef.current;
    restored.current = null;
    restoring.current = memory?.get(id) ?? readThread(scope, id) ?? null;
    keepThreadAtBottom.current = !restoring.current;
    position.current = null;
    setFailed(false);
    setLoading(false);
    setShowLatest(false);
    const unsubscribe = onInboxLeave(leavingDocument => {
      if (!scope || restoring.current) return;
      // Reload can precede a queued scroll event. React route cleanup, in
      // contrast, can already see the *next* route's layout.
      if (leavingDocument && thread?.clientHeight) {
        const gap = thread.scrollHeight - thread.clientHeight - thread.scrollTop;
        saveThread(scope, id, gap < 96 ? null : readingPosition(thread) ?? position.current);
      } else saveThread(scope, id, keepThreadAtBottom.current ? null : position.current);
    });
    return () => {
      unsubscribe();
      request.current = null;
      anchor.current = null;
      if (!memory || restoring.current) return;
      // The route can already be reflowing into the list layout during cleanup.
      const saved = position.current ?? (thread?.clientHeight ? readingPosition(thread) : null);
      if (keepThreadAtBottom.current || !saved) memory.delete(id);
      else {
        const { messages, olderCursor } = history.current;
        rememberThread(memory, id, saved, { messages, olderCursor });
      }
    };
  }, [id, memory, scope]);

  useLayoutEffect(() => { history.current = conversation; }, [conversation]);

  const loadOlder = useCallback(async () => {
    if (!olderCursor || request.current) return;
    const token = Symbol();
    request.current = token;
    setLoading(true);
    setFailed(false);
    try {
      const page = await refreshConversation(id, olderCursor);
      if (request.current !== token) return;
      if (page.id !== id || page.olderCursor === olderCursor) throw new Error('Invalid message page');
      const thread = threadRef.current;
      const first = thread?.querySelector<HTMLElement>('.message-row');
      if (first && !restoring.current && !keepThreadAtBottom.current) {
        anchor.current = { node: first, top: first.offsetTop };
      }
      if (!page.olderCursor && document.activeElement === olderRef.current) thread?.focus({ preventScroll: true });
      setConversation(current => prependHistory(current, page, olderCursor));
    } catch {
      if (request.current === token) setFailed(true);
    } finally {
      if (request.current === token) {
        request.current = null;
        setLoading(false);
      }
    }
  }, [id, olderCursor, setConversation]);

  useEffect(() => {
    const button = olderRef.current;
    const root = threadRef.current;
    if (restoring.current || !button || !root || failed || loading || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadOlder();
    }, { root, rootMargin: '900px 0px 0px' });
    observer.observe(button);
    return () => observer.disconnect();
  }, [loadOlder, failed, loading]);

  useLayoutEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    const saved = restoring.current;
    if (saved) {
      const row = Array.from(thread.querySelectorAll<HTMLElement>('.message-row'))
        .find(node => node.dataset.messageId === saved.messageId);
      if (!row && olderCursor && messages.length &&
          Date.parse(messages[0]!.sourceTimestamp) >= Date.parse(saved.timestamp)) {
        // Cold bookmark or a disjoint tail. Use the existing page loader and retry UI.
        setShowLatest(true);
        if (!failed && !loading) void loadOlder();
        return;
      }
      restoring.current = null;
      if (row) {
        thread.scrollTop = row.offsetTop - saved.offset;
        lastBottom.current = thread.scrollHeight - thread.clientHeight;
        position.current = saved;
        restored.current = { row, offset: saved.offset, top: thread.scrollTop };
        keepThreadAtBottom.current = lastBottom.current - thread.scrollTop < 96;
        setShowLatest(lastBottom.current - thread.scrollTop > Math.max(160, thread.clientHeight / 2));
      } else keepThreadAtBottom.current = true;
    }
    const previous = anchor.current;
    anchor.current = null;
    if (previous && !keepThreadAtBottom.current && thread.contains(previous.node)) {
      thread.scrollTop += previous.node.offsetTop - previous.top;
      lastBottom.current = thread.scrollHeight - thread.clientHeight;
    }
    followLatest();
  }, [messages, collapsed, followLatest, olderCursor, failed, loading, loadOlder]);

  useLayoutEffect(() => {
    const thread = threadRef.current;
    if (!thread || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(() => {
      // Mobile text can rewrap after the initial layout. Follow the restored
      // row only until the reader moves, never override a pending user scroll.
      const target = restored.current;
      if (target && !keepThreadAtBottom.current && target.top === thread.scrollTop && thread.contains(target.row)) {
        thread.scrollTop = target.row.offsetTop - target.offset;
        target.top = thread.scrollTop;
        lastBottom.current = thread.scrollHeight - thread.clientHeight;
      } else followLatest();
    });
    observer.observe(thread);
    const list = thread.querySelector('.message-thread');
    if (list) observer.observe(list);
    return () => observer.disconnect();
  }, [followLatest]);

  return { threadRef, olderRef, keepThreadAtBottom, followLatest, jump, onScroll, loadOlder, failed, loading, showLatest };
}
