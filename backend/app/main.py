import json
import re
import threading
import uuid
from datetime import date, datetime
from pathlib import Path
from typing import Literal

from fastapi import FastAPI, File, Form, HTTPException, Request, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import FileResponse, JSONResponse
from pydantic import BaseModel, ConfigDict, Field

from . import config, db, features, gemini, rag

db.init()
db.execute("CREATE TABLE IF NOT EXISTS chat_titles(conversation_id TEXT PRIMARY KEY, title TEXT)")
app = FastAPI(title="AgriMate AI")
app.add_middleware(CORSMiddleware, allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
                   allow_methods=["*"], allow_headers=["*"])


def warm_up():
    """Load the embedding model at start so the first question is not slow."""
    try:
        rag.embed(["warm up"])
        print("[agrimate] search model ready")
    except Exception as e:
        print(f"[agrimate] search model not loaded yet: {e}")


@app.on_event("startup")
def start_warm_up():
    threading.Thread(target=warm_up, daemon=True).start()


@app.exception_handler(gemini.GeminiError)
def gemini_error(_: Request, e: gemini.GeminiError):
    return JSONResponse({"detail": str(e)}, status_code=e.status)


def now():
    return datetime.now().isoformat(timespec="seconds")


class Strict(BaseModel):
    model_config = ConfigDict(str_strip_whitespace=True)


Lang = Literal["en", "ta"]
Name = Field(min_length=2, max_length=60)


@app.get("/api/health")
def health():
    return {"ok": True, "gemini_configured": gemini.configured()}


# ---------- chat ----------
class ChatIn(Strict):
    message: str = Field(min_length=1, max_length=2000)
    conversation_id: str | None = Field(None, max_length=40)
    language: Lang = "en"
    regenerate: bool = False


@app.post("/api/chat")
def chat(body: ChatIn):
    cid = body.conversation_id or uuid.uuid4().hex
    history = db.query("SELECT id, role, content FROM messages WHERE conversation_id=? ORDER BY id", (cid,))
    replace = []
    if body.regenerate:
        gemini.clear_cache()
    if body.regenerate and len(history) >= 2:
        replace, history = history[-2:], history[:-2]
    result = features.chat(body.message, body.language, history)  # raises before anything is stored
    for m in replace:
        db.execute("DELETE FROM messages WHERE id=?", (m["id"],))
    for role, content, meta in (("user", body.message, None), ("assistant", result["answer"], result)):
        db.execute("INSERT INTO messages(conversation_id, role, content, meta, created_at) VALUES(?,?,?,?,?)",
                   (cid, role, content, json.dumps(meta) if meta else None, now()))
    return {"conversation_id": cid, **result}


@app.post("/api/chat/stream")
def chat_stream(body: ChatIn):
    from fastapi.responses import StreamingResponse
    cid = body.conversation_id or uuid.uuid4().hex
    history = db.query("SELECT id, role, content FROM messages WHERE conversation_id=? ORDER BY id", (cid,))
    replace = []
    if body.regenerate and len(history) >= 2:
        replace, history = history[-2:], history[:-2]

    def events():
        try:
            for kind, value in features.chat_stream(body.message, body.language, history):
                if kind == "done":
                    for m in replace:
                        db.execute("DELETE FROM messages WHERE id=?", (m["id"],))
                    for role, content, meta in (("user", body.message, None), ("assistant", value["answer"], value)):
                        db.execute("INSERT INTO messages(conversation_id, role, content, meta, created_at) VALUES(?,?,?,?,?)",
                                   (cid, role, content, json.dumps(meta) if meta else None, now()))
                    value = {"conversation_id": cid, **value}
                yield json.dumps({kind: value}) + "\n"
        except Exception as e:
            print(f"[chat] {e}")
            yield json.dumps({"error": str(e)}) + "\n"

    return StreamingResponse(events(), media_type="application/x-ndjson")


@app.get("/api/chat/{cid}")
def chat_history(cid: str):
    rows = db.query("SELECT role, content, meta FROM messages WHERE conversation_id=? ORDER BY id", (cid,))
    return [{"role": r["role"], "content": r["content"], **(json.loads(r["meta"]) if r["meta"] else {})} for r in rows]


