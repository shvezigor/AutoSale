'use client';

import type { Ref } from 'react';
import type { ConversationListResponse } from '../../../../packages/contracts/src/conversations';
import { ConversationAvatar } from './conversation-avatar';
import Link from 'next/link';
import { ConversationStatusMenu } from './conversation-status-menu';
import { useI18n } from '../i18n/i18n-provider';

interface ConversationListProps {
  conversations: ConversationListResponse['items'];
  listRef?: Ref<HTMLElement>;
  onOpen?: (link: HTMLAnchorElement) => void;
  status?: string;
  selectedId?: string | undefined;
}
export function ConversationList({ conversations, selectedId, status, listRef, onOpen }: ConversationListProps) {
  const { formatDate, t } = useI18n();
  if (conversations.length === 0) {
    return <p className="empty-list">{t('conversations.emptyList')}</p>;
  }

  return (
    <nav ref={listRef} aria-label={t('conversations.listLabel')} className="conversation-list">
      {conversations.map((conversation) => {
        const channelLabel = conversation.channel === 'FACEBOOK'
          ? t('conversations.channelFacebook')
          : conversation.channel === 'TIKTOK'
            ? t('conversations.channelTikTok')
            : t('conversations.channelInstagram');
        const name = conversation.participantName ??
          (conversation.participantUsername
            ? `@${conversation.participantUsername}`
            : conversation.channel === 'FACEBOOK'
              ? t('conversations.facebookCustomer')
              : conversation.channel === 'TIKTOK'
                ? t('conversations.tiktokCustomer')
                : t('conversations.instagramCustomer'));
        return (
          <div className="conversation-row-actions" data-conversation-id={conversation.id} key={conversation.id}>
            <Link
              prefetch={false}
              scroll={false}
              onClick={event => {
                if (event.defaultPrevented || event.button || event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return;
                onOpen?.(event.currentTarget);
              }}
              className="conversation-row"
              data-selected={conversation.id === selectedId}
              aria-current={conversation.id === selectedId ? 'page' : undefined}
              href={`/conversations/${conversation.id}${status ? `?status=${status.toLowerCase()}` : ""}`}
            >
              <ConversationAvatar name={name} src={conversation.participantAvatarUrl}
                alt={t('conversations.profilePhoto', { name })} />
              <span className="conversation-copy">
                <span className="conversation-line">
                  <strong title={name}>{name}</strong>
                  <time dateTime={conversation.lastMessageAt}>{formatDate(conversation.lastMessageAt, { hour: '2-digit', minute: '2-digit' })}</time>
                </span>
                <span className="conversation-preview">
                  {conversation.lastMessagePreview ?? t('conversations.instagramAttachment')}
                </span>
                <span className="conversation-channel-badge">{channelLabel}</span>
              </span>
            </Link>
            <ConversationStatusMenu id={conversation.id} name={name} workflowStatus={conversation.workflowStatus} statusVersion={conversation.statusVersion} />
          </div>
        );
      })}
    </nav>
  );
}
