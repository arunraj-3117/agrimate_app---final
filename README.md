# AgriMate AI – Smart Agriculture Assistant

React + TypeScript + Tailwind front end, FastAPI back end, ChromaDB + Sentence Transformers RAG, SQLite, Gemini.

## Run it
Needs Python 3.10+ and Node 20.19+ (or 22.12+).

```bash
# 1. back end
cd backend
python -m venv .venv
source .venv/bin/activate          # Windows: .venv\Scripts\activate
pip install -r requirements.txt    # large download (includes PyTorch)
uvicorn app.main:app --port 8000

# 2. front end (second terminal)
cd frontend
npm install
npm run dev                        # open http://localhost:5173
```

For a demo on one port: `npm run build`, start only the back end, open http://localhost:8000.

## First use
1. **PDF Knowledge Base** → upload your two PDFs → **Build Knowledge Base**. The first build downloads the embedding model, so it needs internet.
2. **Personal Farm Memory** → save the farm profile.
3. Tick "official source" only for real pesticide labels or government documents.

## API
| Endpoint | Purpose |
|---|---|
| GET /api/health | server and Gemini status |
| POST /api/chat, GET/DELETE /api/chat/{id} | RAG chat and history |
| POST /api/voice | transcription fallback for browsers without speech recognition |
| POST /api/knowledge-base/upload, /build?rebuild= ; GET /status ; GET/DELETE /files/{name} | PDFs and indexing |
| GET, POST /api/farm-profile | profile |
| GET, POST /api/schedule ; PATCH /api/schedule/activity/{id} ; DELETE /api/schedule/{id} | schedules |
| POST /api/crop-comparison, /api/growth-stage, /api/pesticide-check, /api/plant-image | tools |
| GET, POST, PUT, DELETE /api/diary | diary |

## How answers stay honest (useful for your viva)
- A PDF-sourced date or value is shown only if the sentence Gemini quotes really exists in a PDF (`guard.quote_supported`).
- The pesticide checker uses no AI. It shows exact text, and only from files marked as official.
- Anything not from the PDFs is labelled "External AI-assisted answer".
- These checks reduce mistakes but cannot guarantee correctness. Chat wording is still written by Gemini, so check important advice against the cited page.

## Limits
- One farmer, no login. Run it locally; do not put it on the public internet as it is.
- Scanned PDFs need OCR first.
- Crop names are detected from page headings against a list in `rag.py`; add your crops there if any are missed.
- Tamil covers the menu, headings and AI answers. Form labels are in English.
- Voice input and read-aloud depend on the browser; Tamil read-aloud needs a Tamil voice on the device.

## Pictures
The backgrounds are original illustrations (`scripts/make_art.py`), not photographs. To use photos, add them to
`frontend/public/backgrounds/` and change the `bg` names in `frontend/src/App.tsx`.

## Tests
`cd backend && pip install pytest && python -m pytest`. They use stand-ins for the embedding model and Gemini.