@app.delete("/api/chat/{cid}")
def chat_clear(cid: str):
    db.execute("DELETE FROM messages WHERE conversation_id=?", (cid,))
    db.execute("DELETE FROM chat_titles WHERE conversation_id=?", (cid,))
    return {"cleared": True}


@app.get("/api/conversations")
def conversations():
    """Chat history for the sidebar, newest first. The title is the first question unless renamed."""
    return db.query("""
        SELECT m.conversation_id AS id, MAX(m.created_at) AS updated,
          COALESCE(t.title, (SELECT substr(content, 1, 60) FROM messages f
                             WHERE f.conversation_id = m.conversation_id AND f.role = 'user' ORDER BY f.id LIMIT 1)) AS title
        FROM messages m LEFT JOIN chat_titles t ON t.conversation_id = m.conversation_id
        GROUP BY m.conversation_id ORDER BY MAX(m.id) DESC""")


class TitleIn(Strict):
    title: str = Field(min_length=1, max_length=60)


@app.patch("/api/conversations/{cid}")
def rename_conversation(cid: str, body: TitleIn):
    if not db.query("SELECT 1 FROM messages WHERE conversation_id=? LIMIT 1", (cid,)):
        raise HTTPException(404, "Chat not found.")
    db.execute("INSERT OR REPLACE INTO chat_titles(conversation_id, title) VALUES(?,?)", (cid, body.title))
    return {"saved": True}


@app.post("/api/voice")
async def voice(audio: UploadFile = File(...), language: Lang = Form("en")):
    data = await audio.read(10 * 1024 * 1024 + 1)
    mime = (audio.content_type or "").split(";")[0]
    if not data or len(data) > 10 * 1024 * 1024 or not mime.startswith("audio/"):
        raise HTTPException(422, "Send an audio recording under 10 MB.")
    from starlette.concurrency import run_in_threadpool
    text = await run_in_threadpool(gemini.generate, "Transcribe the speech exactly. Output only the transcript.",
                                   f"The speaker uses {features.lang_name(language)}.", data=data, mime=mime)
    return {"text": text}


# ---------- knowledge base ----------
@app.get("/api/knowledge-base/status")
def kb_status():
    docs = db.query("SELECT * FROM documents ORDER BY uploaded_at")
    for d in docs:
        d["crops"], d["trusted"] = json.loads(d["crops"]), bool(d["trusted"])
    indexed = [d for d in docs if d["status"] == "indexed"]
    state = "Empty" if not docs else "Ready" if len(indexed) == len(docs) else "Partly ready" if indexed else "Not built"
    return {"total_files": len(docs), "total_pages": sum(d["pages"] for d in indexed),
            "total_chunks": sum(d["chunks"] for d in indexed), "status": state,
            "last_indexed": max((d["indexed_at"] for d in indexed), default=None), "documents": docs, "job": rag.job}


def safe_name(name: str) -> str:
    base = re.sub(r"[^\w\- .()]", "_", Path(name or "").name).strip(" .")
    return base[-120:]


@app.post("/api/knowledge-base/upload")
def kb_upload(file: UploadFile = File(...), trusted: bool = Form(False)):
    name = safe_name(file.filename)
    if not name.lower().endswith(".pdf"):
        raise HTTPException(422, "Only PDF files are accepted.")
    if rag.job["state"] == "running":
        raise HTTPException(409, "Wait for indexing to finish before uploading.")
    data = file.file.read(config.MAX_PDF_MB * 1024 * 1024 + 1)
    if len(data) > config.MAX_PDF_MB * 1024 * 1024:
        raise HTTPException(413, f"PDF is larger than {config.MAX_PDF_MB} MB.")
    try:
        with rag.fitz.open(stream=data, filetype="pdf") as doc:
            if not data.startswith(b"%PDF") or doc.needs_pass or doc.page_count == 0:
                raise ValueError
    except Exception:
        raise HTTPException(422, "This file is not a readable PDF (damaged or password protected).")
    (config.PDF_DIR / name).write_bytes(data)
    db.execute("INSERT OR REPLACE INTO documents(filename, size, trusted, uploaded_at) VALUES(?,?,?,?)",
               (name, len(data), int(trusted), now()))
    return {"filename": name}


