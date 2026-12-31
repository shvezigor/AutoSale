'use client';

import type { ConversationDetailResponse, ConversationMessage } from '../../../../packages/contracts/src/conversations';
import Link from 'next/link';
import { type FormEvent, type KeyboardEvent, useCallback, useContext, useEffect, useLayoutEffect, useMemo, useId, useRef, useState } from 'react';

import { ConversationReplyApiError, createConversationReplyDraft, refreshConversation, retryConversationMessage, sendConversationMessage } from '../api/conversation-replies';
import { useI18n } from '../i18n/i18n-provider';
import { useOptionalConversationTriage } from './conversation-triage-context';
import { FormField } from './form-field';
import { focusFirstInvalid } from './form-validation';
import { LoadingButton } from './loading-button';
import { watchInbox } from './inbox-refresh';
import { intersectsHistory, updateHistory } from './thread-history';
import { resumeThread, ThreadReadingMemory } from './thread-reading-memory';
import { useThreadScroll } from './use-thread-scroll';
import { messagePageSize } from '../../../../packages/contracts/src/conversations';
import { ReplyPhotos } from './reply-photos';
import { MessageThread } from './message-thread';
import { useToast } from './toast-provider';

const MAX_MESSAGE_LENGTH = 1_000;
const POLL_INTERVAL_MS = 2_000;
type PendingSubmission = { text: string; idempotencyKey: string; draftId?: string };

