import type { OrderListResponse } from '../../../../../../packages/contracts/src/orders';
import { toOrderListItem } from '../../../../src/api/order-list-item';
import { authenticatedApiFetch } from '../../../../src/auth/session';

// Use the same authenticated API and table projection as the first server render.
export async function GET(request: Request) {
  const headers = { 'Cache-Control': 'private, no-store' };
  const response = await authenticatedApiFetch('/api/orders' + new URL(request.url).search, { signal: request.signal });
  if (!response.ok) return new Response(null, { status: response.status, headers });
  const { items, page, pageSize, total } = await response.json() as OrderListResponse;
  return Response.json({ items: items.map(toOrderListItem), page, pageSize, total }, { headers });
}
