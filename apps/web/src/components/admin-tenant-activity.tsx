'use client';

import { useRouter } from 'next/navigation';
import { useEffect } from 'react';
import type { AdminTenantSummary } from '../../../../packages/contracts/src/auth';
import { useI18n } from '../i18n/i18n-provider';
import { getAdminCopy } from './admin-copy';

export function useTenantActivityRefresh() {
  const router = useRouter();
  useEffect(() => {
    const refresh = () => {
      if (document.visibilityState === 'visible') router.refresh();
    };
    const timer = window.setInterval(refresh, 60_000);
    document.addEventListener('visibilitychange', refresh);
    return () => {
      window.clearInterval(timer);
      document.removeEventListener('visibilitychange', refresh);
    };
  }, [router]);
}

export function ActivityTime({ value }: { value: string | null | undefined }) {
  const { locale, formatDate } = useI18n();
  if (!value) return <span>{getAdminCopy(locale).activity.empty}</span>;
  return <time dateTime={value} title={formatDate(value, { dateStyle: 'long', timeStyle: 'long' })}>
    {formatDate(value, { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })}
  </time>;
}

export function AdminTenantActivity({ tenant }: { tenant: AdminTenantSummary }) {
  const { locale } = useI18n();
  const { activity, clients } = getAdminCopy(locale);
  const events = [
    { label: activity.login, at: tenant.lastLoginAt },
    { label: activity.session, at: tenant.lastSeenAt },
    { label: activity.catalogue, at: tenant.lastCatalogueAt },
    { label: activity.connection, at: tenant.lastConnectionAt },
    { label: activity.profile, at: tenant.lastProfileAt },
  ].sort((a, b) => (b.at ?? '').localeCompare(a.at ?? ''));
  return <section className="admin-panel admin-activity" aria-labelledby="activity-heading">
    <h2 id="activity-heading">{activity.title}</h2>
    <p>{activity.hint}</p>
    <dl>
      <div><dt>{clients.columns.activity}</dt><dd><ActivityTime value={tenant.lastActivityAt} /></dd></div>
      {events.map(({ label, at }) => <div key={label}><dt>{label}</dt><dd><ActivityTime value={at} /></dd></div>)}
    </dl>
  </section>;
}
