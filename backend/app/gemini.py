"""Small REST client for Gemini. The key stays on the server and is sent as a header."""
import base64
import hashlib
import json
import os
import re
import time

import httpx
from . import config

_http = None
_cache: dict[str, str] = {}
BUSY = (429, 500, 502, 503, 504)


class GeminiError(Exception):
    def __init__(self, message, status=502):
        super().__init__(message)
        self.status = status


def configured() -> bool:
    return bool(config.gemini_key())


def clear_cache():
    _cache.clear()


def _send(model, body):
    global _http
    _http = _http or httpx.Client(timeout=45)  # reusing the connection saves a handshake each time
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent"
    headers = {"x-goog-api-key": config.gemini_key()}
    level = "minimal" if "lite" in model else "low"  # less "thinking" means a faster reply
    fast = {**body, "generationConfig": {**body.get("generationConfig", {}), "thinkingConfig": {"thinkingLevel": level}}}
    r = _http.post(url, json=fast, headers=headers)
    if r.status_code == 400 and "think" in r.text.lower():
        r = _http.post(url, json=body, headers=headers)
    return r


def _post(body):
    """If a model is busy or drops the request, switch to the other one straight away."""
    main = config.gemini_model()
    backup = os.getenv("GEMINI_FALLBACK_MODEL") or (
        "gemini-3.8-flash" if "lite" in main else "gemini-3.5-flash-lite")
    r, problem = None, ""
    for attempt, model in enumerate((main, backup, main)):
        if attempt == 2:
            time.sleep(2)
        started = time.time()
        try:
            r = _send(model, body)
        except httpx.HTTPError as e:
            r, problem = None, type(e).__name__
            print(f"[gemini] {model}: {problem}: {e}")
            continue
        print(f"[gemini] {model}: HTTP {r.status_code} in {time.time() - started:.1f}s")
        if r.status_code == 200 or (model == main and r.status_code not in BUSY):
            return r
    if r is None:
        raise GeminiError(f"Could not reach Gemini ({problem}). Check your internet, VPN or antivirus and try again.")
    return r


def generate(system: str, prompt: str, *, data: bytes | None = None, mime: str | None = None,
             as_json: bool = False) -> str:
    if not configured():
        raise GeminiError("Gemini is not configured. Add GEMINI_API_KEY to backend/.env and restart the server.", 503)
    key = hashlib.sha256(f"{system}\0{prompt}\0{mime}\0{as_json}".encode() + (data or b"")).hexdigest()
    if key in _cache:  # the same question again is answered instantly
        return _cache[key]
    parts = [{"text": prompt}]
    if data is not None:
        parts.insert(0, {"inline_data": {"mime_type": mime, "data": base64.b64encode(data).decode()}})
    body = {"system_instruction": {"parts": [{"text": system}]},
            "contents": [{"role": "user", "parts": parts}]}
    if as_json:
        body["generationConfig"] = {"responseMimeType": "application/json"}
    r = _post(body)
    if r.status_code == 429:
        raise GeminiError("Gemini usage limit reached. Please wait a minute and try again.", 429)
    if r.status_code != 200:
        try:
            detail = r.json()["error"]["message"]
        except Exception:
            detail = f"HTTP {r.status_code}"
        raise GeminiError(f"Gemini request failed: {detail}")
    try:
        out = "".join(p.get("text", "") for p in r.json()["candidates"][0]["content"]["parts"] if not p.get("thought"))
    except (KeyError, IndexError):
        out = ""
    if not out.strip():
        raise GeminiError("Gemini returned no answer for this request. Try rephrasing it.")
    if len(_cache) > 200:
        _cache.clear()
    _cache[key] = out.strip()
    return out.strip()


def parse_json(raw: str, list_key: str | None = None) -> dict:
    """Accepts an object, or the list / one-item list that lighter models sometimes return."""
    value = json.loads(re.sub(r"^```(?:json)?|```$", "", raw.strip()).strip())
    if isinstance(value, list):
        if len(value) == 1 and isinstance(value[0], dict) and (not list_key or list_key in value[0]):
            return value[0]
        if list_key:
            return {list_key: value}
        merged = {}
        for item in value:
            if isinstance(item, dict):
                merged.update(item)
        return merged
    if not isinstance(value, dict):
        raise ValueError("not an object")
    return value


def generate_json(system: str, prompt: str) -> dict:
    key = "stages" if '"stages"' in system + prompt else "activities" if '"activities"' in system + prompt else None
    raw = generate(system, prompt, as_json=True)
    try:
        return parse_json(raw, key)
    except (json.JSONDecodeError, ValueError):
        clear_cache()
        raise GeminiError("Gemini returned an unreadable answer. Please try again.")


def stream(system: str, prompt: str):
    """Yields the answer piece by piece as Gemini writes it."""
    if not configured():
        raise GeminiError("Add GEMINI_API_KEY to backend/.env and restart the server.", 503)
    main = config.gemini_model()
    backup = "gemini-3.8-flash" if "lite" in main else "gemini-3.5-flash-lite"
    for model in (main, backup):
        url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:streamGenerateContent?alt=sse"
        body = {"system_instruction": {"parts": [{"text": system}]},
                "contents": [{"role": "user", "parts": [{"text": prompt}]}],
                "generationConfig": {"thinkingConfig": {"thinkingLevel": "minimal" if "lite" in model else "low"}}}
        sent = False
        try:
            with httpx.stream("POST", url, json=body, headers={"x-goog-api-key": config.gemini_key()}, timeout=httpx.Timeout(15, connect=5)) as r:
                if r.status_code != 200:
                    print(f"[gemini] {model}: HTTP {r.status_code} {r.read()[:200]}")
                    continue
                for line in r.iter_lines():
                    if not line.startswith("data:"):
                        continue
                    for c in json.loads(line[5:]).get("candidates", []):
                        for p in c.get("content", {}).get("parts", []):
                            if p.get("text") and not p.get("thought"):
                                sent = True
                                yield p["text"]
            if sent:
                return
        except httpx.HTTPError as e:
            print(f"[gemini] {model}: {type(e).__name__}")
            if sent:
                raise GeminiError("The connection dropped. Please ask again.")
    raise GeminiError("Gemini is busy or unreachable. Please try again.")