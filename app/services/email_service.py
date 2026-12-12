"""
Servizio email via SMTP.
Se SMTP_HOST non è configurato, le email vengono solo loggiate (mock).
Configura SMTP_HOST, SMTP_PORT, SMTP_USER, SMTP_PASS, SMTP_FROM in .env.
"""
from __future__ import annotations

import logging
import smtplib
from email.mime.multipart import MIMEMultipart
from email.mime.text import MIMEText

from app.core.config import settings

logger = logging.getLogger("aurumguard.email")

_APP_URL = settings.CORS_ORIGINS[0] if settings.CORS_ORIGINS else "http://localhost:5173"


def _send(to: str, subject: str, html: str) -> None:
    if not settings.SMTP_HOST:
        logger.info("📧 [MOCK] Email → %s | %s", to, subject)
        return

    msg = MIMEMultipart("alternative")
    msg["Subject"] = subject
    msg["From"] = settings.SMTP_FROM
    msg["To"] = to
    msg.attach(MIMEText(html, "html", "utf-8"))

    try:
        with smtplib.SMTP(settings.SMTP_HOST, settings.SMTP_PORT) as srv:
            if settings.SMTP_TLS:
                srv.starttls()
            if settings.SMTP_USER:
                srv.login(settings.SMTP_USER, settings.SMTP_PASS)
            srv.sendmail(settings.SMTP_FROM, to, msg.as_string())
        logger.info("🟢 Email inviata → %s | %s", to, subject)
    except Exception as exc:
        logger.error("🔴 Invio email fallito → %s | %s", to, exc)


def send_welcome(email: str) -> None:
    _send(
        email,
        "Benvenuto in AurumGuard 🏆",
        f"""
        <h2>Benvenuto in AurumGuard!</h2>
        <p>Il tuo account è stato creato con successo.</p>
        <p>Inizia subito ad esplorare segnali di mercato e opportunità.</p>
        <p><a href="{_APP_URL}/dashboard">Vai alla Dashboard →</a></p>
        """,
    )


def send_subscription_activated(email: str, tier: str, amount_usd: float, provider: str = "stripe") -> None:
    _send(
        email,
        f"Piano {tier.upper()} attivato — AurumGuard",
        f"""
        <h2>Abbonamento attivato!</h2>
        <p>Il tuo piano <strong>{tier.upper()}</strong> è ora attivo.</p>
        <p>Importo: <strong>${amount_usd:.2f} USD</strong> via {provider.capitalize()}</p>
        <p>Tutte le funzionalità del piano sono ora disponibili.</p>
        <p><a href="{_APP_URL}/dashboard">Vai alla Dashboard →</a></p>
        """,
    )


def send_payment_failed(email: str, tier: str) -> None:
    _send(
        email,
        "Pagamento non riuscito — AurumGuard",
        f"""
        <h2>Pagamento non riuscito</h2>
        <p>Non è stato possibile elaborare il pagamento per il piano <strong>{tier.upper()}</strong>.</p>
        <p>Il tuo abbonamento potrebbe essere sospeso a breve.</p>
        <p><a href="{_APP_URL}/settings">Aggiorna metodo di pagamento →</a></p>
        """,
    )


def send_renewal_reminder(email: str, tier: str, days: int) -> None:
    _send(
        email,
        f"Rinnovo abbonamento tra {days} giorni — AurumGuard",
        f"""
        <h2>Promemoria rinnovo</h2>
        <p>Il tuo piano <strong>{tier.upper()}</strong> si rinnoverà tra <strong>{days} giorni</strong>.</p>
        <p><a href="{_APP_URL}/settings">Gestisci abbonamento →</a></p>
        """,
    )


def send_btc_invoice(
    email: str,
    tier: str,
    amount_usd: float,
    btc_amount: float,
    wallet_address: str,
    payment_id: str,
) -> None:
    _send(
        email,
        f"Istruzioni pagamento Bitcoin — Piano {tier.upper()} — AurumGuard",
        f"""
        <h2>Pagamento Bitcoin</h2>
        <table style="border-collapse:collapse;width:100%">
          <tr><td><strong>Piano</strong></td><td>{tier.upper()}</td></tr>
          <tr><td><strong>Importo USD</strong></td><td>${amount_usd:.2f}</td></tr>
          <tr><td><strong>Importo BTC</strong></td><td>{btc_amount:.8f} BTC</td></tr>
          <tr><td><strong>Indirizzo wallet</strong></td><td><code>{wallet_address}</code></td></tr>
          <tr><td><strong>Payment ID</strong></td><td><code>{payment_id}</code></td></tr>
        </table>
        <p style="color:orange"><strong>Importante:</strong> includi il Payment ID nel campo memo/nota della transazione.</p>
        <p>L'abbonamento verrà attivato entro 30 minuti dalla conferma della transazione.</p>
        <p>Tasso di cambio valido per 24 ore dalla ricezione di questa email.</p>
        """,
    )


def send_cancellation(email: str, tier: str) -> None:
    _send(
        email,
        "Abbonamento annullato — AurumGuard",
        f"""
        <h2>Abbonamento annullato</h2>
        <p>Il tuo piano <strong>{tier.upper()}</strong> è stato annullato.</p>
        <p>Puoi riattivarla in qualsiasi momento.</p>
        <p><a href="{_APP_URL}/settings">Riattiva abbonamento →</a></p>
        """,
    )
