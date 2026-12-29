'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { accountsOn, supabase, useAccount } from '@/lib/account';
import { groupReaders, type ProgressRow, type Reader } from '@/lib/readers';
import type { LibraryEntry } from '@/lib/types';
import { ProgressBar } from './ProgressBar';

const PAGE = 1000;

async function loadRows(): Promise<ProgressRow[]> {
  const rows: ProgressRow[] = [];
  for (;;) {
    const { data, error } = await supabase().rpc('reader_progress').range(rows.length, rows.length + PAGE - 1);
    if (error) throw error;
    rows.push(...data);
    if (data.length < PAGE) return rows;
  }
}

export function Readers({ entries }: { entries: LibraryEntry[] }) {
  const { status, user } = useAccount();
  const [readers, setReaders] = useState<Reader[] | null>(null);
  const [error, setError] = useState('');
  const userId = user?.id;
  const total = entries.reduce((sum, entry) => sum + entry.points.length, 0);

  useEffect(() => {
    setReaders(null);
    setError('');
    if (!userId) return;
    let active = true;
    loadRows()
      .then((rows) => { if (active) setReaders(groupReaders(rows, entries)); })
      .catch((problem) => {
        if (active) setError(problem?.code === '42501' ? 'Only the library owner can see this page.' : 'Progress could not be loaded. Refresh the page to try again.');
      });
    return () => { active = false; };
  }, [userId, entries]);

  return (
    <div className="page">
      <h1>Readers</h1>
      {!accountsOn ? <p>Accounts are not set up.</p>
        : status === 'out' ? <p><Link href="/account">Sign in</Link> as the library owner to see this page.</p>
        : error ? <p className="warning" role="alert">{error}</p>
        : !readers ? <p role="status">Loading…</p>
        : <p className="lead">{readers.length} {readers.length === 1 ? 'person has' : 'people have'} an account.</p>}
      {readers && (
        <ul className="documents readers">
          {readers.map((reader) => (
            <li key={reader.id}>
              <div>
                <h2>{reader.name}</h2>
                {reader.name !== reader.email && <p>{reader.email}</p>}
                <p>{reader.lastActive ? `Last active ${new Date(reader.lastActive).toLocaleDateString(undefined, { dateStyle: 'medium' })}` : 'Not started'}</p>
              </div>
              <ProgressBar learnt={reader.learnt} focus={reader.focus} total={total} />
              {reader.documents.length > 0 && (
                <details>
                  <summary>Progress by document</summary>
                  <ul>
                    {reader.documents.map((document) => (
                      <li key={document.id}><span>{document.title}</span><ProgressBar {...document} /></li>
                    ))}
                  </ul>
                </details>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
