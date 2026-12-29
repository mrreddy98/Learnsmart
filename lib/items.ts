import type { LibraryEntry, Mark, Marks, StudyDocument } from './types';

/** Everything a reader saves. */
export type Saved = {
  marks: Record<string, Marks>;
  exams: Record<string, { date: string; minutes: number }>;
  /** The reader's own notes. The full text is in IndexedDB, because localStorage is too small. */
  notes: LibraryEntry[];
  /** Changes not yet sent to the reader's account. The number tells newer changes from older ones. */
  pending: Record<string, number>;
  /** The account this copy belongs to, or null before the first sign-in. */
  userId: string | null;
};

export type Kind = 'mark' | 'exam' | 'note';
export type Item = { kind: Kind; doc_id: string; item_id: string; value: unknown };

export const EMPTY: Saved = { marks: {}, exams: {}, notes: [], pending: {}, userId: null };

export const itemKey = (kind: Kind, docId: string, itemId = '') => JSON.stringify([kind, docId, itemId]);

/** The library entry for a full document. */
export const summarize = ({ id, subject, title, study }: StudyDocument): LibraryEntry => ({
  id, subject, title, sections: study.topics.length,
  points: [...new Set(study.topics.flatMap((topic) => topic.points.map((point) => point.id)))],
});

/** The current value behind a pending change. Null means it was removed. For notes, this is the summary. */
export function toItem(saved: Saved, key: string): Item {
  const [kind, doc_id, item_id] = JSON.parse(key) as [Kind, string, string];
  const value =
    kind === 'mark' ? saved.marks[doc_id]?.[item_id]
    : kind === 'exam' ? saved.exams[doc_id]
    : saved.notes.find((document) => document.id === doc_id);
  return { kind, doc_id, item_id, value: value ?? null };
}

/** Bring in items from the account. Changes made here and not sent yet win. */
export function applyItems(saved: Saved, items: Item[]): Saved {
  const marks = { ...saved.marks };
  const copied = new Set<string>();
  const exams = { ...saved.exams };
  const notes = new Map(saved.notes.map((document) => [document.id, document]));
  for (const { kind, doc_id, item_id, value } of items) {
    if (saved.pending[itemKey(kind, doc_id, item_id)]) continue;
    if (kind === 'mark') {
      if (!copied.has(doc_id)) {
        marks[doc_id] = { ...marks[doc_id] };
        copied.add(doc_id);
      }
      if (value) marks[doc_id][item_id] = value as Mark;
      else delete marks[doc_id][item_id];
    } else if (kind === 'exam') {
      if (value) exams[doc_id] = value as Saved['exams'][string];
      else delete exams[doc_id];
    } else if (value) notes.set(doc_id, value as LibraryEntry);
    else notes.delete(doc_id);
  }
  return { ...saved, marks, exams, notes: [...notes.values()] };
}

/** Forget sent changes, unless they were changed again while sending. */
export function clearSent(saved: Saved, sent: Record<string, number>): Saved {
  const pending = { ...saved.pending };
  for (const [key, version] of Object.entries(sent)) if (pending[key] === version) delete pending[key];
  return { ...saved, pending };
}
