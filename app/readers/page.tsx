import type { Metadata } from 'next';
import { Readers } from '@/components/Readers';
import { getLibrary } from '@/lib/library';

export const metadata: Metadata = { title: 'Readers', robots: { index: false } };

export default async function Page() {
  return <Readers entries={await getLibrary()} />;
}
