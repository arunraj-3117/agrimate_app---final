"""Runs without internet: the embedder and Gemini are replaced by stand-ins, everything else is real."""
import os, tempfile, time, io, re, hashlib
os.environ["DATA_DIR"] = tempfile.mkdtemp()
os.environ["MIN_SIMILARITY"] = "0.05"
os.environ["GEMINI_API_KEY"] = ""
import pymupdf as fitz
from datetime import date, timedelta
from fastapi.testclient import TestClient
from app import rag, gemini, guard
from app.main import app


def fake_embed(texts):
    out = []
    for t in texts:
        v = [0.0] * 256
        for w in re.findall(r"\w+", t.lower()):
            v[int(hashlib.md5(w.encode()).hexdigest(), 16) % 256] += 1
        n = sum(x * x for x in v) ** .5 or 1
        out.append([x / n for x in v])
    return out


rag.embed = fake_embed
client = TestClient(app)


def pdf(*pages):
    d = fitz.open()
    for text in pages:
        p = d.new_page()
        if text:
            p.insert_textbox(fitz.Rect(40, 40, 550, 800), text)
    return d.tobytes()


# invented test text, never shipped as data
GUIDE = pdf("Tomato\nTomato nursery sowing. Harvest tomato 70 days after sowing. TestChem spray for aphids on tomato 9 ml per litre.",
            "Rice\nRice needs standing water. Rice duration is 120 days.", "")


def upload(name, data, trusted=False):
    return client.post("/api/knowledge-base/upload", files={"file": (name, data, "application/pdf")}, data={"trusted": str(trusted)})


def build(rebuild=False):
    assert client.post(f"/api/knowledge-base/build?rebuild={str(rebuild).lower()}").status_code == 200
    for _ in range(100):
        s = client.get("/api/knowledge-base/status").json()
        if s["job"]["state"] != "running":
            return s
        time.sleep(.1)
    raise AssertionError("indexing did not finish")


def test_flow():
    assert client.post("/api/knowledge-base/build").status_code == 400
    assert upload("x.txt", b"hi").status_code == 422
    assert upload("bad.pdf", b"not a pdf").status_code == 422
    assert upload("file_one.pdf", GUIDE).status_code == 200
    s = build()
    assert s["status"] == "Ready" and s["total_pages"] == 3 and s["total_chunks"] == 2
    assert s["documents"][0]["crops"] == ["Tomato", "Rice"] and s["documents"][0]["empty_pages"] == 1
    assert build(True)["total_chunks"] == 2

    # no key: clear error or labelled excerpts, never a made-up answer
    r = client.post("/api/chat", json={"message": "tomato harvest days"}).json()
    assert r["mode"] == "excerpts" and r["sources"][0] == {"filename": "file_one.pdf", "page": 1}
    cid = r["conversation_id"]
    client.post("/api/chat", json={"message": "tomato harvest days", "conversation_id": cid, "regenerate": True})
    assert len(client.get(f"/api/chat/{cid}").json()) == 2
    client.delete(f"/api/chat/{cid}")
    assert client.get(f"/api/chat/{cid}").json() == []
    body = {"crop": "Tomato", "sowing_date": "2026-01-01", "land_area": "1 acre", "location": "Salem"}
    assert client.post("/api/schedule", json=body).status_code == 503
    assert client.get("/api/schedule").json() == []

    # pesticide: untrusted source is never shown as verified
    q = {"crop": "Tomato", "pest": "aphids", "product": "TestChem"}
    r = client.post("/api/pesticide-check", json=q).json()
    assert r["verified"] is False and r["warning"] == guard.PESTICIDE_WARNING and r["passages"] == []
    assert r["mentioned_on"]
    assert client.post("/api/chat", json={"message": "tomato pesticide spray dose"}).json()["mode"] == "safety"
    upload("file_one.pdf", GUIDE, trusted=True); build()
    assert client.post("/api/pesticide-check", json=q).json()["verified"] is True
    assert client.post("/api/pesticide-check", json={**q, "crop": "Rice"}).json()["verified"] is False
    upload("file_one.pdf", GUIDE); build()

    p = {"farmer_name": "Test Farmer", "location": "Salem", "soil_type": "Red soil", "water_availability": "Borewell",
         "land_area": "2 acres", "current_crop": "Tomato"}
    assert client.get("/api/farm-profile").json()["profile"] is None
    assert client.post("/api/farm-profile", json={**p, "farmer_name": " "}).status_code == 422
    assert client.post("/api/farm-profile", json=p).json()["profile"]["location"] == "Salem"

    d = {"entry_date": "2026-12-01", "activity_type": "Irrigation", "crop": "Tomato", "notes": "Watered"}
    i = client.post("/api/diary", json=d).json()["id"]
    assert client.put(f"/api/diary/{i}", json={**d, "notes": "Edited"}).status_code == 200
    assert client.get("/api/diary").json()[0]["notes"] == "Edited"
    client.delete(f"/api/diary/{i}")
    assert client.get("/api/diary").json() == []
    assert client.post("/api/plant-image", files={"image": ("a.png", b"nope", "image/png")}).status_code == 422
    assert client.get("/api/knowledge-base/files/..%2F..%2Fagrimate.db").status_code == 404


