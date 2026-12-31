'use client';

import { useCallback, useEffect, useLayoutEffect, useRef, useState, type Dispatch, type SetStateAction } from 'react';
import type { ConversationDetailResponse as Detail } from '../../../../packages/contracts/src/conversations';
import { refreshConversation } from '../api/conversation-replies';
import { prependHistory } from './thread-history';

export function useThreadScroll(conversation: Detail, setConversation: Dispatch<SetStateAction<Detail>>, collapsed: boolean) {
  const { id, olderCursor, messages } = conversation;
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
    keepThreadAtBottom.current = true;
    followLatest();
    threadRef.current?.focus({ preventScroll: true });
  };

  const onScroll = () => {
    const thread = threadRef.current!;
    const bottom = thread.scrollHeight - thread.clientHeight;
    const gap = bottom - thread.scrollTop;
    // Media can grow before ResizeObserver delivers its callback.
    if (gap < 96) {
      keepThreadAtBottom.current = true;
      lastBottom.current = bottom;
    } else if (thread.scrollTop < lastBottom.current - 1) {
      keepThreadAtBottom.current = false;
    }
    const away = gap > Math.max(160, thread.clientHeight / 2);
    if (away !== showLatest) setShowLatest(away);
  };

  useLayoutEffect(() => {
    keepThreadAtBottom.current = true;
    setFailed(false);
    setLoading(false);
    return () => { request.current = null; anchor.current = null; };
  }, [id]);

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
      if (first && !keepThreadAtBottom.current) {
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
    if (!button || !root || failed || loading || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(entries => {
      if (entries.some(entry => entry.isIntersecting)) void loadOlder();
    }, { root, rootMargin: '900px 0px 0px' });
    observer.observe(button);
    return () => observer.disconnect();
  }, [loadOlder, failed, loading]);

  useLayoutEffect(() => {
    const thread = threadRef.current;
    if (!thread) return;
    const previous = anchor.current;
    anchor.current = null;
    if (previous && !keepThreadAtBottom.current && thread.contains(previous.node)) {
      thread.scrollTop += previous.node.offsetTop - previous.top;
      lastBottom.current = thread.scrollHeight - thread.clientHeight;
    }
    followLatest();
  }, [messages, collapsed, followLatest]);

  useLayoutEffect(() => {
    const thread = threadRef.current;
    if (!thread || typeof ResizeObserver === 'undefined') return;
    const observer = new ResizeObserver(followLatest);
    observer.observe(thread);
    const list = thread.querySelector('.message-thread');
    if (list) observer.observe(list);
    return () => observer.disconnect();
  }, [followLatest]);

  return { threadRef, olderRef, keepThreadAtBottom, followLatest, jump, onScroll, loadOlder, failed, loading, showLatest };
}
