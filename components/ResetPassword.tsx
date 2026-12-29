'use client';

import Link from 'next/link';
import { useState, type FormEvent } from 'react';
import { accountsOn, supabase } from '@/lib/account';
import { REPLIES } from '@/lib/recovery';
import { readAnswers, RecoveryFields } from './RecoveryFields';

export function ResetPassword() {
  const [count, setCount] = useState(1);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [message, setMessage] = useState('');

  if (!accountsOn) return <div className="page"><h1>Accounts are not set up</h1></div>;
  if (done) {
    return (
      <div className="page">
        <h1>Your password is changed</h1>
        <p className="lead">Sign in with your new password on each device.</p>
        <p className="account-actions"><Link className="button" href="/account">Sign in</Link></p>
      </div>
    );
  }

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    setMessage('');
    const { data: reply, error } = await supabase().rpc('reset_password', {
      account_email: String(data.get('email')), answers: readAnswers(data), new_password: String(data.get('password')),
    });
    setBusy(false);
    if (reply === 'ok') setDone(true);
    else setMessage(error ? 'That did not work. Check your connection and try again.' : REPLIES[reply] ?? 'That did not work. Try again.');
  }

  return (
    <div className="page">
      <h1>Reset your password</h1>
      <p className="lead">Answer one of the questions you chose when you created your account. Library owners must answer all three.</p>
      <form className="notes-form account-form" onSubmit={submit}>
        <label>Email <input name="email" type="email" autoComplete="email" required /></label>
        <RecoveryFields count={count} />
        {count < 3 && <button type="button" className="link-button" onClick={() => setCount(count + 1)}>Add another answer</button>}
        <label>New password <input name="password" type="password" autoComplete="new-password" required minLength={8} maxLength={72} /></label>
        <button className="button" disabled={busy}>Change password</button>
        {message && <p className="warning" role="alert">{message}</p>}
      </form>
      <Link href="/account">Back to sign in</Link>
    </div>
  );
}
