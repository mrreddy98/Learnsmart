import type { Metadata } from 'next';
import { Manage } from '@/components/Manage';

export const metadata: Metadata = { title: 'Add to library', robots: { index: false } };

export default function Page() {
  return <Manage />;
}
