'use client';

import { useState } from 'react';
import { count, setMarks, useSaved } from '@/lib/progress';
import { segments } from '@/lib/segments';
import type { StudyDocument } from '@/lib/types';
import { Plan } from './Plan';
import { PointRow } from './PointRow';
import { ProgressBar } from './ProgressBar';
import { Quiz } from './Quiz';

const VIEWS = ['Read', 'Quiz', 'Plan'] as const;

export function DocumentView({ document }: { document: StudyDocument }) {
  const [view, setView] = useState<(typeof VIEWS)[number]>('Read');
  const saved = useSaved();
  const marks = saved?.marks[document.id] ?? {};
  const { topics } = document.study;
  const allIds = [...new Set(topics.flatMap((topic) => topic.points.map((point) => point.id)))];

  return (
    <div className="page">
      <p className="small">{document.subject}</p>
      <h1>{document.title}</h1>
      {document.study.notice && <p className="warning" role="status">{document.study.notice}</p>}
      <ProgressBar {...count(allIds, marks)} />
      <div className="views" role="group" aria-label="View">
        {VIEWS.map((name) => (
          <button key={name} type="button" aria-pressed={view === name} onClick={() => setView(name)}>{name}</button>
        ))}
      </div>

      {view === 'Read' && (
        <div className="reader">
          <nav className="contents" aria-label="Sections">
            <h2>Sections</h2>
            <ol>
              {topics.map((topic, index) => {
                const score = count(topic.points.map((point) => point.id), marks);
                const state = score.learnt === score.total ? 'Learnt' : score.focus ? 'Focus' : `${score.learnt} of ${score.total}`;
                return (
                  <li key={topic.title}>
                    <a href={`#section-${index + 1}`}>{topic.title}</a>
                    <span className={`state state-${state === 'Learnt' || state === 'Focus' ? state.toLowerCase() : 'open'}`}>{state}</span>
                  </li>
                );
              })}
            </ol>
          </nav>
          <div className="paper">
            {topics.map((topic, index) => {
              const ids = topic.points.map((point) => point.id);
              const done = ids.every((id) => marks[id] === 'learnt');
              return (
                <section key={topic.title} id={`section-${index + 1}`}>
                  <h2>{topic.title}</h2>
                  <ul>
                    {segments(topic).map((segment, position) =>
                      segment.points.length ? (
                        <PointRow key={position} docId={document.id} points={segment.points} marks={marks} text={segment.text} />
                      ) : (
                        <li key={position} className="plain">{segment.text}</li>
                      ),
                    )}
                  </ul>
                  <button type="button" className="button button-quiet" onClick={() => setMarks(document.id, ids, done ? null : 'learnt')}>
                    {done ? 'Clear this section' : 'I know this whole section'}
                  </button>
                </section>
              );
            })}
          </div>
        </div>
      )}
      {view === 'Quiz' && <Quiz document={document} />}
      {view === 'Plan' && saved && <Plan document={document} marks={marks} exam={saved.exams[document.id]} />}
    </div>
  );
}
