"""Entry point for the FastAPI app on Vercel."""

import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent.parent))

from learnsmart.main import app  # noqa: E402

__all__ = ["app"]
