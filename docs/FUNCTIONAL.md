# Analisi Funzionale — AurumGuard AI Trading Platform

**Versione:** 1.0  
**Data:** 2026-06-10  
**Destinatari:** Stakeholder tecnici e di prodotto  
**Lingua:** Italiano (termini tecnici in inglese dove standard)

---

## 1. Introduzione e Scopo del Prodotto

AurumGuard e una piattaforma SaaS di analisi AI per il trading di criptovalute. Il prodotto fornisce strumenti di analisi di mercato, segnali, backtest e supporto decisionale. **Non e un bot di trading automatico**: ogni ordine verso un exchange richiede la conferma esplicita dell'utente, in conformita con le normative EU MiCA (Markets in Crypto-Assets) e le regole MiFID sui servizi di investimento.

Il modello commerciale e a tre tier (Free / Pro / Premium) con architettura Bring-Your-Own-Keys (BYOK): l'utente configura le proprie API key verso gli exchange e, per l'analisi AI, le proprie chiavi verso provider LLM (Anthropic Claude o OpenAI).

---

## 2. Attori del Sistema

| Attore | Descrizione |
|--------|-------------|
| **Utente Free** | Accesso gratuito con funzionalita base: CryptoDiscovery e GoalPlanner. Limite di 1 exchange key e watchlist di 5 asset. |
| **Utente Pro** | Piano a $29/mese. Accesso a WhaleIntelligence, backtest (20/giorno), ordini in dry-run, suggerimenti AI, agent simulato e analisi LLM BYOK. Fino a 3 exchange key e watchlist di 50 asset. |
| **Utente Premium** | Piano a $99/mese. Tutte le funzionalita Pro piu LiveOrderPrep (ordini reali con conferma), segnali prioritari, agent live (BYOK), exchange key e watchlist illimitati, backtest illimitato. |
| **Amministratore** | Gestione utenti, configurazione prezzi piani, wallet provider di pagamento, conferma manuale di pagamenti crypto e supervisione del libro mastro. |
| **Sistema** | Background job che scade ogni 60 secondi gli ordini in stato `pending_confirmation` con TTL superato. |

---

## 3. Matrice delle Feature per Tier

| Feature | Free | Pro | Premium |
|---------|------|-----|---------|
| CryptoDiscovery | Si | Si | Si |
| GoalPlanner | Si | Si | Si |
| MarketIntelligence (News) | 10/fetch | 50/fetch | Illimitato |
| TaxReport (FIFO) | No | Si | Si |
| WhaleIntelligence | No | Si | Si |
| Backtest | No | 20/giorno | Illimitato |
| DryRun Orders | No | Si | Si |
| TradeSuggestions | No | Si | Si |
| AgenticDryRun | No | Si | Si |
| AIAnalysis (LLM BYOK) | No | Si | Si |
| LiveOrderPrep | No | No | Si |
| PrioritySignals | No | No | Si |
| AgenticLive | No | No | Si |
| Exchange keys | Max 1 | Max 3 | Illimitate |
| Watchlist | 5 asset | 50 asset | Illimitata |
| Prezzo mensile | $0 | $29 | $99 |

La single source of truth per la feature matrix e `app/core/tiers.py` (`TIER_FEATURES`, `TIER_LIMITS`, `TIER_PRICES`). Il middleware di autorizzazione (`require_feature` in `app/api/deps.py`) legge da questa struttura e restituisce HTTP 403 con messaggio di upgrade se il tier dell'utente non ha la feature richiesta.

---

## 4. Architettura Tecnica di Riferimento

- **Backend:** Python 3.9+, FastAPI, SQLAlchemy 2.0 async, aiosqlite (SQLite in sviluppo / PostgreSQL in produzione via asyncpg)
- **Auth:** JWT (pyjwt), token con scadenza 24 ore, hashing password bcrypt
- **Cifratura:** Fernet (chiave `KEY_ENCRYPTION_SECRET`) per API key exchange e LLM a riposo
- **Rate limiting:** slowapi su tutti gli endpoint pubblici
- **Internazionalizzazione:** 8 lingue (EN, IT, DE, FR, ES, RU, JA, ZH) via header `Accept-Language` nel backend; i18next nel frontend
- **Logging:** Rotazione giornaliera su `logs/Output_YYYYMMDD_HHmmss.log` + console con indicatori 🟢/🔴

---

