import type { Metadata } from 'next';
import { AddedDocument } from '@/components/AddedDocument';

export const metadata: Metadata = { title: 'Document' };

export default async function DocumentPage({ params }: { params: Promise<{ id: string }> }) {
  return <AddedDocument id={(await params).id} />;
}
