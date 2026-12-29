-- Checks the access rules on a plain Postgres that imitates Supabase.
-- Run: psql -v ON_ERROR_STOP=1 -f tests/database.sql (in an empty database)
do $$ begin
  if not exists (select 1 from pg_roles where rolname = 'anon') then create role anon; create role authenticated; end if;
end $$;
create schema auth;
create table auth.users (id uuid primary key, email varchar(255), raw_user_meta_data jsonb, encrypted_password varchar(255), updated_at timestamptz);
create table auth.sessions (user_id uuid references auth.users (id) on delete cascade);
create schema extensions;
create function auth.uid() returns uuid language sql stable as $$ select nullif(current_setting('test.uid', true), '')::uuid $$;
grant usage on schema auth, public to anon, authenticated;
-- Supabase gives new tables and functions open grants by default. The migration must close them.
alter default privileges in schema public grant all on tables to anon, authenticated;
alter default privileges in schema public grant execute on functions to anon, authenticated;
insert into auth.users (id, email, raw_user_meta_data) values
  ('00000000-0000-0000-0000-00000000000a', 'a@example.com', '{"name":"Asha"}'),
  ('00000000-0000-0000-0000-00000000000b', 'b@example.com', '{}'),
  ('00000000-0000-0000-0000-00000000000c', 'owner@example.com', '{"name":"Owner"}');
\ir ../supabase/migrations/20261230020000_accounts.sql
\ir ../supabase/migrations/20261230030000_library_documents.sql
\ir ../supabase/migrations/20261230040000_password_recovery.sql
update auth.users set encrypted_password = extensions.crypt('old-password', extensions.gen_salt('bf', 10));
insert into auth.sessions select id from auth.users;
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
select must_fail($$insert into saved_items (kind, doc_id, value) select 'note', 'big', to_jsonb(repeat('x', 30000001))$$);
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

-- Password recovery
reset role; set role authenticated;
do $$ declare id text; begin
  foreach id in array array['a', 'c'] loop
    perform set_config('test.uid', '00000000-0000-0000-0000-00000000000' || id, false);
    assert not has_recovery();
    assert set_recovery('wrong', '{"q1":"Zilla School","q2":"Ravi","q3":"Nokia 1100"}') = 'wrong_password';
    assert set_recovery('old-password', '{"q1":"Zilla School","q2":"Ravi"}') = 'bad_answers';
    assert set_recovery('old-password', '{"q1":"Zilla School","q2":"Ravi","q3":" . "}') = 'bad_answers';
    assert set_recovery('old-password', '{"q1":"Zilla School","q2":"Ravi","q3":"Nokia 1100"}') = 'ok';
    assert has_recovery();
  end loop;
end $$;
select must_fail('select * from recovery_answers');
select must_fail('delete from recovery_attempts');
reset role; set role anon; set test.uid = '';
select must_fail('select * from recovery_answers');
select must_fail('select has_recovery()');
select must_fail($$select set_recovery('old-password', '{}')$$);
do $$ begin
  assert reset_password('a@example.com', '{"q1":"zilla school"}', 'short') = 'weak_password';
  assert reset_password('a@example.com', '{"q1":"other"}', 'new-password') = 'no_match';
  assert reset_password('a@example.com', '{"q2":"zilla school"}', 'new-password') = 'no_match', 'answer to a different question';
  assert reset_password('a@example.com', '{}', 'new-password') = 'no_match';
  assert reset_password('a@example.com', '{"q1":"a","q2":"b","q3":"c","q4":"d"}', 'new-password') = 'no_match';
  assert reset_password('b@example.com', '{"q1":"x"}', 'new-password') = 'no_match', 'no answers set';
  assert reset_password(' A@Example.com', '{"q1":" ZILLA-school."}', 'new-password') = 'ok';
  -- Owners need all three.
  assert reset_password('owner@example.com', '{"q1":"zilla school","q2":"ravi"}', 'new-password') = 'no_match';
  assert reset_password('owner@example.com', '{"q1":"zilla school","q2":"ravi","q3":"nokia1100"}', 'new-password') = 'ok';
  -- Five wrong tries lock the email, known or not, even for the right answer.
  for i in 1..5 loop
    assert reset_password('a@example.com', '{"q1":"no"}', 'new-password') = 'no_match';
    assert reset_password('nobody@example.com', '{"q1":"no"}', 'new-password') = 'no_match';
  end loop;
  assert reset_password('a@example.com', '{"q1":"zilla school"}', 'new-password') = 'locked';
  assert reset_password('nobody@example.com', '{"q1":"no"}', 'new-password') = 'locked';
end $$;
reset role;
do $$ begin
  assert (select array_agg(email::text order by email) from auth.users where encrypted_password = extensions.crypt('new-password', encrypted_password)) = '{a@example.com,owner@example.com}';
  assert (select count(*) from auth.sessions) = 1, 'a reset must sign out every device';
  assert not exists (select 1 from recovery_answers where answer_hash not like '$2a$10$%');
end $$;

-- Library documents
reset role; set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000c';
insert into library_documents (id, title, subject, visibility, sections, points, study) values
  ('doc-00000000-0000-0000-0000-000000000001', 'Open', 'S', 'everyone', 1, '{p}', '{}'),
  ('doc-00000000-0000-0000-0000-000000000002', 'Members', 'S', 'members', 1, '{p}', '{}');
select must_fail($$insert into library_documents (id, title, subject, visibility, sections, points, study) values ('my-1', 'x', 'S', 'everyone', 1, '{p}', '{}')$$);
select must_fail($$update library_documents set visibility = 'secret'$$);

set test.uid = '00000000-0000-0000-0000-00000000000b';
select must_fail($$insert into library_documents (id, title, subject, visibility, sections, points, study) values ('doc-00000000-0000-0000-0000-000000000003', 'x', 'S', 'everyone', 1, '{p}', '{}')$$);
update library_documents set title = 'Hacked';
delete from library_documents;
do $$ begin assert (select array_agg(title order by title) from library_documents) = '{Members,Open}'; end $$;

reset role; set role anon; set test.uid = '';
do $$ begin assert (select array_agg(title) from library_documents) = '{Open}', 'members-only documents are public'; end $$;
select must_fail('delete from library_documents');
select must_fail($$update library_documents set title = 'Hacked'$$);

reset role; set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000c';
update library_documents set visibility = 'members' where title = 'Open';
delete from library_documents where title = 'Members';
do $$ begin assert (select count(*) from library_documents where visibility = 'members') = 1; end $$;

reset role; set role authenticated;
set test.uid = '00000000-0000-0000-0000-00000000000a';
select delete_my_account();
reset role;
do $$ begin
  assert (select count(*) from auth.users) = 2;
  assert (select count(*) from saved_items) = 0;
end $$;
\echo Database rules passed
