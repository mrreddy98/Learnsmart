'use client';

import Link from 'next/link';
import { useEffect } from 'react';
import { accountsOn, startAccount, useAccount } from '@/lib/account';

export function AccountLink() {
  const { status, sync } = useAccount();
  useEffect(startAccount, []);
  if (!accountsOn) return null;
  return <Link href="/account">{status !== 'in' ? 'Sign in' : sync === 'failed' ? 'Account (not saved)' : 'Account'}</Link>;
}
