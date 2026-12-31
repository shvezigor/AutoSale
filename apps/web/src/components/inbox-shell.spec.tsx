import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
const api = vi.hoisted(() => ({ refreshConversation: vi.fn(), refreshConversationList: vi.fn(), refreshConversationStatusCounts: vi.fn(), changeConversationStatus: vi.fn() }));
const navigation = vi.hoisted(() => ({ query: '', replace: vi.fn(), refresh: vi.fn() }));
vi.mock('../api/conversation-replies', async importOriginal => ({ ...await importOriginal<object>(), ...api }));
vi.mock('next/navigation', () => ({ usePathname: () => '/conversations/test', useSearchParams: () => new URLSearchParams(navigation.query), useRouter: () => navigation }));
import { useConversationTriage } from './conversation-triage-context';
import { ConversationReplyApiError } from '../api/conversation-replies';
import { I18nProvider } from '../i18n/i18n-provider';
import { InboxShell } from './inbox-shell';
export const row = { id: '11111111-1111-4111-8111-111111111111', channel: 'INSTAGRAM' as const, workflowStatus: 'ACTIVE' as const, statusVersion: 0, participantName: 'Клієнт один', participantUsername: null, participantAvatarUrl: null, lastMessagePreview: 'Старе', lastMessageAt: '2026-10-25T10:00:00.000Z' };
const counts = { ACTIVE: 80, INACTIVE: 12, CLOSED: 7 };
beforeEach(() => { navigation.query = ''; vi.clearAllMocks(); api.refreshConversation.mockResolvedValue({ ...row, statusVersion: 2 }); api.refreshConversationList.mockResolvedValue({ items: [], nextCursor: null }); api.refreshConversationStatusCounts.mockResolvedValue(counts); });
afterEach(() => { cleanup(); vi.useRealTimers(); });
describe('InboxShell triage', () => {
  it('filters the loaded list by name, username and preview without changing the aggregate', () => {
    render(<InboxShell initialPage={{ items: [row, { ...row, id: 'other', participantName: 'Олена', participantUsername: 'travel', lastMessagePreview: 'Синя чашка' }], nextCursor: 'more' }} initialCounts={counts}>Деталі</InboxShell>);
    const search = screen.getByRole('searchbox');
    for (const value of ['  оЛЕНА ', '@Travel', 'чашка']) {
      fireEvent.change(search, { target: { value } });
      expect(screen.getByText('Олена')).toBeInTheDocument();
      expect(screen.queryByText('Клієнт один')).toBeNull();
      expect(screen.getByText('Збігів: 1 · Завантажено: 2')).toBeInTheDocument();
    }
    fireEvent.change(search, { target: { value: 'unknown' } });
    expect(screen.getByText('У завантажених діалогах збігів немає.')).toBeInTheDocument();
    expect(screen.getByRole('tab', { name: 'Активні 80' })).toBeInTheDocument();
    fireEvent.change(search, { target: { value: '' } });
    expect(screen.getByText('Клієнт один')).toBeInTheDocument();
  });
  it.each([['active', 'Активні', 80], ['inactive', 'Неактивні', 12], ['closed', 'Закриті', 7]])('selects URL %s and shows full count', async (status, label, count) => {
    navigation.query = `status=${status}`;
    render(<InboxShell initialPage={{ items: [row], nextCursor: null }} initialCounts={counts}><div>Деталі</div></InboxShell>);
    expect(screen.getByRole('tab', { name: `${label} ${count}` })).toHaveAttribute('aria-selected', 'true');
    if (status !== 'active') expect(screen.queryByText('Старе')).not.toBeInTheDocument();
    await act(async () => {});
  });
  it.each([51, 120])('reconciles an expanded Closed window after an external reopen (%i rows)', async total => {
    vi.useFakeTimers(); navigation.query = 'status=closed';
    let rows = Array.from({ length: total }, (_, index) => ({ ...row, workflowStatus: 'CLOSED' as const, id: `closed-${index}`, participantName: `Fictional ${index}` }));
    api.refreshConversationList.mockImplementation(async ({ cursor }) => {
      const start = Number(cursor ?? 0);
      return { items: rows.slice(start, start + 50), nextCursor: start + 50 < rows.length ? String(start + 50) : null };
    });
    api.refreshConversationStatusCounts.mockImplementation(async () => ({ ACTIVE: 1, INACTIVE: 0, CLOSED: rows.length }));
    render(<I18nProvider locale="en" authenticated><InboxShell initialPage={{ items: [], nextCursor: null }} initialCounts={{ ACTIVE: 0, INACTIVE: 0, CLOSED: total }}>Details</InboxShell></I18nProvider>);
    await act(async () => {});
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Load more' })));
    expect(screen.getAllByRole('link')).toHaveLength(Math.min(total, 100));
    const retained = screen.getByRole('link', { name: /Fictional 10 / }); retained.focus();
    rows = rows.filter(item => item.id !== 'closed-50');
    await act(async () => vi.advanceTimersByTimeAsync(15000));
    expect(screen.queryByRole('link', { name: /Fictional 50 / })).toBeNull();
    expect(screen.getAllByRole('link')).toHaveLength(Math.min(total - 1, 100));
    expect(screen.getByRole('tab', { name: `Closed ${total - 1}` })).toBeVisible();
    expect(screen.getByRole('link', { name: /Fictional 10 / })).toBe(retained);
    expect(retained).toHaveFocus();
    if (total === 51) expect(screen.queryByRole('button', { name: 'Load more' })).toBeNull();
  });
  it('switches URL preserving detail and requests filtered data', async () => {
    const view = render(<InboxShell initialPage={{ items: [row], nextCursor: 'active-cursor' }} initialCounts={counts}>Деталі</InboxShell>);
    fireEvent.click(screen.getByRole('tab', { name: 'Закриті 7' }));
    expect(navigation.replace).toHaveBeenCalledWith('/conversations/test?status=closed', { scroll: false });
    navigation.query = 'status=closed';
    view.rerender(<InboxShell initialPage={{ items: [row], nextCursor: 'active-cursor' }} initialCounts={counts}>Деталі</InboxShell>);
    await act(async () => {});
    expect(api.refreshConversationList).toHaveBeenCalledWith({ status: 'CLOSED' });
  });
  it('appends deduplicated pages, preserves older rows and focus during polling', async () => {
    vi.useFakeTimers();
    api.refreshConversationList.mockResolvedValueOnce({ items: [row, { ...row, id: 'older', participantName: 'Клієнт два' }], nextCursor: null });
    render(<InboxShell initialPage={{ items: [row], nextCursor: 'next/+' }} initialCounts={counts}>Деталі</InboxShell>);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Завантажити ще' })));
    expect(api.refreshConversationList).toHaveBeenCalledWith({ status: 'ACTIVE', cursor: 'next/+' });
    expect(screen.getAllByRole('link')).toHaveLength(2);
    const older = screen.getByRole('link', { name: /Клієнт два/ }); older.focus();
    api.refreshConversationList.mockImplementation(async ({ cursor }) => cursor
      ? { items: [{ ...row, id: 'older', participantName: 'Клієнт два' }], nextCursor: null }
      : { items: [{ ...row, lastMessagePreview: 'Нове' }], nextCursor: 'next/+' });
    await act(async () => vi.advanceTimersByTimeAsync(15000));
    expect(screen.getByText('Нове')).toBeVisible(); expect(older).toHaveFocus();
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByRole('tab', { name: 'Активні 80' })).toBeVisible();
    expect(screen.getByRole('link', { name: /Клієнт один/ })).toHaveAttribute('href', `/conversations/${row.id}?status=active`);
  });
});