export function SocialReplyComposer({
  initialConversation,
  canManageSettings,
  draftsEnabled = false,
}: {
  initialConversation: ConversationDetailResponse;
  canManageSettings: boolean;
  draftsEnabled?: boolean;
}) {
  const initialReadyDraft = useMemo(() => {
    if (!draftsEnabled) return null;
    const inboundId = initialConversation.latestInboundId ?? initialConversation.messages.findLast(message => message.direction === 'INBOUND')?.id;
    return initialConversation.replyDrafts?.find(draft =>
      draft.anchorMessageId === inboundId && draft.status === 'READY' && Boolean(draft.generatedText),
    ) ?? null;
  }, [initialConversation, draftsEnabled]);
  const memory = useContext(ThreadReadingMemory);
  const [conversation, setConversation] = useState(() => resumeThread(initialConversation, memory));
  const confirmStatus = useOptionalConversationTriage()?.confirmStatus;
  useEffect(() => {
    confirmStatus?.(conversation.id, { workflowStatus: conversation.workflowStatus, statusVersion: conversation.statusVersion });
  }, [confirmStatus, conversation.id, conversation.workflowStatus, conversation.statusVersion]);
  const [text, setText] = useState(() => initialReadyDraft?.generatedText ?? '');
  const [textError, setTextError] = useState<string | null>(null);
  const [collapsed, setCollapsed] = useState(false);
  const editorId = useId();
  const collapseButtonRef = useRef<HTMLButtonElement>(null);
  const collapsedRef = useRef(false);
  const [draftReviewRequired, setDraftReviewRequired] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [retryingMessageId, setRetryingMessageId] = useState<string | null>(null);
  const [generatingDraft, setGeneratingDraft] = useState(false);
  const [draftError, setDraftError] = useState<string | null>(null);
  const [selectedDraftId, setSelectedDraftId] = useState<string | null>(() => initialReadyDraft?.id ?? null);
  const textareaRef = useRef<HTMLTextAreaElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const refreshInFlight = useRef(false);
  const thread = useThreadScroll(conversation, setConversation, collapsed);
  const { threadRef, followLatest, keepThreadAtBottom } = thread;
  const visibleConversation = useRef(conversation);
  useLayoutEffect(() => { visibleConversation.current = conversation; }, [conversation]);
  const pendingSubmission = useRef<PendingSubmission | null>(null);
  const pendingDraftRequest = useRef<string | null>(null);
  const editorTouched = useRef(false);
  const restoringInitialDraft = useRef(Boolean(initialReadyDraft));
  const autoFilledDraftId = useRef<string | null>(initialReadyDraft?.id ?? null);
  const offeredDraftIds = useRef(new Set<string>(initialReadyDraft ? [initialReadyDraft.id] : []));
  const activeConversationId = useRef(initialConversation.id);
  const deliveryStatuses = useRef(new Map<string, NonNullable<ConversationMessage['delivery']>['status'] | null>());
  const toast = useToast();
  const { t, formatDate } = useI18n();
  const trimmedText = text.trim();
  const channel = conversation.channel === 'TIKTOK'
    ? t('conversations.channelTikTok')
    : conversation.channel === 'FACEBOOK' ? t('conversations.channelFacebook') : t('conversations.channelInstagram');
  const copyOnly = conversation.channel === 'FACEBOOK';
  const draftCopyOnly = conversation.channel === 'INSTAGRAM' && Boolean(selectedDraftId)
    && !conversation.replyCapability.aiDraftSendAllowed;
  const latestInbound = conversation.latestInboundId ? { id: conversation.latestInboundId }
    : conversation.messages.findLast((message) => message.direction === 'INBOUND');
  const drafts = conversation.replyDrafts ?? [];
  const anchoredDrafts = drafts.filter((draft) => draft.anchorMessageId === latestInbound?.id);
  const currentDraft = anchoredDrafts.find((draft) => draft.status === 'READY') ?? anchoredDrafts[0] ?? null;
  const appliedDraft = drafts.find((draft) => draft.id === selectedDraftId);
  const draftReady = currentDraft?.status === 'READY';
  const draftBusy = currentDraft?.status === 'QUEUED' || currentDraft?.status === 'PROCESSING';

  function toggleEditor() {
    const next = !collapsed;
    collapsedRef.current = next;
    setCollapsed(next);
    if (!next) window.requestAnimationFrame(() => {
      if (textareaRef.current?.disabled) collapseButtonRef.current?.focus();
      else textareaRef.current?.focus();
    });
  }

  const mergeMessage = useCallback((message: ConversationMessage) => {
    setConversation((current) => {
      const index = current.messages.findIndex((item) => item.id === message.id);
      if (index < 0) return { ...current, messages: [...current.messages, message] };
      const messages = [...current.messages];
      messages[index] = message;
      return { ...current, messages };
    });
    deliveryStatuses.current.set(message.id, message.delivery?.status ?? null);
  }, []);

  async function submit(event?: FormEvent) {
    event?.preventDefault();
    if ((!conversation.replyCapability.enabled && !copyOnly && !draftCopyOnly) || submitting) return;
    if (draftReviewRequired) {
      setTextError(t('conversations.replyDraftReviewRequired'));
      textareaRef.current?.focus();
      return;
    }
    const error = !trimmedText ? t('validation.required')
      : trimmedText.length > MAX_MESSAGE_LENGTH ? t('validation.tooLong', { count: MAX_MESSAGE_LENGTH }) : null;
    if (error) {
      setTextError(error);
      if (formRef.current) focusFirstInvalid(formRef.current, ['text']);
      return;
    }
    setTextError(null);
    if (copyOnly || draftCopyOnly) {
      try {
        await navigator.clipboard.writeText(trimmedText);
        toast.show({ type: 'success', title: t('conversations.replyDraftCopied') });
      } catch {
        toast.show({ type: 'error', title: t('conversations.replyDraftCopyFailed') });
      }
      return;
    }
    setSubmitting(true);
    const submission = pendingSubmission.current?.text === trimmedText && pendingSubmission.current.draftId === (selectedDraftId ?? undefined)
      ? pendingSubmission.current
      : { text: trimmedText, idempotencyKey: crypto.randomUUID(), ...(selectedDraftId ? { draftId: selectedDraftId } : {}) };
    pendingSubmission.current = submission;
    try {
      const message = await sendConversationMessage(conversation.id, submission);
      mergeMessage(message);
      pendingSubmission.current = null;
      setSelectedDraftId(null);
      setText('');
      setDraftReviewRequired(false);
      editorTouched.current = false;
      autoFilledDraftId.current = null;
      window.requestAnimationFrame(() => textareaRef.current?.focus());
    } catch (error) {
      if (submission.draftId && error instanceof ConversationReplyApiError && error.status === 409) {
        const reviewMessage = t('conversations.replyDraftReviewRequired');
        setText(submission.text);
        setTextError(reviewMessage);
        setDraftReviewRequired(true);
        setSelectedDraftId(null);
        pendingSubmission.current = null;
        editorTouched.current = true;
        autoFilledDraftId.current = null;
        try {
          const latest = await refreshConversation(conversation.id);
          setConversation(current => updateHistory(current, latest));
        } catch {
          // The draft-linked send is still blocked locally until the manager edits the preserved text.
        }
        textareaRef.current?.focus();
        toast.show({ type: 'error', title: t('conversations.messageSendFailed'), message: reviewMessage });
      } else {
        toast.show({ type: 'error', title: t('conversations.messageSendFailed'), message: t('conversations.messagePreserved') });
      }
    } finally {
      setSubmitting(false);
    }
  }

  async function generateDraft() {
    if (generatingDraft || draftBusy || !latestInbound) return;
    setGeneratingDraft(true);
    setDraftError(null);
    const key = pendingDraftRequest.current ?? crypto.randomUUID();
    pendingDraftRequest.current = key;
    try {
      const draft = await createConversationReplyDraft(conversation.id, key);
      setConversation((current) => ({ ...current, replyDrafts: [draft, ...(current.replyDrafts ?? []).filter((item) => item.id !== draft.id)] }));
      pendingDraftRequest.current = null;
    } catch { setDraftError(t('conversations.replyDraftFailed')); }
    finally { setGeneratingDraft(false); }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLTextAreaElement>) {
    if (event.key !== 'Enter' || event.shiftKey || event.nativeEvent.isComposing) return;
    event.preventDefault();
    void submit();
  }

  function startManualReply() {
    setText('');
    setTextError(null);
    setSelectedDraftId(null);
    setDraftReviewRequired(false);
    pendingSubmission.current = null;
    editorTouched.current = true;
    autoFilledDraftId.current = null;
    textareaRef.current?.focus();
  }

  useEffect(() => {
    const timer = window.setTimeout(() => {
      const generatedText = initialReadyDraft?.generatedText;
      if (generatedText && restoringInitialDraft.current) {
        setText(generatedText);
        if (textareaRef.current && textareaRef.current.value !== generatedText) {
          textareaRef.current.value = generatedText;
        }
      }
      restoringInitialDraft.current = false;
    }, 150);
    return () => window.clearTimeout(timer);
  }, []);

  const retry = useCallback(async (messageId: string) => {
    if (retryingMessageId) return;
    setRetryingMessageId(messageId);
    try {
      mergeMessage(await retryConversationMessage(conversation.id, messageId));
    } catch {
      toast.show({ type: 'error', title: t('conversations.retryFailed'), message: t('conversations.notDuplicated') });
    } finally {
      setRetryingMessageId(null);
    }
  }, [conversation.id, retryingMessageId, mergeMessage, t, toast]);

  useEffect(() => {
    if (activeConversationId.current !== initialConversation.id) {
      activeConversationId.current = initialConversation.id;
      setText('');
      setTextError(null);
      setCollapsed(false);
      collapsedRef.current = false;
      setDraftReviewRequired(false);
      setSelectedDraftId(null);
      pendingSubmission.current = null;
      pendingDraftRequest.current = null;
      editorTouched.current = false;
      autoFilledDraftId.current = null;
      offeredDraftIds.current.clear();
    }
    setConversation(current => updateHistory(current, initialConversation));
    deliveryStatuses.current = new Map(
      initialConversation.messages.map((message) => [message.id, message.delivery?.status ?? null]),
    );
  }, [initialConversation]);

  useEffect(() => {
    if (!selectedDraftId) return;
    const selected = conversation.replyDrafts?.find((draft) => draft.id === selectedDraftId);
    if (!selected || selected.status !== 'READY' || selected.anchorMessageId !== latestInbound?.id) {
      if (!editorTouched.current && autoFilledDraftId.current === selectedDraftId && text === selected?.generatedText) {
        setText('');
      }
      autoFilledDraftId.current = null;
      setSelectedDraftId(null);
      pendingSubmission.current = null;
    }
  }, [conversation.replyDrafts, latestInbound?.id, selectedDraftId, text]);

  useEffect(() => {
    if (!draftsEnabled || currentDraft?.status !== 'READY' || !currentDraft.generatedText) return;
    if (offeredDraftIds.current.has(currentDraft.id)) return;
    const replacingUntouchedAutoFill = Boolean(
      selectedDraftId
      && appliedDraft
      && selectedDraftId !== currentDraft.id
      && !editorTouched.current
      && text === appliedDraft.generatedText,
    );
    if (replacingUntouchedAutoFill) return;
    offeredDraftIds.current.add(currentDraft.id);
    if (editorTouched.current || text !== '') return;
    setText(currentDraft.generatedText);
    setTextError(null);
    setSelectedDraftId(currentDraft.id);
    pendingSubmission.current = null;
    autoFilledDraftId.current = currentDraft.id;
    if (!collapsedRef.current) window.requestAnimationFrame(() => textareaRef.current?.focus());
  }, [appliedDraft, currentDraft, draftsEnabled, selectedDraftId, text]);

  useEffect(() => {
    let cancelled = false;
    let ticks = 0;
    const poll = async () => {
      if (cancelled || document.visibilityState === 'hidden' || refreshInFlight.current) return;
      refreshInFlight.current = true;
      try {
        // Refresh the active tail frequently. Reconcile older loaded deliveries and
        // delayed copies less often, or immediately after a gap while offline.
        const reconcile = ++ticks % 15 === 0 && visibleConversation.current.messages.length > messagePageSize;
        let refreshed = await refreshConversation(conversation.id, reconcile ? null : 'latest');
        if (!cancelled && !intersectsHistory(visibleConversation.current, refreshed)) {
          refreshed = await refreshConversation(conversation.id, null);
        }
        if (cancelled) return;
        for (const message of refreshed.messages) {
          const previous = deliveryStatuses.current.get(message.id);
          const next = message.delivery?.status ?? null;
          if (previous && previous !== next && next === 'SENT') {
            toast.show({ type: 'success', title: t('conversations.messageSent') });
          }
          if (previous && previous !== next && next === 'FAILED') {
            toast.show({ type: 'error', title: t('conversations.messageSendFailed'), message: deliveryErrorText(message, t) });
          }
          deliveryStatuses.current.set(message.id, next);
        }
        setConversation(current => updateHistory(current, refreshed));
      } catch {
        // A temporary refresh failure must not duplicate an outbound message.
      } finally {
        refreshInFlight.current = false;
      }
    };
    const stop = watchInbox(POLL_INTERVAL_MS, () => void poll());
    return () => {
      cancelled = true;
      stop();
    };
  }, [conversation.id, t, toast]);

  useLayoutEffect(() => {
    const field = textareaRef.current;
    if (!field || collapsed) return;
    fitReply(field);
  }, [text, collapsed, copyOnly, draftCopyOnly]);

  useLayoutEffect(() => {
    const field = textareaRef.current;
    if (!field || typeof ResizeObserver === 'undefined') return;
    let width = field.clientWidth;
    const observer = new ResizeObserver(() => {
      if (width === field.clientWidth) return;
      width = field.clientWidth;
      if (width > 0) fitReply(field);
    });
    observer.observe(field);
    return () => observer.disconnect();
  }, []);

  useEffect(() => {
    // iOS can pan the visual viewport without resizing the layout viewport.
    const viewport = window.visualViewport;
    const inbox = threadRef.current?.closest<HTMLElement>('.app-shell-content');
    if (!viewport || !inbox) return;
    const sync = () => {
      if (viewport.scale !== 1) return;
      inbox.style.setProperty('--chat-height', viewport.height + 'px');
      inbox.style.setProperty('--chat-top', viewport.offsetTop + 'px');
      followLatest();
    };
    sync();
    viewport.addEventListener('resize', sync);
    viewport.addEventListener('scroll', sync);
    return () => {
      viewport.removeEventListener('resize', sync);
      viewport.removeEventListener('scroll', sync);
      inbox.style.removeProperty('--chat-height');
      inbox.style.removeProperty('--chat-top');
    };
  }, [followLatest]);

  const copying = copyOnly || draftCopyOnly;
  const disabledReason = !copyOnly && !conversation.replyCapability.enabled
    ? replyDisabledText(conversation.channel, conversation.replyCapability.reason, t)
    : null;

  return (
    <>
      <div className="thread-viewport">
        <div
          aria-label={t('conversations.messagesRegion')}
          className="thread-scroll"
          onScroll={thread.onScroll}
          ref={threadRef}
          role="region"
          tabIndex={0}
        >
          {conversation.olderCursor && (
            <button className="text-button thread-older" type="button" ref={thread.olderRef}
              aria-busy={thread.loading} aria-disabled={thread.loading} onClick={() => void thread.loadOlder()}>
              {thread.loading ? t('conversations.historyLoading')
                : thread.failed ? t('conversations.historyRetry') : t('conversations.historyOlder')}
            </button>
          )}
          <MessageThread conversation={conversation} onRetry={retry} retryingMessageId={retryingMessageId} />
        </div>
      </div>
      <div className="reply-area" data-collapsed={collapsed}>
        {thread.showLatest && (
          <button type="button" className="icon-button thread-latest" onClick={thread.jump}
            title={t('conversations.latest')} aria-label={t('conversations.latest')}>
            <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
              strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
              <path d="M12 4v15m-7-7 7 7 7-7" />
            </svg>
          </button>
        )}
        <div className="reply-editor">
          <div className="reply-editor-heading">
            {collapsed && <span className="reply-editor-title">{appliedDraft ? t('conversations.replyDraftTitle') : t('conversations.reply')}</span>}
            {collapsed && <span className="reply-editor-preview">{text || t('conversations.placeholder')}</span>}
            <button className="text-button reply-editor-toggle" type="button" aria-expanded={!collapsed}
              title={t(collapsed ? 'conversations.expandEditor' : 'conversations.collapseEditor')}
              aria-controls={editorId} ref={collapseButtonRef} onClick={toggleEditor}>
              <span className={collapsed ? undefined : 'sr-only'}>{t(collapsed ? 'conversations.expandEditor' : 'conversations.collapseEditor')}</span>
              <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m6 9 6 6 6-6" /></svg>
            </button>
          </div>
          <form className="social-reply-composer reply-editor-content" data-copy={copying} id={editorId} hidden={collapsed}
            ref={formRef} onSubmit={(event) => void submit(event)}>
            <div className="reply-body">
              {copyOnly && <p className="reply-guidance" role="status">{t('conversations.facebookReadOnly')}</p>}
              {disabledReason ? (
                <div className="reply-guidance" role="status">
                  <span>{disabledReason}</span>
                  {canManageSettings ? <Link prefetch={false} href="/settings?tab=social">{t('conversations.configureChannel', { channel })}</Link> : null}
                </div>
              ) : null}
              {draftsEnabled && <div className="reply-draft-inline" aria-label={t('conversations.replyDraftTitle')}>
                {draftBusy && <p role="status">{t('conversations.replyDraftWorking')}</p>}
                {draftError && <p role="alert">{draftError}</p>}
                {currentDraft && ['STALE', 'BLOCKED', 'FAILED'].includes(currentDraft.status) && <div className="reply-draft-inline-state">
                  <p role="status">{currentDraft.errorCode === 'PROVIDER_UNAVAILABLE'
                    ? t('conversations.replyDraftProviderUnavailable')
                    : currentDraft.errorCode === 'CATALOGUE_MODEL_OVERFLOW'
                      ? t('conversations.replyDraftModelOverflow')
                      : currentDraft.errorCode === 'CATALOGUE_RETRIEVAL_FAILED'
                        ? t('conversations.replyDraftCatalogueUnavailable')
                        : t('conversations.replyDraftUnavailable')}</p>
                  {['BLOCKED', 'FAILED'].includes(currentDraft.status)
                    && currentDraft.errorCode !== 'CATALOGUE_MODEL_OVERFLOW'
                    && <LoadingButton className="secondary-button" type="button"
                    pending={generatingDraft} disabled={!latestInbound || generatingDraft} onClick={() => void generateDraft()}>
                    {t('conversations.replyDraftGenerate')}
                  </LoadingButton>}
                </div>}
                {currentDraft?.status === 'READY' && currentDraft.generatedText && !appliedDraft && <details className="reply-draft-available">
                  <summary>{t('conversations.replyDraftTitle')}</summary>
                  <p>{currentDraft.generatedText}</p>
                  {renderDraftSources(currentDraft.sources, t, formatDate)}
                </details>}
                {appliedDraft && <div className="reply-draft-applied">
                  <p role="status">{t('conversations.replyDraftApplied')}</p>
                  {appliedDraft.sources.length > 0 && <details className="reply-draft-sources">
                    <summary>{t('conversations.replyDraftSources')} ({appliedDraft.sources.length})</summary>
                    {renderDraftSourceList(appliedDraft.sources, t, formatDate)}
                  </details>}
                </div>}
              </div>}
              <FormField id="social-reply" className="reply-field" label={t('conversations.reply')} error={textError}>
                <textarea
                  autoComplete="off"
                  aria-describedby={textError ? 'social-reply-hint social-reply-error' : 'social-reply-hint'}
                  aria-invalid={Boolean(textError)}
                  aria-label={t('conversations.reply')}
                  disabled={!conversation.replyCapability.enabled && !copyOnly && !draftCopyOnly}
                  id="social-reply"
                  name="text"
                  onChange={(event) => {
                    const nextText = event.target.value;
                    if (restoringInitialDraft.current && initialReadyDraft && nextText === '') return;
                    editorTouched.current = true;
                    autoFilledDraftId.current = null;
                    setDraftReviewRequired(false);
                    if (pendingSubmission.current?.text !== nextText.trim()) pendingSubmission.current = null;
                    setText(nextText);
                    setTextError(null);
                  }}
                  onKeyDown={handleKeyDown}
                  placeholder={t('conversations.placeholder')}
                  ref={textareaRef}
                  rows={1}
                  value={text}
                />
              </FormField>
              {draftCopyOnly && <p className="reply-guidance" role="status">{t('conversations.replyDraftManualWindow')}</p>}
            </div>
            <div className="reply-composer-actions">
              <small className={text.length < 900 ? 'sr-only' : 'reply-counter'} id="social-reply-hint">{text.length >= 900 ? `${text.length}/${MAX_MESSAGE_LENGTH}` : t('conversations.newLineHint')}</small>
              {conversation.channel === 'INSTAGRAM' && conversation.replyCapability.enabled &&
                conversation.replyCapability.aiDraftSendAllowed && latestInbound && (
                <ReplyPhotos key={conversation.id} id={conversation.id} anchor={latestInbound.id}
                  recipient={conversation.participantUsername ? '@' + conversation.participantUsername : conversation.participantName ?? channel}
                  draftId={draftsEnabled && draftReady && currentDraft.sources.length ? currentDraft.id : null}
                  onSent={messages => {
                    keepThreadAtBottom.current = true;
                    messages.forEach(mergeMessage);
                    toast.show({ type: 'success', title: t('conversations.photoQueued') });
                  }} />
              )}
              {draftCopyOnly && <button className="text-button reply-start-manual" onClick={startManualReply} type="button">
                {t('conversations.replyDraftStartManual')}
              </button>}
              <LoadingButton
                className={copying ? 'primary-button' : 'primary-button reply-send'}
                disabled={(!conversation.replyCapability.enabled && !copying) || submitting}
                pending={submitting}
                pendingLabel={t('conversations.sending')}
                title={copying ? t('conversations.replyDraftCopy') : t('conversations.send')}
                type="submit"
              >
                {copying ? t('conversations.replyDraftCopy') : <>
                  <span className="sr-only">{t('conversations.send')}</span>
                  <svg viewBox="0 0 24 24" aria-hidden="true"><path d="m21 3-7 18-4-8-8-4 19-6ZM10 13 21 3" /></svg>
                </>}
              </LoadingButton>
            </div>
          </form>
        </div>
      </div>
    </>
  );
}

