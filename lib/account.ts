'use client';

import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { useSyncExternalStore } from 'react';
import { applyItems, clearSent, EMPTY, toItem, type Item } from './items';
import { read, subscribe, write } from './progress';

const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;

/** Accounts are optional. Without both settings the app keeps progress in the browser only. */
export const accountsOn = Boolean(url && key);

export type Account = { status: 'loading' | 'out' | 'in'; user: User | null; sync: 'idle' | 'saving' | 'failed' };
const LOADING: Account = { status: 'loading', user: null, sync: 'idle' };
let account: Account = LOADING;
const listeners = new Set<() => void>();

function update(change: Partial<Account>) {
  account = { ...account, ...change };
  listeners.forEach((listener) => listener());
}

export const useAccount = () =>
  useSyncExternalStore((listener) => { listeners.add(listener); return () => { listeners.delete(listener); }; }, () => account, () => LOADING);

let client: SupabaseClient | null = null;
export function supabase(): SupabaseClient {
  if (!url || !key) throw new Error('Accounts are not set up.');
  client ??= createClient(url, key);
  return client;
}

const PAGE = 1000;

async function pull() {
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase().from('saved_items').select('kind,doc_id,item_id,value')
      .order('kind').order('doc_id').order('item_id').range(from, from + PAGE - 1);
    if (error) throw error;
    write((saved) => applyItems(saved, data as Item[]));
    if (data.length < PAGE) return;
  }
}

async function push() {
  const { pending } = read();
  const keys = Object.keys(pending);
  for (let i = 0; i < keys.length; i += 200) {
    const batch = keys.slice(i, i + 200);
    const saved = read();
    const { error } = await supabase().from('saved_items')
      .upsert(batch.map((item) => toItem(saved, item)), { onConflict: 'user_id,kind,doc_id,item_id' });
    if (error) throw error;
    write((now) => clearSent(now, Object.fromEntries(batch.map((item) => [item, saved.pending[item]]))));
  }
}

let running: Promise<boolean> | null = null;
/** Runs one sync at a time. Returns false if it failed; the changes stay queued. */
export function sync(withPull = false): Promise<boolean> {
  const previous = running ?? Promise.resolve(true);
  const next = previous.then(async () => {
    const user = account.user;
    if (!user) return true;
    update({ sync: 'saving' });
    try {
      // Never mix two people's progress on a shared computer.
      const owner = read().userId;
      if (owner !== user.id) write((saved) => ({ ...(owner ? EMPTY : saved), userId: user.id }));
      if (withPull) await pull();
      await push();
      update({ sync: 'idle' });
      return true;
    } catch {
      update({ sync: 'failed' });
      return false;
    }
  });
  running = next;
  return next;
}

let started = false;
/** Watch for sign-in, and send changes shortly after they are made. */
export function startAccount() {
  if (started || !accountsOn) return;
  started = true;
  let timer: ReturnType<typeof setTimeout> | undefined;

  supabase().auth.onAuthStateChange((_event, session) => {
    const user = session?.user ?? null;
    const isNew = user?.id !== account.user?.id;
    update({ status: user ? 'in' : 'out', user });
    // Supabase asks not to call it from inside this callback.
    if (user && isNew) setTimeout(() => void sync(true));
  });
  subscribe(() => {
    if (!account.user || Object.keys(read().pending).length === 0) return;
    clearTimeout(timer);
    timer = setTimeout(() => void sync(), 800);
  });
  window.addEventListener('online', () => void sync(true));
  document.addEventListener('visibilitychange', () => {
    void sync(document.visibilityState === 'visible');
  });
}

/** Returns false, and stays signed in, when changes could not be saved first. */
export async function signOut(force = false): Promise<boolean> {
  if (!(await sync()) && !force) return false;
  await supabase().auth.signOut({ scope: 'local' });
  write(() => EMPTY);
  return true;
}

export async function deleteAccount() {
  const { error } = await supabase().rpc('delete_my_account');
  if (error) throw error;
  await supabase().auth.signOut({ scope: 'local' });
  write(() => EMPTY);
}
