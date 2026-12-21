import type { ConversationDetailResponse } from '../../../../packages/contracts/src/conversations';
import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
import { I18nProvider } from '../i18n/i18n-provider';
import { MessageThread } from './message-thread';

const detail: ConversationDetailResponse = {
  id: '11111111-1111-4111-8111-111111111111',
  workflowStatus: 'ACTIVE', statusVersion: 0,
  channel: 'INSTAGRAM',
  participantName: 'Олена',
  participantUsername: 'olena',
  participantAvatarUrl: null,
  replyCapability: { enabled: true, aiDraftSendAllowed: true, reason: null },
  messages: [
    {
      id: '22222222-2222-4222-8222-222222222222',
      direction: 'INBOUND',
      senderId: 'ig-user-100',
      text: 'Хочу чорну модель 38 розміру',
      sourceTimestamp: '2026-08-26T08:00:00.123Z',
      attachments: [
        {
          id: '33333333-3333-4333-8333-333333333333',
          type: 'IMAGE',
          mediaUrl: '/api/media/33333333-3333-4333-8333-333333333333',
          copyStatus: 'COPIED',
        },
        {
          id: '44444444-4444-4444-8444-444444444444',
          type: 'IMAGE',
          mediaUrl: '/api/media/44444444-4444-4444-8444-444444444444',
          copyStatus: 'FAILED',
        },
        {
          id: '66666666-6666-4666-8666-666666666666',
          type: 'LINK',
          mediaUrl: 'https://www.instagram.com/reel/fictional',
          copyStatus: 'NOT_REQUIRED',
        },
        {
          id: '77777777-7777-4777-8777-777777777777',
          type: 'UNSUPPORTED',
          mediaUrl: null,
          copyStatus: 'NOT_REQUIRED',
        },
        {
          id: '88888888-8888-4888-8888-888888888888',
          type: 'VIDEO',
          mediaUrl: '/api/media/88888888-8888-4888-8888-888888888888',
          copyStatus: 'COPIED',
        },
      ],
      delivery: null,
    },
    {
      id: '55555555-5555-4555-8555-555555555555',
      direction: 'OUTBOUND',
      senderId: 'manager',
      text: 'Дякую, беремо замовлення в роботу',
      sourceTimestamp: '2026-08-26T08:02:00.000Z',
      attachments: [],
      delivery: { status: 'SENT', attempts: 1, errorCode: null, retryAllowed: false },
    },
  ],
};

