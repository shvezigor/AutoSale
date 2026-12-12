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
        <span>{tab.label}</span>
        <small>{pending && target === tab.id ? t('common.loading') : tab.description}</small>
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
