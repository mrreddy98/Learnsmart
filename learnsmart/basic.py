"""Study sets without AI: pick key sentences and turn them into fill-in-the-blank questions."""

import random
import re
from collections import Counter
from dataclasses import dataclass

from .models import Point, Question, StudySet, Topic
from .text import NotesError

STOPWORDS = frozenset(
    """a about above after again against all also although always am among an and another any are around as at away
    be became because become becomes been before being below between both but by called came can cannot come could
    did different do does doing done down due during each either enough even ever every example few first for form
    formed forms found from further gave get gets give given gives go goes had has have having he hence her here him
    his how however i if important in include includes including inside instead into is it its itself just keep kept
    kind known large last later least less let like long made main mainly make makes making many may me means might
    more most much must my near need needs never new no nor not now of off often on once one only or other others our
    out outside over own part parts per place put quite rather really same second see seen she should show since
    small so some something still such take taken takes than that the their them then there these they thing things
    this those three through thus to together too took toward two type types under until up upon us use used uses
    using usually very want was way we well went were what when where which while who whole whose why will with within
    without would yet you your""".split()
)
WORD = re.compile(r"[A-Za-z][A-Za-z'’-]*[A-Za-z]")
MAX_POINTS = 6


@dataclass
class Section:
    title: str
    body: str
    sentences: list[str]


def words_of(text: str) -> list[str]:
    return [w.lower() for w in WORD.findall(text) if len(w) > 3 and w.lower() not in STOPWORDS]


def looks_like_heading(line: str) -> bool:
    """For plain text, where headings are not marked."""
    if re.match(r"[-*•]", line) or len(line) > 70 or len(line.split()) > 8:
        return False
    if line.endswith(":"):
        return True
    return not (re.search(r"[.!?;,=]$", line) or not line[0].isalnum() or line[0].islower())


def split_sentences(text: str) -> list[str]:
    parts = re.split(r"(?<=[.!?।])\s+(?=[^\sa-z])|\n+", text)
    parts = [re.sub(r"^(?:[-*•]|\d+[.)])\s+", "", part.strip()) for part in parts]
    return [part for part in parts if 30 <= len(part) <= 320 and len(part.split()) >= 5]


def split_sections(notes: str) -> list[Section]:
    """Split notes at their headings. No text is dropped."""
    marked = re.search(r"^#{1,6} ", notes, re.MULTILINE) is not None
    sections: list[Section] = []
    title, body = "", []

    def close() -> None:
        text = "\n".join(body).strip()
        if text:
            sections.append(Section(title, text, split_sentences(text)))

    for line in (raw.strip() for raw in notes.split("\n")):
        if marked:
            heading = line.lstrip("#").strip(" :") if re.match(r"#{1,6} ", line) else ""
        else:
            heading = line.rstrip(": ") if line and looks_like_heading(line) else ""
        if not heading:
            body.append(line)
        elif title and not any(body):
            # Two headings in a row. A marked one is a chapter title, otherwise it was just a short line.
            if marked:
                title = f"{title}: {heading}"
            else:
                body.append(line)
        else:
            close()
            title, body = heading, []
    if title and not any(body):
        title, body = "", [title]
    close()

    # Notes with no headings: cut them into even parts and name each by its main word.
    if len(sections) == 1 and not sections[0].title and len(sections[0].sentences) > 6:
        lines = [part for part in re.split(r"(?<=[.!?।])\s+(?=[^\sa-z])|\n+", sections[0].body) if part]
        size = max(4, min(8, -(-len(lines) // 5)))
        chunks = [" ".join(lines[i : i + size]) for i in range(0, len(lines), size)]
        sections = [Section("", chunk, split_sentences(chunk)) for chunk in chunks]

    used: set[str] = set()
    for number, section in enumerate(sections, 1):
        if not section.title:
            common = [w for w, _ in Counter(words_of(section.body)).most_common() if w not in used]
            section.title = common[0].capitalize() if common else f"Part {number}"
        base, copy = section.title, 2
        while section.title.lower() in used:
            section.title, copy = f"{base} ({copy})", copy + 1
        used.add(section.title.lower())
    return sections


def make_topics(sections: list[Section], score) -> list[Topic]:
    """Give every section a checklist, even one made only of short lines."""
    topics = []
    for section in sections:
        items = section.sentences or [line.strip("-*• ") for line in section.body.split("\n") if line.strip("-*• ")]
        items = list(dict.fromkeys(items))
        best = set(sorted(items, key=score, reverse=True)[:MAX_POINTS])
        points = [Point(text=item, source=item) for item in items if item in best]
        topics.append(Topic(title=section.title, body=section.body, points=points))
    return topics


def build_basic(notes: str, question_count: int, rng: random.Random | None = None, title: str = "") -> StudySet:
    rng = rng or random.Random()
    sections = split_sections(notes)
    counts = Counter(words_of(" ".join(s for section in sections for s in section.sentences)))
    def score(sentence: str) -> float:
        words = words_of(sentence)
        definition = re.search(r"\b(?:is|are|means|refers to|called|known as)\b", sentence)
        return sum(counts[w] for w in words) / (len(words) + 3) + (0.6 if definition else 0)

    topics = make_topics(sections, score)
    if sum(len(topic.points) for topic in topics) < 3:
        raise NotesError("Add more notes. LearnSmart needs at least three sentences or list items.")

    # Take the best sentence of each topic in turn, so the quiz covers everything.
    queues = [(section.title, sorted(section.sentences, key=score, reverse=True)) for section in sections if section.sentences]
    order = [(title, q[i]) for i in range(max((len(q) for _, q in queues), default=0)) for title, q in queues if i < len(q)]

    questions: list[Question] = []
    asked: set[str] = set()
    for title, sentence in order:
        if len(questions) == question_count:
            break
        present = {w.lower() for w in WORD.findall(sentence)}
        terms = sorted(set(words_of(sentence)), key=lambda w: (w not in asked, counts[w], len(w)), reverse=True)
        if not terms:
            continue
        term = terms[0]
        others = [w for w in counts if w not in present and w[:4] != term[:4]]
        others.sort(key=lambda w: (w.endswith("s") == term.endswith("s"), counts[w], -abs(len(w) - len(term))), reverse=True)
        pool = others[:10]
        if len(pool) < 3:
            continue
        options = [term, *rng.sample(pool, 3)]
        rng.shuffle(options)
        asked.add(term)
        questions.append(
            Question(
                topic=title,
                question=re.sub(rf"\b{re.escape(term)}\b", "_____", sentence, flags=re.IGNORECASE),
                options=options,
                answer_index=options.index(term),
                explanation=f"The missing word is “{term}”.",
                source=sentence,
            )
        )
    # Some documents, such as lists or repeated text, give too few good questions. They still get a checklist.
    if len(questions) < 3:
        questions = []
    return StudySet(title=title or topics[0].title, mode="basic", topics=topics, questions=questions)
