import type { ReactNode } from 'react';
import { getServerSession } from '../../../src/auth/session';
import { OrderListProvider } from '../../../src/components/order-list-memory';

export default async function OrdersLayout({ children }: { children: ReactNode }) {
  const session = await getServerSession();
  return <OrderListProvider key={JSON.stringify([session?.tenantId, session?.userId, session?.membershipRole])}>
    {children}
  </OrderListProvider>;
}
