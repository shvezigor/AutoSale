import type { PricingPlan } from '../content/pricing';
import type { Locale } from '../routing/locales';

export function PlanLimits({ plan, locale, annual }: { plan: PricingPlan; locale: Locale; annual?: number }) {
  const uk = locale === 'uk';
  const format = (value: number) => value.toLocaleString(uk ? 'uk-UA' : 'en-US');
  const channels = {
    '1': uk ? '1 канал продажів' : '1 sales channel',
    '3': uk ? 'До 3 доступних каналів' : 'Up to 3 available channels',
    all: uk ? 'Усі доступні канали' : 'All available channels',
  };
  return (
    <ul className="plan-limits">
      <li>{uk ? `До ${format(plan.orders)} замовлень на місяць` : `Up to ${format(plan.orders)} orders per month`}</li>
      <li>{channels[plan.channels]}</li>
      <li>{uk ? `До ${plan.users} користувачів` : `Up to ${plan.users} users`}</li>
      <li>{uk ? `До ${format(plan.products)} товарів` : `Up to ${format(plan.products)} products`}</li>
      {annual !== undefined && <li>{uk ? `Рік: ${format(annual)} грн` : `Annual: ${format(annual)} UAH`}</li>}
    </ul>
  );
}
