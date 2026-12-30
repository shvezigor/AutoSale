'use client';

import { RecordEditor } from './record-editor';

import { useRouter } from 'next/navigation';
import { FormEvent, useState } from 'react';
import { mutatingFetch } from '../auth/csrf-fetch';
import { useActivity } from './activity-provider';
import { useConfirm } from './confirm-provider';
import { LoadingButton } from './loading-button';
import { useToast } from './toast-provider';
import { useI18n } from '../i18n/i18n-provider';
import { FormField } from './form-field';
import { focusFirstInvalid, nativeConstraintMessage } from './form-validation';

export interface TeamData {
  members: Array<{ id: string; email: string; name: string; role: 'OWNER' | 'MANAGER'; status: string; createdAt: string }>;
  invitations: Array<{ id: string; email: string; role: string; expiresAt: string; createdAt: string }>;
}

export function TeamManagement({ initial }: { initial: TeamData }) {
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [emailError, setEmailError] = useState('');
  const [feedback, setFeedback] = useState<{ id: string; text: string; ok: boolean } | null>(null);
  const [pending, setPending] = useState<string | null>(null);
  const activity = useActivity();
  const toast = useToast();
  const confirm = useConfirm();
  const { t, formatDate, formatNumber } = useI18n();

  async function update(id: string, path: string, options: RequestInit = {}) {
    if (pending) return;
    const inviting = id === 'invite';
    setFeedback(null);
    setPending(id);
    let ok = false;
    try {
      const response = await activity.run(
        inviting ? t('team.invitationActivity') : t('team.accessActivity'),
        () => mutatingFetch(path, { method: 'POST', ...options }),
      );
      ok = response.ok;
    } catch {
      // A disconnected request has no response. Keep the entered email available for retry.
    } finally {
      setPending(null);
    }

    const text = inviting
      ? ok ? t('team.invitationSent') : t('team.invitationFailed')
      : ok ? t('team.accessUpdated') : t('team.accessFailed');
    toast.show({ type: ok ? 'success' : 'error', title: text });
    if (inviting || !ok) setFeedback({ id, text, ok });
    if (ok) {
      if (inviting) { setEmail(''); setOpen(false); }
      router.refresh();
    }
  }

  function invite(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (pending) return;
    setFeedback(null);
    const control = event.currentTarget.elements.namedItem('email');
    const error = control instanceof HTMLInputElement ? nativeConstraintMessage(control, t) : t('validation.invalid');
    setEmailError(error ?? '');
    if (error) {
      focusFirstInvalid(event.currentTarget, ['email']);
      return;
    }
    void update('invite', '/api/team/invitations', {
      headers: { 'content-type': 'application/json' }, body: JSON.stringify({ email }),
    });
  }

  async function changeAccess(action: 'block' | 'revoke', person: { id: string; email: string }) {
    if (pending) return;
    const blocking = action === 'block';
    const approved = await confirm({
      title: blocking ? t('team.blockTitle') : t('team.revokeTitle'),
      description: blocking ? t('team.blockConfirm', { email: person.email }) : t('team.revokeConfirm', { email: person.email }),
      confirmLabel: blocking ? t('team.block') : t('team.revoke'),
      tone: 'danger',
    });
    if (!approved) return;
    const type = blocking ? 'members' : 'invitations';
    await update(action + person.id, `/api/team/${type}/${person.id}/${action}`);
  }

  return <section className="team-content">
    <header className="team-header">
      <h1>{t('team.title')}</h1>
      <span className="list-result-count">{formatNumber(initial.members.length)}</span>
      <p>{t('team.description')}</p>
    </header>
    <section className="team-invite-card">
      <div><h2 id="invite-heading">{t('editor.teamAccess')}</h2><p>{t('team.expiryHint')}</p></div>
      <button type="button" className="primary-button" aria-haspopup="dialog" disabled={Boolean(pending)}
        onClick={() => { setFeedback(null); setOpen(true); }}>{t('team.inviteTitle')}</button>
      {open && <RecordEditor id="invite-manager" compact title={t('team.inviteTitle')} hint={t('team.expiryHint')}
        pending={pending === 'invite'} submit={t('team.invite')} saving={t('team.inviting')}
        onClose={() => { setOpen(false); setEmail(''); setEmailError(''); setFeedback(null); }}>
      <form id="invite-manager" className="invite-form" noValidate method="post" aria-labelledby="invite-manager-title" onSubmit={invite}>
        <FormField id="team-invite-email" label={t('team.managerEmail')} error={emailError} required>
          <input name="email" required type="email" autoComplete="off" placeholder="name@example.com"
            readOnly={pending === 'invite'} value={email} onChange={event => {
              setEmail(event.target.value);
              setEmailError('');
              if (feedback?.id === 'invite') setFeedback(null);
            }} />
        </FormField>
        {feedback?.id === 'invite' && <p className="team-feedback" role={feedback.ok ? 'status' : 'alert'}>{feedback.text}</p>}
      </form>
      </RecordEditor>}
    </section>

    <section className="team-list" aria-labelledby="members-heading">
      <h2 id="members-heading">{t('team.users')}</h2>
      <ul>
        {initial.members.map(member => <li className="team-person" key={member.id}>
          <span className="team-avatar" aria-hidden="true">{initials(member.name || member.email)}</span>
          <div className="team-identity" id={`member-${member.id}`}>
            <strong>{member.name}</strong><span>{member.email}</span>
          </div>
          <span className="team-role">{member.role === 'OWNER' ? t('team.owner') : t('team.manager')}</span>
          <span className="team-status" data-active={member.status === 'ACTIVE'}>
            {member.status === 'ACTIVE' ? t('team.active') : t('team.blocked')}
          </span>
          {member.role === 'MANAGER' && member.status === 'ACTIVE' &&
            <LoadingButton className="danger-button" type="button" aria-describedby={`member-${member.id}`}
              disabled={Boolean(pending)} pending={pending === 'block' + member.id} onClick={() => void changeAccess('block', member)}>
              {t('team.block')}
            </LoadingButton>}
          {feedback?.id === 'block' + member.id && <p role="alert" className="team-feedback">{feedback.text}</p>}
        </li>)}
      </ul>
    </section>

    <section className="team-list" aria-labelledby="invitations-heading">
      <h2 id="invitations-heading">{t('team.pending')} <span>{formatNumber(initial.invitations.length)}</span></h2>
      {initial.invitations.length === 0 ? <p className="team-empty">{t('team.noInvitations')}</p> :
        <ul>{initial.invitations.map(invitation => <li className="team-invitation" key={invitation.id}>
          <span className="team-avatar" aria-hidden="true">
            <svg width="19" height="19" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8">
              <rect x="3" y="5" width="18" height="14" rx="3" /><path d="m4 7 8 6 8-6" />
            </svg>
          </span>
          <div className="team-identity" id={`invitation-${invitation.id}`}>
            <strong>{invitation.email}</strong>
            <span>{t('team.validUntil', { date: formatDate(invitation.expiresAt) })}</span>
          </div>
          <LoadingButton className="secondary-button" type="button" aria-describedby={`invitation-${invitation.id}`}
            disabled={Boolean(pending)} pending={pending === 'revoke' + invitation.id} onClick={() => void changeAccess('revoke', invitation)}>
            {t('team.revoke')}
          </LoadingButton>
          {feedback?.id === 'revoke' + invitation.id && <p role="alert" className="team-feedback">{feedback.text}</p>}
        </li>)}</ul>}
    </section>
  </section>;
}

function initials(value: string) { return value.trim().split(/\s+/).slice(0, 2).map((part) => part[0]?.toUpperCase()).join(''); }
