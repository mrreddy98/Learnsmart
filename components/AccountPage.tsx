'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { accountsOn, deleteAccount, signOut, supabase, sync, useAccount, useOwner } from '@/lib/account';

import { readAnswers, RecoveryFields } from './RecoveryFields';
import { RecoverySetup } from './RecoverySetup';

const MESSAGES: Record<string, string> = {
  invalid_credentials: 'The email or password is wrong.',
  email_not_confirmed: 'Open the link in the email we sent you, then sign in.',
  user_already_exists: 'There is already an account with this email. Sign in instead.',
  email_exists: 'There is already an account with this email. Sign in instead.',
  weak_password: 'Choose a longer or less common password.',
  signup_disabled: 'New accounts are closed. Ask the library owner to invite you.',
  email_address_not_authorized: 'Accounts are not fully set up yet. Tell the library owner.',
  over_email_send_rate_limit: 'Too many people are signing up right now. Try again in an hour.',
  over_request_rate_limit: 'Too many tries. Wait a few minutes and try again.',
};
const explain = (error: { code?: string }) =>
  MESSAGES[error.code ?? ''] ?? 'That did not work. Check your connection and try again.';

export function AccountPage() {
  const { status, user, sync: syncing } = useAccount();
  const [creating, setCreating] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');
  const [unsaved, setUnsaved] = useState(false);
  const owner = useOwner();

  if (!accountsOn) return <div className="page"><h1>Accounts are not set up</h1><p>Your progress is saved in this browser.</p></div>;
  if (status === 'loading') return <div className="page"><h1>Account</h1><p role="status">Loading…</p></div>;

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const email = String(data.get('email')).trim();
    const password = String(data.get('password'));
    setBusy(true);
    setMessage('');
    try {
      if (creating) {
        const name = String(data.get('name')).trim();
        const answers = readAnswers(data);
        const { data: result, error } = await supabase().auth.signUp({
          email, password, options: { data: { name }, emailRedirectTo: `${window.location.origin}/account` },
        });
        if (error) setMessage(explain(error));
        // If this fails, the account page asks for the questions again.
        else if (result.session) await supabase().rpc('set_recovery', { current_password: password, answers });
        else { setCreating(false); setMessage('Check your email and open the link to finish. If you already have an account, sign in.'); }
      } else {
        const { error } = await supabase().auth.signInWithPassword({ email, password });
        if (error) setMessage(explain(error));
      }
    } finally {
      setBusy(false);
    }
  }

  async function leave(force: boolean) {
    setBusy(true);
    setUnsaved(!(await signOut(force)));
    setBusy(false);
  }

  if (user) {
    return (
      <div className="page">
        <h1>{user.user_metadata.name || 'Your account'}</h1>
        <p className="lead">{user.email}</p>
        <p role="status" className="account-status">
          {syncing === 'saving' ? 'Saving…' : syncing === 'failed' ? 'Some changes are not saved to your account yet.' : 'Your progress is saved to your account.'}
        </p>
        {syncing === 'failed' && <button type="button" className="button" onClick={() => void sync(true)}>Try again</button>}
        {owner && (
          <p className="account-actions">
            <Link className="button" href="/manage">Add to library</Link>
            <Link className="button" href="/readers">See readers’ progress</Link>
          </p>
        )}
        <p className="notice">The library owner can see your name, your email and how much of each library document you have learnt. They cannot see your own notes.</p>
        {(status === 'in' && !busy) && <RecoverySetup key={user.id} />}
        {unsaved && syncing === 'failed' && (
          <div className="warning" role="alert">
            <p>Some changes could not be saved. If you sign out now, they will be lost.</p>
            <button type="button" className="link-button" onClick={() => leave(true)}>Sign out anyway</button>
          </div>
        )}
        <div className="account-actions">
          <button type="button" className="button button-quiet" disabled={busy} onClick={() => leave(false)}>Sign out</button>
          <button type="button" className="link-button" disabled={busy}
            onClick={async () => {
              if (!window.confirm('Delete your account, your progress and your notes? This cannot be undone.')) return;
              setBusy(true);
              await deleteAccount().catch(() => setMessage('Your account was not deleted. Try again.'));
              setBusy(false);
            }}>
            Delete my account
          </button>
        </div>
        {message && <p className="warning" role="alert">{message}</p>}
      </div>
    );
  }

  return (
    <div className="page" key={creating ? 'create' : 'sign-in'}>
      <h1>{creating ? 'Create an account' : 'Sign in'}</h1>
      <p className="lead">Keep your progress on every device. You can also use LearnSmart without an account.</p>
      <form className="notes-form account-form" onSubmit={submit}>
        {creating && <label>Name <input name="name" autoComplete="name" required maxLength={80} /></label>}
        <label>Email <input name="email" type="email" autoComplete="email" required /></label>
        <label>Password
          <input name="password" type="password" autoComplete={creating ? 'new-password' : 'current-password'} required minLength={creating ? 8 : undefined} maxLength={creating ? 72 : undefined} />
        </label>
        {creating && <p className="notice">Choose 3 questions. If you forget your password, one right answer lets you change it, so pick answers other people do not know.</p>}
        {creating && <RecoveryFields count={3} />}
        {creating && <p className="notice">Use at least 8 characters. The library owner will see your name, your email and how much of each library document you have learnt. They cannot see your own notes.</p>}
        <button className="button" disabled={busy}>{creating ? 'Create account' : 'Sign in'}</button>
        {message && <p className="warning" role="alert">{message}</p>}
      </form>
      <button type="button" className="link-button" onClick={() => { setCreating(!creating); setMessage(''); }}>
        {creating ? 'I already have an account' : 'Create an account'}
      </button>
      {!creating && <p className="forgot"><Link href="/reset">Forgot your password?</Link></p>}
    </div>
  );
}
