-- Library documents that owners add from the app.

create table public.library_documents (
  id text primary key check (id ~ '^doc-[0-9a-f-]{36}$'),
  title text not null check (length(btrim(title)) between 1 and 150),
  subject text not null check (length(btrim(subject)) between 1 and 60),
  -- everyone: no account needed. members: signed-in readers only.
  visibility text not null check (visibility in ('everyone', 'members')),
  sections integer not null check (sections > 0),
  points text[] not null check (cardinality(points) > 0),
  study jsonb not null check (octet_length(study::text) <= 30000000),
  created_at timestamptz not null default now()
);

alter table public.library_documents enable row level security;

create policy "Everyone reads public documents" on public.library_documents
  for select to anon using (visibility = 'everyone');
create policy "Signed-in readers read all documents" on public.library_documents
  for select to authenticated using (true);
create policy "Owners add documents" on public.library_documents
  for insert to authenticated with check ((select public.is_library_owner()));
create policy "Owners change documents" on public.library_documents
  for update to authenticated using ((select public.is_library_owner())) with check ((select public.is_library_owner()));
create policy "Owners delete documents" on public.library_documents
  for delete to authenticated using ((select public.is_library_owner()));

revoke all on public.library_documents from anon, authenticated;
grant select on public.library_documents to anon;
grant select, insert, update, delete on public.library_documents to authenticated;

-- Allow long documents in readers' own notes.
alter table public.saved_items drop constraint saved_items_value_check;
alter table public.saved_items add constraint saved_items_value_check check (octet_length(value::text) <= 30000000);