describe('automatic inbox pagination', () => {
  let intersect: () => void;
  beforeEach(() => {
    vi.stubGlobal('IntersectionObserver', class {
      constructor(private callback: IntersectionObserverCallback, private options: IntersectionObserverInit) {}
      observe(target: Element) {
        expect(this.options.root).toBe(target.parentElement);
        expect(this.options.rootMargin).toMatch(/0px 0px \d+px/);
        intersect = () => this.callback([{ isIntersecting: true, target } as IntersectionObserverEntry], this as unknown as IntersectionObserver);
      }
      disconnect() {}
    });
  });
  afterEach(() => vi.unstubAllGlobals());
  const mount = () => render(<InboxShell initialPage={{ items: [row], nextCursor: 'next' }} initialCounts={counts}>Details</InboxShell>);
  const older = { ...row, id: 'older', participantName: 'Старіший' };

  it('loads once per boundary, retains focus, and ignores detached observers during search', async () => {
    api.refreshConversationList.mockResolvedValueOnce({ items: [row, older], nextCursor: 'more' });
    mount();
    const link = screen.getByRole('link'); link.focus();
    await act(async () => { intersect(); intersect(); });
    expect(api.refreshConversationList).toHaveBeenCalledTimes(1);
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(link).toHaveFocus();
    fireEvent.change(screen.getByRole('searchbox'), { target: { value: 'Клієнт' } });
    await act(async () => intersect());
    expect(api.refreshConversationList).toHaveBeenCalledTimes(1);
    expect(screen.getByRole('button', { name: 'Завантажити ще' })).toBeVisible();
  });

  it('suppresses queued intersections while hidden and resumes on return', async () => {
    api.refreshConversationList.mockResolvedValue({ items: [row], nextCursor: 'next' });
    mount();
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    try {
      fireEvent(document, new Event('visibilitychange'));
      await act(async () => intersect());
      expect(api.refreshConversationList).not.toHaveBeenCalled();
      visibility.mockReturnValue('visible');
      await act(async () => fireEvent(document, new Event('visibilitychange')));
      api.refreshConversationList.mockResolvedValueOnce({ items: [older], nextCursor: null });
      await act(async () => intersect());
      expect(screen.getAllByRole('link')).toHaveLength(2);
    } finally { visibility.mockRestore(); }
  });

  it('isolates the loading state and late errors of a previous tab', async () => {
    let reject!: (error: Error) => void;
    api.refreshConversationList.mockReturnValueOnce(new Promise((_, fail) => { reject = fail; }))
      .mockResolvedValueOnce({ items: [{ ...older, workflowStatus: 'CLOSED' }], nextCursor: 'closed-next' });
    const view = mount();
    act(() => intersect());
    navigation.query = 'status=closed';
    await act(async () => view.rerender(<InboxShell initialPage={{ items: [row], nextCursor: 'next' }} initialCounts={counts}>Details</InboxShell>));
    expect(screen.getByRole('button', { name: 'Завантажити ще' })).toBeEnabled();
    await act(async () => reject(new Error('offline')));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(screen.getByRole('link', { name: /Старіший/ })).toBeVisible();
    await act(async () => intersect());
    expect(api.refreshConversationList).toHaveBeenLastCalledWith({ status: 'CLOSED', cursor: 'closed-next' });
  });

  it('lets a scroll overtake a pending poll without a stale overwrite', async () => {
    vi.useFakeTimers();
    let resolvePoll!: (value: unknown) => void;
    api.refreshConversationList.mockReturnValueOnce(new Promise(resolve => { resolvePoll = resolve; }))
      .mockResolvedValueOnce({ items: [older], nextCursor: null });
    mount();
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    await act(async () => intersect());
    expect(api.refreshConversationList).toHaveBeenLastCalledWith({ status: 'ACTIVE', cursor: 'next' });
    await act(async () => resolvePoll({ items: [row], nextCursor: 'next' }));
    expect(screen.getAllByRole('link')).toHaveLength(2);
  });

  it('pauses after a failed page until manual retry, even after a successful poll', async () => {
    vi.useFakeTimers();
    api.refreshConversationList.mockRejectedValueOnce(new Error('offline'))
      .mockResolvedValueOnce({ items: [row], nextCursor: 'next' })
      .mockResolvedValueOnce({ items: [older], nextCursor: null });
    mount();
    await act(async () => intersect());
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    await act(async () => intersect());
    expect(api.refreshConversationList).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('alert')).toBeVisible();
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Повторити' })));
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('checks only an unchanged head on short polls and reconciles older rows every fifth tick', async () => {
    vi.useFakeTimers();
    api.refreshConversationList.mockImplementation(async ({ cursor }) => cursor
      ? { items: [older], nextCursor: null } : { items: [row], nextCursor: 'next' });
    mount();
    await act(async () => intersect());
    await act(async () => vi.advanceTimersByTimeAsync(12000));
    expect(api.refreshConversationList).toHaveBeenCalledTimes(5);
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(api.refreshConversationList).toHaveBeenCalledTimes(7);
  });
});

function MoveProbe() {
  const { moveConversation } = useConversationTriage();
  return <button onClick={() => void moveConversation({ id: row.id, status: 'CLOSED', expectedVersion: 0 }).catch(() => {})}>Move fixture</button>;
}
describe('confirmed mutation recovery', () => {
  it('makes rows beyond the first 50 accessible without duplicating page overlap', async () => {
    const first = Array.from({ length: 50 }, (_, index) => ({ ...row, id: `fixture-${index}`, participantName: `Fixture ${index}` }));
    api.refreshConversationList.mockResolvedValue({ items: [first[49], { ...row, id: 'fixture-50' }], nextCursor: null });
    render(<InboxShell initialPage={{ items: first, nextCursor: 'page-2' }} initialCounts={counts}>Details</InboxShell>);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Завантажити ще' })));
    expect(screen.getAllByRole('link')).toHaveLength(51);
  });

  it('refreshes counts, list and selected detail after a confirmed move', async () => {
    api.changeConversationStatus.mockResolvedValue({ status: 'CLOSED', statusVersion: 1, statusChangedAt: null });
    render(<InboxShell initialPage={{ items: [row], nextCursor: null }} initialCounts={counts}><MoveProbe /></InboxShell>);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move fixture' })));
    expect(api.changeConversationStatus).toHaveBeenCalledWith(row.id, { status: 'CLOSED', expectedVersion: 0 });
    expect(api.refreshConversationStatusCounts).toHaveBeenCalled();
    expect(navigation.refresh).toHaveBeenCalled();
    expect(screen.queryByRole('link')).not.toBeInTheDocument();
  });
  it('recovers stale-version conflict and retains confirmed rows on other failures', async () => {
    api.changeConversationStatus.mockRejectedValue(new ConversationReplyApiError('safe', 409));
    api.refreshConversationList.mockResolvedValue({ items: [{ ...row, statusVersion: 2 }], nextCursor: null });
    render(<InboxShell initialPage={{ items: [row], nextCursor: null }} initialCounts={counts}><MoveProbe /></InboxShell>);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move fixture' })));
    expect(navigation.refresh).toHaveBeenCalled(); expect(screen.getByRole('alert')).toBeVisible(); expect(screen.getByRole('link')).toBeVisible();
    api.changeConversationStatus.mockRejectedValue(new ConversationReplyApiError('safe', 503));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move fixture' })));
    expect(screen.getByRole('link')).toBeVisible(); expect(screen.getByRole('alert')).toBeVisible();
  });
  it('defaults invalid status to Active and suspends polling while hidden', async () => {
    vi.useFakeTimers(); navigation.query = 'status=unknown';
    const visibility = vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    render(<InboxShell initialPage={{ items: [row], nextCursor: null }} initialCounts={counts}>Details</InboxShell>);
    expect(screen.getByRole('tab', { selected: true })).toHaveAttribute('id', 'tab-ACTIVE');
    await act(async () => vi.advanceTimersByTimeAsync(15000));
    expect(api.refreshConversationList).not.toHaveBeenCalled(); expect(api.refreshConversationStatusCounts).not.toHaveBeenCalled();
    visibility.mockRestore();
  });
});
function RefreshProbe() {
  const { refresh, loadMore } = useConversationTriage();
  return <><button onClick={() => void refresh().catch(() => {})}>Refresh fixture</button><button onClick={() => void loadMore()}>Load fixture</button></>;
}

describe('review regressions', () => {
  it('keeps the rebuild lock until delayed category requests settle after counts fail', async () => {
    vi.useFakeTimers();
    let finishPage!: (value: { items: typeof row[]; nextCursor: string | null }) => void;
    const delayedPage = new Promise<{ items: typeof row[]; nextCursor: string | null }>(resolve => { finishPage = resolve; });
    api.refreshConversationList.mockReturnValueOnce(delayedPage);
    api.refreshConversationStatusCounts.mockRejectedValueOnce(new Error('counts unavailable'));
    render(<InboxShell initialPage={{ items: [row], nextCursor: 'older-cursor' }} initialCounts={counts}><RefreshProbe /></InboxShell>);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Refresh fixture' })));
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Load fixture' })));
    expect(api.refreshConversationList).toHaveBeenCalledTimes(1);
    expect(navigation.refresh).not.toHaveBeenCalled();
    await act(async () => finishPage({ items: [{ ...row, lastMessagePreview: 'Rebuilt' }], nextCursor: 'older-cursor' }));
    expect(navigation.refresh).not.toHaveBeenCalled();
    expect(screen.getByRole('alert')).toBeVisible();
    api.refreshConversationList.mockResolvedValueOnce({ items: [{ ...row, id: 'older-row', lastMessagePreview: 'Older row' }], nextCursor: null });
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Load fixture' })));
    expect(screen.getAllByRole('link')).toHaveLength(2);
    expect(screen.getByText('Older row')).toBeVisible();
  });

  it.each([503, 409])('keeps mutation feedback after a successful background poll (%s)', async status => {
    vi.useFakeTimers();
    api.changeConversationStatus.mockRejectedValue(new ConversationReplyApiError('safe', status));
    api.refreshConversationList.mockResolvedValue({ items: [row], nextCursor: null });
    render(<InboxShell initialPage={{ items: [row], nextCursor: null }} initialCounts={counts}><MoveProbe /><RefreshProbe /></InboxShell>);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Move fixture' })));
    const feedback = screen.getByRole('alert').textContent;
    await act(async () => vi.advanceTimersByTimeAsync(3000));
    expect(screen.getByRole('alert')).toHaveTextContent(feedback!);
    await act(async () => fireEvent.click(screen.getByRole('button', { name: 'Refresh fixture' })));
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });
});
