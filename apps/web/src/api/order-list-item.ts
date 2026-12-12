import type { ManagerOrder } from '../../../../packages/contracts/src/orders';

// Only send what the table and mobile cards display. Payment records, supplier
// details and the original message belong on the individual order screen.
export function toOrderListItem(order: ManagerOrder) {
  const { id, publicNumber, status, participantName, overallConfidence, procurementSummary, createdAt } = order;
  const { name, phone, instagramUsername } = order.customer;
  const { city, address, novaPoshtaBranch } = order.delivery;
  return {
    id, publicNumber, status, participantName, overallConfidence, procurementSummary, createdAt,
    customer: { name, phone, instagramUsername },
    delivery: { city, novaPoshtaBranch, address: novaPoshtaBranch == null ? address : null },
    items: order.items.map(({ catalogId, productName, originalText }) => ({
      catalogId, productName, originalText: productName == null ? originalText : '',
    })),
    shipment: order.shipment ? { status: order.shipment.status, trackingNumber: order.shipment.trackingNumber } : null,
    paymentSummary: order.paymentSummary ? { status: order.paymentSummary.status } : null,
  };
}

export type OrderListItem = ReturnType<typeof toOrderListItem>;
