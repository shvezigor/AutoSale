import type { ConversationListResponse } from '../../../../packages/contracts/src/conversations';
import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

const api = vi.hoisted(() => ({ refreshConversationList: vi.fn(), refreshConversationStatusCounts: vi.fn() }));
const navigation = vi.hoisted(() => ({ pathname: '/conversations/11111111-1111-4111-8111-111111111111' }));
vi.mock('../api/conversation-replies', () => api);
vi.mock('next/navigation', () => ({ usePathname: () => navigation.pathname, useSearchParams: () => new URLSearchParams(), useRouter: () => ({ refresh: vi.fn() }) }));

import { ConversationTriageProvider } from './conversation-triage-context';
import { InboxScope, readList } from './inbox-bookmarks';
import { LiveConversationList } from './live-conversation-list';

const initial: ConversationListResponse['items'] = [{
  id: '11111111-1111-4111-8111-111111111111',
  workflowStatus: 'ACTIVE', statusVersion: 0, channel: 'INSTAGRAM', participantName: 'Олена', participantUsername: 'olena',
  participantAvatarUrl: null, lastMessagePreview: 'Старе повідомлення',
  lastMessageAt: '2026-09-07T12:00:00.000Z',
}];

afterEach(() => {
  cleanup();
  vi.useRealTimers();
  api.refreshConversationList.mockReset();
  navigation.pathname = '/conversations/' + initial[0]!.id;
});

