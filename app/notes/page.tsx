import type { Metadata } from 'next';
import { MyNotes } from '@/components/MyNotes';

export const metadata: Metadata = { title: 'My notes' };

export default function NotesPage() {
  return <MyNotes />;
}
