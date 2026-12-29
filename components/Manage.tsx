'use client';

import Link from 'next/link';
import { useEffect, useRef, useState, type FormEvent } from 'react';
import { accountsOn, supabase, useAccount, useOwner } from '@/lib/account';
import { documentPath, loadAdded } from '@/lib/added';
import { createStudySet } from '@/lib/api';
import { readFile } from '@/lib/files';
import { summarize } from '@/lib/items';
import type { AddedEntry, Visibility } from '@/lib/types';

export function Manage() {
  const { status } = useAccount();
  const owner = useOwner();
  const [entries, setEntries] = useState<AddedEntry[] | null>(null);
  const [title, setTitle] = useState('');
  const [busy, setBusy] = useState('');
  const [done, setDone] = useState('');
  const [error, setError] = useState('');
  const form = useRef<HTMLFormElement>(null);

  useEffect(() => {
    if (!owner) return;
    let active = true;
    loadAdded()
      .then((list) => { if (active) setEntries(list); })
      .catch((problem) => {
        if (active) setError(problem?.code === 'PGRST205' ? 'The database is not ready yet. Run the library_documents SQL file in Supabase, then refresh.' : 'Your documents could not be loaded. Refresh the page to try again.');
      });
    return () => { active = false; };
  }, [owner]);

  if (!accountsOn || status === 'out' || owner === false && status === 'in') {
    return (
      <div className="page">
        <h1>Add to library</h1>
        <p>{status === 'in' ? 'Only the library owner can add documents.' : <><Link href="/account">Sign in</Link> as the library owner to add documents.</>}</p>
      </div>
    );
  }
  if (!owner) return <div className="page"><h1>Add to library</h1><p role="status">Loading…</p></div>;

  async function run(label: string, action: () => Promise<string>) {
    setBusy(label);
    setDone('');
    setError('');
    try {
      const message = await action();
      setDone(message);
      setEntries(await loadAdded());
    } catch (problem) {
      const code = (problem as { code?: string })?.code;
      setError(code ? 'The change was not saved. Check your connection and try again.' : problem instanceof Error ? problem.message : 'Something went wrong. Try again.');
    } finally {
      setBusy('');
    }
  }

  function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const data = new FormData(event.currentTarget);
    const file = data.get('file') as File;
    void run('Reading your file…', async () => {
      const study = await createStudySet(await readFile(file, setBusy), setBusy);
      const visibility = data.get('visibility') as Visibility;
      const { error: problem } = await supabase().from('library_documents').insert({
        ...summarize({ id: `doc-${crypto.randomUUID()}`, title: title.trim(), subject: String(data.get('subject')).trim(), study }),
        visibility,
        study: { ...study, notice: null },
      });
      if (problem) throw problem;
      form.current?.reset();
      setTitle('');
      return `“${title.trim()}” is in the library with ${study.topics.length} ${study.topics.length === 1 ? 'section' : 'sections'}. Open it to check that it reads well.`;
    });
  }

  const change = (entry: AddedEntry, visibility: Visibility) =>
    run('Saving…', async () => {
      const { error: problem } = await supabase().from('library_documents').update({ visibility }).eq('id', entry.id);
      if (problem) throw problem;
      return `“${entry.title}” is now for ${visibility === 'everyone' ? 'everyone' : 'signed-in readers only'}.`;
    });

  function remove(entry: AddedEntry) {
    if (!window.confirm(`Delete “${entry.title}” from the library? Readers will no longer see it. This cannot be undone.`)) return;
    void run('Deleting…', async () => {
      const { error: problem } = await supabase().from('library_documents').delete().eq('id', entry.id);
      if (problem) throw problem;
      return `“${entry.title}” was deleted.`;
    });
  }

  return (
    <div className="page">
      <h1>Add to library</h1>
      <p className="lead">Upload a document and choose who can read it.</p>
      <form ref={form} className="notes-form" onSubmit={submit}>
        <label>PDF, Word, TXT or MD file
          <input name="file" type="file" accept=".pdf,.docx,.txt,.md" required
            onChange={(event) => { const name = event.target.files?.[0]?.name; if (name && !title) setTitle(name.replace(/\.[^.]+$/, '').slice(0, 150)); }} />
        </label>
        <label>Title <input value={title} maxLength={150} required pattern=".*\S.*" onChange={(event) => setTitle(event.target.value)} /></label>
        <label>Subject
          <input name="subject" maxLength={60} required pattern=".*\S.*" list="subjects" />
        </label>
        <datalist id="subjects">{[...new Set(entries?.map((entry) => entry.subject))].map((subject) => <option key={subject} value={subject} />)}</datalist>
        <fieldset>
          <legend>Who can read it?</legend>
          <label className="choice"><input type="radio" name="visibility" value="everyone" required /><span>Everyone with the link, no account needed</span></label>
          <label className="choice"><input type="radio" name="visibility" value="members" /><span>Signed-in readers only</span></label>
        </fieldset>
        <p className="small">Readers get the text, not the original file. Pictures and scanned pages are left out. Add only documents you are allowed to share.</p>
        <button className="button" disabled={!!busy}>Add to library</button>
      </form>
      <p role="status" className="account-status">{busy || done}</p>
      {error && <p className="warning" role="alert">{error}</p>}
      {entries && entries.length > 0 && (
        <section className="subject">
          <h2>Documents you added</h2>
          <ul className="documents">
            {entries.map((entry) => (
              <li key={entry.id}>
                <div>
                  <h3><Link href={documentPath(entry.id)}>{entry.title}</Link></h3>
                  <p>{entry.subject}</p>
                </div>
                <div className="manage-actions">
                  <label>Who can read it
                    <select value={entry.visibility} disabled={!!busy} onChange={(event) => void change(entry, event.target.value as Visibility)}>
                      <option value="everyone">Everyone</option>
                      <option value="members">Signed-in readers</option>
                    </select>
                  </label>
                  <button type="button" className="link-button" disabled={!!busy} onClick={() => remove(entry)}>
                    Delete<span className="visually-hidden"> {entry.title}</span>
                  </button>
                </div>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
