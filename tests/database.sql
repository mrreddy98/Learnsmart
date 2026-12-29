-- Checks the access rules on a plain Postgres that imitates Supabase.
-- Run: psql -v ON_ERROR_STOP=1 -f tests/database.sql (in an empty database)
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; create role authenticated; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key, email varchar(255), raw_user_meta_data jsonb);
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
-- Supabase gives new tables and functions open grants by default. The migration must close them.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
insert into auth.users values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', '{"name":"Asha"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'owner@example.com', '{"name":"Owner"}');
\ir ../supabase/migrations/20261230020000_accounts.sql
insert into public.library_owners values ('00000000-0000-0000-0000-00000000000c');

create function public.must_fail(command text) returns void language plpgsql as $$
begin
  begin execute command; exception when others then return; end;
  raise exception 'This should have been refused: %', command;
end $$;

set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000a';
insert into saved_items (kind, doc_id, item_id, value) values
  ('mark', 'doc', 'p1', '"learnt"'), ('mark', 'doc', 'p2', '"focus"'), ('mark', 'doc', 'p3', null),
  ('mark', 'my-1', 'p1', '"learnt"'), ('note', 'my-1', '', '{"secret":1}');
insert into saved_items (kind, doc_id, item_id, value) values ('mark', 'doc', 'p2', '"learnt"')
  on conflict (user_id, kind, doc_id, item_id) do update set value = excluded.value;
select must_fail($$insert into saved_items (user_id, kind, doc_id, value) values ('00000000-0000-0000-0000-00000000000b', 'exam', 'doc', '{}')$$);
select must_fail($$update saved_items set user_id = '00000000-0000-0000-0000-00000000000b'$$);
select must_fail($$insert into saved_items (kind, doc_id, item_id, value) values ('mark', 'doc', 'x', '"other"')$$);
select must_fail($$insert into saved_items (kind, doc_id, value) select 'note', 'big', to_jsonb(repeat('x', 400001))$$);
select must_fail('delete from saved_items');
select must_fail('select * from library_owners');
select must_fail($$insert into library_owners values ('00000000-0000-0000-0000-00000000000a')$$);
select must_fail('select * from reader_progress()');
do $$ begin assert not is_library_owner(); end $$;

set test.uid = '00000000-0000-0000-0000-00000000000b';
do $$ begin assert (select count(*) from saved_items) = 0, 'another reader''s items are visible'; end $$;
update saved_items set value = null;

set test.uid = '00000000-0000-0000-0000-00000000000c';
do $$ begin
  assert is_library_owner();
  assert (select count(*) from saved_items) = 0, 'owners must not read raw items';
  assert (select count(*) from reader_progress()) = 3;
  assert (select (learnt, focus) = (2, 0) from reader_progress() where doc_id = 'doc' and name = 'Asha');
  assert not exists (select 1 from reader_progress() where doc_id like 'my-%');
end $$;

reset role; set role anon; set test.uid = '';
select must_fail('select * from saved_items');
select must_fail('select * from reader_progress()');
select must_fail('select is_library_owner()');
select must_fail('select delete_my_account()');

reset role; set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000a';
select delete_my_account();
reset role;
do $$ begin
  assert (select count(*) from auth.users) = 2;
  assert (select count(*) from saved_items) = 0;
end $$;
\echo Database rules passed
