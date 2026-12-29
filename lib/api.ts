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

export const createStudySet = (text: string, questionCount: number) =>
  send<StudySet>('/api/study', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ text, question_count: questionCount }),
  });

export function readFile(file: File) {
  const body = new FormData();
  body.append('file', file);
  return send<{ text: string }>('/api/extract', { method: 'POST', body });
}

export const getHealth = () => send<{ ai: boolean }>('/api/health', {});
