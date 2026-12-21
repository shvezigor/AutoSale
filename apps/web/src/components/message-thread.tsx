'use client';

import type { ConversationDetailResponse } from '../../../../packages/contracts/src/conversations';
import { Fragment, memo } from 'react';
import { initials } from './conversation-initials';
import { useI18n } from '../i18n/i18n-provider';

export const MessageThread = memo(function MessageThread({
  conversation,
  onRetry,
  retryingMessageId,
}: {
  conversation: ConversationDetailResponse;
  onRetry?: (messageId: string) => void;
  retryingMessageId?: string | null;
}) {
  const { formatDate, t } = useI18n();
  const channel = conversation.channel === 'FACEBOOK'
    ? t('conversations.channelFacebook')
    : conversation.channel === 'TIKTOK'
      ? t('conversations.channelTikTok')
      : t('conversations.channelInstagram');
  const dateKey = (value: string) => formatDate(value, { year: 'numeric', month: '2-digit', day: '2-digit' });
  const today = dateKey(new Date().toISOString());
  const days = conversation.messages.map(message => dateKey(message.sourceTimestamp));
  const joinsPrevious = conversation.messages.map((message, index) => {
    const previous = conversation.messages[index - 1];
    if (!previous || days[index] !== days[index - 1] || previous.direction !== message.direction
      || previous.senderId !== message.senderId) return false;
    const gap = Date.parse(message.sourceTimestamp) - Date.parse(previous.sourceTimestamp);
    return gap >= 0 && gap <= 5 * 60_000;
  });
  const avatar = initials(conversation.participantName || conversation.participantUsername || channel);
  return (
    <ol className="message-thread" aria-label={t('conversations.messageHistory')}>
      {conversation.messages.map((message, index) => {
        const day = days[index];
        const startsDay = day !== days[index - 1];
        const continues = joinsPrevious[index + 1];
        const time = formatDate(message.sourceTimestamp, { hour: '2-digit', minute: '2-digit' });
        return <Fragment key={message.id}>
          {startsDay && <li className="day-label"><time dateTime={message.sourceTimestamp}>
            {day === today
              ? t('conversations.today')
              : formatDate(message.sourceTimestamp, { day: 'numeric', month: 'long', year: 'numeric' })}
          </time></li>}
        <li className="message-row" data-direction={message.direction} data-joined={joinsPrevious[index]} data-continues={Boolean(continues)}>
          {message.direction === 'INBOUND' && !continues && (
            conversation.participantAvatarUrl
              ? <img className="avatar" src={conversation.participantAvatarUrl} alt="" loading="lazy" />
              : <span className="avatar" aria-hidden="true">{avatar}</span>
          )}
          <article className="message-bubble" title={time}>
            <span className="sr-only">{message.direction === 'INBOUND' ? t('conversations.incoming') : t('conversations.outgoing')}</span>
            {message.text ? <p>{messageText(message.text)}</p> : null}
            {message.attachments.map((attachment) => {
              if (attachment.type === 'LINK' && attachment.mediaUrl) {
                return (
                  <a
                    className="message-attachment-link"
                    href={attachment.mediaUrl}
                    key={attachment.id}
                    rel="noreferrer"
                    target="_blank"
                  >
                    <svg viewBox="0 0 24 24" aria-hidden="true">
                      {conversation.channel === 'INSTAGRAM'
                        ? <><rect x="3" y="3" width="18" height="18" rx="5" /><circle cx="12" cy="12" r="4" /><circle cx="17.5" cy="6.5" r=".6" /></>
                        : <path d="M10 13a5 5 0 0 0 7 0l3-3a5 5 0 0 0-7-7l-2 2m3 6a5 5 0 0 0-7 0l-3 3a5 5 0 0 0 7 7l2-2" />}
                    </svg>
                    <span>{t('conversations.openChannelContent', { channel })}</span>
                    <svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 18 18 6M7 6h11v11" /></svg>
                  </a>
                );
              }
              if (attachment.type === 'UNSUPPORTED') {
                return <div className="attachment-placeholder" key={attachment.id}>{t('conversations.unsupportedChannelAttachment', { channel })}</div>;
              }
              if (attachment.type === 'VIDEO') {
                return attachment.copyStatus === 'COPIED' && attachment.mediaUrl ? (
                  <video
                    aria-label={t('conversations.channelVideo', { channel })}
                    className="message-media"
                    controls
                    key={attachment.id}
                    preload="metadata"
                    src={attachment.mediaUrl}
                  />
                ) : (
                  <div className="attachment-failure" key={attachment.id} role="status">
                    {t('conversations.attachmentFailed')}
                  </div>
                );
              }
              return attachment.copyStatus === 'COPIED' && attachment.mediaUrl ? (
                // The API URL is controlled by Sales AITO and never exposes provider or S3 credentials.
                <img
                  alt={t('conversations.channelAttachment', { channel })}
                  className="message-media"
                  height="220"
                  key={attachment.id}
                  loading="lazy"
                  src={attachment.mediaUrl}
                  width="280"
                />
              ) : (
                <div className="attachment-failure" key={attachment.id} role="status">
                  {t('conversations.attachmentFailed')}
                </div>
              );
            })}
          </article>
          <footer className={continues && !message.delivery ? 'sr-only' : 'message-meta'}>
            {message.delivery ? (
              <span className={`delivery-status delivery-${message.delivery.status.toLowerCase()}`} aria-live="polite">
                {deliveryLabel(message.delivery.status, message.delivery.errorCode, conversation.channel, t)}
              </span>
            ) : null}
            <time dateTime={message.sourceTimestamp}>{time}</time>
            {message.delivery?.status === 'FAILED' && message.delivery.retryAllowed && onRetry ? (
              <button
                className="message-retry text-button"
                disabled={retryingMessageId === message.id}
                onClick={() => onRetry(message.id)}
                type="button"
              >
                {retryingMessageId === message.id ? t('conversations.retrying') : t('conversations.retrySending')}
              </button>
            ) : null}
          </footer>
        </li>
        </Fragment>;
      })}
    </ol>
  );
});

