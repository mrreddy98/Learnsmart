import io
import json
import random

import httpx
import pytest
from fastapi.testclient import TestClient

from learnsmart import main
from learnsmart.ai import AIError, Draft, build_ai, check_draft
from learnsmart.basic import build_basic, split_sections
from learnsmart.library import build_library
from learnsmart.text import NotesError, find_quote, read_upload

NOTES = """# Photosynthesis
Photosynthesis is the process plants use to turn light energy into chemical energy.
It takes place in the chloroplasts, which contain a green pigment called chlorophyll.
Chlorophyll absorbs red and blue light and reflects green light.

# Light reactions
The light reactions happen in the thylakoid membranes of the chloroplast.
Water molecules are split, which releases oxygen as a waste product.
The energy captured is stored in ATP and NADPH molecules.

# Calvin cycle
The Calvin cycle takes place in the stroma of the chloroplast.
The enzyme rubisco fixes carbon dioxide into organic molecules.
ATP and NADPH from the light reactions provide the energy to build glucose.
"""


@pytest.fixture
def client(monkeypatch):
    monkeypatch.delenv("GEMINI_API_KEY", raising=False)
    main._recent.clear()
    return TestClient(main.app)


def make_draft(**changes):
    question = {
        "topic": "Photosynthesis",
        "question": "Which pigment is green?",
        "options": ["Chlorophyll", "Rubisco", "Glucose", "Oxygen"],
        "answer_index": 0,
        "explanation": "The notes call it chlorophyll.",
        "source": "a green pigment called chlorophyll",
    } | changes
    point = {"text": "It happens in chloroplasts.", "source": "It takes place in the  chloroplasts"}
    return {"title": "Photosynthesis", "topics": [{"title": "Photosynthesis", "points": [point]}], "questions": [question] * 4}


def test_basic_questions_are_answerable_from_their_source():
    for seed in range(20):
        result = build_basic(NOTES, 8, random.Random(seed))
        assert [t.title for t in result.topics] == ["Photosynthesis", "Light reactions", "Calvin cycle"]
        assert {q.topic for q in result.questions} == {t.title for t in result.topics}
        for q in result.questions:
            answer = q.options[q.answer_index]
            assert len(set(q.options)) == 4
            assert "_____" in q.question and answer not in q.question.lower()
            assert q.source in NOTES and answer in q.source.lower()
            assert all(o not in q.source.lower().split() for o in q.options if o != answer)


def test_notes_without_headings_get_named_parts():
    body = " ".join(line for line in NOTES.splitlines() if not line.startswith("#"))
    titles = [s.title for s in split_sections(body)]
    assert len(titles) >= 2 and len(set(titles)) == len(titles)


def test_repeated_headings_stay_distinct():
    titles = [s.title for s in split_sections(NOTES + NOTES)]
    assert len(titles) == len(set(titles)) == 6


@pytest.mark.parametrize("text", ["", "Too short.", "word " * 500, "\n".join("ab" for _ in range(50))])
def test_thin_notes_are_refused(client, text):
    response = client.post("/api/study", json={"text": text})
    assert response.status_code == 422
    assert isinstance(response.json()["detail"], str)


def test_find_quote_returns_the_exact_passage():
    assert find_quote(NOTES, "CHLOROPHYLL absorbs\nred and blue") == "Chlorophyll absorbs red and blue"
    assert find_quote(NOTES, "chlorophyll absorbs gamma rays") is None
    assert find_quote(NOTES, "the") is None


def test_ai_draft_is_checked_against_the_notes():
    result = check_draft(Draft.model_validate(make_draft()), NOTES, build_basic(NOTES, 3), 3)
    assert len(result.questions) == 3
    assert all(q.options[q.answer_index] == "Chlorophyll" for q in result.questions)
    assert [p.text for p in result.topics[0].points] == ["It happens in chloroplasts."]
    assert [t.title for t in result.topics] == ["Photosynthesis", "Light reactions", "Calvin cycle"]
    assert all(t.points for t in result.topics)


