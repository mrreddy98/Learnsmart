-- LearnSmart accounts: saved progress for each reader, and a summary for library owners.

create table public.saved_items (
  user_id uuid not null default auth.uid() references auth.users (id) on delete cascade,
  kind text not null check (kind in ('mark', 'exam', 'note')),
  doc_id text not null check (length(doc_id) between 1 and 300),
  item_id text not null default '' check (length(item_id) <= 64),
  -- Null means the reader removed it. The row stays, so their other devices remove it too.
  value jsonb check (octet_length(value::text) <= 400000),
  updated_at timestamptz not null default now(),
  primary key (user_id, kind, doc_id, item_id),
  check (kind <> 'mark' or value is null or value in ('"learnt"'::jsonb, '"focus"'::jsonb))
);

alter table public.saved_items enable row level security;

create policy "Readers see only their own items" on public.saved_items
  for select to authenticated using (user_id = (select auth.uid()));
create policy "Readers add only their own items" on public.saved_items
  for insert to authenticated with check (user_id = (select auth.uid()));
create policy "Readers change only their own items" on public.saved_items
  for update to authenticated using (user_id = (select auth.uid())) with check (user_id = (select auth.uid()));

revoke all on public.saved_items from anon, authenticated;
grant select, insert, update on public.saved_items to authenticated;

create function public.touch_saved_item() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;
create trigger touch_saved_item before insert or update on public.saved_items
  for each row execute function public.touch_saved_item();

-- Owners are added only from the Supabase SQL editor. The app cannot read or change this table.
create table public.library_owners (
  user_id uuid primary key references auth.users (id) on delete cascade
);
alter table public.library_owners enable row level security;
revoke all on public.library_owners from anon, authenticated;

create function public.is_library_owner() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.library_owners where user_id = auth.uid());
$$;

-- One row for each reader and library document. Readers' own notes are never included.
create function public.reader_progress()
returns table (reader_id uuid, name text, email text, doc_id text, learnt bigint, focus bigint, last_active timestamptz)
language plpgsql stable security definer set search_path = '' as $$
begin
  if not public.is_library_owner() then
    raise exception 'Only a library owner can see this.' using errcode = '42501';
  end if;
  return query
    select u.id, left(coalesce(u.raw_user_meta_data ->> 'name', ''), 80), u.email::text, i.doc_id,
      count(*) filter (where i.value = '"learnt"'::jsonb),
      count(*) filter (where i.value = '"focus"'::jsonb),
      max(i.updated_at)
    from auth.users u
    left join public.saved_items i on i.user_id = u.id and i.kind = 'mark' and i.doc_id not like 'my-%'
    group by u.id, i.doc_id
    order by u.id, i.doc_id;
end;
$$;

create function public.delete_my_account() returns void
language sql security definer set search_path = '' as $$
  delete from auth.users where id = auth.uid();
$$;

revoke all on function public.touch_saved_item(), public.is_library_owner(), public.reader_progress(), public.delete_my_account()
  from public, anon, authenticated;
grant execute on function public.is_library_owner(), public.reader_progress(), public.delete_my_account() to authenticated;
