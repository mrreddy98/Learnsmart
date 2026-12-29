'use client';

import Link from 'next/link';
import { useEffect, useState } from 'react';
import { accountsOn, useAccount } from '@/lib/account';
import { loadDocument } from '@/lib/added';
import type { StudyDocument } from '@/lib/types';
import { DocumentView } from './DocumentView';

export function AddedDocument({ id }: { id: string }) {
  const { status, user } = useAccount();
  const userId = user?.id ?? '';
  const [document, setDocument] = useState<StudyDocument | null>(null);
  const [problem, setProblem] = useState<'missing' | 'failed' | null>(null);

  useEffect(() => {
    const own = id.startsWith('my-');
    if (!own && !accountsOn) return setProblem('missing');
    if (!own && status === 'loading') return;
    let active = true;
    setProblem(null);
    setDocument(null);
    loadDocument(id)
      .then((result) => { if (active) { setDocument(result); window.document.title = `${result.title} | LearnSmart`; } })
      .catch((error) => { if (active) setProblem(error?.code === 'missing' ? 'missing' : 'failed'); });
    return () => { active = false; };
  }, [id, status, userId]);

  if (document) return <DocumentView document={document} />;
  if (problem === 'failed') return <div className="page"><h1>This document did not load</h1><p>Check your connection and refresh the page.</p></div>;
  if (problem === 'missing') {
    return (
      <div className="page">
        <h1>You can’t open this document</h1>
        <p className="lead">{status === 'in' ? 'It may have been removed.' : 'It may have been removed, or it may be for signed-in readers only.'}</p>
        <p className="account-actions">
          {accountsOn && status !== 'in' && <Link className="button" href="/account">Sign in</Link>}
          <Link className="button button-quiet" href="/">Go to the library</Link>
        </p>
      </div>
    );
  }
  return <div className="page"><p role="status">Loading…</p></div>;
}
