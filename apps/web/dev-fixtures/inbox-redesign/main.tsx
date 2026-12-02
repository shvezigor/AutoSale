import { createRoot } from 'react-dom/client';
import { conversationDetailResponseSchema, conversationListResponseSchema, conversationStatusCountsSchema } from '../../../../packages/contracts/src/conversations';
import { I18nProvider } from '../../src/i18n/i18n-provider';
import { InboxShell } from '../../src/components/inbox-shell';
import { SocialReplyComposer } from '../../src/components/social-reply-composer';
import { ConversationStatusMenu } from '../../src/components/conversation-status-menu';
import { ConversationOrderPanel } from '../../src/components/conversation-order-panel';
import { ToastProvider } from '../../src/components/toast-provider';
import '../../app/globals.css';
import './style.css';
async function mount() {
  const id = location.pathname.split('/')[2] || '11111111-1111-4111-8111-000000000001';
  const [detail, list, counts] = await Promise.all([fetch('/api/conversations/'+id).then(r=>r.json()),fetch('/api/conversations').then(r=>r.json()),fetch('/api/conversations/status-counts').then(r=>r.json())]);
  const conversation = conversationDetailResponseSchema.parse(detail);
  const name = conversation.participantName!;
  const locale = new URLSearchParams(location.search).get('locale') === 'en' ? 'en' : 'uk';
  createRoot(document.getElementById('root')!).render(<I18nProvider locale={locale} authenticated={false}><ToastProvider>
    <header className="fixture-notice">Sales AITO · Fictional local acceptance · No external messages</header>
    <div className="workspace-route-transition"><InboxShell initialPage={conversationListResponseSchema.parse(list)} initialCounts={conversationStatusCountsSchema.parse(counts)}>
      <div className="conversation-detail-transition"><section className="conversation-panel">
        <header className="conversation-header"><span className="avatar large" aria-hidden="true">СП</span><span className="conversation-header-identity"><h2>{name}</h2><small>@{conversation.participantUsername} · {conversation.channel}</small></span>
        <ConversationStatusMenu id={conversation.id} name={name} workflowStatus={conversation.workflowStatus} statusVersion={conversation.statusVersion} detail /></header>
        <SocialReplyComposer key={id} initialConversation={conversation} canManageSettings={false} draftsEnabled />
      </section><ConversationOrderPanel key={id} conversationId={id} customerName={name} customerUsername={conversation.participantUsername} initialState={{order:null}} /></div>
    </InboxShell></div>
  </ToastProvider></I18nProvider>);
}
void mount().catch(error => { document.getElementById('root')!.textContent=String(error); });
