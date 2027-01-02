import type { ConversationDetailResponse } from '../../../../packages/contracts/src/conversations';
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { hydrateRoot } from 'react-dom/client';
import { renderToStaticMarkup } from 'react-dom/server';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({
  findPhotoProducts: vi.fn().mockResolvedValue({ items: [], more: false }),
  sendReplyPhotos: vi.fn(),
  createConversationReplyDraft: vi.fn(),
  refreshConversation: vi.fn(),
  retryConversationMessage: vi.fn(),
  sendConversationMessage: vi.fn(),
}));
const ConversationReplyApiErrorMock = vi.hoisted(() => class ConversationReplyApiError extends Error {
  constructor(message: string, public readonly status?: number) {
    super(message);
    this.name = 'ConversationReplyApiError';
  }
});
vi.mock('../api/conversation-replies', () => ({ ...api, ConversationReplyApiError: ConversationReplyApiErrorMock }));
vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { I18nProvider } from '../i18n/i18n-provider';
import { ConversationReplyApiError } from '../api/conversation-replies';
import { InboxScope, readThread } from './inbox-bookmarks';
import { ThreadReadingMemory, ThreadReadingProvider } from './thread-reading-memory';
import { SocialReplyComposer } from './social-reply-composer';
import { ToastProvider } from './toast-provider';

const conversation: ConversationDetailResponse = {
  id: '11111111-1111-4111-8111-111111111111',
  workflowStatus: 'ACTIVE', statusVersion: 0,
  channel: 'TIKTOK',
  participantName: 'Fictional TikTok Customer',
  participantUsername: 'fictional.customer',
  participantAvatarUrl: null,
  replyCapability: { enabled: true, aiDraftSendAllowed: true, reason: null },
  messages: [],
};

const pendingMessage = {
  id: '22222222-2222-4222-8222-222222222222',
  direction: 'OUTBOUND' as const,
  senderId: 'fictional-business',
  text: 'Ваше замовлення прийнято.',
  sourceTimestamp: '2026-10-04T09:00:00.000Z',
  attachments: [],
  delivery: { status: 'PENDING' as const, attempts: 0, errorCode: null, retryAllowed: false },
};

afterEach(() => {
  cleanup();
  vi.unstubAllGlobals();
  Object.values(api).forEach((mock) => mock.mockReset());
});

function renderComposer(initialConversation = conversation, canManageSettings = false, locale: 'uk' | 'en' = 'uk', draftsEnabled = false) {
  return render(
    <I18nProvider locale={locale} authenticated>
      <ToastProvider>
        <SocialReplyComposer canManageSettings={canManageSettings} initialConversation={initialConversation} draftsEnabled={draftsEnabled} />
      </ToastProvider>
    </I18nProvider>,
  );
}

