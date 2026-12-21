import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';

import DataDeletionPage from './page';

describe('DataDeletionPage', () => {
  afterEach(cleanup);

  it('shows a safe receipt without claiming that the whole Sales AITO account was deleted', async () => {
    render(await DataDeletionPage({
      searchParams: Promise.resolve({ code: '0123456789abcdef0123456789abcdef' }),
    }));

    expect(screen.getByRole('heading', { name: 'Запит на видалення даних Instagram' })).toBeInTheDocument();
    expect(screen.getByText('0123456789abcdef0123456789abcdef')).toBeInTheDocument();
    expect(screen.getByText(/припиняє використовувати токен доступу/)).toBeInTheDocument();
    expect(screen.queryByText(/обліковий запис Sales AITO видалено/)).not.toBeInTheDocument();
  });

  it.each([{ code: undefined }, { code: 'invalid' }, { code: ['duplicate', 'duplicate'] }])('shows instructions without a valid receipt (%s)', async ({ code }) => {
    render(await DataDeletionPage({ searchParams: Promise.resolve(code ? { code } : {}) }));
    expect(screen.getByText(/не створює запиту/)).toBeInTheDocument();
    expect(screen.queryByText(/Код підтвердження|запит на видалення даних прийнято/i)).not.toBeInTheDocument();
  });
});
