'use client';

import type { AdminOperationsSummary, AdminPlatformOverview } from '../../../../packages/contracts/src/auth';
import Link from 'next/link';

import { useI18n } from '../i18n/i18n-provider';
import { getAdminCopy } from './admin-copy';

export function AdminDashboard({ overview, operations }: { overview: AdminPlatformOverview; operations: AdminOperationsSummary }) {
  const { locale, formatDate, formatNumber } = useI18n();
  const text = getAdminCopy(locale);
  const metrics = [
    { label: text.dashboard.metrics.clients, value: overview.metrics.tenantCount },
    { label: text.dashboard.metrics.active, value: overview.metrics.activeTenantCount },
    { label: text.dashboard.metrics.blocked, value: overview.metrics.blockedTenantCount },
    { label: text.dashboard.metrics.users, value: overview.metrics.userCount },
    { label: text.dashboard.metrics.orders, value: overview.metrics.orderCount },
    { label: text.dashboard.metrics.newClients, value: overview.metrics.newTenantCount30Days },
  ];
  const attentionQueues = operations.queues.filter((queue) => !queue.available || queue.status === 'ATTENTION');
  const otherQueues = operations.queues.filter((queue) => queue.available && queue.status !== 'ATTENTION');
  const needsAttention = overview.status !== 'HEALTHY' || operations.status !== 'HEALTHY' || attentionQueues.length > 0;
  const labels = text.operations;
  return <div className="admin-page">
    <header className="admin-page-heading">
      <div><h1>{text.dashboard.title}</h1></div>
      <div className="admin-page-state">
        <span className={needsAttention ? 'admin-status-pill status-degraded' : 'admin-status-pill'}>{needsAttention ? text.dashboard.degraded : text.dashboard.healthy}</span>
        <small>{text.dashboard.updated.replace('{date}', formatDate(overview.updatedAt, { dateStyle: 'medium', timeStyle: 'short' }))}</small>
      </div>
    </header>
    <section className="admin-overview-metrics" aria-label={text.dashboard.title}>
      {metrics.map((metric) => <div key={metric.label}><span>{metric.label}</span><strong>{formatNumber(metric.value)}</strong></div>)}
    </section>

    <section className="admin-panel admin-processes">
      <header>
        <div>
          <h2>{text.dashboard.operationsTitle}</h2>
          {operations.queues.length === 0
            ? <p>{labels.unavailable}</p>
            : <p>{attentionQueues.length ? text.dashboard.operationsDescription : text.dashboard.allQueuesHealthy}</p>}
        </div>
        <Link className="primary-button" href="/admin/operations">{text.dashboard.operationsAction}</Link>
      </header>
      <ul>
        {[...attentionQueues, ...otherQueues].map((queue) => {
          const alert = !queue.available || queue.status === 'ATTENTION';
          return <li key={queue.queue} className={alert ? 'needs-attention' : ''}>
            <strong>{text.queues[queue.queue]}</strong>
            <span className={`admin-access-status status-${alert ? 'attention' : queue.status.toLowerCase()}`}>
              {!queue.available ? labels.unavailable : alert ? text.dashboard.attention : queue.status === 'IDLE' ? labels.idle : labels.healthy}
            </span>
            <span>{text.dashboard.waiting.replace('{count}', queue.available ? formatNumber(queue.waiting + queue.delayed) : '—')}</span>
            <span>{text.dashboard.failed.replace('{count}', queue.available ? formatNumber(queue.failed) : '—')}</span>
            <span>{text.dashboard.workers.replace('{count}', queue.available ? formatNumber(queue.workerCount) : '—')}</span>
          </li>;
        })}
      </ul>
    </section>
    <Link className="secondary-button admin-clients-link" href="/admin/tenants">{text.dashboard.clientsAction}</Link>
  </div>;
}