## 5. Use Cases

### UC-01: Registrazione Utente

**Attori:** Utente non registrato  
**Precondizioni:** L'indirizzo email non e gia registrato nel sistema.

**Flusso principale:**
1. L'utente compila il form con email, password, `risk_profile` (conservative / moderate / aggressive) e opzionalmente un `referral_code`.
2. Il frontend invia `POST /api/auth/register`.
3. Il sistema verifica l'unicita dell'email (HTTP 409 se duplicata).
4. Se presente, il `referral_code` viene validato: viene creato un record `Referral` di livello 1 verso il referente diretto e, se il referente era a sua volta stato invitato, un record di livello 2.
5. Viene creato il record `User` con un `referral_code` univoco generato automaticamente (8 caratteri alfanumerici).
6. Viene creata una `Subscription` con tier `FREE` e status `active`.
7. Il sistema emette un token JWT e ritorna `UserOut`.

**Postcondizioni:** Utente autenticato con piano FREE attivo.

---

### UC-02: Upgrade Abbonamento via Stripe

**Attori:** Utente loggato  
**Precondizioni:** Utente autenticato, Stripe abilitato nella configurazione wallet.

**Flusso principale:**
1. L'utente seleziona il piano desiderato (Pro o Premium) nel frontend.
2. Il frontend invia `POST /api/billing/checkout` con `{ "tier": "pro" }`.
3. Il backend verifica che Stripe sia abilitato (`WalletConfig.is_enabled == true`).
4. Viene creato o recuperato il `stripe_customer_id` per l'utente.
5. Il backend crea una Stripe Checkout Session e ritorna `{ "checkout_url": "..." }`.
6. L'utente viene reindirizzato a Stripe per inserire i dati di pagamento.
7. Dopo il pagamento, Stripe invia un webhook a `POST /api/billing/webhook`.
8. L'evento `customer.subscription.created` (o `updated`) aggiorna la `Subscription` con il nuovo tier e il `current_period_end`.
9. Viene creato un `SubscriptionEvent` (tipo: `new_subscription` / `upgrade` / `downgrade`).
10. L'evento `invoice.payment_succeeded` registra il pagamento nel libro mastro tramite `ledger_service.add_entry` (account_type: `revenue`).
11. Viene inviata email di conferma e creata una notifica in-app `subscription_activated`.

**Postcondizioni:** Utente con tier aggiornato e sottoscrizione attiva.

---

### UC-03: Pagamento con Criptovaluta (BTC / ETH / USDT)

**Attori:** Utente loggato, Amministratore  
**Precondizioni:** L'admin ha configurato il wallet crypto e abilitato il provider corrispondente in `WalletConfig`.

**Flusso principale:**
1. Il frontend chiama `GET /api/billing/providers` per mostrare solo i provider abilitati.
2. L'utente seleziona BTC (o ETH / USDT) e il piano desiderato.
3. Il frontend invia `POST /api/billing/checkout/crypto` con `{ "provider": "btc", "tier": "pro" }`.
4. Il backend verifica che il provider sia abilitato e che l'indirizzo wallet sia configurato.
5. Viene recuperato il tasso di cambio corrente da CoinGecko (`crypto_rate_service.get_rate_usd`).
6. Viene calcolato l'importo in crypto: `amount_native = price_usd / exchange_rate`.
7. Viene creato un record `Payment` con stato `pending`.
8. Viene inviata email all'utente con: importo BTC, indirizzo wallet, `payment_id` da includere nel memo della transazione.
9. Viene creata una notifica in-app `btc_pending`.
10. Il sistema ritorna `CryptoCheckoutResponse` con tutti i dettagli del pagamento.
11. L'utente effettua il bonifico crypto autonomamente.
12. L'admin verifica la ricezione sul wallet e chiama `PATCH /api/admin/billing/payments/{id}/confirm`.
13. Il backend aggiorna il `Payment` a `completed`, attiva/aggiorna la `Subscription`, inserisce una voce nel libro mastro e invia notifica in-app `subscription_activated` all'utente.

**Postcondizioni:** Utente con tier aggiornato; voce contabile nel libro mastro.

