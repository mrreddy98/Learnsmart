import logging
import os
import time
from collections import defaultdict, deque

from fastapi import FastAPI, HTTPException, Request, UploadFile

from .ai import AIError, build_ai
from .basic import build_basic
from .models import MAX_NOTES, ExtractedText, StudyRequest, StudySet
from .text import NotesError, clean, read_upload

logger = logging.getLogger("learnsmart")
app = FastAPI(title="LearnSmart", docs_url="/api/docs", openapi_url="/api/openapi.json", redoc_url=None)

MAX_UPLOAD = 4 * 1024 * 1024  # Vercel rejects bodies over 4.5 MB
_recent: dict[str, deque[float]] = defaultdict(deque)


def ai_allowed(visitor: str, limit: int, now: float | None = None) -> bool:
    """A simple hourly limit. It is kept in memory, so each server instance counts separately."""
    now = time.monotonic() if now is None else now
    for key in [k for k, times in _recent.items() if not times or now - times[-1] > 3600]:
        del _recent[key]
    times = _recent[visitor]
    while times and now - times[0] > 3600:
        times.popleft()
    if len(times) >= limit:
        return False
    times.append(now)
    return True


@app.get("/api/health")
def health() -> dict[str, bool]:
    return {"ok": True, "ai": bool(os.getenv("GEMINI_API_KEY"))}


@app.post("/api/extract")
def extract(file: UploadFile) -> ExtractedText:
    data = file.file.read(MAX_UPLOAD + 1)
    if len(data) > MAX_UPLOAD:
        raise HTTPException(413, "This file is over 4 MB. Upload a smaller one, or paste the text.")
    try:
        text = read_upload(file.filename or "", data)
    except NotesError as error:
        raise HTTPException(422, str(error)) from error
    if len(text) > MAX_NOTES:
        raise HTTPException(422, f"This file has over {MAX_NOTES:,} characters. Upload one chapter at a time.")
    return ExtractedText(text=text)


@app.post("/api/study")
def study(body: StudyRequest, request: Request) -> StudySet:
    notes = clean(body.text)
    api_key = os.getenv("GEMINI_API_KEY")
    notice = None
    try:
        # Also rejects notes that are too short before any AI call is made.
        basic = build_basic(notes, body.question_count)
    except NotesError as error:
        raise HTTPException(422, str(error)) from error
    if api_key:
        forwarded = request.headers.get("x-forwarded-for", "").split(",")[0].strip()
        visitor = forwarded or (request.client.host if request.client else "unknown")
        if ai_allowed(visitor, int(os.getenv("AI_REQUESTS_PER_HOUR") or 10)):
            try:
                return build_ai(basic, body.question_count, api_key)
            except AIError as error:
                logger.warning("Using basic mode: %s", error)
                notice = "The AI is not available right now, so this set was made in basic mode."
        else:
            notice = "You have reached the hourly AI limit, so this set was made in basic mode."
    basic.notice = notice
    return basic
