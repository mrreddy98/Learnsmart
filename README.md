# LearnSmart

A shared study library. Every document is a checklist: readers tick off what they have learnt, highlight what needs more work, and see what is left.

## What it does

- **Library:** documents grouped by subject, with search and progress for each one
- **Reader:** tick a line as learnt, or mark it for focus
- **Focus list:** everything marked for focus, from every document, in one place
- **Quiz:** each answer shows the line of the document it came from, and weak sections can go to the focus list
- **Exam plan:** a day-by-day plan for the sections still to learn, with spaced reviews
- **My notes:** readers can turn their own notes into a private checklist and quiz
- **Accounts (optional):** readers keep their progress on every device, and library owners see how each reader is doing

Without an account, progress is saved in the reader's own browser.

## Add documents from the app

With accounts turned on, a library owner can open `/manage`, upload a file of any size and choose who can read it: everyone, or signed-in readers only. These documents are stored in Supabase, not in this repository.

## Add documents through the repository

1. Put PDF, Word (.docx), TXT or MD files in `content/`, in one folder per subject.
2. Run `python -m learnsmart.library`.
3. Commit the changes in `content/` and `public/library/`.

Scanned PDFs have no text in them, so they cannot be used. This repository is public, so add only documents you are allowed to share.

## Basic mode and AI mode

Without a key, LearnSmart picks key sentences and writes fill-in-the-blank questions. Set `GEMINI_API_KEY` to have Gemini write the checklists and quizzes instead. Anything Gemini writes is dropped if its source is not found in the document.

## Turn on accounts

1. Create a project at https://supabase.com.
2. In its SQL editor, run each file in `supabase/migrations/` once, in order. With the Supabase CLI, use `supabase link` and `supabase db push` instead.
3. Put your project's `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY` in `.env.production`, then build again. Never use the secret or service_role key.
4. In Supabase, set the site address under Authentication, URL Configuration.
5. Supabase's built-in email reaches only your own team. Either connect an email service (SMTP), or turn off "Confirm email" for the Email provider.
6. Create your own account in the app, then make yourself an owner in the SQL editor:

```sql
insert into public.library_owners
select id from auth.users where email = 'you@example.com';
```

Readers choose 3 recovery questions when they create an account. One right answer resets a forgotten password, and owners need all three. After 5 wrong tries for an email, resets for it are locked for a day.

Owners see each reader's name, email and progress on library documents at `/readers`. They cannot see readers' own notes.

## Run it

You need Python 3.12 or later and Node 22 or later.

```bash
pip install -r requirements-dev.txt
npm install
uvicorn api.index:app --port 8000
```

In a second terminal:

```bash
npm run dev
```

Then open http://localhost:3000

## Test it

```bash
python -m pytest
npm test
npm run typecheck
```

`tests/database.sql` checks the database access rules in an empty Postgres database.

## Built with

Next.js, TypeScript, FastAPI, pypdf, python-docx, Gemini and Supabase. It is set up to deploy on Vercel.
