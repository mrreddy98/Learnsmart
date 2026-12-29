'use client';

import { useEffect, useMemo, useState } from 'react';
import { accountsOn, supabase, useAccount } from './account';
import { readStored } from './documents';
import type { AddedEntry, LibraryEntry, StudyDocument } from './types';

const COLUMNS = 'id,subject,title,visibility,sections,points';
const isAdded = (id: string) => id.startsWith('doc-');

/** The documents this reader may see. The database decides, not this code. */
export async function loadAdded(): Promise<AddedEntry[]> {
  const { data, error } = await supabase().from('library_documents').select(COLUMNS).order('subject').order('title');
  if (error) throw error;
  return data as AddedEntry[];
}

/** Documents published with the site, plus those added from the app. */
export function useLibrary(published: LibraryEntry[]) {
  const { status, user } = useAccount();
  const userId = user?.id ?? '';
  const [added, setAdded] = useState<AddedEntry[]>([]);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    if (!accountsOn || status === 'loading') return;
    let active = true;
    loadAdded()
      .then((entries) => { if (active) { setAdded(entries); setFailed(false); } })
      // PGRST205: the table has not been created yet, so there is nothing to show.
      .catch((error) => { if (active) { setAdded([]); setFailed(error?.code !== 'PGRST205'); } });
    return () => { active = false; };
  }, [status, userId]);

  const entries = useMemo(
    () => [...published, ...added].sort((a, b) => a.subject.localeCompare(b.subject) || a.title.localeCompare(b.title)),
    [published, added],
  );
  return { entries, failed };
}

export const documentPath = (id: string) =>
  id.startsWith('my-') ? `/notes#${id}` : `${isAdded(id) ? '/document' : '/read'}/${encodeURIComponent(id)}`;

export async function loadDocument(id: string): Promise<StudyDocument> {
  if (id.startsWith('my-')) {
    const document = await readStored(id);
    if (!document) throw Object.assign(new Error('Not found'), { code: 'missing' });
    return document;
  }
  if (isAdded(id)) {
    const { data, error } = await supabase().from('library_documents').select('id,subject,title,study').eq('id', id).maybeSingle();
    if (error) throw error;
    if (!data) throw Object.assign(new Error('Not found'), { code: 'missing' });
    return data as StudyDocument;
  }
  const response = await fetch(`/library/${encodeURIComponent(id)}.json`);
  if (!response.ok) throw new Error('The document could not be loaded.');
  return response.json();
}
