import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { createRef, StrictMode, type RefObject } from 'react';
import { useTablePages, type TableBookmark } from './use-table-pages';

const first = [{ id: 'a' }, { id: 'b' }];
const keyOf = (row: { id: string }) => row.id;
const callbacks = new Map<Element, () => void>();
const fetchPage = vi.fn();
beforeEach(() => {
  vi.stubGlobal('fetch', fetchPage);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(private callback: IntersectionObserverCallback, private options: IntersectionObserverInit) {}
    observe(element: Element) {
      expect(this.options.root).toEqual(element.closest('table')?.parentElement ?? null);
      expect(this.options.rootMargin).toBe('0px 0px 960px 0px');
      callbacks.set(element, () => this.callback([{ target: element, isIntersecting: true } as IntersectionObserverEntry], this as unknown as IntersectionObserver));
    }
    disconnect() {}
  });
});
afterEach(() => { cleanup(); vi.unstubAllGlobals(); callbacks.clear(); fetchPage.mockReset(); });

type Memory = RefObject<TableBookmark<{ id: string }> | null>;
function Fixture({ memory = null, initial = first, url = '/orders?search=A%26B&status=APPROVED&paymentStatus=PAID&shipmentStatus=DELIVERED&procurementStatus=READY' }: { memory?: Memory | null; initial?: typeof first; url?: string }) {
  const { records, cards, rows, pagination, remember } = useTablePages({
    initial, memory, url, endpoint: url.startsWith('/orders') ? '/orders/rows' : '/api/catalogue',
    total: 5, page: 1, pageSize: 2, sort: 'customer', direction: 'asc', keyOf,
  });
  return <>
    <div ref={records}><table><tbody>{rows.map(row => <tr key={row.id} onClick={e => remember(e.currentTarget)}><td>{row.id}</td></tr>)}</tbody></table></div>
    <div ref={cards}>{rows.map(row => <article key={row.id} onClick={e => remember(e.currentTarget)}>{row.id}</article>)}</div>
    {pagination.retry && <button onClick={pagination.retry}>Retry</button>}
  </>;
}
const incoming = (page: number, ids: string[]) => Response.json({ page, pageSize: 2, items: ids.map(id => ({ id })), total: 5 });
const trigger = (selector: string) => callbacks.get(document.querySelector(selector)!)!();

it('appends from both layouts once, retains filters and order, and stops at the last page', async () => {
  fetchPage.mockResolvedValueOnce(incoming(2, ['c', 'd'])).mockResolvedValueOnce(incoming(3, ['e']));
  render(<Fixture />);
  const retained = screen.getAllByRole('row')[0];
  await act(async () => { trigger('tr:last-child'); trigger('article:last-child'); });
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(fetchPage.mock.calls[0]![0]).toBe('/orders/rows?search=A%26B&status=APPROVED&paymentStatus=PAID&shipmentStatus=DELIVERED&procurementStatus=READY&page=2&pageSize=2&sort=customer&direction=asc');
  await act(async () => trigger('article:last-child'));
  expect(screen.getAllByRole('row')[0]).toBe(retained);
  expect(screen.getAllByRole('article').map(el => el.textContent)).toEqual(['a','b','c','d','e']);
  expect(callbacks.has(document.querySelector('tr:last-child')!)).toBe(false);
});

it('keeps visible results on failure, retries the same page and excludes overlap', async () => {
  fetchPage.mockResolvedValueOnce(new Response(null, {status: 503})).mockResolvedValueOnce(incoming(2, ['b','c']));
  render(<Fixture url="/catalogue?search=summer" />);
  await act(async () => trigger('article:last-child'));
  await act(async () => trigger('tr:last-child'));
  expect(fetchPage).toHaveBeenCalledTimes(1);
  expect(screen.getAllByRole('row')).toHaveLength(2);
  await act(async () => fireEvent.click(screen.getByText('Retry')));
  expect(fetchPage.mock.calls[0]![0]).toMatch(/^\/api\/catalogue\?search=summer&page=2&/);
  expect(fetchPage.mock.calls[1]![0]).toBe(fetchPage.mock.calls[0]![0]);
  expect(screen.getAllByRole('row')).toHaveLength(3);
});

