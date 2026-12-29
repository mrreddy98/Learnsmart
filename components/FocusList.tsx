'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { useSaved } from '@/lib/progress';
import type { LibraryEntry, StudyDocument } from '@/lib/types';
import { PointRow } from './PointRow';

export function FocusList({ entries }: { entries: LibraryEntry[] }) {
  const saved = useSaved();
  const [loaded, setLoaded] = useState<Record<string, StudyDocument | 'failed'>>({});
  const needed = entries.filter((entry) => entry.points.some((id) => saved?.marks[entry.id]?.[id] === 'focus')).map((entry) => entry.id);
  const missing = needed.filter((id) => !loaded[id]).join('\n');

  useEffect(() => {
    if (!missing) return;
    let active = true;
    for (const id of missing.split('\n')) {
      fetch(`/library/${encodeURIComponent(id)}.json`)
        .then((response) => (response.ok ? response.json() : Promise.reject()))
        .catch(() => 'failed')
        .then((document) => { if (active) setLoaded((before) => ({ ...before, [id]: document })); });
    }
    return () => { active = false; };
  }, [missing]);

  if (!saved) return <div className="page"><h1>Focus list</h1></div>;

  const documents = [...needed.map((id) => loaded[id]).filter((item) => item && item !== 'failed') as StudyDocument[], ...saved.notes];
  const groups = documents
    .map((document) => ({
      document,
      own: saved.notes.includes(document),
      points: document.study.topics.flatMap((topic) => topic.points).filter((point) => saved.marks[document.id]?.[point.id] === 'focus'),
    }))
    .filter((group) => group.points.length > 0);

  return (
    <div className="page">
      <h1>Focus list</h1>
      {needed.some((id) => loaded[id] === 'failed') && <p className="warning" role="alert">Some documents could not be loaded. Refresh the page to try again.</p>}
      {groups.length === 0 && !missing ? (
        <p>Nothing here yet. While reading, choose <strong>Focus</strong> next to anything you find hard. <Link href="/">Go to the library</Link></p>
      ) : (
        <p className="lead">Tick a line once you know it, and it leaves this list.</p>
      )}
      {groups.map(({ document, own, points }) => (
        <section key={document.id} className="paper focus-group">
          <h2><Link href={own ? `/notes#${document.id}` : `/read/${encodeURIComponent(document.id)}`}>{document.title}</Link></h2>
          <ul>
            {points.map((point) => <PointRow key={point.id} docId={document.id} points={[point]} marks={saved.marks[document.id]} text={point.text} />)}
          </ul>
        </section>
      ))}
    </div>
  );
}
