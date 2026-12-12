"""
AI Analyst — analisi di mercato tramite LLM (Bring-Your-Own-Key).

Supporta:
  - Anthropic Claude (provider: 'anthropic')
  - OpenAI GPT       (provider: 'openai')

Il servizio:
  1. Recupera dati di mercato (crypto_discovery + whale_intelligence).
  2. Costruisce un prompt strutturato in lingua con i dati.
  3. Chiama il LLM con la chiave BYOK dell'utente.
  4. Restituisce analisi testuale + lista di segnali estratti.

Non viene presa nessuna decisione di trading: l'output è solo informativo.
"""
from __future__ import annotations

import json
import logging
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import decrypt_secret
from app.models.db import UserLLMKey
from app.services import crypto_discovery, whale_intelligence

logger = logging.getLogger("aurumguard.ai_analyst")

_DEFAULT_ANTHROPIC_MODEL = "claude-sonnet-4-6"
_DEFAULT_OPENAI_MODEL = "gpt-4o-mini"

_SYSTEM_PROMPT = (
    "You are AurumGuard AI, a quantitative crypto market analyst. "
    "Analyze the provided market data and return:\n"
    "1. A concise market analysis (3-5 paragraphs).\n"
    "2. A JSON block at the end with key signals in this exact format:\n"
    "```json\n"
    "[{\"symbol\": \"BTC\", \"action\": \"watch\", \"rationale\": \"...\", \"confidence\": 0.75}]\n"
    "```\n"
    "Actions: watch | buy_candidate | sell_candidate | neutral\n"
    "Confidence: 0.0 – 1.0\n"
    "Always include a disclaimer that this is not financial advice."
)


async def analyze(
    user_id: str,
    db: AsyncSession,
    symbols: Optional[list[str]] = None,
    include_whales: bool = True,
    lang: str = "en",
) -> dict:
    """
    Recupera dati di mercato, chiama il LLM e restituisce l'analisi.
    Lancia ValueError se l'utente non ha una chiave LLM configurata.
    """
    # Carica la chiave LLM dell'utente
    llm_key: Optional[UserLLMKey] = await db.scalar(
        select(UserLLMKey).where(UserLLMKey.user_id == user_id)
    )
    if not llm_key:
        raise ValueError("No LLM key configured. Add your API key in Settings → AI Analysis.")

    api_key = decrypt_secret(llm_key.encrypted_api_key)
    provider = llm_key.provider
    model = llm_key.model_preference or (
        _DEFAULT_ANTHROPIC_MODEL if provider == "anthropic" else _DEFAULT_OPENAI_MODEL
    )

    # Raccolta dati di mercato
    market_data = await _fetch_market_data(symbols, include_whales)

    # Costruisce il prompt con i dati
    user_prompt = _build_prompt(market_data, lang)

    # Chiama il LLM
    raw_response = await _call_llm(provider, model, api_key, user_prompt)

    # Estrae il blocco JSON dei segnali dalla risposta
    signals = _extract_signals(raw_response)

    return {
        "provider": provider,
        "model": model,
        "analysis": raw_response,
        "signals": signals,
        "generated_at": datetime.now(timezone.utc),
    }


async def _fetch_market_data(
    symbols: Optional[list[str]],
    include_whales: bool,
) -> dict:
    """Raccoglie dati discovery e whale per costruire il contesto."""
    try:
        candidates = await crypto_discovery.fetch_candidates(limit=20)
    except Exception as exc:
        logger.warning("crypto_discovery failed: %s", exc)
        candidates = []

    whale_signals = []
    if include_whales:
        try:
            whale_signals = await whale_intelligence.fetch_signals(limit=10)
        except Exception as exc:
            logger.warning("whale_intelligence failed: %s", exc)

    # Filtra per simboli se specificati
    if symbols:
        sym_set = {s.upper() for s in symbols}
        candidates = [c for c in candidates if c.symbol.upper() in sym_set]
        whale_signals = [w for w in whale_signals if w.symbol.upper() in sym_set]

    return {"candidates": candidates, "whale_signals": whale_signals}


def _build_prompt(market_data: dict, lang: str) -> str:
    candidates = market_data["candidates"]
    whale_signals = market_data["whale_signals"]

    lines = []

    if lang == "it":
        lines.append("Analizza i seguenti dati di mercato crypto e fornisci la tua analisi:")
    else:
        lines.append("Analyze the following crypto market data and provide your assessment:")

    lines.append("\n## Top Crypto by Score\n")
    for c in candidates[:10]:
        lines.append(
            f"- {c.symbol} ({c.name}): price=${c.current_price:.4f}, "
            f"24h={c.price_change_pct_24h:+.2f}%, score={c.score:.1f}"
        )

    if whale_signals:
        lines.append("\n## Whale Activity Signals\n")
        for w in whale_signals:
            lines.append(
                f"- {w.symbol}: type={w.signal_type}, anomaly_score={w.anomaly_score:.2f}, "
                f"24h={w.price_change_pct_24h:+.2f}%"
            )

    return "\n".join(lines)


async def _call_llm(provider: str, model: str, api_key: str, prompt: str) -> str:
    """Chiama il provider LLM e restituisce il testo della risposta."""
    if provider == "anthropic":
        return await _call_anthropic(model, api_key, prompt)
    elif provider == "openai":
        return await _call_openai(model, api_key, prompt)
    else:
        raise ValueError(f"Unknown provider: {provider}")


async def _call_anthropic(model: str, api_key: str, prompt: str) -> str:
    try:
        import anthropic  # type: ignore[import]
    except ImportError:
        raise RuntimeError(
            "anthropic package not installed. Run: pip install anthropic"
        )

    client = anthropic.AsyncAnthropic(api_key=api_key)
    message = await client.messages.create(
        model=model,
        max_tokens=2048,
        system=_SYSTEM_PROMPT,
        messages=[{"role": "user", "content": prompt}],
    )
    return message.content[0].text


async def _call_openai(model: str, api_key: str, prompt: str) -> str:
    try:
        from openai import AsyncOpenAI  # type: ignore[import]
    except ImportError:
        raise RuntimeError(
            "openai package not installed. Run: pip install openai"
        )

    client = AsyncOpenAI(api_key=api_key)
    response = await client.chat.completions.create(
        model=model,
        messages=[
            {"role": "system", "content": _SYSTEM_PROMPT},
            {"role": "user", "content": prompt},
        ],
        max_tokens=2048,
    )
    return response.choices[0].message.content or ""


def _extract_signals(text: str) -> list[dict]:
    """Estrae il blocco JSON ```json ... ``` dalla risposta del LLM."""
    import re
    pattern = r"```json\s*(\[.*?\])\s*```"
    match = re.search(pattern, text, re.DOTALL)
    if not match:
        return []
    try:
        return json.loads(match.group(1))
    except json.JSONDecodeError:
        return []
