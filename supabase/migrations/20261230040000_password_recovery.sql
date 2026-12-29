-- Password reset with recovery questions.
-- Readers need one right answer. Library owners need all three, because they can see readers' emails.

create extension if not exists pgcrypto with schema extensions;

create table public.recovery_answers (
  user_id uuid not null references auth.users (id) on delete cascade,
  question text not null check (length(question) between 1 and 40),
  answer_hash text not null,
  primary key (user_id, question)
);
create table public.recovery_attempts (
  email text not null,
  tried_at timestamptz not null default now()
);
create index on public.recovery_attempts (email, tried_at);
create index on public.recovery_attempts (tried_at);

-- The app cannot read either table. It can only call the functions below.
alter table public.recovery_answers enable row level security;
alter table public.recovery_attempts enable row level security;
revoke all on public.recovery_answers, public.recovery_attempts from anon, authenticated;

-- Capitals, spaces and punctuation do not matter in an answer.
create function public.tidy_answer(answer text) returns text
language sql immutable set search_path = '' as $$
  select left(regexp_replace(lower(coalesce(answer, '')), '[[:space:][:punct:]]+', '', 'g'), 60);
$$;

create function public.has_recovery() returns boolean
language sql stable security definer set search_path = '' as $$
  select (select count(*) from public.recovery_answers where user_id = auth.uid()) = 3;
$$;

-- answers looks like {"first_school": "...", "childhood_friend": "...", "first_teacher": "..."}
create function public.set_recovery(current_password text, answers jsonb) returns text
language plpgsql security definer set search_path = '' as $$
declare
  stored text;
begin
  select encrypted_password into stored from auth.users where id = auth.uid();
  if stored is null or stored = '' or extensions.crypt(left(current_password, 72), stored) is distinct from stored then
    return 'wrong_password';
  end if;
  if jsonb_typeof(answers) <> 'object' or (select count(*) from jsonb_each_text(answers)) <> 3
    or exists (select 1 from jsonb_each_text(answers) a where length(public.tidy_answer(a.value)) < 2) then
    return 'bad_answers';
  end if;
  delete from public.recovery_answers where user_id = auth.uid();
  insert into public.recovery_answers (user_id, question, answer_hash)
    select auth.uid(), a.key, extensions.crypt(public.tidy_answer(a.value), extensions.gen_salt('bf', 10))
    from jsonb_each_text(answers) a;
  return 'ok';
end;
$$;

-- Gives the same reply for a wrong answer and an unknown email, so it does not reveal who has an account.
create function public.reset_password(account_email text, answers jsonb, new_password text) returns text
language plpgsql security definer set search_path = '' as $$
declare
  wanted text := left(lower(btrim(coalesce(account_email, ''))), 320);
  target uuid;
  needed integer := 1;
  matched integer;
begin
  if length(coalesce(new_password, '')) < 8 or octet_length(new_password) > 72 then
    return 'weak_password';
  end if;
  if wanted = '' or jsonb_typeof(answers) is distinct from 'object'
    or (select count(*) from jsonb_each_text(answers)) not between 1 and 3 then
    return 'no_match';
  end if;

  -- One try at a time for each email, so the limit cannot be raced.
  perform pg_advisory_xact_lock(hashtext('recovery:' || wanted));
  delete from public.recovery_attempts where tried_at < now() - interval '1 day';
  if (select count(*) from public.recovery_attempts where email = wanted) >= 5
    or (select count(*) from public.recovery_attempts where tried_at > now() - interval '1 hour') >= 300 then
    return 'locked';
  end if;
  insert into public.recovery_attempts (email) values (wanted);

  select id into target from auth.users where lower(email) = wanted limit 1;
  if exists (select 1 from public.library_owners where user_id = target) then
    needed := 3;
  end if;
  -- An unknown email or question is checked against a made-up hash, so it takes as long as a real one.
  select count(*) filter (where r.answer_hash is not null and tried.hash = r.answer_hash) into matched
  from jsonb_each_text(answers) a
  left join public.recovery_answers r on r.user_id = target and r.question = a.key
  cross join lateral (select extensions.crypt(public.tidy_answer(a.value),
    coalesce(r.answer_hash, '$2a$10$abcdefghijklmnopqrstuuPZ0l0YkQ7oJcYtq1n0m3rJm0l5r6b8e')) as hash) tried;
  if target is null or matched < needed then
    return 'no_match';
  end if;

  update auth.users set encrypted_password = extensions.crypt(new_password, extensions.gen_salt('bf', 10)), updated_at = now()
    where id = target;
  -- Sign out everywhere, in case someone else was using the account.
  delete from auth.sessions where user_id = target;
  delete from public.recovery_attempts where email = wanted;
  return 'ok';
end;
$$;

revoke all on function public.tidy_answer(text), public.has_recovery(), public.set_recovery(text, jsonb), public.reset_password(text, jsonb, text)
  from public, anon, authenticated;
grant execute on function public.has_recovery(), public.set_recovery(text, jsonb) to authenticated;
grant execute on function public.reset_password(text, jsonb, text) to anon, authenticated;
