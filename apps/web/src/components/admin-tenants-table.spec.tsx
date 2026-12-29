import { cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { AdminTenantsTable } from './admin-tenants-table';

const refresh = vi.fn();
const push = vi.fn();
vi.mock('next/navigation', () => ({ useRouter: () => ({ push, refresh }) }));
afterEach(() => { cleanup(); push.mockReset(); });

const tenants = [
  { tenantId: '11111111-1111-4111-8111-111111111111', tenantName: 'Alpha Store', status: 'ACTIVE' as const, ownerEmail: 'alpha@example.test', userCount: 3, orderCount: 8, createdAt: '2026-09-01T00:00:00.000Z' },
  { tenantId: '22222222-2222-4222-8222-222222222222', tenantName: 'Beta Studio', status: 'BLOCKED' as const, ownerEmail: 'beta@example.test', userCount: 1, orderCount: 2, createdAt: '2026-10-01T00:00:00.000Z' },
];

describe('AdminTenantsTable', () => {
  it('sorts by recent activity, keeps missing data last, and revalidates on return', () => {
    const items = [...tenants, { ...tenants[0]!, tenantId: '33333333-3333-4333-8333-333333333333', tenantName: 'No visits' }];
    render(<AdminTenantsTable tenants={items.map((tenant, i) => ({ ...tenant, lastActivityAt:
      ['2026-12-29T17:09:00.000Z', '2026-12-28T12:03:00.000Z'][i] ?? null }))} />);
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('19:09');
    expect(screen.getByLabelText('Сортування')).toHaveValue('activity');
    fireEvent.click(screen.getByRole('button', { name: 'Сортувати за останньою активністю' }));
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Beta Studio');
    expect(screen.getAllByRole('row')[3]).toHaveTextContent('Немає даних');
    fireEvent(document, new Event('visibilitychange'));
    expect(refresh).toHaveBeenCalledOnce();
  });

  it('keeps compact sorting and the table headings in sync', () => {
    render(<AdminTenantsTable tenants={tenants} />);
    const sort = screen.getByLabelText('Сортування');
    fireEvent.change(sort, { target: { value: 'name' } });
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Beta Studio');
    fireEvent.click(screen.getByRole('button', { name: 'Сортувати за зростанням' }));
    expect(screen.getAllByRole('row')[1]).toHaveTextContent('Alpha Store');
    expect(screen.getByRole('button', { name: 'Сортувати за назвою' }).closest('th')).toHaveAttribute('aria-sort', 'ascending');
    fireEvent.click(screen.getByRole('button', { name: 'Сортувати за замовленнями' }));
    expect(sort).toHaveValue('orders');
  });

  it('searches and filters privacy-safe client rows', () => {
    render(<AdminTenantsTable tenants={tenants} />);
    expect(screen.getAllByRole('row')).toHaveLength(3);

    fireEvent.change(screen.getByPlaceholderText('Назва або email власника'), { target: { value: 'beta' } });
    expect(screen.queryByText('Alpha Store')).not.toBeInTheDocument();
    expect(screen.getByText('Beta Studio')).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Статус'), { target: { value: 'ACTIVE' } });
    expect(screen.getByText('Нічого не знайдено')).toBeInTheDocument();
  });

  it('sorts rows and opens detail by row click, keyboard and explicit action', () => {
    render(<AdminTenantsTable tenants={tenants} />);
    fireEvent.click(screen.getByRole('button', { name: 'Сортувати за назвою' }));
    const rows = screen.getAllByRole('row');
    expect(within(rows[1]!).getByText('Alpha Store')).toBeInTheDocument();

    fireEvent.click(rows[1]!);
    expect(push).toHaveBeenCalledWith('/admin/tenants/11111111-1111-4111-8111-111111111111');
    fireEvent.keyDown(rows[2]!, { key: 'Enter' });
    expect(push).toHaveBeenCalledWith('/admin/tenants/22222222-2222-4222-8222-222222222222');
    expect(screen.getAllByRole('link', { name: 'Переглянути' })[0]).toHaveAttribute('href', '/admin/tenants/11111111-1111-4111-8111-111111111111');
  });
});
