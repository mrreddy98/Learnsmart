import type { Metadata, Viewport } from 'next';
import Link from 'next/link';
import type { ReactNode } from 'react';
import '@fontsource-variable/atkinson-hyperlegible-next';
import './globals.css';
import { AccountLink } from '@/components/AccountLink';
import { SaveWarning } from '@/components/SaveWarning';

export const metadata: Metadata = {
  title: { default: 'LearnSmart', template: '%s | LearnSmart' },
  description: 'Read study documents, tick off what you have learnt and see what to focus on next.',
};
export const viewport: Viewport = { themeColor: '#1b2fa8' };

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en">
      <body>
        <a className="skip-link" href="#main">Skip to content</a>
        <header className="site-header">
          <Link className="brand" href="/">LearnSmart</Link>
          <nav aria-label="Main">
            <Link href="/">Library</Link>
            <Link href="/focus">Focus list</Link>
            <Link href="/notes">My notes</Link>
            <AccountLink />
          </nav>
        </header>
        <SaveWarning />
        <main id="main">{children}</main>
      </body>
    </html>
  );
}
