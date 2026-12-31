import { act, cleanup, fireEvent, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { useTablePages } from './use-table-pages';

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

function Fixture({ url = '/orders?search=A%26B&status=APPROVED&paymentStatus=PAID&shipmentStatus=DELIVERED&procurementStatus=READY' }) {
  const { records, cards, rows, pagination } = useTablePages({
    initial: first, url, endpoint: url.startsWith('/orders') ? '/orders/rows' : '/api/catalogue',
    total: 5, page: 1, pageSize: 2, sort: 'customer', direction: 'asc', keyOf,
  });
  return <>
    <div ref={records}><table><tbody>{rows.map(row => <tr key={row.id}><td>{row.id}</td></tr>)}</tbody></table></div>
    <div ref={cards}>{rows.map(row => <article key={row.id}>{row.id}</article>)}</div>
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
