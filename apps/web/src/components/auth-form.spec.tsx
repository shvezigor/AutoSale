import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

vi.mock('next/navigation', () => ({ useRouter: () => ({ refresh: vi.fn() }) }));

import { I18nProvider } from '../i18n/i18n-provider';
import { ForgotPasswordForm, LoginForm, RegisterForm } from './auth-form';

function renderAuth(node: React.ReactNode, locale: 'uk' | 'en' = 'uk') {
  return render(<I18nProvider locale={locale} authenticated={false}>{node}</I18nProvider>);
}

afterEach(cleanup);

describe('authentication forms', () => {
  it.each(['uk', 'en'] as const)('shows the selected plan and trial terms in %s', (locale) => {
    renderAuth(<RegisterForm submit={vi.fn()} planId="growth" />, locale);
    expect(screen.getByText(/Growth/)).toBeVisible();
    expect(screen.getByText(locale === 'uk' ? /імпорту каталогу/ : /importing your catalogue/)).toBeVisible();
    expect(screen.getByRole('link', { name: locale === 'uk' ? 'Змінити тариф' : 'Change plan' }))
      .toHaveAttribute('href', `/${locale}/pricing`);
  });

  it('ignores unrecognized plan names and still explains the trial', () => {
    renderAuth(<RegisterForm submit={vi.fn()} planId="fictional-custom" />);
    expect(screen.queryByText(/fictional-custom|Вас цікавить/)).toBeNull();
    expect(screen.getByText(/Без картки/)).toBeVisible();
  });

  it('shows every required login error after submit and focuses the first field', async () => {
    const submit = vi.fn();
    renderAuth(<LoginForm submit={submit} />);

    fireEvent.click(screen.getByRole('button', { name: 'Увійти' }));

    expect(await screen.findAllByText('Заповніть це поле.')).toHaveLength(2);
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(screen.getByLabelText('Email')).toHaveAttribute('aria-invalid', 'true');
    expect(screen.getByLabelText('Пароль')).toHaveAttribute('aria-invalid', 'true');
    expect(submit).not.toHaveBeenCalled();
  });

  it('places format and length errors under registration fields without sending', async () => {
    const submit = vi.fn();
    renderAuth(<RegisterForm submit={submit} />);
    fireEvent.change(screen.getByLabelText('Ім’я'), { target: { value: 'Олена' } });
    fireEvent.change(screen.getByLabelText('Назва організації'), { target: { value: 'Крамниця' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'invalid' } });
    fireEvent.change(screen.getByLabelText(/Пароль/), { target: { value: 'short' } });

    fireEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));

    expect(await screen.findByText('Введіть коректну email-адресу.')).toHaveAttribute('id', 'auth-email-error');
    expect(screen.getByText('Введіть щонайменше 12 символів.')).toHaveAttribute('id', 'auth-password-error');
    expect(screen.getByLabelText('Email')).toHaveFocus();
    expect(submit).not.toHaveBeenCalled();
  });

  it('submits login credentials and shows a safe error', async () => {
    const submit = vi.fn().mockResolvedValue({ ok: false });
    renderAuth(<LoginForm submit={submit} />);

    expect(screen.getByRole('button', { name: 'Продовжити з Google' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.com' } });
    fireEvent.change(screen.getByLabelText('Пароль'), { target: { value: 'wrong-password' } });
    fireEvent.click(screen.getByRole('button', { name: 'Увійти' }));

    await waitFor(() => expect(submit).toHaveBeenCalledWith({ email: 'owner@example.com', password: 'wrong-password' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Не вдалося увійти');
  });

  it('collects all required owner registration fields', async () => {
    const submit = vi.fn().mockResolvedValue({ ok: true });
    renderAuth(<RegisterForm submit={submit} />);

    expect(screen.getByRole('button', { name: 'Продовжити з Google' })).toBeInTheDocument();

    fireEvent.change(screen.getByLabelText('Ім’я'), { target: { value: 'Олена' } });
    fireEvent.change(screen.getByLabelText('Назва організації'), { target: { value: 'Крамниця' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.com' } });
    fireEvent.change(screen.getByLabelText(/Пароль/), { target: { value: 'correct horse battery' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));

    await waitFor(() => expect(submit).toHaveBeenCalledWith({ name: 'Олена', tenantName: 'Крамниця', email: 'owner@example.com', password: 'correct horse battery' }));
    expect(await screen.findByText('Перевірте вашу електронну пошту')).toBeInTheDocument();
  });

  it('shows the development verification link returned by the API', async () => {
    renderAuth(<RegisterForm submit={vi.fn().mockResolvedValue({ ok: true, previewUrl: 'http://localhost/verify-email?token=test-token' })} />);
    fireEvent.change(screen.getByLabelText('Ім’я'), { target: { value: 'Олена' } });
    fireEvent.change(screen.getByLabelText('Назва організації'), { target: { value: 'Крамниця' } });
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.com' } });
    fireEvent.change(screen.getByLabelText(/Пароль/), { target: { value: 'correct horse battery' } });
    fireEvent.click(screen.getByRole('button', { name: 'Зареєструватися' }));
    expect(await screen.findByRole('link', { name: 'Активувати тестовий акаунт' })).toHaveAttribute('href', 'http://localhost/verify-email?token=test-token');
  });

  it('uses a neutral success message for password recovery', async () => {
    renderAuth(<ForgotPasswordForm submit={vi.fn().mockResolvedValue({ ok: true })} />);
    fireEvent.change(screen.getByLabelText('Email'), { target: { value: 'owner@example.com' } });
    fireEvent.click(screen.getByRole('button', { name: 'Надіслати посилання' }));
    expect(await screen.findByText('Якщо акаунт існує, лист уже надіслано.')).toBeInTheDocument();
  });

  it('renders the login journey in English', () => {
    renderAuth(<LoginForm submit={vi.fn()} />, 'en');
    expect(screen.getByRole('main')).toHaveClass('auth-layout');
    expect(screen.getByRole('heading', { level: 1 })).toHaveTextContent('Sign in to Sales AITO');
    expect(screen.getByRole('link', { name: 'Sales AITO' })).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Sign in to Sales AITO' })).toBeInTheDocument();
    expect(screen.getByLabelText('Password')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Continue with Google' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Sign in' })).toBeInTheDocument();
  });

  it('uses the same public brand and a form heading for registration', () => {
    renderAuth(<RegisterForm submit={vi.fn()} />);
    expect(screen.getByRole('main')).toHaveClass('auth-layout');
    expect(screen.getByRole('link', {name: 'Sales AITO'})).toHaveAttribute('href', '/uk');
    expect(screen.getByRole('heading', {level: 1})).toHaveTextContent('Створіть робочий простір');
  });
});
