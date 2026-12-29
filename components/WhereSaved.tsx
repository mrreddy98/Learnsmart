'use client';

import Link from 'next/link';
import { accountsOn, useAccount } from '@/lib/account';

export function WhereSaved() {
  const { status } = useAccount();
  if (status === 'in') return <p className="small">Your progress is saved to your account.</p>;
  return (
    <p className="small">
      Your progress is saved in this browser only.{' '}
      {accountsOn && <><Link href="/account">Sign in</Link> to use it on other devices.</>}
    </p>
  );
}
