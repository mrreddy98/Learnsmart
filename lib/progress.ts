'use client';

import { useSyncExternalStore } from 'react';
import { deleteStored, storeDocument } from './documents';
import { EMPTY, itemKey, summarize, type Saved } from './items';
import type { Mark, Marks, StudyDocument } from './types';

export type { Saved };

const KEY = 'learnsmart-v1';
const listeners = new Set<() => void>();
let raw: string | null = null;
let current: Saved = EMPTY;
let canSave = true;

export function read(): Saved {
  let next: string | null;
  try {
    next = localStorage.getItem(KEY);
  } catch {
    canSave = false;
    return current;
  }
  // After a failed save, keep the newer copy in memory.
  if (!canSave || next === raw) return current;
  raw = next;
  try {
    const value = JSON.parse(next ?? '{}');
    current = { ...EMPTY, ...value };
    // Notes saved by the first version held the full text here.
    current.notes = current.notes.map((note) => {
      if (!('study' in note)) return note;
      const document = note as unknown as StudyDocument;
      void storeDocument(document);
      return summarize(document);
    });
  } catch {
    current = EMPTY;
  }
  return current;
}

export function write(change: (saved: Saved) => Saved) {
  current = change(read());
  try {
    raw = JSON.stringify(current);
    localStorage.setItem(KEY, raw);
    canSave = true;
  } catch {
    canSave = false;
  }
  listeners.forEach((listener) => listener());
}

export function subscribe(listener: () => void) {
  const onStorage = (event: StorageEvent) => {
    if (event.key === KEY || event.key === null) listener();
  };
  listeners.add(listener);
  window.addEventListener('storage', onStorage);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', onStorage);
  };
}

/** Null until the browser has loaded the saved progress. */
export const useSaved = (): Saved | null => useSyncExternalStore<Saved | null>(subscribe, read, () => null);
export const useCanSave = () => useSyncExternalStore(subscribe, () => canSave, () => true);

let version = 0;
/** Note which items changed, so they can be sent to the reader's account. */
function changed(saved: Saved, keys: string[]): Saved['pending'] {
  version = Math.max(version + 1, Date.now());
  return { ...saved.pending, ...Object.fromEntries(keys.map((key) => [key, version])) };
}

export function setMarks(docId: string, pointIds: string[], mark: Mark | null) {
  write((saved) => {
    const marks = { ...saved.marks[docId] };
    for (const id of pointIds) {
      if (mark) marks[id] = mark;
      else delete marks[id];
    }
    const pending = changed(saved, pointIds.map((id) => itemKey('mark', docId, id)));
    return { ...saved, marks: { ...saved.marks, [docId]: marks }, pending };
  });
}

export const setExam = (docId: string, date: string, minutes: number) =>
  write((saved) => ({
    ...saved,
    exams: { ...saved.exams, [docId]: { date, minutes } },
    pending: changed(saved, [itemKey('exam', docId)]),
  }));

/** Returns false when the browser could not store the document. */
export async function addNotes(document: StudyDocument): Promise<boolean> {
  const stored = await storeDocument(document);
  write((saved) => ({ ...saved, notes: [summarize(document), ...saved.notes], pending: changed(saved, [itemKey('note', document.id)]) }));
  return stored;
}

export function deleteNotes(id: string) {
  void deleteStored([id]);
  write((saved) => {
    const keys = [itemKey('note', id), itemKey('exam', id), ...Object.keys(saved.marks[id] ?? {}).map((point) => itemKey('mark', id, point))];
    const marks = { ...saved.marks };
    const exams = { ...saved.exams };
    delete marks[id];
    delete exams[id];
    return { ...saved, marks, exams, notes: saved.notes.filter((document) => document.id !== id), pending: changed(saved, keys) };
  });
}

export function count(pointIds: string[], marks: Marks = {}) {
  return {
    total: pointIds.length,
    learnt: pointIds.filter((id) => marks[id] === 'learnt').length,
    focus: pointIds.filter((id) => marks[id] === 'focus').length,
  };
}
