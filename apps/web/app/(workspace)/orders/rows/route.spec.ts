import { expect, it, vi } from 'vitest';
import { authenticatedApiFetch } from '../../../../src/auth/session';
import { GET } from './route';

vi.mock('../../../../src/auth/session', () => ({ authenticatedApiFetch: vi.fn() }));

it('forwards the list query and returns only display fields without caching', async () => {
  const request = new Request('https://example.test/orders/rows?page=2&direction=asc&sort=customer');
  vi.mocked(authenticatedApiFetch).mockResolvedValueOnce(Response.json({
    page: 2, pageSize: 25, total: 26,
    items: [{ id: 'fixture', publicNumber: 'TEST', customer: {}, delivery: {}, items: [],
      supplierDispatch: 'internal', paymentSummary: { status: 'PAID', payments: ['internal'] } }],
  }));
  const response = await GET(request);
  expect(authenticatedApiFetch).toHaveBeenCalledWith('/api/orders?page=2&direction=asc&sort=customer', { signal: request.signal });
  expect(response.headers.get('Cache-Control')).toContain('no-store');
  const data = await response.json();
  expect(data.items[0].paymentSummary).toEqual({status: 'PAID'});
  expect(data.items[0]).not.toHaveProperty('supplierDispatch');
  expect(data.page).toBe(2);
});

it('retains authorization failures without exposing upstream details', async () => {
  vi.mocked(authenticatedApiFetch).mockResolvedValueOnce(new Response('internal', {status: 403}));
  const response = await GET(new Request('https://example.test/orders/rows'));
  expect(response.status).toBe(403);
  expect(await response.text()).toBe('');
});