@pytest.mark.parametrize(
    "changes",
    [
        {"source": "Plants were first studied by Aristotle"},
        {"answer_index": 4},
        {"answer_index": -1},
        {"options": ["Same", "same ", "Other", "Another"]},
        {"topic": "Unknown topic"},
    ],
)
def test_bad_ai_questions_are_dropped(changes):
    with pytest.raises(AIError):
        check_draft(Draft.model_validate(make_draft(**changes)), NOTES, build_basic(NOTES, 3), 3)


def fake_gemini(status=200, text=None):
    def handler(request):
        assert request.headers["x-goog-api-key"] == "key"
        assert "key" not in str(request.url)
        parts = [{"text": "thinking", "thought": True}, {"text": text or json.dumps(make_draft())}]
        return httpx.Response(status, json={"candidates": [{"content": {"parts": parts}}]})

    return httpx.Client(transport=httpx.MockTransport(handler))


def test_gemini_reply_is_parsed():
    assert build_ai(build_basic(NOTES, 4), 4, "key", fake_gemini()).mode == "ai"


@pytest.mark.parametrize("reply", [{"status": 429}, {"status": 500}, {"text": "not json"}, {"text": "[]"}])
def test_gemini_failures_become_ai_errors(reply):
    with pytest.raises(AIError):
        build_ai(build_basic(NOTES, 4), 4, "key", fake_gemini(**reply))


def test_api_falls_back_to_basic_mode(client, monkeypatch):
    assert client.get("/api/health").json() == {"ok": True, "ai": False}
    assert client.post("/api/study", json={"text": NOTES}).json()["notice"] is None

    monkeypatch.setenv("GEMINI_API_KEY", "key")

    def broken(*args):
        raise AIError("down")

    monkeypatch.setattr(main, "build_ai", broken)
    body = client.post("/api/study", json={"text": NOTES}).json()
    assert body["mode"] == "basic" and "not available" in body["notice"]


def test_hourly_limit():
    main._recent.clear()
    assert [main.ai_allowed("a", 2, now=t) for t in (0, 1, 2)] == [True, True, False]
    assert main.ai_allowed("b", 2, now=3)
    assert main.ai_allowed("a", 2, now=3602)


def test_uploads(client):
    good = client.post("/api/extract", files={"file": ("notes.txt", "\ufeffCafé  notes\r\nline".encode())})
    assert good.json() == {"text": "Café notes\nline"}
    for name, data, status in [
        ("a.exe", b"x", 422),
        ("a.pdf", b"not a pdf", 422),
        ("a.txt", b"\xff\xfe\x00", 422),
        ("a.txt", b"", 422),
        ("a.txt", b"x" * (main.MAX_UPLOAD + 1), 413),
    ]:
        assert client.post("/api/extract", files={"file": (name, data)}).status_code == status


def test_blank_pdf_is_explained():
    from pypdf import PdfWriter

    writer, out = PdfWriter(), io.BytesIO()
    writer.add_blank_page(200, 200)
    writer.write(out)
    with pytest.raises(NotesError, match="scan"):
        read_upload("scan.PDF", out.getvalue())


def test_every_section_and_line_is_kept():
    text = "# Unit 1\n# Cells\nSmall.\n- wall\n- nucleus\n# Unit 2\n" + NOTES
    sections = split_sections(text)
    assert sections[0].title == "Unit 1: Cells" and "nucleus" in sections[0].body
    joined = " ".join(f"{s.title} {s.body}" for s in sections)
    assert all(word.strip("#:") in joined for word in text.split())
    topics = build_basic(text, 5).topics
    assert [p.text for p in topics[0].points] == ["Small.", "wall", "nucleus"]


def test_point_ids_survive_edits_elsewhere():
    before = {p.text: p.id for t in build_basic(NOTES, 3).topics for p in t.points}
    after = {p.text: p.id for t in build_basic("# New\nA brand new opening section about plant biology.\n" + NOTES, 3).topics for p in t.points}
    assert len(set(before.values())) == len(before)
    assert all(after[text] == id for text, id in before.items())