```mermaid
flowchart TD
    A([Utente seleziona BTC]) --> B[POST /api/billing/checkout/crypto]
    B --> C{Provider abilitato\ne wallet configurato?}
    C -- No --> D[HTTP 400 / 503]
    C -- Si --> E[Recupera tasso CoinGecko]
    E --> F[Calcola amount_native]
    F --> G[Crea Payment - pending]
    G --> H[Invia email con istruzioni BTC]
    H --> I[Notifica in-app btc_pending]
    I --> J([Utente invia BTC])
    J --> K([Admin verifica ricezione])
    K --> L[PATCH /api/admin/billing/payments/id/confirm]
    L --> M[Payment - completed]
    M --> N[Subscription aggiornata]
    N --> O[Voce ledger - revenue]
    O --> P[Notifica subscription_activated]
    P --> Q([Abbonamento attivo])
```

---

### UC-04: Preparazione e Conferma Ordine (Two-Phase Order Flow)

**Attori:** Utente Premium  
**Precondizioni:** Utente autenticato con tier Premium, almeno una exchange key configurata.

**Flusso principale:**
1. L'utente inserisce i parametri: simbolo (es. `BTC`), quantita, lato (`buy` / `sell`), tipo ordine, `exchange_key_id`.
2. Il frontend invia `POST /api/orders/prepare`.
3. Il backend verifica il possesso della exchange key e la decifra con Fernet.
4. Viene chiamato l'adapter dell'exchange per ottenere una quotazione (`get_quote`): prezzo mid e spread percentuale.
5. Il Risk Engine (`risk_engine.evaluate`) valuta il candidato:
   - Quantita > 0
   - Lato valido (`buy` o `sell`)
   - Dati freschi (`data_is_fresh == true`)
   - Spread <= 1% (`MAX_SPREAD_PCT`)
   - Edge atteso > fee + slippage (se fornito)
6. Viene creato un record `Order` in DB con stato `pending_confirmation` e TTL di 5 minuti (`expires_at`).
7. Il backend ritorna `OrderPreview` con `risk_status` (`approved` / `rejected`) e `risk_reason`.
8. **Solo se `risk_status == "approved"`**: l'utente visualizza il preview e decide se confermare.
9. L'utente invia `POST /api/orders/confirm` con `{ "order_id": "...", "confirmed": true }`.
10. Il backend verifica: stato `pending_confirmation`, TTL non scaduto, `risk_status == "approved"`, `confirmed == true`.
11. L'adapter dell'exchange viene chiamato per inviare l'ordine (`place_order`).
12. Il record `Order` viene aggiornato a stato `submitted` con `exchange_order_id` e `executed_qty`.

**Flussi alternativi:**
- Se l'utente invia `confirmed: false`, l'ordine viene marcato `canceled`.
- Se il TTL e scaduto al momento della conferma, l'ordine viene marcato `expired` (HTTP 410).
- Il background job marca automaticamente gli ordini scaduti ogni 60 secondi.

**Postcondizioni:** Ordine registrato con stato `submitted` e riferimento all'exchange.

```mermaid
flowchart TD
    A([Utente inserisce parametri ordine]) --> B[POST /api/orders/prepare]
    B --> C[Verifica exchange key]
    C --> D[Adapter: get_quote]
    D --> E[Risk Engine: evaluate]
    E --> F{risk_status?}
    F -- rejected --> G[OrderPreview - rejected\nNessun invio possibile]
    F -- approved --> H[Order saved - pending_confirmation\nTTL 5 minuti]
    H --> I([Utente visualizza preview])
    I --> J{Utente decide}
    J -- confirmed: false --> K[Order - canceled]
    J -- confirmed: true --> L[POST /api/orders/confirm]
    L --> M{TTL valido?}
    M -- No --> N[Order - expired\nHTTP 410]
    M -- Si --> O[Adapter: place_order]
    O --> P[Order - submitted\nexchange_order_id salvato]
    P --> Q([Ordine inviato all'exchange])

    style G fill:#f66,color:#fff
    style K fill:#f99
    style N fill:#f99
    style P fill:#6a6,color:#fff
```

---

### UC-05: Creazione ed Esecuzione di una Policy Agente

**Attori:** Utente Pro (dry_run) o Premium (live)  
**Precondizioni:** Utente autenticato con tier adeguato; in modalita live, exchange key configurata nella policy.

