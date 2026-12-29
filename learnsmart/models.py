from hashlib import sha1
from typing import Literal

from pydantic import BaseModel, Field, computed_field

# Characters in one request. The app sends longer documents in parts.
MAX_NOTES = 400_000


class StudyRequest(BaseModel):
    text: str = Field(max_length=MAX_NOTES)
    question_count: int | None = Field(default=None, ge=3, le=30)


class Point(BaseModel):
    """One thing to learn. Readers tick it off or mark it for focus."""

    text: str
    source: str

    @computed_field
    @property
    def id(self) -> str:
        # Based on the source, so progress survives edits elsewhere in a document.
        return sha1(" ".join(self.source.lower().split()).encode()).hexdigest()[:12]


class Topic(BaseModel):
    title: str
    body: str
    points: list[Point]


class Question(BaseModel):
    topic: str
    question: str
    options: list[str]
    answer_index: int
    explanation: str
    source: str


class StudySet(BaseModel):
    title: str
    mode: Literal["ai", "basic"]
    notice: str | None = None
    topics: list[Topic]
    questions: list[Question]


class ExtractedText(BaseModel):
    text: str
