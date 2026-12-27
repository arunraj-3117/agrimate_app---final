import os
from pathlib import Path
from dotenv import load_dotenv

BASE = Path(__file__).resolve().parent.parent
load_dotenv(BASE / ".env")

DATA = Path(os.getenv("DATA_DIR", BASE / "data"))
PDF_DIR = DATA / "pdfs"
CHROMA_DIR = DATA / "chroma"
DB_PATH = DATA / "agrimate.db"
EMBEDDING_MODEL = os.getenv("EMBEDDING_MODEL", "sentence-transformers/paraphrase-multilingual-MiniLM-L12-v2")
MIN_SIMILARITY = float(os.getenv("MIN_SIMILARITY", "0.35"))
MAX_PDF_MB = 50
MAX_IMAGE_MB = 8


def gemini_key() -> str:
    return os.getenv("GEMINI_API_KEY", "").strip()


def gemini_model() -> str:
    return os.getenv("GEMINI_MODEL", "gemini-3.8-flash")


PDF_DIR.mkdir(parents=True, exist_ok=True)
