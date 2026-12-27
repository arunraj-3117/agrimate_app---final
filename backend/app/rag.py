"""PDF -> pages -> chunks -> embeddings -> ChromaDB, and retrieval."""
import json
import re
import threading
from datetime import datetime
from functools import lru_cache

import pymupdf as fitz
import chromadb
from chromadb.config import Settings

from . import config, db

CHUNK_SIZE, OVERLAP = 900, 150

# Used only to recognise crop names inside page headings. The filename is never used.
CROPS = ["rice", "paddy", "wheat", "maize", "corn", "sorghum", "pearl millet", "finger millet", "ragi",
         "barley", "sugarcane", "cotton", "jute", "groundnut", "peanut", "soybean", "mustard", "sesame",
         "sunflower", "castor", "coconut", "chickpea", "pigeon pea", "black gram", "green gram", "cowpea",
         "lentil", "tomato", "potato", "onion", "garlic", "brinjal", "eggplant", "okra", "bhendi", "chilli",
         "capsicum", "cabbage", "cauliflower", "carrot", "radish", "beetroot", "cucumber", "pumpkin",
         "bitter gourd", "bottle gourd", "watermelon", "banana", "mango", "papaya", "guava", "grapes",
         "pomegranate", "citrus", "lemon", "turmeric", "ginger", "tapioca", "cassava", "pepper", "cardamom",
         "tea", "coffee", "rubber", "arecanut", "tulsi", "aloe vera", "neem", "curry leaf", "moringa",
         "drumstick", "spinach", "coriander", "beans", "peas", "marigold", "jasmine", "rose"]


def crop_in_heading(text: str) -> str | None:
    lines = [l.strip() for l in text.splitlines() if l.strip()][:5]
    for line in lines:
        labelled = re.match(r"(?i)^(?:crop|plant)(?:\s+name)?\s*[:\-–]\s*([A-Za-z ]{3,30})", line)
        if labelled:
            return labelled.group(1).strip().title()
        if len(line) > 60 or line.endswith("."):
            continue
        hits = [c for c in CROPS if re.search(rf"\b{c}(?:es|s)?\b", line, re.I)]
        if hits:
            return max(hits, key=len).title()
    return None


def extract_pages(path):
    with fitz.open(path) as doc:
        for number, page in enumerate(doc, start=1):
            yield number, page.get_text("text").strip()


def chunk(text: str) -> list[str]:
    text = re.sub(r"[ \t]+", " ", text).strip()
    out, start = [], 0
    while start < len(text):
        end = min(start + CHUNK_SIZE, len(text))
        if end < len(text):
            cut = max(text.rfind("\n", start, end), text.rfind(". ", start, end))
            if cut > start + CHUNK_SIZE // 2:
                end = cut + 1
        out.append(text[start:end].strip())
        if end >= len(text):
            break
        start = end - OVERLAP
    return [c for c in out if c]


@lru_cache(maxsize=1)
def _model():
    from sentence_transformers import SentenceTransformer
    return SentenceTransformer(config.EMBEDDING_MODEL)


def embed(texts: list[str]) -> list[list[float]]:
    return _model().encode(texts, normalize_embeddings=True).tolist()


@lru_cache(maxsize=1)
def _client():
    return chromadb.PersistentClient(path=str(config.CHROMA_DIR), settings=Settings(anonymized_telemetry=False))


def collection():
    return _client().get_or_create_collection("agri", metadata={"hnsw:space": "cosine"})


job = {"state": "idle", "progress": 0, "current": "", "message": "", "finished_at": None}
_lock = threading.Lock()


def start_build(rebuild: bool) -> bool:
    if not _lock.acquire(blocking=False):
        return False
    job.update(state="running", progress=0, current="", message="Preparing…")
    threading.Thread(target=_build, args=(rebuild,), daemon=True).start()
    return True


