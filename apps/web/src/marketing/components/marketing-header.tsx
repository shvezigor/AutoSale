import Link from 'next/link';
import { BrandMark } from '../../components/brand-mark';

import { registrationPath } from '../content/pricing';
import { siteCopy } from '../content/site';
import { localizedPath, type Locale } from '../routing/locales';
import { MarketingMenu } from './marketing-menu';
import { LocaleSwitcher } from './locale-switcher';

type MarketingHeaderProps = {
  locale: Locale;
  localized?: boolean;
};

export function MarketingHeader({ locale, localized = true }: MarketingHeaderProps) {
  const copy = siteCopy[locale];
  return (
    <>
      <a className="marketing-skip-link" href="#main-content">{copy.skipLink}</a>
      <header className="marketing-header">
        <div className="marketing-shell marketing-header__inner">
          <Link className="marketing-brand" href={localizedPath(locale)} aria-label="Sales AITO">
            <BrandMark className="marketing-brand__mark" size={30} />
            <span>Sales AITO</span>
          </Link>
          <nav className="marketing-nav" aria-label={copy.navigationLabel}>
            {copy.nav.map((item) => (
              <Link key={item.href} href={localizedPath(locale, item.href)}>{item.label}</Link>
            ))}
          </nav>
          <div className="marketing-header__actions">
            {localized && <LocaleSwitcher className="locale-link" locale={locale} />}
            <Link className="marketing-login" href="/login">{copy.signIn}</Link>
            <Link className="marketing-button marketing-button--compact" href={registrationPath(locale)}>{copy.startFree}</Link>
          </div>
          <MarketingMenu label={copy.menuLabel}>
            {copy.nav.map((item) => (
              <Link key={item.href} href={localizedPath(locale, item.href)}>{item.label}</Link>
            ))}
            <Link href="/login">{copy.signIn}</Link>
            {localized && <LocaleSwitcher locale={locale} />}
            <Link className="marketing-button" href={registrationPath(locale)}>{copy.startFree}</Link>
          </MarketingMenu>
        </div>
      </header>
    </>
  );
}
