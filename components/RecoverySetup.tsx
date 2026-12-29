'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { supabase } from '@/lib/account';
import { REPLIES } from '@/lib/recovery';
import { readAnswers, RecoveryFields } from './RecoveryFields';

/** Lets a signed-in reader add or change their recovery questions. */
export function RecoverySetup() {
  const [has, setHas] = useState<boolean | null>(null);
  const [editing, setEditing] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  useEffect(() => {
    let active = true;
    supabase().rpc('has_recovery').then(({ data }) => { if (active && typeof data === 'boolean') setHas(data); });
    return () => { active = false; };
  }, []);

  if (has === null) return null;
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    setBusy(true);
    const { data: reply, error } = await supabase().rpc('set_recovery', { current_password: String(data.get('password')), answers: readAnswers(data) });
    setBusy(false);
    if (reply === 'ok') { setHas(true); setEditing(false); setMessage('Your recovery questions are saved.'); }
    else setMessage(error ? 'That was not saved. Check your connection and try again.' : REPLIES[reply] ?? 'That was not saved. Try again.');
  }

  return (
    <section className="recovery-setup">
      <h2>Recovery questions</h2>
      {!editing && (
        <>
          <p>{has ? 'You can use your 3 questions to reset a forgotten password.' : 'You have not set these yet. Without them, you cannot reset a forgotten password.'}</p>
          <button type="button" className="button button-quiet" onClick={() => { setEditing(true); setMessage(''); }}>{has ? 'Change questions' : 'Set recovery questions'}</button>
        </>
      )}
      {editing && (
        <form className="notes-form account-form" onSubmit={submit}>
          <RecoveryFields count={3} />
          <label>Your password <input name="password" type="password" autoComplete="current-password" required /></label>
          <button className="button" disabled={busy}>Save questions</button>
          <button type="button" className="link-button" onClick={() => { setEditing(false); setMessage(''); }}>Cancel</button>
        </form>
      )}
      <p role="status">{message}</p>
    </section>
  );
}