@app.post("/api/knowledge-base/build")
def kb_build(rebuild: bool = False):
    if not db.query("SELECT 1 FROM documents LIMIT 1"):
        raise HTTPException(400, "Upload at least one PDF first.")
    if not rag.start_build(rebuild):
        raise HTTPException(409, "Indexing is already running.")
    return {"started": True}


def doc_path(name: str) -> Path:
    if not db.query("SELECT 1 FROM documents WHERE filename=?", (name,)):
        raise HTTPException(404, "File not found.")
    return config.PDF_DIR / name


@app.get("/api/knowledge-base/files/{name}")
def kb_file(name: str):
    return FileResponse(doc_path(name), media_type="application/pdf", content_disposition_type="inline", filename=name)


@app.delete("/api/knowledge-base/files/{name}")
def kb_delete(name: str):
    path = doc_path(name)
    if rag.job["state"] == "running":
        raise HTTPException(409, "Wait for indexing to finish.")
    rag.collection().delete(where={"filename": name})
    path.unlink(missing_ok=True)
    db.execute("DELETE FROM documents WHERE filename=?", (name,))
    return {"deleted": True}


# ---------- farm profile ----------
class Profile(Strict):
    farmer_name: str = Name
    location: str = Name
    soil_type: str = Field(min_length=1, max_length=60)
    water_availability: str = Field(min_length=1, max_length=60)
    land_area: str = Field(min_length=1, max_length=40)
    preferred_language: Lang = "en"
    current_crop: str = Field("", max_length=60)
    sowing_date: date | None = None


@app.get("/api/farm-profile")
def get_profile():
    rows = db.query("SELECT * FROM profile WHERE id=1")
    return {"profile": rows[0] if rows else None}


@app.post("/api/farm-profile")
def save_profile(p: Profile):
    v = p.model_dump(mode="json")
    cols = list(v)
    db.execute(f"INSERT OR REPLACE INTO profile(id,{','.join(cols)},updated_at) VALUES(1,{','.join('?' * len(cols))},?)",
               (*v.values(), now()))
    return get_profile()


# ---------- schedules ----------
class ScheduleIn(Strict):
    crop: str = Name
    variety: str = Field("", max_length=60)
    sowing_date: date
    land_area: str = Field(min_length=1, max_length=40)
    location: str = Name
    language: Lang = "en"


class StatusIn(BaseModel):
    status: Literal["pending", "in_progress", "completed", "skipped"]


def load_schedules():
    out = db.query("SELECT * FROM schedules ORDER BY id DESC")
    for s in out:
        s["activities"] = db.query("SELECT * FROM activities WHERE schedule_id=? ORDER BY id", (s["id"],))
        for a in s["activities"]:
            a["sources"] = json.loads(a["sources"])
    return out


@app.get("/api/schedule")
def get_schedules():
    return load_schedules()


@app.post("/api/schedule")
def create_schedule(b: ScheduleIn):
    acts = features.schedule(b.crop, b.variety, b.sowing_date, b.land_area, b.location, b.language)
    sid = db.execute("INSERT INTO schedules(crop,variety,sowing_date,land_area,location,created_at) VALUES(?,?,?,?,?,?)",
                     (b.crop, b.variety, b.sowing_date.isoformat(), b.land_area, b.location, now()))
    for a in acts:
        db.execute("INSERT INTO activities(schedule_id,stage,details,start_date,end_date,basis,sources) VALUES(?,?,?,?,?,?,?)",
                   (sid, a["stage"], a["details"], a["start_date"], a["end_date"], a["basis"], json.dumps(a["sources"])))
    return {"id": sid}


@app.patch("/api/schedule/activity/{aid}")
def set_status(aid: int, b: StatusIn):
    if not db.query("SELECT 1 FROM activities WHERE id=?", (aid,)):
        raise HTTPException(404, "Activity not found.")
    db.execute("UPDATE activities SET status=? WHERE id=?", (b.status, aid))
    return {"saved": True}


@app.delete("/api/schedule/{sid}")
def delete_schedule(sid: int):
    db.execute("DELETE FROM schedules WHERE id=?", (sid,))
    return {"deleted": True}


