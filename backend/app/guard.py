"""Rules that must hold even if the AI model ignores its instructions."""
import re

PESTICIDE_WARNING = ("Verified pesticide label information is not available in the current knowledge base. "
                     "Please check the official product label or consult an agricultural expert.")

PESTICIDE_WORDS = re.compile(
    r"pesticide|insecticide|fungicide|herbicide|weedicide|\bspray|பூச்சிக்கொல்லி|பூச்சி ?மருந்து|களைக்கொல்லி|தெளிக்க", re.I)
DOSE = re.compile(
    r"\d+(?:\.\d+)?\s*(?:ml|millilit\w*|l|lit\w*|g|gm|grams?|kg|cc|ppm|%|மி\.?லி|கிராம்)\b"
    r"(?:\s*(?:a\.?i\.?)?\s*(?:/|per)\s*[\w.]+)?", re.I)


def is_pesticide_question(text: str) -> bool:
    return bool(PESTICIDE_WORDS.search(text))


def remove_pesticide_doses(text: str) -> str:
    """Drop lines that pair a chemical-control word with a quantity."""
    kept, removed = [], False
    for line in text.splitlines():
        if PESTICIDE_WORDS.search(line) and DOSE.search(line):
            removed = True
        else:
            kept.append(line)
    if removed:
        kept.append(f"\n⚠️ {PESTICIDE_WARNING}")
    return "\n".join(kept)


def _norm(s: str) -> str:
    return re.sub(r"\W+", " ", s or "").lower().strip()


def quote_supported(quote: str, hits: list[dict]) -> dict | None:
    """The chunk that really contains the quoted evidence, or None."""
    q = _norm(quote)
    if len(q) < 8:
        return None
    return next((h for h in hits if q in _norm(h["text"])), None)


def numbers(s: str) -> set[str]:
    return set(re.findall(r"\d+(?:\.\d+)?", s or ""))


def refs(hits: list[dict]) -> list[dict]:
    seen, out = set(), []
    for h in hits:
        key = (h["filename"], h["page"])
        if key not in seen:
            seen.add(key)
            out.append({"filename": h["filename"], "page": h["page"]})
    return out