**Flusso principale:**
1. L'utente definisce una `AgentPolicy`: nome, lista simboli, lato (`buy` / `sell` / `both`), budget massimo per trade (USD), numero massimo di trade giornalieri, perdita massima giornaliera percentuale, modalita (`dry_run` / `live`), trigger (`manual` / `hourly` / `daily`).
2. Il frontend invia `POST /api/agent/policies`. Il backend verifica il tier e il limite massimo di 10 policy per utente.
3. Per eseguire manualmente: `POST /api/agent/policies/{id}/run`.
4. L'`agent_executor` crea un record `AgentRun` con stato `running`.
5. Vengono recuperati i prezzi correnti da CoinGecko per tutti i simboli della policy.
6. Per ogni simbolo e lato configurati:
   a. Viene calcolata la quantita: `budget_usd / price` (arrotondato a 6 decimali).
   b. Il Risk Engine valuta il candidato.
   c. Se approvato e `mode == dry_run`: l'operazione viene simulata e registrata nel log.
   d. Se approvato e `mode == live`: l'adapter dell'exchange esegue l'ordine (`place_market_order`).
7. Il record `AgentRun` viene aggiornato con `trades_attempted`, `trades_executed`, `status` (`completed` / `failed`) e il log completo in JSON.

**Postcondizioni:** `AgentRun` persistito con log strutturato e statistiche dell'esecuzione.

---

### UC-06: Analisi AI di Mercato (LLM BYOK)

**Attori:** Utente Pro o Premium  
**Precondizioni:** Utente autenticato con tier PRO+, chiave LLM configurata (Anthropic o OpenAI).

**Flusso principale:**
1. L'utente seleziona i simboli da analizzare e se includere i dati whale.
2. Il frontend invia `POST /api/ai-analysis/analyze` con `{ "symbols": ["BTC", "ETH"], "include_whales": true }`.
3. Il backend verifica la feature `AI_ANALYSIS` per il tier corrente.
4. Il servizio `ai_analyst` recupera la chiave LLM dell'utente dal DB e la decifra.
5. Vengono raccolti i dati di mercato:
   - `crypto_discovery.fetch_candidates`: top coin per score (da CoinGecko).
   - `whale_intelligence.fetch_signals`: segnali di movimenti whale (se richiesti).
6. Viene costruito un prompt strutturato con i dati raccolti, rispettando la lingua dell'utente.
7. Il LLM viene chiamato con la chiave BYOK dell'utente:
   - Anthropic: `claude-sonnet-4-6` (default) via `anthropic.AsyncAnthropic`
   - OpenAI: `gpt-4o-mini` (default) via `openai.AsyncOpenAI`
8. Dalla risposta testuale del LLM viene estratto il blocco JSON dei segnali (pattern `\`\`\`json ... \`\`\``).
9. Il backend ritorna `AIAnalysisOut` con: provider, model, testo di analisi, lista segnali con `action` (`watch` / `buy_candidate` / `sell_candidate` / `neutral`) e `confidence` (0.0 - 1.0).

**Postcondizioni:** Analisi visualizzata nel frontend con action tag per ogni simbolo.

---

### UC-07c: Watchlist e Price Alerts

**Attori:** Utente autenticato (tutti i tier, con limite quantitativo)  
**Limiti per tier:** Free 5 coin, Pro 50, Premium illimitato

**Flusso principale:**
1. L'utente naviga su `/watchlist` e vede le coin monitorate con prezzi live (CoinGecko).
2. Aggiunge una coin (`POST /api/watchlist`) specificando simbolo e nickname opzionale.
3. Espande la card e aggiunge un alert (`POST /api/watchlist/{id}/alerts`): sceglie condizione (`above`/`below`) e prezzo target.
4. Il background job `run_alert_checker` gira ogni 60 secondi, fetcha i prezzi CoinGecko e verifica ogni `PriceAlert` attivo e non ancora scattato.
5. Al trigger: `is_triggered=True`, `triggered_at=now`, crea `Notification` in-app con `action_url="/watchlist"`.
6. L'utente riceve il badge rosso sulla notifica bell e può rileggere l'alert nella card (badge verde "Scattato").
7. L'utente può riabilitare un alert (reset `is_triggered`) o eliminarlo.

**Postcondizioni:** L'utente è notificato in tempo reale (entro 60s) quando un prezzo supera il suo target.

---

### UC-07b: Visualizzazione Portfolio (Portfolio Tracker)

**Attori:** Utente autenticato (tutti i tier)  
**Precondizioni:** Almeno una chiave exchange configurata (o account demo).