def _build(rebuild: bool):
    try:
        docs = db.query("SELECT * FROM documents")
        if not rebuild:
            docs = [d for d in docs if d["status"] != "indexed"]
        job["message"] = "Loading the embedding model (the first run downloads it)…"
        embed(["warm up"])
        if rebuild:
            try:
                _client().delete_collection("agri")
            except Exception:
                pass  # nothing to delete on first build
            db.execute("UPDATE documents SET status='uploaded', chunks=0, error=NULL")
        col = collection()
        totals = {}
        for d in docs:
            with fitz.open(config.PDF_DIR / d["filename"]) as f:
                totals[d["filename"]] = f.page_count
        total, done, failed = sum(totals.values()) or 1, 0, 0
        for d in docs:
            name = d["filename"]
            job.update(current=name, message=f"Indexing {name}")
            try:
                col.delete(where={"filename": name})
                crop, crops, empty, count, pages = None, [], 0, 0, 0
                for number, text in extract_pages(config.PDF_DIR / name):
                    pages += 1
                    crop = crop_in_heading(text) or crop
                    if crop and crop not in crops:
                        crops.append(crop)
                    parts = chunk(text)
                    if not parts:
                        empty += 1
                    else:
                        col.add(ids=[f"{name}:{number}:{i}" for i in range(len(parts))], documents=parts,
                                embeddings=embed(parts),
                                metadatas=[{"filename": name, "page": number, "crop": crop or ""} for _ in parts])
                        count += len(parts)
                    done += 1
                    job["progress"] = int(done * 100 / total)
                if not count:
                    raise ValueError("No selectable text found. Scanned PDFs need OCR before upload.")
                db.execute("UPDATE documents SET status='indexed', pages=?, empty_pages=?, chunks=?, crops=?, "
                           "error=NULL, indexed_at=? WHERE filename=?",
                           (pages, empty, count, json.dumps(crops), _now(), name))
            except Exception as e:
                failed += 1
                db.execute("UPDATE documents SET status='failed', chunks=0, error=? WHERE filename=?", (str(e), name))
        job.update(state="failed" if failed else "done", progress=100,
                   message=f"{failed} file(s) failed" if failed else
                   ("Indexing complete" if docs else "Nothing new to index"))
    except Exception as e:
        job.update(state="failed", message=str(e))
    finally:
        job.update(current="", finished_at=_now())
        _lock.release()


def _now():
    return datetime.now().isoformat(timespec="seconds")


def search(question: str, crop: str | None = None, k: int = 6) -> list[dict]:
    """Relevant chunks. When a crop is given, only chunks about that crop are kept."""
    if not db.query("SELECT 1 FROM documents WHERE status='indexed' LIMIT 1"):
        return []
    col = collection()
    n = min(40 if crop else k, col.count())
    if not n:
        return []
    res = col.query(query_embeddings=embed([question]), n_results=n)
    trusted = {d["filename"] for d in db.query("SELECT filename FROM documents WHERE trusted=1")}
    hits = []
    for text, meta, dist in zip(res["documents"][0], res["metadatas"][0], res["distances"][0]):
        if 1 - dist < config.MIN_SIMILARITY:
            continue
        if crop and not (mentions(meta["crop"], crop) or mentions(text, crop)):
            continue
        hits.append({"text": text, "filename": meta["filename"], "page": meta["page"],
                     "crop": meta["crop"], "trusted": meta["filename"] in trusted})
    return hits[:k]


def mentions(text: str, term: str) -> bool:
    term = term.strip()
    if not term:
        return False
    term = term.lower()
    known = set(CROPS)
    for suffix in ("es", "s"):  # "peanuts" -> "peanut", "tomatoes" -> "tomato"
        if term not in known and term.endswith(suffix) and term[:-len(suffix)] in known:
            term = term[:-len(suffix)]
            break
    names = {term}
    for group in ({"rice", "paddy"}, {"maize", "corn"}, {"brinjal", "eggplant"}, {"groundnut", "peanut"}):
        if term in group:
            names |= group
    return any(re.search(rf"(?<!\w){re.escape(n)}(?:es|s)?(?!\w)", text or "", re.I) for n in names)


def all_chunks() -> list[dict]:
    if not db.query("SELECT 1 FROM documents WHERE status='indexed' LIMIT 1"):
        return []
    res = collection().get()
    return [{"text": t, **m} for t, m in zip(res["documents"], res["metadatas"])]
