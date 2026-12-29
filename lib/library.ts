import { readFile } from 'node:fs/promises';
import path from 'node:path';
import type { LibraryEntry, StudyDocument } from './types';

const folder = path.join(process.cwd(), 'public', 'library');

export const getLibrary = async (): Promise<LibraryEntry[]> =>
  JSON.parse(await readFile(path.join(folder, 'index.json'), 'utf8'));

export const getDocument = async (id: string): Promise<StudyDocument> =>
  JSON.parse(await readFile(path.join(folder, `${id}.json`), 'utf8'));