**Flusso principale:**
1. L'utente naviga su `/portfolio`.
2. Il frontend chiama `GET /api/portfolio/summary`.
3. Il backend decripta tutte le chiavi exchange dell'utente, chiama `get_balances()` in parallelo su ogni adapter.
4. I saldi vengono arricchiti con i prezzi USD correnti tramite CoinGecko (batch call unica).
5. Il backend restituisce: `total_usd`, lista asset ordinata per valore, breakdown per exchange, snapshot prezzi.
6. Il frontend visualizza: 4 stat card (valore totale, n. asset, asset principale, exchange), donut chart allocazione, tabella asset con barra % e badge exchange, cards per exchange con status online/errore.

**Flusso alternativo — account demo:**
- Il backend riconosce `demo@aurumguard.com` e restituisce `DEMO_PORTFOLIO` (dati statici pre-caricati: BTC 0.643, ETH 5.2, SOL 48, BNB 12.5, LINK 210, USDT 3250 su 3 exchange) senza effettuare chiamate reali.
- Il frontend mostra un badge "Dati simulati — account demo".

**Flusso alternativo — exchange con errore:**
- Se un adapter fallisce (chiave invalida, timeout), la `ExchangeHolding` viene marcata `status=error` con il messaggio.
- Gli altri exchange continuano a contribuire al totale.

**Postcondizioni:** L'utente ha una visione aggregata e aggiornata del proprio patrimonio crypto.

---

### UC-07f: Tax Report

**Attori:** Utente Pro o Premium  
**Feature gate:** `Feature.TAX_REPORT` (Pro+).

**Flusso principale:**
1. L'utente naviga su `/tax`.
2. Seleziona l'anno fiscale (default: anno corrente).
3. Il frontend chiama `GET /api/tax?year=YYYY`.
4. Il backend carica tutti gli ordini `status=submitted` dell'utente con `estimated_price` non nullo.
5. Il servizio `tax_service.compute_tax_report` applica il metodo FIFO: per ogni SELL dell'anno selezionato, abbina le quote d'acquisto più vecchie, calcola `proceeds - cost_basis = gain_loss`.
6. La risposta include: `net_gain_loss_usd`, `short_term_usd` (detenuto <365gg), `long_term_usd`, elenco eventi con asset, data, qty, proventi, costo base, guadagno/perdita, termine (breve/lungo), exchange.
7. L'utente può esportare il CSV via `GET /api/tax/export?year=YYYY` (streaming, autenticato).

**Limitazioni dichiarate:**
- Usa `estimated_price` al momento della preparazione, non il prezzo di esecuzione reale.
- I totali USD coprono solo le coppie con valuta di quotazione USD-equivalente (USDT, USDC, ecc.).
- Non costituisce consulenza fiscale — la normativa varia per giurisdizione.

**Postcondizioni:** L'utente ha un riepilogo FIFO del suo P&L crypto per l'anno fiscale, esportabile per il commercialista.

---

### UC-07e: Market Intelligence Feed (News + Sentiment)

**Attori:** Tutti i tier (Free, Pro, Premium) con limiti quantitativi.  
**Limiti per tier:** Free 10 item/fetch, Pro 50, Premium illimitato.

**Flusso principale:**
1. L'utente naviga su `/news`.
2. Il frontend chiama `GET /api/news?limit=50`.
3. Il backend esegue in parallelo due chiamate CoinGecko (no API key): `GET /coins/markets` (top 50 per market cap) e `GET /search/trending` (trending today).
4. Il servizio genera item di market intelligence: movimento di prezzo >8% = surge/correction, vicino ATH (>97%) con market cap >$500M = ATH event, trending = trending item, spike volume/MCap >0.3 = volume anomaly.
5. Il sentimento è calcolato automaticamente dai dati di prezzo: variazione >3% positiva = "positive", <-3% = "negative", altrimenti "neutral".
6. La risposta include: titolo generato, snippet, categoria, simbolo, prezzo live, variazione 24h, sentiment_label, sentiment_score.
7. Il frontend mostra: barra distribuzione sentiment (verde/grigio/rosso), filtri per sentiment e categoria, cards cliccabili che aprono CoinGecko in una nuova tab.
8. Auto-refresh ogni 5 minuti; cache lato backend di 5 minuti per non sovraccaricare CoinGecko.

**Postcondizioni:** L'utente ha un quadro immediato dei movimenti più significativi del mercato con sentiment aggregato.

