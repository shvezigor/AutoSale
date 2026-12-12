'use client';

import { useRouter } from 'next/navigation';
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';

import { mutatingFetch } from '../auth/csrf-fetch';
import { LOCALE_COOKIE, type AppLocale } from './locales';
import { createTranslator, type Translator } from './translator';

const dateTimeLocales: Record<AppLocale, string> = { uk: 'uk-UA', en: 'en-US' };

type I18nContextValue = {
  locale: AppLocale;
  t: Translator;
  formatDate: (value: Date | string | number, options?: Intl.DateTimeFormatOptions) => string;
  formatNumber: (value: number, options?: Intl.NumberFormatOptions) => string;
  setLocale: (locale: AppLocale) => Promise<void>;
};

const I18nContext = createContext<I18nContextValue | null>(null);
function createFormatters(locale: AppLocale) {
  const language = dateTimeLocales[locale];
  const numbers = new Map<string, Intl.NumberFormat>();
  const dates = new Map<string, Intl.DateTimeFormat>();

  return {
    formatNumber(value: number, options?: Intl.NumberFormatOptions) {
      const key = JSON.stringify(options ?? {});
      let formatter = numbers.get(key);
      if (!formatter) {
        formatter = new Intl.NumberFormat(language, options);
        if (numbers.size < 32) numbers.set(key, formatter);
      }
      return formatter.format(value);
    },
    formatDate(value: Date | string | number, options?: Intl.DateTimeFormatOptions) {
      const key = JSON.stringify(options ?? {});
      let formatter = dates.get(key);
      if (!formatter) {
        formatter = new Intl.DateTimeFormat(language, { timeZone: 'Europe/Kyiv', ...options });
        if (dates.size < 32) dates.set(key, formatter);
      }
      return formatter.format(value instanceof Date ? value : new Date(value));
    },
  };
}

const fallbackI18n: I18nContextValue = {
  locale: 'uk',
  t: createTranslator('uk'),
  ...createFormatters('uk'),
  setLocale: async () => undefined,
};

function persistLocaleCookie(locale: AppLocale) {
  const secure = window.location.protocol === 'https:' ? '; Secure' : '';
  document.cookie = `${LOCALE_COOKIE}=${locale}; Path=/; Max-Age=31536000; SameSite=Lax${secure}`;
}

export function I18nProvider({
  children,
  locale: initialLocale,
  authenticated,
}: {
  children: ReactNode;
  locale: AppLocale;
  authenticated: boolean;
}) {
  const router = useRouter();
  const [locale, setCurrentLocale] = useState(initialLocale);

  useEffect(() => setCurrentLocale(initialLocale), [initialLocale]);

  const setLocale = useCallback(async (nextLocale: AppLocale) => {
    if (nextLocale === locale) return;

    const previousLocale = locale;
    setCurrentLocale(nextLocale);

    try {
      if (authenticated) {
        const profileResponse = await fetch('/api/profile', { cache: 'no-store' });
        if (!profileResponse.ok) throw new Error('locale_update_failed');
        const profile = await profileResponse.json() as { name?: unknown; phone?: unknown };
        if (typeof profile.name !== 'string' || (profile.phone !== null && typeof profile.phone !== 'string')) {
          throw new Error('locale_update_failed');
        }
        const response = await mutatingFetch('/api/profile', {
          method: 'PATCH',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ name: profile.name, phone: profile.phone, locale: nextLocale }),
        });
        if (!response.ok) throw new Error('locale_update_failed');
      }
      persistLocaleCookie(nextLocale);
      router.refresh();
    } catch {
      setCurrentLocale(previousLocale);
      throw new Error('locale_update_failed');
    }
  }, [authenticated, locale, router]);

  const value = useMemo<I18nContextValue>(() => ({
    locale,
    t: createTranslator(locale),
    ...createFormatters(locale),
    setLocale,
  }), [locale, setLocale]);

  return <I18nContext.Provider value={value}>{children}</I18nContext.Provider>;
}

export function useI18n(): I18nContextValue {
  return useContext(I18nContext) ?? fallbackI18n;
}

export function useOptionalI18n(): I18nContextValue | null {
  return useContext(I18nContext);
}
