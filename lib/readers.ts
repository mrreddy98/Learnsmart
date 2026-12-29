import type { LibraryEntry } from './types';

export type ProgressRow = {
  reader_id: string; name: string; email: string; doc_id: string | null;
  learnt: number; focus: number; last_active: string | null;
};
export type Reader = {
  id: string; name: string; email: string; lastActive: string | null;
  learnt: number; focus: number;
  documents: { id: string; title: string; learnt: number; focus: number; total: number }[];
};

/** Group rows by reader, most recently active first. Documents no longer in the library are left out. */
export function groupReaders(rows: ProgressRow[], library: LibraryEntry[]): Reader[] {
  const entries = new Map(library.map((entry) => [entry.id, entry]));
  const readers = new Map<string, Reader>();
  for (const row of rows) {
    const reader = readers.get(row.reader_id) ?? {
      id: row.reader_id, name: row.name || row.email, email: row.email, lastActive: null, learnt: 0, focus: 0, documents: [],
    };
    readers.set(row.reader_id, reader);
    const entry = row.doc_id && entries.get(row.doc_id);
    if (!entry) continue;
    // A document may have lost points since the reader ticked them.
    const total = entry.points.length;
    const learnt = Math.min(Number(row.learnt), total);
    const focus = Math.min(Number(row.focus), total - learnt);
    reader.learnt += learnt;
    reader.focus += focus;
    if (row.last_active && (!reader.lastActive || row.last_active > reader.lastActive)) reader.lastActive = row.last_active;
    if (learnt + focus > 0) reader.documents.push({ id: entry.id, title: entry.title, learnt, focus, total });
  }
  return [...readers.values()].sort((a, b) => (b.lastActive ?? '').localeCompare(a.lastActive ?? ''));
}
