'use client';

import type { ReactNode } from 'react';
import { setMarks } from '@/lib/progress';
import type { Mark, Point } from '@/lib/types';

type Props = { docId: string; points: Point[]; marks: Record<string, Mark>; text: string; children?: ReactNode };

/** A line that can be ticked off as learnt, or highlighted for focus. */
export function PointRow({ docId, points, marks, text, children }: Props) {
  const ids = points.map((point) => point.id);
  const learnt = ids.every((id) => marks[id] === 'learnt');
  const focus = !learnt && ids.some((id) => marks[id] === 'focus');
  const inShort = points.map((point) => point.text).filter((short) => short !== text && !text.includes(short));
  return (
    <li className={`point${learnt ? ' is-learnt' : ''}${focus ? ' is-focus' : ''}`}>
      <label>
        <input
          type="checkbox"
          checked={learnt}
          onChange={(event) => setMarks(docId, ids, event.target.checked ? 'learnt' : null)}
        />
        <span>
          <span className="visually-hidden">Learnt: </span>
          <span className="point-text">{text}</span>
          {inShort.map((short) => <span key={short} className="in-short">{short}</span>)}
        </span>
      </label>
      <button
        type="button"
        className="focus-button"
        aria-pressed={focus}
        onClick={() => setMarks(docId, ids, focus ? null : 'focus')}
      >
        Focus<span className="visually-hidden"> on: {text}</span>
      </button>
      {children}
    </li>
  );
}