const httpUrlPattern = /https?:\/\/[^\s<>"']+/gi;
const trailingPunctuationPattern = /[.,!?;:]+$/;

function messageText(text: string) {
  const content: Array<string | React.ReactElement> = [];
  let cursor = 0;

  for (const match of text.matchAll(httpUrlPattern)) {
    const rawUrl = match[0];
    const index = match.index;
    const trailing = rawUrl.match(trailingPunctuationPattern)?.[0] ?? '';
    const url = trailing ? rawUrl.slice(0, -trailing.length) : rawUrl;

    if (index > cursor) content.push(text.slice(cursor, index));
    content.push(
      <a className="message-text-link" href={url} key={`${index}:${url}`} rel="noopener noreferrer" target="_blank">
        {url}
      </a>,
    );
    if (trailing) content.push(trailing);
    cursor = index + rawUrl.length;
  }

  if (cursor < text.length) content.push(text.slice(cursor));
  return content.length > 0 ? content : text;
}

function deliveryLabel(
  status: NonNullable<ConversationDetailResponse['messages'][number]['delivery']>['status'],
  errorCode: NonNullable<ConversationDetailResponse['messages'][number]['delivery']>['errorCode'],
  channel: ConversationDetailResponse['channel'],
  t: ReturnType<typeof useI18n>['t'],
) {
  if (status === 'PENDING' || status === 'SENDING') return t('conversations.sending');
  if (status === 'SENT') return t('conversations.sent');
  if (status === 'UNKNOWN') return t('conversations.deliveryUnknown');
  if (errorCode === 'INSTAGRAM_RECONNECT_REQUIRED') return t('conversations.reconnectRequired');
  if (errorCode === 'INSTAGRAM_RATE_LIMITED') return t('conversations.rateLimited');
  if (errorCode === 'INSTAGRAM_REPLY_WINDOW_EXPIRED') return t('conversations.replyWindowExpiredShort');
  if (errorCode === 'INSTAGRAM_HUMAN_AGENT_UNAVAILABLE') return t('conversations.humanAgentUnavailableShort');
  if (errorCode === 'TIKTOK_RECONNECT_REQUIRED') return t('conversations.tiktokReconnectRequired');
  if (errorCode === 'TIKTOK_RATE_LIMITED') return t('conversations.tiktokRateLimited');
  if (errorCode === 'TIKTOK_REPLY_NOT_PERMITTED') return t('conversations.tiktokReplyWindowExpiredShort');
  if (errorCode === 'TIKTOK_DELIVERY_UNKNOWN') return t('conversations.deliveryUnknown');
  if (errorCode === 'TIKTOK_SEND_FAILED' && channel === 'TIKTOK') return t('conversations.tiktokSendFailed');
  return t('conversations.sendFailed');
}
