import json
from pathlib import Path
from functools import lru_cache
from typing import Optional

_LOCALES_DIR = Path(__file__).parent / "locales"
_SUPPORTED = {"en", "fr", "es", "it", "de", "ru", "ja", "zh"}
_FALLBACK = "en"


@lru_cache(maxsize=16)
def _load(lang: str) -> dict:
    path = _LOCALES_DIR / f"{lang}.json"
    if path.exists():
        return json.loads(path.read_text(encoding="utf-8"))
    return {}


def _get(data: dict, key: str) -> Optional[str]:
    parts = key.split(".")
    node = data
    for p in parts:
        if not isinstance(node, dict):
            return None
        node = node.get(p)
    return node if isinstance(node, str) else None


def t(key: str, lang: str = "en", **kwargs) -> str:
    lang = lang[:2].lower() if lang else "en"
    if lang not in _SUPPORTED:
        lang = _FALLBACK
    value = _get(_load(lang), key) or _get(_load(_FALLBACK), key) or key
    if kwargs:
        try:
            value = value.format(**kwargs)
        except (KeyError, ValueError):
            pass
    return value


def get_lang_from_request(accept_language: Optional[str]) -> str:
    if not accept_language:
        return _FALLBACK
    for part in accept_language.split(","):
        code = part.strip().split(";")[0].strip()[:2].lower()
        if code in _SUPPORTED:
            return code
    return _FALLBACK
