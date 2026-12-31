'use client';

import { createContext, useRef, type ReactNode, type RefObject } from 'react';
import type { OrderListItem } from '../api/order-list-item';
import type { TableBookmark } from './use-table-pages';

type Bookmark = TableBookmark<OrderListItem>;
export const OrderListMemory = createContext<RefObject<Bookmark | null> | null>(null);

// Only the order routes share this one-shot snapshot. Never serialize order data.
export function OrderListProvider({ children }: { children: ReactNode }) {
  const memory = useRef<Bookmark | null>(null);
  return <OrderListMemory.Provider value={memory}>{children}</OrderListMemory.Provider>;
}