def make_docx():
    from docx import Document

    document, out = Document(), io.BytesIO()
    for line in NOTES.splitlines():
        if line.startswith("# "):
            document.add_heading(line[2:], 1)
        elif line:
            document.add_paragraph(line)
    table = document.add_table(1, 2)
    table.cell(0, 0).text, table.cell(0, 1).text = "ATP", "Energy carrier"
    document.save(out)
    return out.getvalue()


def test_word_files_keep_headings_and_tables():
    text = read_upload("Notes.docx", make_docx())
    assert [s.title for s in split_sections(text)] == ["Photosynthesis", "Light reactions", "Calvin cycle"]
    assert "ATP | Energy carrier" in text


def test_library_build(tmp_path):
    content, out = tmp_path / "content", tmp_path / "library"
    (content / "Biology").mkdir(parents=True)
    (content / "Biology" / "Plant energy.md").write_text(NOTES)
    (content / "Biology" / "Same notes.docx").write_bytes(make_docx())
    (content / "Broken.pdf").write_bytes(b"nope")
    (content / "README.md").write_text("ignored")
    problems = build_library(content, out)
    index = json.loads((out / "index.json").read_text())
    assert [(d["id"], d["subject"], d["title"]) for d in index] == [
        ("biology-plant-energy", "Biology", "Plant energy"),
        ("biology-same-notes", "Biology", "Same notes"),
    ]
    assert len(problems) == 1 and "Broken.pdf" in problems[0]
    saved = json.loads((out / "biology-plant-energy.json").read_text())
    assert saved["study"]["topics"][0]["points"][0]["id"]
    first = (out / "biology-plant-energy.json").read_bytes()
    (content / "Biology" / "Same notes.docx").unlink()
    build_library(content, out)
    assert (out / "biology-plant-energy.json").read_bytes() == first
    assert not (out / "biology-same-notes.json").exists()


def test_long_documents_are_accepted(client, monkeypatch):
    chapter = "# Chapter {n}\nTopic {n} explains how cells number {n} store energy in the membrane. " + "Plants turn light into sugar during the long day. " * 20
    text = "\n".join(chapter.replace("{n}", str(n)) for n in range(100))
    monkeypatch.setenv("GEMINI_API_KEY", "key")  # too long for AI, so no call is made
    response = client.post("/api/study", json={"text": text})
    body = response.json()
    assert response.status_code == 200 and len(body["topics"]) == 100 and len(body["questions"]) == 30
    assert "too long" in body["notice"]
    assert client.post("/api/study", json={"text": "x" * 400_001}).status_code == 422


def test_pdf_pages_lose_headers_and_page_numbers(client):
    lines = [line for line in NOTES.splitlines() if line and not line.startswith("#")]
    pages = [f"My Book\n{line}\nPage {n}" for n, line in enumerate(lines, 1)]
    body = client.post("/api/study", json={"text": "\f".join(pages)}).json()
    text = " ".join(topic["body"] for topic in body["topics"])
    assert "My Book" not in text and "Page 3" not in text and "rubisco" in text


def test_documents_without_a_quiz_keep_their_checklist(client):
    same = " ".join(f"Cells store energy {n} as sugar and release oxygen." for n in range(9))
    telugu = "# జీవశాస్త్రం\nమొక్కలు కాంతిని ఉపయోగించి ఆహారాన్ని తయారు చేసుకుంటాయి. ఇది ఆకులలో జరుగుతుంది మరియు ఆక్సిజన్ విడుదలవుతుంది. వేర్లు నేల నుండి నీటిని తీసుకుంటాయి మరియు పంపుతాయి."
    for text in (same, telugu):
        body = client.post("/api/study", json={"text": text}).json()
        assert body["questions"] == [] and sum(len(t["points"]) for t in body["topics"]) >= 3