describe('SocialReplyComposer', () => {
  function threadGeometry() {
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function(this: HTMLElement) {
      return this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * 80 : 0;
    });
    vi.spyOn(HTMLElement.prototype, 'offsetHeight', 'get').mockReturnValue(80);
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(200);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockReturnValue(1200);
  }
  const sample = (id: string, start: number, end: number) => ({
    ...conversation, id, olderCursor: start > 0 ? id + start : null,
    messages: Array.from({ length: end - start }, (_, i) => ({
      ...pendingMessage, id: id + (start + i), text: id + (start + i),
      sourceTimestamp: new Date(Date.UTC(2026, 10, 1, 10, start + i)).toISOString(),
    })),
  });
  const composer = (chat: ConversationDetailResponse) => (
    <I18nProvider locale="uk" authenticated><ToastProvider>
      <SocialReplyComposer key={chat.id} initialConversation={chat} canManageSettings={false} />
    </ToastProvider></I18nProvider>
  );

  it('restores each thread by message after a switch, including loaded pages and new arrivals', async ({ onTestFinished }) => {
    onTestFinished(() => { vi.restoreAllMocks(); });
    threadGeometry();
    const tree = (chat: ConversationDetailResponse) => <ThreadReadingProvider>{composer(chat)}</ThreadReadingProvider>;
    const view = render(tree(sample('A', 6, 12)));
    const thread = () => screen.getByRole('region', { name: 'Повідомлення' });
    api.refreshConversation.mockResolvedValueOnce(sample('A', 0, 6));
    await act(async () => fireEvent.click(view.container.querySelector('.thread-older')!));
    thread().scrollTop = 254;
    fireEvent.scroll(thread());
    view.rerender(tree(sample('B', 0, 12)));
    expect(thread().scrollTop).toBe(1200);
    thread().scrollTop = 486;
    fireEvent.scroll(thread());
    view.rerender(tree(sample('A', 7, 13)));
    expect(screen.getByText('A2')).toBeVisible();
    expect(screen.getByText('A12')).toBeVisible();
    expect(thread().scrollTop).toBe(254);
    expect(api.refreshConversation).toHaveBeenCalledTimes(1);
    fireEvent.click(view.container.querySelector('.thread-latest')!);
    view.rerender(tree(sample('B', 0, 12)));
    expect(thread().scrollTop).toBe(486);
    view.rerender(tree(sample('A', 7, 13)));
    expect(thread().scrollTop).toBe(1200);
    expect(view.container.querySelector('.thread-latest')).toBeNull();
  });

  it('keeps the last visible row through a mobile layout change on exit and re-entry', ({ onTestFinished }) => {
    onTestFinished(() => { vi.restoreAllMocks(); vi.unstubAllGlobals(); });
    threadGeometry();
    let resize = () => {};
    vi.stubGlobal('ResizeObserver', class {
      constructor(private notify: () => void) {}
      observe(node: Element) { if (node.classList.contains('thread-scroll')) resize = this.notify; }
      disconnect() {}
    });
    const tree = (id: string) => <ThreadReadingProvider>{composer(sample(id, 0, 12))}</ThreadReadingProvider>;
    const view = render(tree('A'));
    const thread = () => screen.getByRole('region', { name: 'Повідомлення' });
    thread().scrollTop = 254;
    fireEvent.scroll(thread());
    // Route changes can rewrap the message rows before layout cleanup.
    let shift = 100;
    vi.spyOn(HTMLElement.prototype, 'offsetTop', 'get').mockImplementation(function(this: HTMLElement) {
      return this.parentElement ? Array.from(this.parentElement.children).indexOf(this) * 80 + shift : 0;
    });
    view.rerender(tree('B'));
    view.rerender(tree('A'));
    expect(thread().scrollTop).toBe(354);
    fireEvent.scroll(thread());
    shift = 0;
    act(() => resize());
    expect(thread().scrollTop).toBe(254);
    thread().scrollTop = 90;
    fireEvent.scroll(thread());
    act(() => resize());
    expect(thread().scrollTop).toBe(90);
  });

  it('resumes older messages on pagehide and remount, then forgets a jump to latest', async ({ onTestFinished }) => {
    onTestFinished(() => { vi.restoreAllMocks(); sessionStorage.clear(); });
    threadGeometry();
    const scope = 'sales-aito:inbox:v1:demo:owner';
    const mount = () => render(<InboxScope value="demo:owner"><ThreadReadingProvider>
      {composer(sample('A', 6, 12))}
    </ThreadReadingProvider></InboxScope>);
    const thread = () => screen.getByRole('region', { name: 'Повідомлення' });
    api.refreshConversation.mockResolvedValue(sample('A', 0, 6));
    const first = mount();
    await act(async () => fireEvent.click(first.container.querySelector('.thread-older')!));
    thread().scrollTop = 340;
    fireEvent.scroll(thread());
    thread().scrollTop = 254; // Reload before the final scroll event.
    window.dispatchEvent(new Event('pagehide'));
    expect(readThread(scope, 'A')?.messageId).toBe('A2');
    expect(readThread(scope + '2', 'A')).toBeUndefined();
    fireEvent.scroll(thread());
    first.unmount();
    const second = mount();
    await waitFor(() => expect(thread().scrollTop).toBe(254));
    expect(api.refreshConversation).toHaveBeenCalledTimes(2);
    fireEvent.click(second.container.querySelector('.thread-latest')!);
    second.unmount();
    expect(readThread(scope, 'A')).toBeUndefined();
  });

  it('recovers an evicted history by cursor, retaining the bookmark through a failed request', async ({ onTestFinished }) => {
    onTestFinished(() => { vi.restoreAllMocks(); });
    threadGeometry();
    const memory = new Map([['A', { messageId: 'A2', offset: -14, timestamp: '2026-11-01T10:02:00Z' }]]);
    api.refreshConversation.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(sample('A', 0, 6));
    const view = render(<ThreadReadingMemory.Provider value={memory}>{composer(sample('A', 6, 12))}</ThreadReadingMemory.Provider>);
    await waitFor(() => expect(view.container.querySelector('.thread-older')).toHaveAttribute('aria-busy', 'false'));
    await act(async () => fireEvent.click(view.container.querySelector('.thread-older')!));
    expect(api.refreshConversation).toHaveBeenLastCalledWith('A', 'A6');
    expect(screen.getByRole('region', { name: 'Повідомлення' }).scrollTop).toBe(254);
  });

  it('offers the ready draft product without sending and preserves text on explicit photo send', async ({ onTestFinished }) => {
    // jsdom does not implement modal dialog methods.
    const proto = HTMLDialogElement.prototype;
    const methods = { showModal: proto.showModal, close: proto.close };
    proto.showModal = function () { this.open = true; };
    proto.close = function () { this.open = false; };
    onTestFinished(() => { Object.assign(proto, methods); });
    const inbound = { ...pendingMessage, direction: 'INBOUND' as const, delivery: null };
    const product = { id: crypto.randomUUID(), name: 'Demo test', sku: 'SKU-DEMO',
      updatedAt: new Date().toISOString(), photos: [1, 2].map(() => '/api/catalogue/photos/' + crypto.randomUUID()) };
    const draft = { id: crypto.randomUUID(), conversationId: conversation.id, anchorMessageId: inbound.id,
      triggerSource: 'AUTOMATIC' as const, availableAt: product.updatedAt, status: 'READY' as const, outcome: 'ANSWER' as const,
      generatedText: 'Demo draft', finalText: null, sources: [{ productId: product.id, name: product.name, sku: product.sku,
        variants: {}, price: null, currency: null, stockQuantity: null, updatedAt: product.updatedAt }], errorCode: null,
      createdAt: product.updatedAt, updatedAt: product.updatedAt };
    api.findPhotoProducts.mockResolvedValue({ items: [product], more: false });
    api.sendReplyPhotos.mockResolvedValue([]);
    const chat = { ...conversation, channel: 'INSTAGRAM' as const, messages: [inbound], replyDrafts: [draft] };
    api.refreshConversation.mockResolvedValue(chat);
    renderComposer(chat, false, 'uk', true);
    fireEvent.click(await screen.findByRole('button', { name: /AI пропонує фото/ }));
    fireEvent.click(await screen.findByText('Demo test', { selector: 'button strong' }));
    const submit = screen.getByRole('button', { name: 'Надіслати фото' });
    expect(submit).toBeDisabled();
    const first = screen.getByRole('button', { name: 'Фото 1' });
    const second = screen.getByRole('button', { name: 'Фото 2' });
    fireEvent.click(first);
    fireEvent.click(second);
    fireEvent.click(first);
    expect(second).toHaveTextContent('1');
    fireEvent.click(first);
    expect(first).toHaveTextContent('2');
    expect(first).toHaveAttribute('aria-description', 'Порядок надсилання — 2');
    expect(api.sendReplyPhotos).not.toHaveBeenCalled();
    fireEvent.click(submit);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(api.sendReplyPhotos).toHaveBeenCalledWith(chat.id, { productId: product.id, updatedAt: product.updatedAt,
      anchorMessageId: inbound.id, photos: [1, 0].map(index => ({ path: product.photos[index], idempotencyKey: expect.any(String) })) });
    expect(api.sendConversationMessage).not.toHaveBeenCalled();
    expect(screen.getByRole('textbox', { name: 'Відповідь' })).toHaveValue('Demo draft');
  });

  it('prefetches one page at a time, holds the first existing row and jumps to the latest', async () => {
    let nearTop!: () => void;
    vi.stubGlobal('IntersectionObserver', class {
      constructor(callback: (entries: { isIntersecting: boolean }[]) => void, options: IntersectionObserverInit) {
        expect(options.rootMargin).toContain('900px');
        nearTop = () => callback([{ isIntersecting: true }]);
      }
      observe() {}
      disconnect() {}
    });
    const first = { ...pendingMessage, text: 'First visible' };
    const chat = { ...conversation, messages: [first], olderCursor: first.id };
    const older = { ...first, id: crypto.randomUUID(), text: 'Earlier' };
    api.refreshConversation.mockResolvedValueOnce({ ...chat, messages: [older], olderCursor: null });
    const { container } = renderComposer(chat);
    const thread = screen.getByRole('region', { name: 'Повідомлення' });
    const row = container.querySelector('.message-row')!;
    const added = () => container.querySelectorAll('.message-row').length > 1;
    Object.defineProperties(thread, {
      scrollHeight: { get: () => added() ? 2300 : 2000 }, clientHeight: { value: 400 },
    });
    Object.defineProperty(row, 'offsetTop', { get: () => added() ? 344 : 44 });
    thread.scrollTop = 1600;
    fireEvent.scroll(thread);
    thread.scrollTop = 200;
    fireEvent.scroll(thread);
    await act(async () => { nearTop(); nearTop(); });
    expect(api.refreshConversation).toHaveBeenCalledTimes(1);
    expect(api.refreshConversation).toHaveBeenCalledWith(chat.id, first.id);
    expect(screen.getByText('Earlier')).toBeVisible();
    expect(thread.scrollTop).toBe(500);
    fireEvent.click(screen.getByRole('button', { name: 'До останніх повідомлень' }));
    expect(thread.scrollTop).toBe(2300);
    expect(thread).toHaveFocus();
    expect(screen.queryByRole('button', { name: 'Показати попередні повідомлення' })).toBeNull();
  });

  it('keeps the conversation visible on history failure and retries on demand', async () => {
    const chat = { ...conversation, messages: [pendingMessage], olderCursor: pendingMessage.id };
    api.refreshConversation.mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ ...chat, olderCursor: null, messages: [{ ...pendingMessage, id: crypto.randomUUID(), text: 'Earlier' }] });
    renderComposer(chat);
    fireEvent.click(screen.getByRole('button', { name: 'Показати попередні повідомлення' }));
    const retry = await screen.findByRole('button', { name: /Не вдалося завантажити/ });
    expect(screen.getByText(pendingMessage.text)).toBeVisible();
    fireEvent.click(retry);
    expect(await screen.findByText('Earlier')).toBeVisible();
    expect(api.refreshConversation).toHaveBeenCalledTimes(2);
  });

  it('follows delayed media before resize delivery and respects scrolling up', () => {
    let resizeThread: () => void = () => { throw new Error('Missing thread observer'); };
    vi.stubGlobal('ResizeObserver', class {
      constructor(private resize: () => void) {}
      observe(node: Element) {
        if (node.classList.contains('thread-scroll')) resizeThread = this.resize;
      }
      disconnect() {}
    });
    const { container } = renderComposer();
    const thread = container.querySelector<HTMLElement>('.thread-scroll')!;
    let height = 1200;
    let top = 0;
    Object.defineProperties(thread, {
      scrollHeight: { get: () => height },
      clientHeight: { value: 400 },
      scrollTop: { get: () => top, set: (v: number) => { top = Math.min(v, height - 400); } },
    });
    resizeThread();
    expect(top).toBe(800);
    // Media grows between setting scrollTop and receiving its queued scroll event.
    height += 570;
    fireEvent.scroll(thread);
    resizeThread();
    expect(top).toBe(1370);
    thread.scrollTop = 900;
    fireEvent.scroll(thread);
    height += 300;
    resizeThread();
    expect(top).toBe(900);
    thread.scrollTop = height;
    fireEvent.scroll(thread);
    height += 100;
    resizeThread();
    expect(top).toBe(1770);
  });

  it('refreshes on return without clearing unsent text and ignores events after unmount', async () => {
    const visible = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      api.refreshConversation.mockResolvedValue({ ...conversation, messages: [pendingMessage] });
      const { unmount } = renderComposer();
      const editor = screen.getByRole('textbox');
      fireEvent.change(editor, { target: { value: 'Fictional reply' } });
      fireEvent(document, new Event('visibilitychange'));
      expect(api.refreshConversation).not.toHaveBeenCalled();
      visible.mockReturnValue('visible');
      fireEvent(document, new Event('visibilitychange'));
      await screen.findByText(pendingMessage.text);
      expect(editor).toHaveValue('Fictional reply');
      unmount();
      fireEvent(document, new Event('visibilitychange'));
      expect(api.refreshConversation).toHaveBeenCalledTimes(1);
    } finally { visible.mockRestore(); }
  });

  it.each([['uk', 'Згорнути', 'Розгорнути', 'Відповідь'], ['en', 'Collapse', 'Expand', 'Reply']] as const)(
    'preserves text and validation through keyboard collapse/expand in %s', async (locale, collapse, expand, label) => {
      renderComposer(conversation, false, locale);
      const editor = screen.getByRole('textbox', { name: label });
      expect(editor).toHaveAttribute('rows', '1');
      fireEvent.change(editor, { target: { value: 'Fictional unsent answer' } });
      const toggle = screen.getByRole('button', { name: collapse });
      toggle.focus();
      fireEvent.click(toggle);
      expect(toggle).toHaveAttribute('aria-expanded', 'false');
      expect(toggle).toHaveFocus();
      expect(screen.queryByRole('textbox', { name: label })).not.toBeInTheDocument();
      expect(editor).toHaveValue('Fictional unsent answer');
      expect(api.sendConversationMessage).not.toHaveBeenCalled();
      fireEvent.click(screen.getByRole('button', { name: expand }));
      await waitFor(() => expect(editor).toHaveFocus());
      expect(editor).toHaveValue('Fictional unsent answer');
      fireEvent.change(editor, { target: { value: '' } });
      fireEvent.submit(editor.closest('form')!);
      expect(editor).toHaveAttribute('aria-invalid', 'true');
      fireEvent.click(toggle);
      fireEvent.click(toggle);
      expect(editor).toHaveAttribute('aria-invalid', 'true');
      expect(screen.getByRole('alert')).toBeVisible();
      fireEvent.change(editor, { target: { value: 'Corrected fictional answer' } });
      expect(editor).toHaveAttribute('aria-invalid', 'false');
    },
  );

  it('preserves the AI draft link and copy-only boundary after collapsing', async () => {
    const inbound = { ...pendingMessage, direction: 'INBOUND' as const, delivery: null };
    const draft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:10.000Z', status: 'READY' as const, outcome: 'ANSWER' as const,
      generatedText: 'Fictional AI draft', finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:11.000Z',
    };
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    renderComposer({ ...conversation, channel: 'INSTAGRAM', messages: [inbound], replyDrafts: [draft],
      replyCapability: { enabled: true, aiDraftSendAllowed: false, reason: null } }, false, 'uk', true);
    fireEvent.click(screen.getByRole('button', { name: 'Згорнути' }));
    expect(screen.queryByRole('button', { name: 'Копіювати текст' })).not.toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Розгорнути' }));
    fireEvent.click(screen.getByRole('button', { name: 'Копіювати текст' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(draft.generatedText));
    expect(api.sendConversationMessage).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: 'Надіслати' })).not.toBeInTheDocument();
  });

  it.each([
    ['CATALOGUE_MODEL_OVERFLOW', 'uk', 'Знайдено забагато варіантів моделі. Уточніть запит клієнта.'],
    ['CATALOGUE_RETRIEVAL_FAILED', 'en', 'Catalogue search is temporarily unavailable. Try again later.'],
    ['PROVIDER_UNAVAILABLE', 'uk', 'AI-сервіс тимчасово недоступний. Спробуйте пізніше або дайте відповідь вручну.'],
    ['PROVIDER_UNAVAILABLE', 'en', 'The AI service is temporarily unavailable. Try again later or reply manually.'],
  ] as const)('shows a localized %s draft failure without raw database details', (errorCode, locale, expected) => {
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Покажіть модель Регіон', delivery: null };
    const draft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'MANUAL' as const,
      availableAt: '2026-10-05T10:00:10.000Z',
      status: errorCode === 'CATALOGUE_MODEL_OVERFLOW' ? 'BLOCKED' as const : 'FAILED' as const,
      outcome: null, generatedText: null, finalText: null, sources: [], errorCode,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:11.000Z',
    };
    renderComposer({ ...conversation, messages: [inbound], replyDrafts: [draft] }, false, locale, true);
    expect(screen.getByText(expected)).toBeVisible();
    if (errorCode === 'PROVIDER_UNAVAILABLE') {
      expect(screen.getByRole('textbox', { name: locale === 'uk' ? 'Відповідь' : 'Reply' })).toBeEnabled();
      expect(api.createConversationReplyDraft).not.toHaveBeenCalled();
    }
  });
  it('includes the latest ready draft in the initial server-rendered editor', () => {
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Покажіть моделі Регіон', delivery: null };
    const draft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:10.000Z', status: 'READY' as const, outcome: 'ANSWER' as const,
      generatedText: 'Можу запропонувати моделі Регіон.', finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:11.000Z',
    };

    const markup = renderToStaticMarkup(
      <I18nProvider locale="uk" authenticated>
        <ToastProvider>
          <SocialReplyComposer canManageSettings={false}
            initialConversation={{ ...conversation, messages: [inbound], replyDrafts: [draft] }} draftsEnabled />
        </ToastProvider>
      </I18nProvider>,
    );

    expect(markup).toContain('<textarea');
    expect(markup).toContain('>Можу запропонувати моделі Регіон.</textarea>');
  });

  it('restores the controlled ready draft after Chrome restores an empty textarea during reload', async () => {
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Покажіть моделі Регіон', delivery: null };
    const draft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:10.000Z', status: 'READY' as const, outcome: 'ANSWER' as const,
      generatedText: 'Можу запропонувати моделі Регіон.', finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:11.000Z',
    };
    const element = <I18nProvider locale="uk" authenticated>
      <ToastProvider>
        <SocialReplyComposer canManageSettings={false}
          initialConversation={{ ...conversation, messages: [inbound], replyDrafts: [draft] }} draftsEnabled />
      </ToastProvider>
    </I18nProvider>;
    const container = document.createElement('div');
    container.innerHTML = renderToStaticMarkup(element);
    document.body.append(container);
    const root = hydrateRoot(container, element);
    try {
      await act(async () => {});
      const hydratedEditor = container.querySelector('textarea');
      expect(hydratedEditor).not.toBeNull();
      hydratedEditor!.value = '';
      expect(hydratedEditor).toHaveValue('');
      await act(async () => new Promise((resolve) => window.setTimeout(resolve, 200)));
      expect(container.querySelector('textarea')).toHaveValue(draft.generatedText);
    } finally {
      await act(async () => root.unmount());
      container.remove();
    }
  });

  it('automatically fills a ready draft without sending and links it on explicit send', async () => {
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Чи є товар?', delivery: null };
    const draft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:00.000Z', status: 'READY' as const, outcome: 'CLARIFY' as const,
      generatedText: 'Який товар вас цікавить?', finalText: null, sources: [{
        productId: '77777777-7777-4777-8777-777777777777',
        sku: 'AUTO-TEST-001',
        name: 'Тестові двері Регіон',
        variants: {},
        price: '2420',
        currency: 'UAH',
        stockQuantity: 3,
        updatedAt: '2026-10-05T09:00:00.000Z',
      }], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
    };
    api.sendConversationMessage.mockResolvedValue(pendingMessage);
    api.refreshConversation.mockResolvedValue({ ...conversation, messages: [inbound], replyDrafts: [draft] });
    renderComposer({ ...conversation, messages: [inbound], replyDrafts: [draft] }, false, 'uk', true);

    const editor = await screen.findByRole('textbox', { name: 'Відповідь' });
    expect(editor).toHaveValue('Який товар вас цікавить?');
    expect(screen.queryByText('Який товар вас цікавить?', { selector: 'p' })).not.toBeInTheDocument();
    expect(screen.getByText(/Чернетку автоматично додано/)).toBeVisible();
    const sources = screen.getByText('Джерела з каталогу (1)').closest('details');
    expect(sources).not.toHaveAttribute('open');
    expect(api.sendConversationMessage).not.toHaveBeenCalled();
    expect(api.createConversationReplyDraft).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    await waitFor(() => expect(api.sendConversationMessage).toHaveBeenCalledWith(conversation.id,
      expect.objectContaining({ text: 'Який товар вас цікавить?', draftId: draft.id })));
  });

  it('offers copy and a fresh manual editor when an Instagram AI draft is outside the standard window', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Fictional question', delivery: null };
    const draft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:10.000Z', status: 'READY' as const, outcome: 'CLARIFY' as const,
      generatedText: 'Який товар вас цікавить?', finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:11.000Z',
    };
    const oldConversation = { ...conversation, channel: 'INSTAGRAM' as const,
      replyCapability: { enabled: true, reason: null, aiDraftSendAllowed: false },
      messages: [inbound], replyDrafts: [draft] };
    api.sendConversationMessage.mockResolvedValue(pendingMessage);
    renderComposer(oldConversation, false, 'uk', true);

    const editor = screen.getByRole('textbox', { name: 'Відповідь' });
    expect(editor).toHaveValue(draft.generatedText);
    expect(screen.getByText(/AI-чернетку не можна надсилати після 24 годин/)).toBeVisible();
    expect(screen.queryByRole('button', { name: 'Надіслати' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Копіювати текст' })).toBeVisible();
    expect(api.sendConversationMessage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Копіювати текст' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith(draft.generatedText));
    expect(api.sendConversationMessage).not.toHaveBeenCalled();

    fireEvent.click(screen.getByRole('button', { name: 'Написати вручну' }));
    expect(editor).toHaveValue('');
    fireEvent.change(editor, { target: { value: 'Ручна відповідь після перевірки.' } });
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    await waitFor(() => expect(api.sendConversationMessage).toHaveBeenCalledWith(conversation.id,
      expect.objectContaining({ text: 'Ручна відповідь після перевірки.' })));
    expect(api.sendConversationMessage.mock.calls[0]?.[1]).not.toHaveProperty('draftId');
  });

  it('preserves a stale submitted draft but requires a manager edit before another send', async () => {
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Покажіть моделі Регіон', delivery: null };
    const draft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:00.000Z', status: 'READY' as const, outcome: 'ANSWER' as const,
      generatedText: 'Можу запропонувати моделі Регіон.', finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
    };
    const staleDraft = { ...draft, status: 'STALE' as const, errorCode: 'SOURCE_CHANGED' as const,
      updatedAt: '2026-10-05T10:01:00.000Z' };
    api.sendConversationMessage.mockRejectedValueOnce(new ConversationReplyApiError('conflict', 409));
    api.refreshConversation.mockResolvedValue({ ...conversation, messages: [inbound], replyDrafts: [staleDraft] });
    renderComposer({ ...conversation, messages: [inbound], replyDrafts: [draft] }, false, 'uk', true);

    const editor = await screen.findByRole('textbox', { name: 'Відповідь' });
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));

    await screen.findAllByText(/Чернетка більше неактуальна/);
    expect(editor).toHaveValue(draft.generatedText);
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    expect(api.sendConversationMessage).toHaveBeenCalledTimes(1);

    fireEvent.change(editor, { target: { value: `${draft.generatedText} Перевірено.` } });
    api.sendConversationMessage.mockResolvedValueOnce(pendingMessage);
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    await waitFor(() => expect(api.sendConversationMessage).toHaveBeenCalledTimes(2));
    expect(api.sendConversationMessage).toHaveBeenLastCalledWith(conversation.id, {
      text: `${draft.generatedText} Перевірено.`, idempotencyKey: expect.any(String),
    });
  });

  it('prefers a ready automatic draft over newer failed attempts for the same inbound message', async () => {
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Чи є товар?', delivery: null };
    const ready = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:10.000Z', status: 'READY' as const, outcome: 'CLARIFY' as const,
      generatedText: 'Уточніть, будь ласка, який саме товар вас цікавить.', finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:11.000Z',
    };
    const blocked = {
      ...ready,
      id: '66666666-6666-4666-8666-666666666666',
      triggerSource: 'MANUAL' as const,
      status: 'BLOCKED' as const,
      outcome: null,
      generatedText: null,
      errorCode: 'UNGROUNDED_CLAIM' as const,
      createdAt: '2026-10-05T10:01:00.000Z',
      updatedAt: '2026-10-05T10:01:01.000Z',
    };
    api.refreshConversation.mockResolvedValue({ ...conversation, messages: [inbound], replyDrafts: [blocked, ready] });

    renderComposer({ ...conversation, messages: [inbound], replyDrafts: [blocked, ready] }, false, 'uk', true);

    expect((await screen.findAllByText(ready.generatedText))[0]).toBeVisible();
    expect(screen.getByRole('textbox', { name: 'Відповідь' })).toHaveValue(ready.generatedText);
    expect(screen.queryByRole('button', { name: 'Спробувати ще раз' })).not.toBeInTheDocument();
  });

  it('never replaces or reinserts text after the manager touched the editor', async () => {
    const inbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Чи є товар?', delivery: null };
    const queued = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: inbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:10.000Z', status: 'QUEUED' as const, outcome: null,
      generatedText: null, finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:00.000Z',
    };
    const ready = { ...queued, status: 'READY' as const, outcome: 'CLARIFY' as const,
      generatedText: 'Автоматична відповідь', updatedAt: '2026-10-05T10:00:11.000Z' };
    const { rerender } = renderComposer({ ...conversation, messages: [inbound], replyDrafts: [queued] }, false, 'uk', true);
    const editor = screen.getByRole('textbox', { name: 'Відповідь' });
    fireEvent.change(editor, { target: { value: 'Мій текст' } });
    fireEvent.change(editor, { target: { value: '' } });

    rerender(
      <I18nProvider locale="uk" authenticated>
        <ToastProvider>
          <SocialReplyComposer canManageSettings={false}
            initialConversation={{ ...conversation, messages: [inbound], replyDrafts: [ready] }} draftsEnabled />
        </ToastProvider>
      </I18nProvider>,
    );

    await screen.findByText('Автоматична відповідь');
    expect(editor).toHaveValue('');
  });

  it('replaces an untouched automatic draft when a newer inbound message receives a ready draft', async () => {
    const firstInbound = { ...pendingMessage, id: '33333333-3333-4333-8333-333333333333',
      direction: 'INBOUND' as const, text: 'Покажіть товар', delivery: null };
    const secondInbound = { ...firstInbound, id: '44444444-4444-4444-8444-444444444444',
      text: 'Покажіть моделі Регіон', sourceTimestamp: '2026-10-04T09:01:00.000Z' };
    const firstDraft = {
      id: '55555555-5555-4555-8555-555555555555', conversationId: conversation.id,
      anchorMessageId: firstInbound.id, triggerSource: 'AUTOMATIC' as const,
      availableAt: '2026-10-05T10:00:10.000Z', status: 'READY' as const, outcome: 'CLARIFY' as const,
      generatedText: 'Який товар вас цікавить?', finalText: null, sources: [], errorCode: null,
      createdAt: '2026-10-05T10:00:00.000Z', updatedAt: '2026-10-05T10:00:11.000Z',
    };
    const secondDraft = { ...firstDraft, id: '66666666-6666-4666-8666-666666666666',
      anchorMessageId: secondInbound.id, outcome: 'ANSWER' as const,
      generatedText: 'Можу запропонувати моделі Регіон.', createdAt: '2026-10-05T10:01:00.000Z',
      updatedAt: '2026-10-05T10:01:11.000Z' };
    const { rerender } = renderComposer({ ...conversation, messages: [firstInbound], replyDrafts: [firstDraft] }, false, 'uk', true);
    const editor = await screen.findByRole('textbox', { name: 'Відповідь' });
    expect(editor).toHaveValue(firstDraft.generatedText);

    rerender(
      <I18nProvider locale="uk" authenticated>
        <ToastProvider>
          <SocialReplyComposer canManageSettings={false}
            initialConversation={{ ...conversation, messages: [firstInbound, secondInbound], replyDrafts: [secondDraft, firstDraft] }} draftsEnabled />
        </ToastProvider>
      </I18nProvider>,
    );

    await waitFor(() => expect(editor).toHaveValue(secondDraft.generatedText));
  });

  it('offers copy-only draft handling for Facebook without an API send', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined);
    vi.stubGlobal('navigator', { clipboard: { writeText } });
    renderComposer({ ...conversation, channel: 'FACEBOOK',
      replyCapability: { enabled: false, aiDraftSendAllowed: false, reason: 'CHANNEL_READ_ONLY' } }, false, 'en', true);
    fireEvent.change(screen.getByRole('textbox', { name: 'Reply' }), { target: { value: 'Hello there' } });
    fireEvent.click(screen.getByRole('button', { name: 'Copy text' }));
    await waitFor(() => expect(writeText).toHaveBeenCalledWith('Hello there'));
    expect(api.sendConversationMessage).not.toHaveBeenCalled();
  });

  it('sends a TikTok reply and reuses the same idempotency key after an uncertain browser failure', async () => {
    vi.stubGlobal('crypto', { randomUUID: () => '44444444-4444-4444-8444-444444444444' });
    api.sendConversationMessage
      .mockRejectedValueOnce(new Error('connection reset'))
      .mockResolvedValueOnce(pendingMessage);
    api.refreshConversation.mockResolvedValue({ ...conversation, messages: [pendingMessage] });
    renderComposer();

    fireEvent.change(screen.getByRole('textbox', { name: 'Відповідь' }), {
      target: { value: 'Ваше замовлення прийнято.' },
    });
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    await screen.findByText('Спробуйте ще раз. Текст повідомлення збережено.');
    expect(screen.getByRole('textbox', { name: 'Відповідь' })).toHaveValue('Ваше замовлення прийнято.');

    fireEvent.click(screen.getByRole('button', { name: 'Надіслати' }));
    await waitFor(() => expect(api.sendConversationMessage).toHaveBeenCalledTimes(2));
    expect(api.sendConversationMessage).toHaveBeenNthCalledWith(1, conversation.id, {
      text: 'Ваше замовлення прийнято.', idempotencyKey: '44444444-4444-4444-8444-444444444444',
    });
    expect(api.sendConversationMessage).toHaveBeenNthCalledWith(2, conversation.id, {
      text: 'Ваше замовлення прийнято.', idempotencyKey: '44444444-4444-4444-8444-444444444444',
    });
    expect(await screen.findByText('Надсилається…', { selector: '.delivery-status' })).toBeVisible();
  });

  it('explains unavailable TikTok sending and links owners to channel settings', () => {
    renderComposer({
      ...conversation,
      replyCapability: { enabled: false, aiDraftSendAllowed: false, reason: 'TIKTOK_CAPABILITY_UNAVAILABLE' },
    }, true);

    expect(screen.getByRole('textbox', { name: 'Відповідь' })).toBeDisabled();
    expect(screen.getByText(/дозвіл на надсилання відповідей TikTok/i)).toBeVisible();
    expect(screen.getByRole('link', { name: 'Налаштувати TikTok' })).toHaveAttribute('href', '/settings?tab=social');
  });

  it('shows reconnect and reply-window guidance in English', () => {
    const { rerender } = renderComposer({
      ...conversation,
      replyCapability: { enabled: false, aiDraftSendAllowed: false, reason: 'RECONNECT_REQUIRED' },
    }, false, 'en');
    expect(screen.getByText(/reconnect TikTok/i)).toBeVisible();

    rerender(
      <I18nProvider locale="en" authenticated>
        <ToastProvider>
          <SocialReplyComposer
            canManageSettings={false}
            initialConversation={{
              ...conversation,
              replyCapability: { enabled: false, aiDraftSendAllowed: false, reason: 'TIKTOK_REPLY_NOT_PERMITTED' },
            }}
          />
        </ToastProvider>
      </I18nProvider>,
    );
    expect(screen.getByText(/48-hour TikTok reply window/i)).toBeVisible();
  });
});
