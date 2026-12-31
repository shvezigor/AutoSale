import { Prisma } from './generated/prisma/client.js';

type Change = { orderId: string; kind: 'payment' | 'pricing' } | { shipmentId: string; kind: 'shipment' };

// Coalesce late changes in the existing queue. Do not backfill old orders into a newly
// configured destination. During a write, invalidate its timestamp instead of allowing
// a second worker to append concurrently.
export async function refreshOrderExport(tx: Prisma.TransactionClient, tenantId: string, change: Change) {
  const columns = change.kind === 'shipment' ? ['tracking_number']
    : change.kind === 'payment' ? ['payment_method', 'payment_status']
    : ['unit_price', 'line_total', 'total_amount', 'currency', 'payment_status'];
  const orderId = change.kind === 'shipment'
    ? Prisma.sql`(SELECT order_id FROM shipments WHERE tenant_id = ${tenantId}::uuid AND id = ${change.shipmentId}::uuid)`
    : Prisma.sql`${change.orderId}::uuid`;
  await tx.$executeRaw`
    UPDATE order_exports AS e
       SET status = CASE WHEN e.status = 'SUCCEEDED' THEN 'PENDING' ELSE e.status END,
           updated_at = GREATEST(clock_timestamp() AT TIME ZONE 'UTC', e.updated_at + interval '1 millisecond')
      FROM google_sheets_destinations d, orders o
     WHERE e.tenant_id = ${tenantId}::uuid AND e.order_id = ${orderId}
       AND o.id = e.order_id AND o.tenant_id = e.tenant_id AND o.status IN ('APPROVED','AUTO_APPROVED')
       AND d.id = e.destination_id AND d.tenant_id = e.tenant_id AND d.status = 'ACTIVE'
       AND (d.required_headers -> 'fields') ?| ARRAY[${Prisma.join(columns)}]::text[]
       AND ((e.status = 'SUCCEEDED' AND e.last_synced_at >= d.updated_at)
         OR (e.status = 'PROCESSING' AND e.last_attempt_at >= d.updated_at))
  `;
}
