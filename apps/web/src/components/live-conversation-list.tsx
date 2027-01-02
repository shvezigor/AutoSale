'use client';
import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { usePathname } from 'next/navigation';
import { ConversationList } from './conversation-list';
import { useConversationTriage } from './conversation-triage-context';
import { useListBookmark } from './use-list-bookmark';
import { LoadingButton } from './loading-button';
import { useI18n } from '../i18n/i18n-provider';

type ListPosition = {
  link: HTMLAnchorElement;
  neighbor: Element | null;
  wasFirst: boolean;
  offset: number;
  neighborOffset: number;
  scrollTop: number;
};

export function LiveConversationList({ query = '' }: { query?: string }) {
  const [retrying, setRetrying] = useState(false);
  const pathname = usePathname(); const { t } = useI18n();
  const triage = useConversationTriage();
  const { items, status, counts, loading, loadingMore, moreFailed, rebuilding, hasMore, loadMore, refresh, error, announcement } = triage;
  const term = query.trim().toLowerCase();
  const matches = term ? items.filter(item => [
    item.participantName, item.participantUsername, item.participantUsername && '@' + item.participantUsername,
    item.lastMessagePreview, item.channel,
  ].some(value => value?.toLowerCase().includes(term))) : items;
  const listRef = useRef<HTMLElement>(null);
  useListBookmark(listRef, Boolean(term), triage);
  const selectedId = pathname?.match(/^\/conversations\/([^/]+)/)?.[1];
  const position = useRef<ListPosition | null>(null);

  function rememberPosition(link: HTMLAnchorElement) {
    const list = listRef.current;
    if (!list) return;
    const top = list.getBoundingClientRect().top;
    const row = link.parentElement;
    const neighbor = row?.previousElementSibling ?? row?.nextElementSibling ?? null;
    position.current = {
      link, neighbor, wasFirst: row === list.firstElementChild, scrollTop: list.scrollTop,
      offset: link.getBoundingClientRect().top - top,
      neighborOffset: neighbor ? neighbor.getBoundingClientRect().top - top : 0,
    };
  }

  useLayoutEffect(() => {
    position.current = null;
  }, [status, term]);

  useLayoutEffect(() => {
    const saved = position.current;
    const list = listRef.current;
    if (!saved || !list) return;
    // The loading boundary can leave the phone list visible until the chat arrives.
    // A wide desktop list stays interactive and keeps its latest manual scroll.
    if (selectedId) {
      if (list.clientHeight && !window.matchMedia?.('(max-width: 920px)').matches) position.current = null;
      return;
    }
    position.current = null;
    const restore = () => {
      if (!list.isConnected) return;
      const top = list.getBoundingClientRect().top;
      const delta = saved.link.getBoundingClientRect().top - top - saved.offset;
      // A reply can promote the open thread to the top while the list is hidden.
      const moved = !list.contains(saved.link) || (!saved.wasFirst &&
        saved.link.parentElement === list.firstElementChild);
      if (!moved) list.scrollTop += delta;
      else if (saved.neighbor && list.contains(saved.neighbor)) {
        list.scrollTop += saved.neighbor.getBoundingClientRect().top - top - saved.neighborOffset;
      } else list.scrollTop = saved.scrollTop;
      if (!moved) saved.link.focus({ preventScroll: true });
    };
    if (list.clientHeight) return restore();
    if (typeof ResizeObserver === 'undefined') {
      const frame = requestAnimationFrame(restore);
      return () => cancelAnimationFrame(frame);
    }
    const observer = new ResizeObserver(() => {
      if (!list.clientHeight) return;
      observer.disconnect();
      restore();
    });
    observer.observe(list);
    return () => observer.disconnect();
  }, [selectedId]);

  const lastId = matches.at(-1)?.id;
  useEffect(() => {
    const root = listRef.current;
    const last = root?.lastElementChild;
    // Short searches can leave the last match permanently visible. Don't
    // drain the entire inbox while the manager is typing.
    if (!root || !last || term || !hasMore || loadingMore || moreFailed || rebuilding ||
        typeof IntersectionObserver === 'undefined') return;
    let active = true;
    const observer = new IntersectionObserver(entries => {
      if (active && document.visibilityState !== 'hidden' && entries.some(entry => entry.isIntersecting)) {
        void loadMore();
      }
    }, { root, rootMargin: '0px 0px 960px 0px' });
    const resume = () => {
      if (document.visibilityState === 'hidden') observer.disconnect();
      else observer.observe(last);
    };
    resume();
    document.addEventListener('visibilitychange', resume);
    return () => {
      active = false;
      observer.disconnect();
      document.removeEventListener('visibilitychange', resume);
    };
  }, [lastId, term, hasMore, loadingMore, moreFailed, rebuilding, loadMore]);
  return <div className="inbox-status-panel" id="conversation-status-panel" role="tabpanel" tabIndex={0} aria-labelledby={`tab-${status}`}>
    {loading ? <p role="status">{t('conversations.triage.loading', { status: t(`conversations.triage.${status}`) })}</p> : term && !matches.length ? <p className="empty-list">{t('conversations.noMatches')}</p> : items.length ? <ConversationList key={status} listRef={listRef} onOpen={rememberPosition} conversations={matches} status={status} selectedId={selectedId ? decodeURIComponent(selectedId) : undefined} /> : <p className="empty-list">{t('conversations.triage.empty', { status: t(`conversations.triage.${status}`) })}</p>}
    <footer className="dialog-count">
      {hasMore && moreFailed && <span role="alert">{t('conversations.triage.moreError')}</span>}
      {hasMore && <LoadingButton className="secondary-button" disabled={rebuilding} pending={loadingMore} onClick={() => void loadMore()}>
        {t(moreFailed ? 'conversations.triage.retry' : 'conversations.triage.loadMore')}
      </LoadingButton>}
      <span role={term ? 'status' : undefined}>{term
        ? t('conversations.filtered', { count: matches.length, loaded: items.length })
        : t('conversations.total', { count: counts[status] })}</span>
      {error && <div role="alert">{error} <LoadingButton className="text-button" pending={retrying} onClick={() => { setRetrying(true); void refresh().catch(() => {}).finally(() => setRetrying(false)); }}>{t('conversations.triage.retry')}</LoadingButton></div>}
      <span role="status" className="sr-only">{announcement}</span>
    </footer>
  </div>;
}
