import { Library } from '@/components/Library';
import { getLibrary } from '@/lib/library';

export default async function Home() {
  return <Library entries={await getLibrary()} />;
}