it('discards an outstanding response when the query changes', async () => {
  let finish!: (response: Response) => void;
  fetchPage.mockReturnValueOnce(new Promise(resolve => { finish = resolve; }));
  const view = render(<Fixture />);
  act(() => trigger('article:last-child'));
  view.rerender(<Fixture url="/orders?search=other" />);
  expect(fetchPage.mock.calls[0]![1].signal.aborted).toBe(true);
  await act(async () => finish(incoming(2, ['old'])));
  expect(screen.queryByText('old')).toBeNull();
});

it('restores the loaded order window and horizontal scroll on return, then consumes it', async () => {
  const memory = createRef<TableBookmark<{ id: string }>>();
  const view = render(<Fixture memory={memory} />);
  fetchPage.mockResolvedValueOnce(incoming(2, ['c', 'd']));
  await act(async () => trigger('tr:last-child'));
  screen.getByRole('table').parentElement!.scrollLeft = 70;
  const row = screen.getAllByRole('row')[3]!;
  vi.spyOn(row, 'getBoundingClientRect').mockReturnValue(new DOMRect(0, -280, 100, 40));
  fireEvent.click(row);
  view.unmount();
  fetchPage.mockImplementation(() => Promise.resolve(incoming(2, ['c', 'updated'])));
  const returned = render(<StrictMode><Fixture memory={memory} /></StrictMode>);
  const table = screen.getByRole('table').parentElement!;
  expect(table.scrollTop).toBe(280);
  expect(table.scrollLeft).toBe(70);
  expect(screen.getAllByRole('row')).toHaveLength(4);
  expect(memory.current).toBeNull();
  await act(async () => {});
  expect(screen.getAllByRole('row')[3]).toHaveTextContent('updated');
  returned.unmount();
  render(<Fixture memory={memory} />);
  expect(screen.getAllByRole('row')).toHaveLength(2);
});

it('restores mobile catalogue cards after a save and keeps them on a failed refresh until retry', async () => {
  const scroll = vi.fn();
  vi.stubGlobal('scrollBy', scroll);
  const view = render(<Fixture url="/catalogue" />);
  fetchPage.mockResolvedValueOnce(incoming(2, ['c', 'd'])).mockResolvedValueOnce(incoming(3, ['e']));
  await act(async () => trigger('article:last-child'));
  await act(async () => trigger('article:last-child'));
  const card = screen.getAllByRole('article')[4]!;
  vi.spyOn(card.parentElement!, 'getClientRects').mockReturnValue([new DOMRect()] as unknown as DOMRectList);
  vi.spyOn(card, 'getBoundingClientRect').mockReturnValueOnce(new DOMRect(0, 230, 100, 50)).mockReturnValue(new DOMRect(0, 300, 100, 50));
  fireEvent.click(card);
  fetchPage.mockResolvedValueOnce(incoming(2, ['c', 'd'])).mockResolvedValueOnce(new Response(null, { status: 503 }));
  view.rerender(<Fixture url="/catalogue" initial={first.slice()} />);
  expect(scroll).toHaveBeenCalledWith({ top: 70, behavior: 'instant' });
  const retry = await screen.findByText('Retry');
  expect(screen.getAllByRole('article')[4]).toHaveTextContent('e');
  fetchPage.mockResolvedValueOnce(incoming(3, ['edited']));
  await act(async () => fireEvent.click(retry));
  expect(screen.getAllByRole('article')[4]).toHaveTextContent('edited');
  expect(fetchPage).toHaveBeenCalledTimes(5);
});

it('does not restore an unrelated search or reuse a stale bookmark', async () => {
  const memory = createRef<TableBookmark<{ id: string }>>();
  const view = render(<Fixture memory={memory} />);
  fetchPage.mockResolvedValueOnce(incoming(2, ['c', 'd']));
  await act(async () => trigger('tr:last-child'));
  fireEvent.click(screen.getAllByRole('row')[2]!);
  view.unmount();
  render(<Fixture memory={memory} url="/orders?search=changed" />);
  expect(memory.current).toBeNull();
  expect(screen.getAllByRole('row')).toHaveLength(2);
  expect(fetchPage).toHaveBeenCalledTimes(1);
});
