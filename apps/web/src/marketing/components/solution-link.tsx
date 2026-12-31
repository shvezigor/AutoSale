import Link from 'next/link';

import { solutionLabels, type SolutionSlug } from '../content/solutions';
import { localizedPath, type Locale } from '../routing/locales';

export function SolutionLink({ locale, slug }: { locale: Locale; slug: SolutionSlug }) {
  return (
    <Link className="solution-link" href={localizedPath(locale, '/' + slug)}>
      {solutionLabels[slug][locale]}&nbsp;<span aria-hidden="true">→</span>
    </Link>
  );
}
