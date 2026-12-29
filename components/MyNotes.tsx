'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { createStudySet, getHealth, readFile } from '@/lib/api';
import { addNotes, count, deleteNotes, useSaved } from '@/lib/progress';
import { DocumentView } from './DocumentView';
import { ProgressBar } from './ProgressBar';

const MAX_NOTES = 60_000;

export function MyNotes() {
  const saved = useSaved();
  const [openId, setOpenId] = useState('');
  const [title, setTitle] = useState('');
  const [text, setText] = useState('');
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');
  const [ai, setAi] = useState(false);

  // The open document lives in the address, so the back button works.
  useEffect(() => {
    const update = () => setOpenId(window.location.hash.slice(1));
    update();
    window.addEventListener('hashchange', update);
    getHealth().then((health) => setAi(health.ai)).catch(() => {});
    return () => window.removeEventListener('hashchange', update);
  }, []);

  const open = saved?.notes.find((document) => document.id === openId);
  if (open) {
    return (
      <>
        <p className="back"><a href="#">Back to my notes</a></p>
        <DocumentView key={open.id} document={open} />
      </>
    );
  }

  async function run(label: string, action: () => Promise<void>) {
    setBusy(label);
    setError('');
    try {
      await action();
    } catch (problem) {
      setError(problem instanceof Error ? problem.message : 'Something went wrong. Try again.');
    } finally {
      setBusy('');
    }
  }

  const upload = (file: File) =>
    run('Reading your file…', async () => {
      if (file.size > 4 * 1024 * 1024) throw new Error('This file is over 4 MB. Upload a smaller one, or paste the text.');
      setText((await readFile(file)).text);
      setTitle((before) => before || file.name.replace(/\.[^.]+$/, ''));
    });

  const submit = (event: FormEvent) => {
    event.preventDefault();
    run(ai ? 'Making your checklist. This can take up to a minute…' : 'Making your checklist…', async () => {
      const study = await createStudySet(text, 8);
      const id = `my-${crypto.randomUUID()}`;
      addNotes({ id, subject: 'My notes', title: title.trim() || study.title, study });
      setText('');
      setTitle('');
      window.location.hash = id;
    });
  };

  return (
    <div className="page">
      <h1>My notes</h1>
      <p className="lead">Turn your own notes into a checklist and a quiz. Only you can see them.</p>
      <form className="notes-form" onSubmit={submit}>
        <label>Upload a PDF, Word, TXT or MD file
          <input type="file" accept=".pdf,.docx,.txt,.md" disabled={!!busy}
            onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; if (file) upload(file); }} />
        </label>
        <label>Title (optional) <input value={title} maxLength={100} onChange={(event) => setTitle(event.target.value)} /></label>
        <label>Notes
          <textarea className="paper-input" rows={12} required maxLength={MAX_NOTES} value={text} placeholder="Paste your notes here"
            onChange={(event) => setText(event.target.value)} />
        </label>
        <p className="small">
          {ai ? 'Your notes are sent to Google Gemini to write the checklist. Leave out anything private.' : 'Your notes are processed on our server and not stored there.'}
        </p>
        <button className="button" disabled={!!busy || !text.trim()}>Make my checklist</button>
        <p role="status">{busy}</p>
        {error && <p className="warning" role="alert">{error}</p>}
      </form>
      {saved && saved.notes.length > 0 && (
        <section className="subject">
          <h2>Saved notes</h2>
          <ul className="documents">
            {saved.notes.map((document) => (
              <li key={document.id}>
                <div>
                  <h3><a href={`#${document.id}`}>{document.title}</a></h3>
                  <button type="button" className="link-button"
                    onClick={() => { if (window.confirm(`Delete “${document.title}” and its progress?`)) deleteNotes(document.id); }}>
                    Delete<span className="visually-hidden"> {document.title}</span>
                  </button>
                </div>
                <ProgressBar {...count([...new Set(document.study.topics.flatMap((topic) => topic.points.map((point) => point.id)))], saved.marks[document.id])} />
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