---

### UC-07d: Backtesting Engine

**Attori:** Utente Pro o Premium  
**Feature gate:** `Feature.BACKTEST` — Free non ha accesso; Pro 20 backtest/giorno; Premium illimitato.

**Flusso principale:**
1. L'utente naviga su `/backtest`.
2. Configura: asset (coin CoinGecko ID), strategia (`buy_and_hold` o `sma_crossover`), finestra storica (7–365 giorni), investimento iniziale, fee per trade %, periodi SMA short/long (solo per sma_crossover).
3. Clicca "Run Backtest" → frontend invia `GET /api/backtest?coin_id=bitcoin&strategy=...`.
4. Il backend scarica i prezzi storici giornalieri da CoinGecko (con cache 5 min), simula la strategia, calcola: rendimento totale %, max drawdown %, Sharpe ratio annualizzato (rf=0), n. trade.
5. Il frontend visualizza: 4 KPI card, curva del capitale (LineChart recharts con ReferenceLine breakeven), tabella di tutti i trade (buy/sell, data, prezzo, qty, valore).

**Strategie supportate:**
- `buy_and_hold`: acquisto al prezzo d'apertura del periodo, vendita alla chiusura.
- `sma_crossover`: posizione long quando SMA-short > SMA-long, flat altrimenti.

**Vincoli:**
- Il risultato è puramente simulato su dati storici giornalieri (no intraday, no slippage oltre la fee indicata).
- Nessun ordine reale viene mai creato da questo endpoint.
- Disclaimer obbligatorio mostrato sotto i risultati.

**Postcondizioni:** L'utente può valutare la performance storica di una strategia prima di applicarla con ordini reali.

---

### UC-07g: Onboarding Wizard

**Attori:** Utente appena registrato (tutti i tier)  
**Trigger:** Prima visita al frontend (localStorage `ag_onboarding_done` assente).

**Flusso principale:**
1. Al primo accesso, viene mostrato un overlay fullscreen con 4 step guidati:
   - **Step 1 — Welcome**: breve presentazione della piattaforma e delle funzionalità principali.
   - **Step 2 — Connect Exchange**: guida al collegamento delle chiavi API; link diretto a `/settings`. Include avvertenza esplicita: solo permessi di lettura/trading, mai withdrawal.
   - **Step 3 — Watchlist & Alerts**: guida all'uso della watchlist e degli alert di prezzo; link a `/watchlist`.
   - **Step 4 — Ready**: riepilogo dei moduli disponibili, CTA verso `/dashboard`.
2. L'utente può avanzare, tornare indietro, saltare singoli step o chiudere l'overlay in qualsiasi momento.
3. Al completamento (o chiusura), viene salvata la chiave `ag_onboarding_done=1` in localStorage — il wizard non si ripresenta.
4. Da **Impostazioni → Setup Wizard** l'utente può riavviare il wizard in qualsiasi momento.

**Vincoli:**
- Il wizard è puramente client-side (localStorage); nessuna chiamata backend.
- Non modifica la navigazione né blocca l'accesso alle pagine — è overlay non-modale rispetto al routing.

**Postcondizioni:** L'utente ha una comprensione di base della piattaforma e sa come iniziare.

---

### UC-07: Gestione Libro Mastro (Admin)

**Attori:** Amministratore  
**Precondizioni:** Utente autenticato con `is_admin == true`.

**Flusso principale:**
1. `GET /api/admin/billing/ledger` — recupera le voci del libro mastro con filtri opzionali (tipo conto, provider, intervallo date, paginazione).
2. `GET /api/admin/billing/ledger/verify` — il `ledger_service.verify_chain` ricalcola l'intera catena SHA-256 e ritorna `{ "total_entries": N, "violations": [], "is_valid": true }`. Qualsiasi manomissione retroattiva produce `is_valid: false` con dettaglio della violazione.
3. `GET /api/admin/billing/ledger/export` — esporta il libro mastro in formato CSV (con hash di ogni voce), scaricabile come `libro_mastro_YYYYMMDD.csv`.

**Postcondizioni:** Audit trail verificato e/o esportato.

---

## 6. Regole di Business

