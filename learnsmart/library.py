"""Build the shared library from the files in content/.

    python -m learnsmart.library

Each folder in content/ is a subject. Set GEMINI_API_KEY to have the checklists
and quizzes written by AI. Without it, basic mode is used.
"""

import json
import os
import random
import re
import sys
from pathlib import Path

from .ai import AIError, build_ai
from .basic import build_basic
from .models import StudySet
from .text import NotesError, read_upload

ROOT = Path(__file__).resolve().parent.parent
FILE_TYPES = {".pdf", ".docx", ".txt", ".md"}
AI_LIMIT = 60_000  # characters sent to the AI at once


def slug(text: str) -> str:
    return re.sub(r"[^\w]+", "-", text.lower()).strip("-_") or "document"


def quiz_size(study_sections: int) -> int:
    return max(5, min(30, study_sections * 2))


def with_ai(basic: StudySet, api_key: str) -> StudySet:
    """Send long documents in parts, then join the results."""
    groups, size = [[]], 0
    for topic in basic.topics:
        if groups[-1] and size + len(topic.body) > AI_LIMIT:
            groups.append([])
            size = 0
        groups[-1].append(topic)
        size += len(topic.body)
    count = max(4, quiz_size(len(basic.topics)) // len(groups))
    parts = [build_ai(basic.model_copy(update={"topics": group}), count, api_key) for group in groups]
    return StudySet(
        title=basic.title,
        mode="ai",
        topics=[topic for part in parts for topic in part.topics],
        questions=[question for part in parts for question in part.questions],
    )


def build_library(content: Path, out: Path, api_key: str | None = None) -> list[str]:
    """Write one JSON file per document plus an index. Returns the problems found."""
    out.mkdir(parents=True, exist_ok=True)
    index, problems, used = [], [], set()
    files = sorted(p for p in content.rglob("*") if p.is_file() and p.name.lower() != "readme.md" and p.name[0] not in ".~")
    for path in files:
        name = path.relative_to(content)
        if path.suffix.lower() not in FILE_TYPES:
            problems.append(f"{name}: use a PDF, Word (.docx), TXT or MD file.")
            continue
        doc_id = slug(str(name.with_suffix("")))
        if doc_id in used:
            problems.append(f"{name}: another document has the same name. Rename one of them.")
            continue
        subject = name.parts[0] if len(name.parts) > 1 else "General"
        try:
            text = read_upload(path.name, path.read_bytes())
            # A fixed seed keeps the output the same when nothing changed.
            draft = build_basic(text, 5, random.Random(doc_id), path.stem)
            study = build_basic(text, quiz_size(len(draft.topics)), random.Random(doc_id), path.stem)
        except NotesError as error:
            problems.append(f"{name}: {error}")
            continue
        if api_key:
            try:
                study = with_ai(study, api_key)
            except AIError as error:
                problems.append(f"{name}: made in basic mode, because the AI failed ({error}).")
        used.add(doc_id)
        entry = {"id": doc_id, "subject": subject, "title": path.stem}
        document = {**entry, "study": study.model_dump()}
        (out / f"{doc_id}.json").write_text(json.dumps(document, ensure_ascii=False, indent=1) + "\n", "utf-8")
        points = list(dict.fromkeys(point.id for topic in study.topics for point in topic.points))
        index.append({**entry, "sections": len(study.topics), "points": points})
    for old in out.glob("*.json"):
        if old.stem not in used and old.name != "index.json":
            old.unlink()
    (out / "index.json").write_text(json.dumps(index, ensure_ascii=False, indent=1) + "\n", "utf-8")
    return problems


def main() -> int:
    problems = build_library(ROOT / "content", ROOT / "public" / "library", os.getenv("GEMINI_API_KEY"))
    count = len(json.loads((ROOT / "public" / "library" / "index.json").read_text("utf-8")))
    print(f"{count} documents in the library.")
    for problem in problems:
        print(f"Problem: {problem}", file=sys.stderr)
    return 1 if problems else 0


if __name__ == "__main__":
    sys.exit(main())
