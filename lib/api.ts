import { joinSets, splitText } from './parts';
import type { StudySet } from './types';

async function send<T>(path: string, init: RequestInit): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, init);
  } catch {
    throw new Error('LearnSmart could not be reached. Check your connection and try again.');
  }
  const body = await response.json().catch(() => null);
  if (!response.ok || !body) {
    throw new Error(
      typeof body?.detail === 'string' ? body.detail : 'Something went wrong on the server. Try again in a minute.',
    );
  }
  return body as T;
}

/** Long documents are sent in parts, so there is no limit on their length. */
export async function createStudySet(text: string, onProgress: (message: string) => void): Promise<StudySet> {
  const parts = splitText(text);
  const sets: StudySet[] = [];
  for (const part of parts) {
    onProgress(parts.length > 1 ? `Making the checklist, part ${sets.length + 1} of ${parts.length}…` : 'Making the checklist…');
    sets.push(await send<StudySet>('/api/study', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: part }),
    }));
  }
  return joinSets(sets);
}

export function readWord(file: File) {
  const body = new FormData();
  body.append('file', file);
  return send<{ text: string }>('/api/extract', { method: 'POST', body });
}

export const getHealth = () => send<{ ai: boolean }>('/api/health', {});
