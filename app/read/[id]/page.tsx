import type { Metadata } from 'next';
import { DocumentView } from '@/components/DocumentView';
import { getDocument, getLibrary } from '@/lib/library';

type Props = { params: Promise<{ id: string }> };

// Only documents in the library have a page. Anything else is a 404.
export const dynamicParams = false;
export const generateStaticParams = async () => (await getLibrary()).map(({ id }) => ({ id }));

const load = async ({ params }: Props) => getDocument(decodeURIComponent((await params).id));

export async function generateMetadata(props: Props): Promise<Metadata> {
  return { title: (await load(props)).title };
}

export default async function ReadPage(props: Props) {
  return <DocumentView document={await load(props)} />;
}