// Measure wrapped lines, including pasted text and drafts, up to the CSS limit.
function fitReply(field: HTMLTextAreaElement) {
  const scrollTop = field.scrollTop;
  field.style.height = 'auto';
  field.style.height = field.scrollHeight + 'px';
  field.scrollTop = scrollTop;
}

type ReplyDraftSource = NonNullable<ConversationDetailResponse['replyDrafts']>[number]['sources'][number];

function renderDraftSources(
  sources: ReplyDraftSource[],
  t: ReturnType<typeof useI18n>['t'],
  formatDate: ReturnType<typeof useI18n>['formatDate'],
) {
  if (sources.length === 0) return null;
  return <div className="reply-draft-sources">
    <strong>{t('conversations.replyDraftSources')}</strong>
    {renderDraftSourceList(sources, t, formatDate)}
  </div>;
}

function renderDraftSourceList(
  sources: ReplyDraftSource[],
  t: ReturnType<typeof useI18n>['t'],
  formatDate: ReturnType<typeof useI18n>['formatDate'],
) {
  return <ul>{sources.map((source) => <li key={source.productId}>
    <strong>{source.name}</strong> · {source.sku}
    {source.price && source.currency ? <> · {t('conversations.replyDraftPrice')}: {source.price} {source.currency}</> : null}
    {source.stockQuantity !== null ? <> · {t('conversations.replyDraftStock')}: {source.stockQuantity}</> : null}
    <small> · {t('conversations.replyDraftSourceUpdated')}: {formatDate(source.updatedAt)}</small>
  </li>)}</ul>;
}