| ID | Regola |
|----|--------|
| **RB-01** | Il flusso `prepare -> confirm` non deve mai essere aggirato. Nessun ordine viene inviato all'exchange senza conferma esplicita dell'utente. Questo e il confine giuridico fondamentale del prodotto. |
| **RB-02** | Le API key degli exchange non devono mai includere permessi di prelievo (withdrawal). Questo e un vincolo di compliance legale, non solo una best practice. |
| **RB-03** | Il libro mastro e immutabile: solo INSERT, mai UPDATE o DELETE su `ledger_entries`. |
| **RB-04** | La verifica della catena SHA-256 del libro mastro deve sempre ritornare `is_valid: true`. Qualsiasi violazione segnala una manomissione. |
| **RB-05** | Il piano FREE non ha mai un costo > $0. Il backend rifiuta esplicitamente richieste di checkout per il tier FREE. |
| **RB-06** | `AgenticLive` richiede tier PREMIUM. L'esecuzione automatizzata avviene esclusivamente entro i parametri definiti dall'utente stesso nella policy (perimetro MiCA). |
| **RB-07** | Le chiavi API degli exchange e LLM sono cifrate a riposo con Fernet (chiave `KEY_ENCRYPTION_SECRET`). Non vengono mai restituite in chiaro nelle risposte API. |
| **RB-08** | Il token JWT ha scadenza di 24 ore (`ACCESS_TOKEN_EXPIRE_MINUTES = 1440`). |
| **RB-09** | Rate limiting attivo su tutti gli endpoint pubblici (slowapi). Esempio: `/prepare` 20 richieste/minuto, `/register` 10 richieste/ora. |
| **RB-10** | L'admin puo confermare manualmente i pagamenti crypto (BTC / ETH / USDT) tramite `PATCH /api/admin/billing/payments/{id}/confirm`. Solo i pagamenti in stato `pending` sono confermabili. |

---

## 7. Modello Dati (Schema Principale)

| Tabella | Scopo |
|---------|-------|
| `users` | Anagrafica utenti con `risk_profile`, `referral_code`, `stripe_customer_id` |
| `subscriptions` | Abbonamento attivo per utente (1:1). Tier, status, `current_period_end` |
| `exchange_keys` | API key exchange cifrate. Mai withdrawal. Exchange supportati: binance, kraken, coinbase, alpaca |
| `orders` | Ordini a due fasi. Stati: `pending_confirmation` → `submitted` / `canceled` / `expired` |
| `goals` | Obiettivi finanziari con tracking del progresso |
| `agent_policies` | Policy di esecuzione agente con parametri definiti dall'utente |
| `agent_runs` | Log di ogni esecuzione di una policy (JSON strutturato) |
| `user_llm_keys` | Chiavi LLM (Anthropic / OpenAI) cifrate a riposo |
| `payments` | Tentativi di pagamento per tutti i provider (stripe, btc, eth, usdt) |
| `ledger_entries` | Libro mastro immutabile con catena SHA-256 |
| `subscription_events` | Storico di ogni cambio di piano (upgrade, downgrade, cancel) |
| `referrals` | Referral a 2 livelli (livello 1: diretto, livello 2: indiretto) |
| `notifications` | Notifiche in-app per gli utenti |
| `plan_prices` | Prezzi piani configurabili dall'admin (sovrascrive i valori hardcoded) |
| `wallet_configs` | Configurazione provider di pagamento e indirizzi wallet crypto |

---

## 8. API Endpoints Principali

| Metodo | Endpoint | Tier minimo | Descrizione |
|--------|----------|-------------|-------------|
| `POST` | `/api/auth/register` | — | Registrazione utente |
| `POST` | `/api/auth/login` | — | Login, ritorna JWT |
| `GET` | `/api/auth/me` | FREE | Profilo utente corrente |
| `POST` | `/api/billing/checkout` | FREE | Avvia checkout Stripe |
| `POST` | `/api/billing/checkout/crypto` | FREE | Avvia pagamento crypto |
| `POST` | `/api/billing/webhook` | — | Webhook Stripe (firma verificata) |
| `GET` | `/api/billing/providers` | — | Provider di pagamento abilitati |
| `POST` | `/api/orders/prepare` | PREMIUM | Prepara ordine (nessun invio exchange) |
| `POST` | `/api/orders/confirm` | PREMIUM | Conferma e invia ordine all'exchange |
| `GET` | `/api/orders/advice` | PRO | Analisi AI su posizioni aperte |
| `GET` | `/api/orders/` | PREMIUM | Storico ordini paginato |
| `POST` | `/api/agent/policies` | PRO | Crea policy agente |
| `POST` | `/api/agent/policies/{id}/run` | PRO | Esegue policy manualmente |
| `POST` | `/api/ai-analysis/analyze` | PRO | Analisi di mercato via LLM |
| `GET` | `/api/signals/discovery` | FREE | Top coin per score (CryptoDiscovery) |
| `GET` | `/api/signals/whale` | PRO | Segnali whale |
| `GET` | `/api/goals/` | FREE | Obiettivi finanziari |
| `GET` | `/api/backtest` | PRO | Simula strategia su dati storici CoinGecko (buy_and_hold / sma_crossover) |
| `GET` | `/api/admin/billing/ledger` | ADMIN | Libro mastro |
| `GET` | `/api/admin/billing/ledger/verify` | ADMIN | Verifica integrita catena SHA-256 |
| `GET` | `/api/admin/billing/ledger/export` | ADMIN | Export CSV libro mastro |
| `PATCH` | `/api/admin/billing/payments/{id}/confirm` | ADMIN | Conferma pagamento crypto manuale |