# ---------- comparison, growth, pesticide ----------
class CompareIn(Strict):
    crops: list[str] = Field(min_length=2, max_length=3)
    language: Lang = "en"


@app.post("/api/crop-comparison")
def crop_comparison(b: CompareIn):
    crops = [c.strip() for c in b.crops]
    if any(not 2 <= len(c) <= 60 for c in crops) or len({c.lower() for c in crops}) != len(crops):
        raise HTTPException(422, "Choose two or three different crops.")
    return features.compare(crops, b.language)


class GrowthIn(Strict):
    crop: str = Name
    variety: str = Field("", max_length=60)
    sowing_date: date
    language: Lang = "en"


@app.post("/api/growth-stage")
def growth_stage(b: GrowthIn):
    if b.sowing_date > date.today():
        raise HTTPException(422, "Sowing date cannot be in the future.")
    return features.growth(b.crop, b.variety, b.sowing_date, b.language)


class PesticideIn(Strict):
    crop: str = Name
    pest: str = Name
    product: str = Field(min_length=3, max_length=60)


@app.post("/api/pesticide-check")
def pesticide_check(b: PesticideIn):
    return features.pesticide(b.crop, b.pest, b.product)


# ---------- diary ----------
ActivityType = Literal["Irrigation", "Fertilizer Application", "Pesticide Application", "Crop Observation",
                       "Plant Health", "Other"]


class DiaryIn(Strict):
    entry_date: date
    activity_type: ActivityType
    crop: str = Name
    notes: str = Field(min_length=1, max_length=2000)


@app.get("/api/diary")
def get_diary():
    return db.query("SELECT * FROM diary ORDER BY entry_date DESC, id DESC")


@app.post("/api/diary")
def add_diary(b: DiaryIn):
    i = db.execute("INSERT INTO diary(entry_date,activity_type,crop,notes,created_at) VALUES(?,?,?,?,?)",
                   (b.entry_date.isoformat(), b.activity_type, b.crop, b.notes, now()))
    return {"id": i}


@app.put("/api/diary/{entry_id}")
def edit_diary(entry_id: int, b: DiaryIn):
    if not db.query("SELECT 1 FROM diary WHERE id=?", (entry_id,)):
        raise HTTPException(404, "Entry not found.")
    db.execute("UPDATE diary SET entry_date=?,activity_type=?,crop=?,notes=? WHERE id=?",
               (b.entry_date.isoformat(), b.activity_type, b.crop, b.notes, entry_id))
    return {"id": entry_id}


@app.delete("/api/diary/{entry_id}")
def delete_diary(entry_id: int):
    db.execute("DELETE FROM diary WHERE id=?", (entry_id,))
    return {"deleted": True}


# ---------- plant image ----------
@app.post("/api/plant-image")
def plant_image(image: UploadFile = File(...), question: str = Form("", max_length=1000), language: Lang = Form("en")):
    data = image.file.read(config.MAX_IMAGE_MB * 1024 * 1024 + 1)
    if len(data) > config.MAX_IMAGE_MB * 1024 * 1024:
        raise HTTPException(413, f"Image is larger than {config.MAX_IMAGE_MB} MB.")
    mime = ("image/jpeg" if data[:3] == b"\xff\xd8\xff" else "image/png" if data[:8] == b"\x89PNG\r\n\x1a\n"
            else "image/webp" if data[:4] == b"RIFF" and data[8:12] == b"WEBP" else None)
    if not mime:
        raise HTTPException(422, "Upload a JPG, PNG or WebP photo.")
    return {"analysis": features.plant_image(data, mime, question.strip(), language),
            "disclaimer": "Preliminary visual AI analysis, not a confirmed diagnosis. Verify with an agriculture expert."}


# ---------- built frontend (after `npm run build`) ----------
DIST = config.BASE.parent / "frontend" / "dist"


@app.get("/{path:path}", include_in_schema=False)
def spa(path: str):
    if path.startswith("api/") or not DIST.exists():
        raise HTTPException(404, "Not found")
    target = (DIST / path).resolve()
    return FileResponse(target if target.is_relative_to(DIST.resolve()) and target.is_file() else DIST / "index.html")