function replyDisabledText(
  channel: ConversationDetailResponse['channel'],
  reason: ConversationDetailResponse['replyCapability']['reason'],
  t: ReturnType<typeof useI18n>['t'],
) {
  if (reason === 'TIKTOK_CAPABILITY_UNAVAILABLE') return t('conversations.tiktokCapabilityUnavailable');
  if (reason === 'TIKTOK_REPLY_NOT_PERMITTED') return t('conversations.tiktokReplyWindowExpired');
  if (reason === 'REPLY_WINDOW_EXPIRED') return t('conversations.replyWindowExpired');
  const channelName = channel === 'TIKTOK' ? t('conversations.channelTikTok') : t('conversations.channelInstagram');
  return reason === 'RECONNECT_REQUIRED'
    ? t('conversations.reconnectChannelToReply', { channel: channelName })
    : t('conversations.connectChannelToReply', { channel: channelName });
}

function deliveryErrorText(message: ConversationMessage, t: ReturnType<typeof useI18n>['t']) {
  if (message.delivery?.errorCode === 'INSTAGRAM_RECONNECT_REQUIRED') return t('conversations.reconnectInSettings');
  if (message.delivery?.errorCode === 'INSTAGRAM_RATE_LIMITED') return t('conversations.rateLimited');
  if (message.delivery?.errorCode === 'INSTAGRAM_REPLY_WINDOW_EXPIRED') return t('conversations.replyWindowExpired');
  if (message.delivery?.errorCode === 'INSTAGRAM_HUMAN_AGENT_UNAVAILABLE') return t('conversations.humanAgentUnavailable');
  if (message.delivery?.errorCode === 'TIKTOK_RECONNECT_REQUIRED') return t('conversations.tiktokReconnectInSettings');
  if (message.delivery?.errorCode === 'TIKTOK_RATE_LIMITED') return t('conversations.tiktokRateLimited');
  if (message.delivery?.errorCode === 'TIKTOK_REPLY_NOT_PERMITTED') return t('conversations.tiktokReplyWindowExpired');
  return t('conversations.retryLater');
}
