'use client';

import type { PublicSession } from '../../../../packages/contracts/src/auth';
import { usePathname } from 'next/navigation';
import { type ReactNode, useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';

import { ActivityProvider } from './activity-provider';
import { AppHeader } from './app-header';
import { PrimaryNavigation } from './primary-navigation';
import { ToastProvider } from './toast-provider';
import { ConfirmProvider } from './confirm-provider';
import { SIDEBAR_STORAGE_KEY } from './sidebar-preference';
import { useModalFocus } from './use-modal-focus';
import { useI18n } from '../i18n/i18n-provider';

type ShellSession = Pick<PublicSession, 'name' | 'email' | 'membershipRole' | 'avatarUrl'>;

export function AuthenticatedShell({ session, children }: { session: ShellSession; children: ReactNode }) {
  const pathname = usePathname();
  const { t } = useI18n();
  const [mobileOpen, setMobileOpen] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const drawer = useRef<HTMLDivElement>(null);
  const closeMobile = useCallback(() => setMobileOpen(false), []);
  useModalFocus(mobileOpen, drawer, closeMobile);
  useLayoutEffect(() => {
    setCollapsed(document.documentElement.dataset.sidebarState === 'collapsed');
  }, []);
  useEffect(() => { closeMobile(); }, [pathname, closeMobile]);

  function handleMobileNavigation(destination: string) {
    // Keep the pending link visible until the new list replaces the current view.
    if (pathname === destination || (destination !== '/orders' && destination !== '/catalogue')) closeMobile();
  }

  function toggleSidebar() {
    const nextCollapsed = !collapsed;
    const value = nextCollapsed ? 'collapsed' : 'expanded';
    setCollapsed(nextCollapsed);
    document.documentElement.dataset.sidebarState = value;
    try { localStorage.setItem(SIDEBAR_STORAGE_KEY, value); } catch { /* Browser privacy settings may disable storage. */ }
  }

  return <ToastProvider><ActivityProvider><ConfirmProvider><div className="authenticated-shell">
    <a className="skip-link" href="#main-content">{t('header.skipToContent')}</a>
    <PrimaryNavigation collapsed={collapsed} onToggleCollapse={toggleSidebar} session={session} />
    <div className="authenticated-workspace" inert={mobileOpen}><AppHeader menuOpen={mobileOpen} menuTriggerRef={menuTrigger} onMenuToggle={() => { menuTrigger.current?.focus(); setMobileOpen(true); }} session={session} /><div id="main-content" tabIndex={-1}>{children}</div></div>
    {mobileOpen && <div ref={drawer} className="mobile-nav-backdrop" role="dialog" aria-modal="true" aria-label={t('header.sectionsMenu')} onMouseDown={(event) => { if (event.target === event.currentTarget) closeMobile(); }}><div className="mobile-nav-drawer"><button className="secondary-button" type="button" onClick={closeMobile}>{t('header.closeMenu')}</button><PrimaryNavigation ariaLabel={t('navigation.mobileLabel')} navId="mobile-navigation" onNavigate={handleMobileNavigation} session={session} /></div></div>}
  </div></ConfirmProvider></ActivityProvider></ToastProvider>;
}
