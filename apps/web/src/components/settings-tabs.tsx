'use client';

import { type KeyboardEvent, type ReactNode, useEffect, useRef, useState, useTransition } from 'react';
import { useRouter } from 'next/navigation';
import { useI18n } from '../i18n/i18n-provider';

export type SettingsTabId = 'social' | 'notifications' | 'suppliers' | 'delivery' | 'payments' | 'data' | 'orders';

type SettingsTab = {
  id: SettingsTabId;
  label: string;
  description: string;
};

const tabSymbols: Record<SettingsTabId, string> = {
  data: 'M4 4h16v16H4zM4 10h16M10 10v10M4 15h16',
  social: 'M3 4h18v13H9l-5 4v-4H3zM8 9h8M8 13h5',
  orders: 'M5 7h14l1 14H4L5 7zm4 2V6a3 3 0 0 1 6 0v3',
  suppliers: 'm12 3 9 5v9l-9 5-9-5V8zM3 8l9 5 9-5m-9 5v9M8 6l9 5',
  delivery: 'M3 17V5h12v12H9m6-9h4l3 5v4h-2m-5 0h1M9 17a2 2 0 1 1-4 0 2 2 0 0 1 4 0Zm11 0a2 2 0 1 1-4 0 2 2 0 0 1 4 0Z',
  payments: 'M3 5h18v14H3zM3 10h18M7 15h3',
  notifications: 'M4 17h16l-2-3V9a6 6 0 0 0-12 0v5zM10 20q2 3 4 0',
};

function SectionIcon({ id }: { id: SettingsTabId }) {
  return <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d={tabSymbols[id]} /></svg>;
}

export function SettingsTabs({ initialTab, tabs, children }: { initialTab: SettingsTabId; tabs: SettingsTab[]; children: ReactNode }) {
  const { t } = useI18n();
  const router = useRouter();
  const [pending, startTransition] = useTransition();
  const [target, setTarget] = useState(initialTab);
  const tabRefs = useRef<Array<HTMLButtonElement | null>>([]);

  useEffect(() => {
    const active = tabRefs.current[tabs.findIndex(tab => tab.id === initialTab)];
    const strip = active?.parentElement;
    if (!active || !strip || strip.scrollWidth <= strip.clientWidth) return;
    // Reveal a deep-linked tab without scrolling the page or stealing focus.
    const bounds = strip.getBoundingClientRect();
    const item = active.getBoundingClientRect();
    if (item.left < bounds.left || item.right > bounds.right) {
      strip.scrollLeft += item.left - bounds.left - (bounds.width - item.width) / 2;
    }
  }, [initialTab, tabs]);

  useEffect(() => {
    const hash = window.location.hash.slice(1);
    const requested = hash === 'telegram' ? 'notifications' : hash === 'google' ? 'data' : hash === 'instagram' ? 'social' : hash;
    const match = tabs.find(tab => tab.id === requested);
    if (match && match.id !== initialTab) router.replace(`/settings?tab=${match.id}`, { scroll: false });
  }, [initialTab, router, tabs]);

  function selectTab(id: SettingsTabId) {
    if (!pending && id === initialTab) return;
    setTarget(id);
    startTransition(() => router.replace(`/settings?tab=${id}`, { scroll: false }));
  }

  function handleKeys(event: KeyboardEvent<HTMLButtonElement>, index: number) {
    let nextIndex: number | null = null;
    if (event.key === 'ArrowRight') nextIndex = (index + 1) % tabs.length;
    if (event.key === 'ArrowLeft') nextIndex = (index - 1 + tabs.length) % tabs.length;
    if (event.key === 'Home') nextIndex = 0;
    if (event.key === 'End') nextIndex = tabs.length - 1;
    if (nextIndex === null) return;
    event.preventDefault();
    const next = tabs[nextIndex];
    if (!next) return;
    selectTab(next.id);
    tabRefs.current[nextIndex]?.focus();
  }

  const active = tabs.find((tab) => tab.id === initialTab) ?? tabs[0];
  if (!active) return null;

  return <>
    <label className="settings-picker">
      <span className="sr-only">{t('settings.sections')}</span>
      <SectionIcon id={pending ? target : active.id} />
      <select value={pending ? target : active.id} onChange={event => selectTab(event.currentTarget.value as SettingsTabId)} aria-busy={pending}>
        {tabs.map(tab => <option key={tab.id} value={tab.id}>{tab.label}</option>)}
      </select>
      <svg aria-hidden="true" viewBox="0 0 24 24" width="20" height="20"><path d="m6 9 6 6 6-6" stroke="currentColor" strokeWidth="2" fill="none" /></svg>
    </label>
    {pending && <span className="settings-loading" role="status">{t('common.loading')}</span>}
    <div className="settings-tabs" role="tablist" aria-label={t('settings.sections')}>
      {tabs.map((tab, index) => <button
        key={tab.id}
        ref={(node) => { tabRefs.current[index] = node; }}
        id={`settings-tab-${tab.id}`}
        className="settings-tab"
        type="button"
        role="tab"
        aria-controls={`settings-panel-${tab.id}`}
        aria-busy={pending && target === tab.id}
        aria-selected={active.id === tab.id}
        tabIndex={active.id === tab.id ? 0 : -1}
        onClick={() => selectTab(tab.id)}
        onKeyDown={(event) => handleKeys(event, index)}
      >
        <SectionIcon id={tab.id} />
        <span>{tab.label}</span>
        <small className="sr-only">{tab.description}</small>
      </button>)}
    </div>
    <div
      id={`settings-panel-${active.id}`}
      className="settings-tab-panel"
      role="tabpanel"
      aria-labelledby={`settings-tab-${active.id}`}
      aria-busy={pending}
    >{children}</div>
  </>;
}
