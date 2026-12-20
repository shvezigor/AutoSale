'use client';

import { useI18n } from '../../../src/i18n/i18n-provider';

export default function ConversationsPage() {
  const { t } = useI18n();
  return (
    <div className="conversation-detail-transition conversation-detail-empty">
      <section className="conversation-empty">
        <div className="empty-icon" aria-hidden="true"><svg viewBox="0 0 24 24"><path d="M3 4h18v13H9l-5 4v-4H3zM8 9h8m-8 4h4" /></svg></div>
        <h2>{t('conversations.selectTitle')}</h2>
        <p>{t('conversations.selectDescription')}</p>
      </section>
    </div>
  );
}
