'use client';

import Link from 'next/link';
import { useState } from 'react';
import { documentPath, useLibrary } from '@/lib/added';
import { count, useSaved } from '@/lib/progress';
import type { LibraryEntry } from '@/lib/types';
import { ProgressBar } from './ProgressBar';
import { WhereSaved } from './WhereSaved';

export function Library({ entries: published }: { entries: LibraryEntry[] }) {
  const { entries, failed } = useLibrary(published);
  const saved = useSaved();
  const [search, setSearch] = useState('');
  const query = search.trim().toLowerCase();
  const shown = entries.filter((entry) => `${entry.title} ${entry.subject}`.toLowerCase().includes(query));
  const subjects = [...new Set(shown.map((entry) => entry.subject))];
  const all = entries.map((entry) => count(entry.points, saved?.marks[entry.id]));
  const sum = (key: 'learnt' | 'focus' | 'total') => all.reduce((total, item) => total + item[key], 0);

  return (
    <div className="page">
      <div className="library-top">
        <div>
          <h1>Read it. Tick it off. Know what’s left.</h1>
          <p className="lead">Every document is a checklist. Tick what you have learnt and highlight what needs more work.</p>
        </div>
        <section className="overall" aria-label="Your progress">
          <h2>Your progress</h2>
          <ProgressBar learnt={sum('learnt')} focus={sum('focus')} total={sum('total')} />
          {sum('focus') > 0 && <Link className="button" href="/focus">Open focus list</Link>}
        </section>
      </div>

      {failed && <p className="warning" role="alert">Some documents could not be loaded. Refresh the page to try again.</p>}
      {entries.length === 0 ? (
        <p>There are no documents yet. You can still study <Link href="/notes">your own notes</Link>.</p>
      ) : (
        <label className="search">
          Find a document
          <input type="search" value={search} onChange={(event) => setSearch(event.target.value)} />
        </label>
      )}
      {entries.length > 0 && shown.length === 0 && <p role="status">No document matches “{search}”.</p>}

      {subjects.map((subject) => (
        <section key={subject} className="subject">
          <h2>{subject}</h2>
          <ul className="documents">
            {shown.filter((entry) => entry.subject === subject).map((entry) => (
              <li key={entry.id}>
                <div>
                  <h3><Link href={documentPath(entry.id)}>{entry.title}</Link></h3>
                  <p>{entry.sections} {entry.sections === 1 ? 'section' : 'sections'}</p>
                </div>
                <ProgressBar {...count(entry.points, saved?.marks[entry.id])} />
              </li>
            ))}
          </ul>
        </section>
      ))}
      <WhereSaved />
    </div>
  );
}