def test_ai_answers_are_checked_against_the_pdf(monkeypatch):
    monkeypatch.setattr(gemini, "configured", lambda: True)
    good = "Harvest tomato 70 days after sowing."
    monkeypatch.setattr(gemini, "generate_json", lambda s, p: {"activities": [
        {"stage": "Harvesting", "details": "Pick fruits", "start_day": 70, "quote": good},
        {"stage": "Irrigation", "details": "Water daily", "start_day": 5, "quote": "Invented sentence about water."},
        {"stage": "Pest Monitoring", "details": "Watch for aphids\nSpray TestChem 9 ml per litre", "start_day": 33, "quote": good}]})
    assert client.post("/api/schedule", json={"crop": "Tomato", "sowing_date": "2026-01-01", "land_area": "1 acre",
                                             "location": "Salem"}).status_code == 200
    a = {x["stage"]: x for x in client.get("/api/schedule").json()[0]["activities"]}
    assert a["Harvesting"]["start_date"] == "2026-03-12" and a["Harvesting"]["basis"] == "source"
    assert a["Irrigation"]["basis"] == "unsupported" and a["Irrigation"]["start_date"] is None
    assert a["Pest Monitoring"]["start_date"] is None and "9 ml" not in a["Pest Monitoring"]["details"]
    assert client.patch(f"/api/schedule/activity/{a['Sowing']['id']}", json={"status": "completed"}).status_code == 200

    monkeypatch.setattr(gemini, "generate_json", lambda s, p: {"stages": [
        {"name": "Fruiting", "care": "Support plants", "start_day": 0, "end_day": 70, "quote": good}]})
    g = client.post("/api/growth-stage", json={"crop": "Tomato", "sowing_date": str(date.today() - timedelta(10))}).json()
    assert g["current_index"] == 0 and g["days_since_sowing"] == 10

    monkeypatch.setattr(gemini, "generate", lambda *a, **k: "Tomato fits.")
    monkeypatch.setattr(gemini, "generate_json", lambda s, p: {
        "duration": {"value": "70 days", "quote": good, "days": [70, 70]},
        "soil": {"value": "Loam", "quote": "Nothing like this is in the file"}})
    c = client.post("/api/crop-comparison", json={"crops": ["Tomato", "Rice"]}).json()
    assert c["crops"][0]["values"]["duration"]["page"] == 1 and c["crops"][0]["values"]["soil"] is None
    assert c["crops"][1]["values"]["duration"] is None

    # an answer that cites nothing is labelled external
    monkeypatch.setattr(gemini, "generate_json", lambda s, p: {"answer": "General advice", "used": [], "external": ""})
    r = client.post("/api/chat", json={"message": "tomato harvest days"}).json()
    assert r["mode"] == "external" and r["external"] == "General advice" and r["sources"] == []
