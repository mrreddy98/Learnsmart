'use client';

import { createClient, type SupabaseClient, type User } from '@supabase/supabase-js';
import { useEffect, useState, useSyncExternalStore } from 'react';
import { clearStored, deleteStored, readStored, storeDocument } from './documents';
import { applyItems, clearSent, EMPTY, summarize, toItem, type Item } from './items';
import { read, subscribe, write } from './progress';
import type { StudyDocument } from './types';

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

/** Null while checking. */
export function useOwner(): boolean | null {
  const userId = useAccount().user?.id;
  const [result, setResult] = useState<{ userId: string; owner: boolean } | null>(null);
  useEffect(() => {
    if (!userId) return;
    let active = true;
    supabase().rpc('is_library_owner').then(({ data }) => { if (active) setResult({ userId, owner: data === true }); });
    return () => { active = false; };
  }, [userId]);
  if (!userId) return false;
  return result?.userId === userId ? result.owner : null;
}

const PAGE = 1000;

async function pull() {
  for (let from = 0; ; from += PAGE) {
    const { data, error } = await supabase().from('saved_items').select('kind,doc_id,item_id,value').neq('kind', 'note')
      .order('kind').order('doc_id').order('item_id').range(from, from + PAGE - 1);
    if (error) throw error;
    write((saved) => applyItems(saved, data as Item[]));
    if (data.length < PAGE) break;
  }

  // Notes can be long, so fetch only the ones this device does not have. They never change once made.
  const list = async (removed: boolean) => {
    const query = supabase().from('saved_items').select('doc_id').eq('kind', 'note');
    const { data, error } = await (removed ? query.is('value', null) : query.not('value', 'is', null));
    if (error) throw error;
    return data.map((row) => row.doc_id as string);
  };
  const held = new Set(read().notes.map((note) => note.id));
  const removed = (await list(true)).filter((id) => held.has(id));
  if (removed.length) {
    await deleteStored(removed);
    write((saved) => applyItems(saved, removed.map((doc_id) => ({ kind: 'note', doc_id, item_id: '', value: null }))));
  }
  for (const id of await list(false)) {
    if (held.has(id)) continue;
    const { data, error } = await supabase().from('saved_items').select('value').eq('kind', 'note').eq('doc_id', id).maybeSingle();
    if (error) throw error;
    if (!data?.value) continue;
    const document = data.value as StudyDocument;
    await storeDocument(document);
    write((saved) => applyItems(saved, [{ kind: 'note', doc_id: id, item_id: '', value: summarize(document) }]));
  }
}

async function send(items: Item[]) {
  const { error } = await supabase().from('saved_items').upsert(items, { onConflict: 'user_id,kind,doc_id,item_id' });
  if (error) throw error;
}

async function push() {
  const start = read();
  const items = Object.keys(start.pending).map((key) => ({ key, item: toItem(start, key) }));
  const sent = (keys: string[]) =>
    write((now) => clearSent(now, Object.fromEntries(keys.map((key) => [key, start.pending[key]]))));

  const small = items.filter(({ item }) => item.kind !== 'note');
  for (let i = 0; i < small.length; i += 200) {
    const batch = small.slice(i, i + 200);
    await send(batch.map(({ item }) => item));
    sent(batch.map(({ key }) => key));
  }
  for (const { key, item } of items.filter(({ item }) => item.kind === 'note')) {
    const document = item.value ? await readStored(item.doc_id) : null;
    // If this browser lost the text there is nothing to send, and the account must not treat it as deleted.
    if (item.value && !document) { sent([key]); continue; }
    await send([{ ...item, value: document }]);
    sent([key]);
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
      if (owner && owner !== user.id) await clearStored();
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
  await clearStored();
  write(() => EMPTY);
  return true;
}

export async function deleteAccount() {
  const { error } = await supabase().rpc('delete_my_account');
  if (error) throw error;
  await supabase().auth.signOut({ scope: 'local' });
  await clearStored();
  write(() => EMPTY);
}
