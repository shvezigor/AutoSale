'use client';

import type { ConversationOrderState } from '../../../../packages/contracts/src/conversations';
import Link from 'next/link';
import { useEffect, useRef, useState, useSyncExternalStore } from 'react';

import { createConversationOrder, refreshConversationOrder } from '../api/conversation-replies';
import { watchInbox, unchangedSnapshot } from './inbox-refresh';
import { LoadingButton } from './loading-button';
import { useToast } from './toast-provider';
import { useI18n } from '../i18n/i18n-provider';

const POLL_INTERVAL_MS = 2_000;

const compact = '(max-width: 1280px)';
function watchWidth(notify: () => void) {
  const media = window.matchMedia?.(compact);
  media?.addEventListener('change', notify);
  return () => media?.removeEventListener('change', notify);
}

function BagIcon() {
  return <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 7h16l-1 14H5L4 7Z" /><path d="M9 10V6a3 3 0 0 1 6 0v4" /></svg>;
}

export function OrderDetailsButton() {
  const { t } = useI18n();
  return <button className="icon-button inbox-order-button" type="button" aria-haspopup="dialog"
    aria-label={t('conversations.orderInformation')} onClick={() => document.querySelector<HTMLDialogElement>('#inbox-order')?.showModal()}>
    <BagIcon />
  </button>;
}

export function ConversationOrderPanel({
  conversationId,
  customerName,
  channelLabel,
  customerUsername,
  initialState,
}: {
  conversationId: string;
  customerName: string;
  channelLabel?: string;
  customerUsername: string | null;
  initialState: ConversationOrderState;
}) {
  const narrow = useSyncExternalStore(watchWidth, () => window.matchMedia?.(compact).matches ?? false, () => false);
  const [state, setState] = useState(initialState);
  const [creating, setCreating] = useState(false);
  const refreshInFlight = useRef(false);
  const toast = useToast();
  const { t } = useI18n();

  const interval = state.order && state.order.status !== 'AI_PROCESSING' ? 10_000 : POLL_INTERVAL_MS;
  useEffect(() => {
    let cancelled = false;
    const refresh = async () => {
      if (cancelled || document.visibilityState === 'hidden' || refreshInFlight.current) return;
      refreshInFlight.current = true;
      try {
        const next = await refreshConversationOrder(conversationId);
        if (!cancelled) {
          setState(previous => unchangedSnapshot(previous, next) ? previous : next);
          if (next.order) setCreating(false);
        }
      } catch {
        // Preserve the last state during a temporary background refresh failure.
      } finally {
        refreshInFlight.current = false;
      }
    };
    const stop = watchInbox(interval, () => void refresh());
    return () => {
      cancelled = true;
      stop();
    };
  }, [conversationId, interval]);

  async function create() {
    if (creating || state.order) return;
    setCreating(true);
    try {
      const result = await createConversationOrder(conversationId);
      if (result.orderId) {
        setState({ order: { id: result.orderId, status: 'AI_PROCESSING' } });
        setCreating(false);
      } else {
        toast.show({ type: 'info', title: t('conversations.aiAnalyzing') });
      }
    } catch {
      setCreating(false);
      toast.show({
        type: 'error', title: t('conversations.createFailed'),
        message: t('conversations.createFailedHint'),
      });
    }
  }

  const content = (
    <aside className="order-panel">
      <h2>{t('conversations.orderInformation')}</h2>
      {state.order ? (
        <div className="order-empty">
          <div className="bag-icon" aria-hidden="true"><BagIcon /></div>
          <strong>{orderStatusLabel(state.order.status, t)}</strong>
          <p>{state.order.status === 'AI_PROCESSING'
            ? t('conversations.processingDescription')
            : t('conversations.createdDescription')}</p>
          <Link prefetch={false} className="primary-button button-link" href={`/orders/${state.order.id}`}>{t('conversations.openOrder')}</Link>
        </div>
      ) : (
        <div className="order-empty">
          <div className="bag-icon" aria-hidden="true"><BagIcon /></div>
          <strong>{creating ? t('conversations.creatingOrder') : t('conversations.noOrder')}</strong>
          <p>{creating
            ? t('conversations.creatingDescription')
            : t('conversations.createDescription')}</p>
          <LoadingButton
            onClick={() => void create()}
            type="button"
            pending={creating}
            pendingLabel={t('conversations.creating')}
          >
            {t('conversations.createOrder')}
          </LoadingButton>
        </div>
      )}
      <section className="customer-data"><h3>{t('conversations.customerData')}</h3><dl><div><dt>{t('conversations.channel')}</dt><dd>{channelLabel ?? t('conversations.channelInstagram')}</dd></div><div><dt>{t('conversations.name')}</dt><dd>{customerName}</dd></div>{customerUsername && <div><dt>Username</dt><dd>@{customerUsername}</dd></div>}</dl></section>
    </aside>
  );
  if (!narrow) return content;
  return <dialog id="inbox-order" aria-label={t('conversations.orderInformation')}>
    <button type="button" className="icon-button" aria-label={t('conversations.closeOrder')} onClick={event => event.currentTarget.closest('dialog')?.close()}>
      <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 6 12 12M18 6 6 18" /></svg>
    </button>
    {content}
  </dialog>;
}

function orderStatusLabel(status: NonNullable<ConversationOrderState['order']>['status'], t: ReturnType<typeof useI18n>['t']) {
  if (status === 'AI_PROCESSING') return t('conversations.processingOrder');
  if (status === 'AI_FAILED') return t('conversations.processingFailed');
  if (status === 'NEEDS_REVIEW') return t('conversations.managerReview');
  if (status === 'CANCELLED') return t('conversations.cancelled');
  return t('conversations.ready');
}
