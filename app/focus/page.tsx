import type { Metadata } from 'next';
import { FocusList } from '@/components/FocusList';
import { getLibrary } from '@/lib/library';

export const metadata: Metadata = { title: 'Focus list' };

export default async function FocusPage() {
  return <FocusList entries={await getLibrary()} />;
}
