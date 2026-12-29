# LearnSmart

A shared study library. Every document is a checklist: readers tick off what they have learnt, highlight what needs more work, and see what is left.

## What it does

- **Library:** documents grouped by subject, with search and progress for each one
- **Reader:** tick a line as learnt, or mark it for focus
- **Focus list:** everything marked for focus, from every document, in one place
- **Quiz:** each answer shows the line of the document it came from, and weak sections can go to the focus list
- **Exam plan:** a day-by-day plan for the sections still to learn, with spaced reviews
- **My notes:** readers can turn their own notes into a private checklist and quiz

There are no accounts yet. Each reader's progress is saved in their own browser.

## Add documents

1. Put PDF, Word (.docx), TXT or MD files in `content/`, in one folder per subject.
2. Run `python -m learnsmart.library`.
3. Commit the changes in `content/` and `public/library/`.

Scanned PDFs have no text in them, so they cannot be used. This repository is public, so add only documents you are allowed to share.

## Basic mode and AI mode

Without a key, LearnSmart picks key sentences and writes fill-in-the-blank questions. Set `GEMINI_API_KEY` to have Gemini write the checklists and quizzes instead. Anything Gemini writes is dropped if its source is not found in the document.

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

## Built with

Next.js, TypeScript, FastAPI, pypdf, python-docx and Gemini. It is set up to deploy on Vercel.