describe('LiveConversationList', () => {
  it('rebuilds a deep list on remount and follows the same row when a new item arrives', async ({ onTestFinished }) => {
    onTestFinished(() => { vi.restoreAllMocks(); sessionStorage.clear(); });
    navigation.pathname = '/conversations';
    const rows = Array.from({ length: 10 }, (_, index) => ({ ...initial[0]!, id: 'demo-' + index }));
    const scope = 'sales-aito:inbox:v1:demo:owner';
    vi.spyOn(Element.prototype, 'clientHeight', 'get').mockReturnValue(160);
    vi.spyOn(Element.prototype, 'scrollHeight', 'get').mockImplementation(function(this: Element) {
      return this.children.length * 80;
    });
    vi.spyOn(Element.prototype, 'getBoundingClientRect').mockImplementation(function(this: Element) {
      const list = this.parentElement;
      if (!list || !this.hasAttribute('data-conversation-id')) return new DOMRect();
      return new DOMRect(0, Array.from(list.children).indexOf(this) * 80 - list.scrollTop, 300, 80);
    });
    const mount = (items: typeof rows, nextCursor: string | null) => render(<InboxScope value="demo:owner">
      <ConversationTriageProvider initialPage={{ items, nextCursor }} initialCounts={{ ACTIVE: 11, CLOSED: 0, INACTIVE: 0 }}>
        <LiveConversationList />
      </ConversationTriageProvider>
    </InboxScope>);
    const first = mount(rows, null);
    const list = screen.getByRole('navigation');
    list.scrollTop = 413;
    fireEvent.scroll(list);
    window.dispatchEvent(new Event('pagehide'));
    expect(readList(scope, 'ACTIVE')).toMatchObject({ id: 'demo-5', offset: -13 });
    expect(readList(scope, 'CLOSED')).toBeNull();
    first.unmount();
    api.refreshConversationList.mockResolvedValueOnce({ items: rows.slice(3), nextCursor: null });
    await act(async () => { mount([{ ...rows[0]!, id: 'new' }, ...rows.slice(0, 3)], 'next'); });
    expect(screen.getByRole('navigation').scrollTop).toBe(493);
    expect(api.refreshConversationList).toHaveBeenCalledTimes(1);
  });

  function openThread(index = 3, scrollTop = 160) {
    navigation.pathname = '/conversations';
    const items = Array.from({ length: 5 }, (_, index) => ({
      ...initial[0]!, id: 'demo-' + index, participantName: 'Fictional ' + index,
    }));
    const tree = (query = '') => <ConversationTriageProvider initialPage={{ items, nextCursor: null }}
      initialCounts={{ ACTIVE: 5, CLOSED: 0, INACTIVE: 0 }}><LiveConversationList query={query} /></ConversationTriageProvider>;
    const view = render(tree());
    const list = screen.getByRole('navigation');
    const link = screen.getAllByRole('link')[index]!;
    let visible = true;
    Object.defineProperty(list, 'clientHeight', { get: () => visible ? 180 : 0 });
    list.scrollTop = scrollTop;
    for (const row of Array.from(list.children)) {
      const rect = () => new DOMRect(0, Array.from(list.children).indexOf(row) * 80 - list.scrollTop, 300, 80);
      vi.spyOn(row, 'getBoundingClientRect').mockImplementation(rect);
      vi.spyOn(row.querySelector('a')!, 'getBoundingClientRect').mockImplementation(rect);
    }
    function navigate(path: string, shown: boolean, query = '') {
      navigation.pathname = path;
      visible = shown;
      view.rerender(tree(query));
    }
    document.addEventListener('click', event => event.preventDefault(), { once: true });
    fireEvent.click(link);
    return { items, list, link, navigate };
  }

  it('restores the selected link at the same offset after the mobile list was hidden', async () => {
    vi.useFakeTimers();
    const { items, list, link, navigate } = openThread();
    navigate('/conversations/demo-3', false);
    list.scrollTop = 0;
    api.refreshConversationList.mockResolvedValue({ items: [{ ...items[0], id: 'new' }, ...items], nextCursor: null });
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    navigate('/conversations', true);
    expect(list.scrollTop).toBe(240);
    expect(link.getBoundingClientRect().top).toBe(80);
    expect(link).toHaveFocus();
  });

  it('restores focus on a partly visible first chat after a mobile loading boundary', () => {
    vi.stubGlobal('matchMedia', () => ({ matches: true }));
    try {
      const { list, link, navigate } = openThread(0, 40);
      navigate('/conversations/demo-0', true);
      list.scrollTop = 0;
      navigate('/conversations', true);
      expect(list.scrollTop).toBe(40);
      expect(link).toHaveFocus();
    } finally {
      vi.unstubAllGlobals();
    }
  });

  it('keeps the reading position if a reply promotes the opened chat to the top', async () => {
    vi.useFakeTimers();
    const { items, list, navigate } = openThread();
    navigate('/conversations/demo-3', false);
    list.scrollTop = 0;
    api.refreshConversationList.mockResolvedValue({ items: [items[3], ...items.filter((_, i) => i !== 3)], nextCursor: null });
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    navigate('/conversations', true);
    expect(list.scrollTop).toBe(240);
  });

  it('respects a newer desktop scroll and discards the bookmark after a search change', () => {
    const { list, navigate, link } = openThread();
    navigate('/conversations/demo-3', true);
    list.scrollTop = 89;
    navigate('/conversations', true);
    expect(list.scrollTop).toBe(89);
    document.addEventListener('click', event => event.preventDefault(), { once: true });
    fireEvent.click(link);
    navigate('/conversations/demo-3', false);
    list.scrollTop = 0;
    navigate('/conversations', true, 'Fictional');
    expect(list.scrollTop).toBe(0);
  });

  it('refreshes previews and ordering without a page reload', async () => {
    vi.useFakeTimers();
    api.refreshConversationList.mockResolvedValue({
      items: [{ ...initial[0], lastMessagePreview: 'Нове повідомлення' }], nextCursor: null,
    });
    render(<ConversationTriageProvider initialPage={{ items: initial, nextCursor: null }} initialCounts={{ ACTIVE: 81, INACTIVE: 0, CLOSED: 0 }}><LiveConversationList /></ConversationTriageProvider>);

    expect(screen.getByRole('link', { name: /Олена/ })).toHaveAttribute('data-selected', 'true');

    await act(async () => vi.advanceTimersByTimeAsync(3_000));

    expect(screen.getByText('Нове повідомлення')).toBeVisible();
    expect(screen.getByText('Усього діалогів: 81')).toBeVisible();
  });
});
