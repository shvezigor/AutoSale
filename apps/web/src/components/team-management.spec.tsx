import { cleanup, fireEvent, render as rtlRender, screen, waitFor, within } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { TeamManagement } from './team-management';
import { ConfirmProvider } from './confirm-provider';
import { ActivityProvider } from './activity-provider';
import { ToastProvider } from './toast-provider';
import { I18nProvider } from '../i18n/i18n-provider';

function render(ui: React.ReactElement) { return rtlRender(<ToastProvider><ActivityProvider><ConfirmProvider>{ui}</ConfirmProvider></ActivityProvider></ToastProvider>); }

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));
afterEach(() => { cleanup(); vi.unstubAllGlobals(); });

describe('TeamManagement', () => {
  it('shows an email field error, focuses it, and does not send an invalid invitation', async () => {
    const fetchMock = vi.fn();
    vi.stubGlobal('fetch', fetchMock);
    render(<TeamManagement initial={{ members: [], invitations: [] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Запросити менеджера' }));
    fireEvent.change(screen.getByLabelText('Email менеджера'), { target: { value: 'not-an-email' } });

    fireEvent.click(screen.getByRole('button', { name: 'Запросити' }));

    expect(await screen.findByText('Введіть коректну email-адресу.')).toHaveAttribute('id', 'team-invite-email-error');
    expect(screen.getByLabelText('Email менеджера')).toHaveFocus();
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('keeps access unchanged on cancellation and only revokes the confirmed invitation', async () => {
    const fetchMock = vi.fn().mockResolvedValueOnce(Response.json({ token: 'test' })).mockResolvedValueOnce(Response.json({}));
    vi.stubGlobal('fetch', fetchMock);
    render(<TeamManagement initial={{ members: [], invitations: [
      { id: 'i1', email: 'manager@example.com', role: 'MANAGER', createdAt: '2026-08-27', expiresAt: '2026-09-03' },
    ] }} />);
    const revoke = screen.getByRole('button', { name: 'Відкликати' });
    fireEvent.click(revoke);
    expect(screen.getByRole('dialog')).toHaveTextContent('manager@example.com');
    fireEvent.click(screen.getByRole('button', { name: 'Скасувати' }));
    expect(fetchMock).not.toHaveBeenCalled();

    fireEvent.click(revoke);
    fireEvent.click(within(screen.getByRole('dialog')).getByRole('button', { name: 'Відкликати' }));
    await waitFor(() => expect(fetchMock).toHaveBeenCalledWith('/api/team/invitations/i1/revoke', expect.objectContaining({ method: 'POST' })));
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });

  it('retains the address and allows retry after a network failure', async () => {
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('offline')));
    render(<TeamManagement initial={{ members: [], invitations: [] }} />);
    fireEvent.click(screen.getByRole('button', { name: 'Запросити менеджера' }));
    const email = screen.getByLabelText('Email менеджера');
    fireEvent.change(email, { target: { value: 'test@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Запросити' }));
    expect(await within(screen.getByRole('form')).findByRole('alert')).toHaveTextContent('Не вдалося надіслати запрошення');
    expect(email).toHaveValue('test@example.com');
    expect(screen.getByRole('button', { name: 'Запросити' })).toBeEnabled();
  });

  it('translates team controls while preserving member data', () => {
    render(<I18nProvider locale="en" authenticated={false}><TeamManagement initial={{ members: [{ id: 'm1', email: 'owner@example.com', name: 'Олена', role: 'OWNER', status: 'ACTIVE', createdAt: '2026-08-27T00:00:00.000Z' }], invitations: [{ id: 'i1', email: 'manager@example.com', role: 'MANAGER', expiresAt: '2026-09-03T00:00:00.000Z', createdAt: '2026-08-27T00:00:00.000Z' }] }} /></I18nProvider>);
    expect(screen.getByRole('heading', { name: 'Team' })).toBeInTheDocument();
    expect(screen.getByText('Олена')).toBeInTheDocument();
    expect(screen.getByText('manager@example.com')).toBeInTheDocument();
    expect(screen.getByText(/Valid until/)).toBeInTheDocument();
  });
  it('shows members and pending invitations', () => {
    render(<TeamManagement initial={{ members: [{ id: 'm1', email: 'owner@example.com', name: 'Олена', role: 'OWNER', status: 'ACTIVE', createdAt: '2026-08-27T00:00:00.000Z' }], invitations: [{ id: 'i1', email: 'manager@example.com', role: 'MANAGER', expiresAt: '2026-09-03T00:00:00.000Z', createdAt: '2026-08-27T00:00:00.000Z' }] }} />);
    expect(screen.getByRole('heading', { name: 'Команда' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Запросити менеджера' })).toBeInTheDocument();
    expect(screen.getByText('manager@example.com')).toBeInTheDocument();
    expect(screen.getByText(/діє до/i)).toBeInTheDocument();
  });
});
