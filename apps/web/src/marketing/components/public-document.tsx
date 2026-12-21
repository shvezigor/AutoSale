import type { ReactNode } from 'react';

import { MarketingFooter } from './marketing-footer';
import { MarketingHeader } from './marketing-header';

export function PublicDocument({ title, label, children }: { title: string; label: string; children: ReactNode }) {
  return (
    <div className="marketing" lang="uk">
      <MarketingHeader locale="uk" localized={false} />
      <main id="main-content" className="public-document">
        <header>
          <div className="marketing-shell">
            <p>{label}</p>
            <h1>{title}</h1>
          </div>
        </header>
        <div className="marketing-shell public-document__body">{children}</div>
      </main>
      <MarketingFooter locale="uk" />
    </div>
  );
}
