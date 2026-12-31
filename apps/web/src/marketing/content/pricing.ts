import type { Locale } from '../routing/locales';
import type { LocalizedValue } from './types';

export type PricingPlan = {
  id: 'start' | 'growth' | 'scale';
  monthlyUah: number;
  orders: number;
  channels: '1' | '3' | 'all';
  users: number;
  products: number;
  name: string;
  summary: LocalizedValue<string>;
  featured?: boolean;
};

export const annualDiscount = 0.2;

export const pricingPlans: PricingPlan[] = [
  { id: 'start', name: 'Start', monthlyUah: 350, orders: 300, channels: '1', users: 3, products: 2000, summary: { uk: 'Для невеликого магазину та перших замовлень.', en: 'For small shops handling their first orders.' } },
  { id: 'growth', name: 'Growth', monthlyUah: 1000, orders: 1500, channels: '3', users: 10, products: 10000, featured: true, summary: { uk: 'Для команди, що масштабує щоденний потік замовлень.', en: 'For a team scaling its daily order flow.' } },
  { id: 'scale', name: 'Scale', monthlyUah: 1500, orders: 5000, channels: 'all', users: 25, products: 50000, summary: { uk: 'Для великих каталогів і значного обсягу замовлень.', en: 'For large catalogues and high order volumes.' } },
];

export function annualPrice(monthlyUah: number): number {
  return Math.round(monthlyUah * 12 * (1 - annualDiscount));
}

export function registrationPath(locale: Locale, plan?: PricingPlan['id']) {
  return plan ? `/register?plan=${plan}&lang=${locale}` : `/register?lang=${locale}`;
}

export const trialStart = {
  uk: 'Відлік почнеться, щойно ви підключите Instagram або завершите імпорт каталогу, залежно від того, що станеться раніше.',
  en: 'Your trial starts when you connect Instagram or finish importing your catalogue, whichever comes first.',
};

export const trialOffer = {
  uk: '30 днів безкоштовно · Без картки',
  en: '30 days free · No card required',
};