---

## 9. Sistema di Notifiche

Le notifiche sono sempre create in-app (`notifications`). Se SMTP e configurato, viene inviata anche un'email.

| Tipo | Trigger | Canale |
|------|---------|--------|
| `subscription_activated` | Pagamento Stripe confermato o crypto confermato dall'admin | In-app + Email |
| `payment_failed` | Webhook Stripe `invoice.payment_failed` | In-app + Email |
| `renewal_reminder` | Rinnovo imminente | In-app + Email |
| `btc_pending` | Creazione invoice crypto | In-app + Email |
| `subscription_canceled` | Webhook Stripe `customer.subscription.deleted` | In-app + Email |
| `upgrade` | Cambio piano a tier superiore | In-app |

---

## 10. Internazionalizzazione

Il backend supporta 8 lingue: EN, IT, DE, FR, ES, RU, JA, ZH. La lingua viene determinata dall'header `Accept-Language` della richiesta HTTP tramite la funzione `get_lang_from_request`. I messaggi di sistema (errori Risk Engine, errori di validazione, notifiche) sono tradotti tramite il sistema i18n interno (`app/i18n/locales/*.json`). Il frontend utilizza i18next per la traduzione dell'interfaccia.

---

## 11. Sicurezza e Compliance

- **Autenticazione:** JWT Bearer token, scadenza 24h, `SECRET_KEY` configurabile via `.env`.
- **Autorizzazione:** Dependency injection FastAPI (`require_feature`, `require_admin`) su ogni endpoint protetto.
- **Cifratura at rest:** Tutte le chiavi API (exchange e LLM) sono cifrate con Fernet prima del salvataggio nel DB. La chiave Fernet (`KEY_ENCRYPTION_SECRET`) non e mai hardcoded.
- **Rate limiting:** slowapi con limiti configurati per endpoint (es. 20/min su `/prepare`, 10/ora su `/register`).
- **Audit trail:** Libro mastro immutabile con catena SHA-256 per ogni transazione contabile. Qualsiasi modifica retroattiva e rilevabile.
- **MiCA / MiFID:** Il prodotto e classificato come strumento di analisi e non come gestore di portafoglio. L'utente e sempre il decisore finale. La modalita AgenticLive opera esclusivamente entro i parametri che l'utente stesso ha definito nella policy.

---

## 12. Licenza del software

Il codice sorgente è pubblicato su GitHub con un **doppio licenziamento**:

- **GNU AGPL-3.0** (file `LICENSE`): licenza open source approvata OSI. L'uso è gratuito, anche commerciale, ma chi modifica il software e lo rende accessibile via rete (ad es. come SaaS) deve pubblicare l'intero codice sorgente modificato sotto AGPL-3.0.
- **Licenza commerciale** a pagamento (vedi `COMMERCIAL-LICENSE.md`): per le aziende che vogliono usare, modificare o rivendere AurumGuard in prodotti o SaaS closed-source senza gli obblighi AGPL. Le richieste si aprono tramite il modulo issue "Commercial license request" sul repository.
- **Contributi esterni:** chi contribuisce concede al maintainer il diritto di ri-licenziare il contributo, anche sotto licenza commerciale (vedi `CONTRIBUTING.md`). Senza questa concessione il doppio licenziamento non sarebbe possibile.
