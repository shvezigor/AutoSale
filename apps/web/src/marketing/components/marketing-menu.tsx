'use client';

import { ListIcon } from '@phosphor-icons/react/dist/ssr/List';
import { type ReactNode, useEffect, useRef } from 'react';

export function MarketingMenu({ label, children }: { label: string; children: ReactNode }) {
  const menu = useRef<HTMLDetailsElement>(null);

  useEffect(() => {
    const element = menu.current;
    if (!element) return;
    function dismiss(event: Event) {
      if (element?.open && event.target instanceof Node && !element.contains(event.target)) {
        element.open = false;
      }
    }
    function onEscape(event: KeyboardEvent) {
      if (event.key !== 'Escape' || !element?.open) return;
      element.open = false;
      element.querySelector('summary')?.focus();
    }
    document.addEventListener('keydown', onEscape);
    document.addEventListener('pointerdown', dismiss);
    document.addEventListener('focusin', dismiss);
    return () => {
      document.removeEventListener('keydown', onEscape);
      document.removeEventListener('pointerdown', dismiss);
      document.removeEventListener('focusin', dismiss);
    };
  }, []);

  return (
    <details className="marketing-menu" ref={menu}>
      <summary>{label}<ListIcon aria-hidden="true" size={24} /></summary>
      <nav className="marketing-menu__panel" aria-label={label} onClick={(event) => {
        if (event.target instanceof Element && event.target.closest('a') && menu.current) {
          menu.current.open = false;
        }
      }}>
        {children}
      </nav>
    </details>
  );
}
