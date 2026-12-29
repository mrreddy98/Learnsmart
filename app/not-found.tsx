import Link from 'next/link';

export default function NotFound() {
  return (
    <div className="page">
      <h1>This page is not here</h1>
      <p>The document may have been renamed or removed.</p>
      <Link className="button" href="/">Go to the library</Link>
    </div>
  );
}
