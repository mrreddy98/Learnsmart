'use client';

import { useSyncExternalStore } from 'react';
import type { Mark, Marks, StudyDocument } from './types';

/** Everything a reader saves. It stays in their browser. */
export type Saved = {
  marks: Record<string, Marks>;
  exams: Record<string, { date: string; minutes: number }>;
  notes: StudyDocument[];
};

const KEY = 'learnsmart-v1';
const EMPTY: Saved = { marks: {}, exams: {}, notes: [] };
const listeners = new Set<() => void>();
let raw: string | null = null;
let current: Saved = EMPTY;
let canSave = true;

function read(): Saved {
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
    current = { marks: value.marks ?? {}, exams: value.exams ?? {}, notes: Array.isArray(value.notes) ? value.notes : [] };
  } catch {
    current = EMPTY;
  }
  return current;
}

function write(change: (saved: Saved) => Saved) {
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

function subscribe(listener: () => void) {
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

export function setMarks(docId: string, pointIds: string[], mark: Mark | null) {
  write((saved) => {
    const marks = { ...saved.marks[docId] };
    for (const id of pointIds) {
      if (mark) marks[id] = mark;
      else delete marks[id];
    }
    return { ...saved, marks: { ...saved.marks, [docId]: marks } };
  });
}

export const setExam = (docId: string, date: string, minutes: number) =>
  write((saved) => ({ ...saved, exams: { ...saved.exams, [docId]: { date, minutes } } }));

export const addNotes = (document: StudyDocument) =>
  write((saved) => ({ ...saved, notes: [document, ...saved.notes] }));

export function deleteNotes(id: string) {
  write((saved) => {
    const marks = { ...saved.marks };
    const exams = { ...saved.exams };
    delete marks[id];
    delete exams[id];
    return { marks, exams, notes: saved.notes.filter((document) => document.id !== id) };
  });
}

export function count(pointIds: string[], marks: Marks = {}) {
  return {
    total: pointIds.length,
    learnt: pointIds.filter((id) => marks[id] === 'learnt').length,
    focus: pointIds.filter((id) => marks[id] === 'focus').length,
  };
}
