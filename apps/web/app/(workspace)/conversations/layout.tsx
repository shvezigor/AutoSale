import type { ReactNode } from 'react';

import { getConversations, getConversationStatusCounts } from '../../../src/api/conversations';
import { getServerSession } from '../../../src/auth/session';
import { InboxScope } from '../../../src/components/inbox-bookmarks';
import { InboxShell } from '../../../src/components/inbox-shell';

export default async function ConversationsLayout({ children }: { children: ReactNode }) {
  const [initialPage, initialCounts, session] = await Promise.all([
    getConversations({ status: 'ACTIVE' }), getConversationStatusCounts(), getServerSession(),
  ]);
  const scope = session?.tenantId ? session.tenantId + ':' + session.userId : null;

  return <InboxScope key={scope} value={scope}>
    <InboxShell initialPage={initialPage} initialCounts={initialCounts}>{children}</InboxShell>
  </InboxScope>;
}