describe('MessageThread', () => {
  it('groups messages by Kyiv calendar date instead of labeling old history as today', () => {
    const first = { ...detail.messages[0]!, id: 'day-a', sourceTimestamp: '2026-11-30T21:59:00.000Z' };
    const second = { ...first, id: 'day-b', sourceTimestamp: '2026-11-30T22:01:00.000Z' };
    const third = { ...second, id: 'day-c', sourceTimestamp: '2026-11-30T23:00:00.000Z' };
    const view = render(<MessageThread conversation={{ ...detail, messages: [first, second, third] }} />);
    expect([...view.container.querySelectorAll('.day-label')].map(item => item.textContent))
      .toEqual(['30 листопада 2026 р.', '1 грудня 2026 р.']);
    view.unmount();
  });

  it('joins only adjacent messages by the same sender within five minutes on the same Kyiv day', () => {
    const incoming = { ...detail.messages[0]!, attachments: [] };
    const messages = [
      { ...incoming, id: 'a', sourceTimestamp: '2026-11-30T21:54:00Z' },
      { ...incoming, id: 'b', sourceTimestamp: '2026-11-30T21:59:00Z' },
      { ...incoming, id: 'c', sourceTimestamp: '2026-11-30T22:00:00Z' },
      { ...incoming, id: 'd', sourceTimestamp: '2026-11-30T22:06:00Z' },
      { ...incoming, id: 'e', sourceTimestamp: '2026-11-30T22:07:00Z', senderId: 'another-user' },
      { ...incoming, id: 'f', sourceTimestamp: '2026-11-30T22:08:00Z', senderId: 'another-user', direction: 'OUTBOUND' as const },
    ];
    const { container, unmount } = render(<MessageThread conversation={{ ...detail, messages }} />);
    const rows = [...container.querySelectorAll('.message-row')];
    expect(rows.map(row => row.getAttribute('data-joined'))).toEqual(['false', 'true', 'false', 'false', 'false', 'false']);
    expect(rows[0]).toHaveAttribute('data-continues', 'true');
    expect(container.querySelectorAll('.message-row time')).toHaveLength(messages.length);
    expect(container.querySelectorAll('.message-row .avatar')).toHaveLength(4);
    unmount();
  });

  it('renders direction labels, localized times, text, media, and failure state', () => {
    render(<MessageThread conversation={detail} />);

    expect(screen.getByText('Вхідне')).toBeVisible();
    expect(screen.getByText('Вихідне')).toBeVisible();
    expect(screen.getByText('Хочу чорну модель 38 розміру')).toBeVisible();
    expect(screen.getByText(/11:00/)).toBeVisible();
    expect(screen.getAllByRole('img', { name: /вкладення з Instagram/i })).toHaveLength(1);
    expect(screen.getByLabelText('Відео з Instagram')).toHaveAttribute('controls');
    expect(screen.getByText('Не вдалося завантажити вкладення')).toBeVisible();
    expect(screen.getByRole('link', { name: 'Відкрити матеріал у Instagram' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/reel/fictional',
    );
    expect(screen.getByText('Непідтримуване вкладення Instagram')).toBeVisible();
  });

  it('translates message metadata but preserves message text', () => {
    render(<I18nProvider locale="en" authenticated><MessageThread conversation={detail} /></I18nProvider>);
    expect(screen.getByText('Incoming')).toBeVisible();
    expect(screen.getByText('Outgoing')).toBeVisible();
    expect(screen.getByText('Sent')).toBeVisible();
    expect(screen.getAllByText('Хочу чорну модель 38 розміру').at(-1)).toBeVisible();
  });

  it('renders an HTTP URL inside message text as a safe clickable link', () => {
    const conversation = {
      ...detail,
      messages: [{
        ...detail.messages[0]!,
        text: 'Подивіться https://www.instagram.com/p/fictional?igsh=test, будь ласка. Не відкривайте javascript:alert(1)',
        attachments: [],
      }],
    } satisfies ConversationDetailResponse;

    render(<MessageThread conversation={conversation} />);

    expect(screen.getByRole('link', { name: 'https://www.instagram.com/p/fictional?igsh=test' })).toHaveAttribute(
      'href',
      'https://www.instagram.com/p/fictional?igsh=test',
    );
    expect(screen.getByRole('link', { name: /instagram\.com/ })).toHaveAttribute('target', '_blank');
    expect(screen.queryByRole('link', { name: /javascript:/ })).not.toBeInTheDocument();
  });

  it('uses Facebook attachment labels for a Facebook conversation', () => {
    render(<MessageThread conversation={{ ...detail, channel: 'FACEBOOK' }} />);

    expect(screen.getByRole('link', { name: 'Відкрити матеріал у Facebook' })).toBeVisible();
    expect(screen.getByText('Непідтримуване вкладення Facebook')).toBeVisible();
    expect(screen.getByLabelText('Відео з Facebook')).toBeVisible();
  });

  it('uses TikTok attachment labels for a TikTok conversation', () => {
    render(<MessageThread conversation={{ ...detail, channel: 'TIKTOK' }} />);
    expect(screen.getByRole('link', { name: 'Відкрити матеріал у TikTok' })).toBeVisible();
    expect(screen.getByText('Непідтримуване вкладення TikTok')).toBeVisible();
    expect(screen.getByLabelText('Відео з TikTok')).toBeVisible();
  });

  it('shows TikTok-specific delivery failures and the shared retry action', () => {
    const failed = {
      ...detail.messages[1]!,
      delivery: {
        status: 'FAILED' as const,
        attempts: 2,
        errorCode: 'TIKTOK_RATE_LIMITED' as const,
        retryAllowed: true,
      },
    };
    render(<MessageThread conversation={{ ...detail, channel: 'TIKTOK', messages: [failed] }} onRetry={vi.fn()} />);

    expect(screen.getByText('TikTok тимчасово обмежив надсилання')).toBeVisible();
    expect(screen.getByRole('button', { name: 'Повторити надсилання' })).toHaveClass('text-button');
  });
});
