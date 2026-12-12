# AurumGuard AI Trading Platform — Guida Utente

> **Versione:** 1.0
> **Data:** 2026-06-10
> **Lingua:** Italiano

---

## Indice

1. [Introduzione](#1-introduzione)
2. [Registrazione e Login](#2-registrazione-e-login)
3. [Onboarding Wizard](#3-onboarding-wizard)
4. [Dashboard](#4-dashboard)
5. [Segnali — CryptoDiscovery](#5-segnali--cryptodiscovery-free)
6. [Segnali — WhaleIntelligence](#6-segnali--whaleintelligence-pro)
7. [Suggerimenti AI](#7-suggerimenti-ai-pro)
8. [Ordini — Flusso Prepare → Confirm](#8-ordini--flusso-prepare--confirm-premium)
9. [Obiettivi Finanziari — GoalPlanner](#9-obiettivi-finanziari--goalplanner-free)
10. [Backtest](#10-backtest-pro)
11. [Agente Autonomo — Policy](#11-agente-autonomo--policy)
12. [Analisi AI](#12-analisi-ai-pro)
13. [Impostazioni](#13-impostazioni)
14. [Referral Program](#14-referral-program)
15. [Notifiche](#15-notifiche)
16. [Guida Pagamento con Bitcoin](#16-guida-pagamento-con-bitcoin)
17. [Pannello Admin](#17-pannello-admin-solo-amministratori)
18. [FAQ](#18-faq)

---

## 1. Introduzione

### Cos'è AurumGuard

AurumGuard è una piattaforma SaaS di analisi AI per criptovalute pensata per trader retail e professionisti. Combina segnali di mercato generati automaticamente, valutazione del rischio in tempo reale e analisi LLM (Large Language Model) per aiutarti a prendere decisioni di trading più informate.

Le funzionalità principali includono:

- **CryptoDiscovery**: analisi automatica dei principali coin per score composito
- **WhaleIntelligence**: tracciamento dei movimenti di grandi quantità di criptovaluta
- **Suggerimenti AI**: raccomandazioni di trade con confidence score
- **GoalPlanner**: pianificazione e monitoraggio degli obiettivi finanziari
- **Backtest**: test di strategie su dati storici
- **Agente Autonomo**: policy configurabili per valutazione automatica dei mercati
- **Analisi AI**: analisi testuale e strutturata dei mercati tramite LLM

La piattaforma è accessibile via browser moderno all'indirizzo `http://localhost:5173` in ambiente di sviluppo, o all'URL di produzione comunicato al momento della sottoscrizione.

### Cos'è NON AurumGuard

> **IMPORTANTE:** AurumGuard NON è un bot di trading automatico.

AurumGuard non invia mai ordini a un exchange senza la tua esplicita conferma. Ogni potenziale operazione passa attraverso un flusso in due fasi: prima viene preparata e valutata dal Risk Engine (nessun contatto con l'exchange), poi richiede la tua approvazione attiva prima di essere inviata. Questo significa che il controllo finale è sempre nelle tue mani.

AurumGuard è uno **strumento di analisi e segnali**, non un gestore di portafoglio. Qualsiasi funzionalità che potrebbe essere interpretata come trading automatizzato per conto dell'utente richiede una revisione legale separata.

### Disclaimer Legale EU MiCA

> **Avviso Legale**
>
> AurumGuard fornisce esclusivamente analisi di mercato, segnali informativi e strumenti di supporto alle decisioni. I contenuti prodotti dalla piattaforma — inclusi segnali, suggerimenti AI, risultati di backtest e output dell'agente autonomo — **non costituiscono consulenza finanziaria, di investimento o di trading** ai sensi del Regolamento EU sui Mercati delle Cripto-Attività (MiCA) e delle normative applicabili.
>
> Il trading di criptovalute comporta rischi significativi, inclusa la perdita totale del capitale investito. Fai sempre le tue ricerche (DYOR — Do Your Own Research) e, se necessario, consulta un consulente finanziario autorizzato prima di effettuare qualsiasi operazione.
>
> L'utente è l'unico responsabile delle proprie decisioni di trading e delle conseguenze economiche che ne derivano.

### Requisiti

- Browser moderno: Chrome 100+, Firefox 100+, Safari 16+, Edge 100+
- Account email valido
- Connessione Internet stabile
- Per le funzionalità avanzate: chiavi API di un exchange supportato (Binance, Kraken, Coinbase, Alpaca) e/o chiave API di un provider LLM (Anthropic, OpenAI)

---

## 2. Registrazione e Login

### Registrazione

1. Vai su `http://localhost:5173` (o l'URL di produzione) e clicca su **"Registrati"** o **"Sign Up"**.
2. Compila il modulo con i seguenti dati:
   - **Email**: inserisci un indirizzo email valido — sarà il tuo identificativo di accesso
   - **Password**: minimo 8 caratteri; usa una combinazione di lettere, numeri e simboli
   - **Profilo di rischio**: scegli tra:
     - `conservative` — preferisci operazioni a basso rischio, perdita massima giornaliera contenuta
     - `moderate` — equilibrio tra rischio e rendimento potenziale
     - `aggressive` — accetti maggiore volatilità in cambio di possibili rendimenti elevati
   - **Codice referral** _(opzionale)_: se ti ha invitato un altro utente, inserisci qui il suo codice per attivare i benefici del programma referral
3. Clicca su **"Crea Account"**.
4. Riceverai una email di conferma. Segui il link per attivare il tuo account.

> Nota: al momento della registrazione il tuo piano è **Free**. Puoi fare l'upgrade in qualsiasi momento dalle Impostazioni.

### Login

1. Vai sulla pagina di login e inserisci **email** e **password**.
2. Clicca su **"Accedi"**.
3. Il sistema emette un **token JWT valido per 24 ore**. Dopo la scadenza, dovrai effettuare nuovamente il login.
4. Se hai dimenticato la password, clicca su **"Password dimenticata?"**.

> **Nota:** Il recupero password automatico non è ancora implementato. In caso di accesso bloccato, contatta il supporto all'indirizzo indicato nella sezione Contatti.

### Piani disponibili

| Piano | Prezzo | Funzionalità principali |
|---|---|---|
| **Free** | Gratuito | CryptoDiscovery, GoalPlanner, 1 chiave exchange |
| **Pro** | $29/mese | + WhaleIntelligence, Suggerimenti AI, Backtest, Agente (dry-run), Analisi AI, 3 chiavi exchange |
| **Premium** | $99/mese | + Ordini live, Agente live, chiavi exchange illimitate, segnali prioritari |

---

## 3. Onboarding Wizard

Al primo accesso dopo la registrazione, AurumGuard mostra automaticamente un **wizard di configurazione** in 4 step che ti guida attraverso le funzionalità principali.

### Step 1 — Welcome
Presentazione della piattaforma con il logo e una griglia delle funzionalità principali (Portfolio, Watchlist, Backtest, AI Analysis, Market Intel, Tax Report).

### Step 2 — Connect Exchange
Guida al collegamento delle chiavi API. Spiega le best practice:
- **Solo permessi di lettura e trading** — mai includere il permesso di prelievo (withdrawal).
- Le chiavi sono **cifrate a riposo** con Fernet AES-128.
- Gli ordini richiedono sempre la tua **conferma manuale esplicita**.

Cliccando **"Vai alle Impostazioni"** vieni indirizzato direttamente alla pagina `/settings` per aggiungere la prima chiave. Puoi anche saltare questo step.

### Step 3 — Watchlist & Alerts
Spiega come aggiungere coin alla watchlist e configurare alert automatici di prezzo. Cliccando **"Vai alla Watchlist"** vieni indirizzato su `/watchlist`. Puoi saltare anche questo step.

### Step 4 — Ready!
Riepilogo visivo di tutti i moduli disponibili con CTA verso la Dashboard.

### Navigazione del wizard
- **Progress bar** in cima mostra i 4 step.
- **Dot indicator** al centro: cliccabile per saltare direttamente a un qualsiasi step.
- Pulsante **"Indietro"** (da step 2 in poi).
- Pulsante **"X"** in alto a destra per chiudere il wizard in qualsiasi momento.

### Riavviare il wizard
Vai su **Impostazioni → Setup Wizard** e clicca il pulsante **"Get Started"**. Il wizard si riaprirà dall'inizio.

---

## 4. Dashboard

La Dashboard è la schermata principale di AurumGuard, accessibile subito dopo il login. Fornisce una panoramica rapida della tua attività di trading e dei segnali di mercato.

### KPI Cards

Nella parte superiore della Dashboard sono presenti quattro schede di riepilogo (KPI cards):

| Card | Descrizione |
|---|---|
| **Valore Portafoglio** | Valore complessivo stimato del tuo portafoglio collegato |
| **P&L Giornaliero** | Profitto o perdita del giorno corrente (in USD e in percentuale) |
| **Ordini Attivi** | Numero di ordini in stato "prepared" in attesa di conferma |
| **Segnali Attivi** | Numero di segnali rilevanti generati nelle ultime ore |

Un valore **verde** indica una variazione positiva; **rosso** indica una variazione negativa.

### Grafici di Performance

Il grafico centrale mostra l'andamento del valore del portafoglio nel tempo. Puoi selezionare l'intervallo temporale (24h, 7 giorni, 30 giorni, 90 giorni) tramite i pulsanti sopra il grafico.

### Feed Segnali Recenti

Sotto i grafici trovi un feed scorrevole con i segnali più recenti generati da CryptoDiscovery e WhaleIntelligence. Ogni riga mostra:

- **Simbolo** (es. BTC, ETH, SOL)
- **Tipo di segnale** (watch / buy\_candidate / sell\_candidate)
- **Score** composito
- **Timestamp**

Clicca su un segnale per aprire la scheda dettaglio con tutti i parametri dell'analisi.

### Come interpretare i dati

- I dati di mercato si aggiornano automaticamente; tieni la pagina aperta per ricevere gli aggiornamenti in tempo reale.
- Un alto numero di ordini attivi non ancora confermati significa che hai diversi trade preparati ma in sospeso — considera di confermarli o lasciarli scadere entro 5 minuti.
- Il P&L giornaliero è puramente indicativo e si basa sui dati di mercato disponibili, non sulle posizioni reali dell'exchange.

---

## 4. Segnali — CryptoDiscovery (Free+)

### Cos'è CryptoDiscovery

CryptoDiscovery è il motore di analisi automatica che scansiona i principali coin del mercato e assegna loro uno **score composito**, aggregando più indicatori di mercato in un unico valore sintetico. L'obiettivo è aiutarti a identificare rapidamente le criptovalute che mostrano segnali degni di attenzione.

Accessibile dal menu **Segnali → CryptoDiscovery**.

### Parametri dello Score

Lo score composito viene calcolato combinando:

| Parametro | Significato |
|---|---|
| `price_change` | Variazione percentuale del prezzo nelle ultime 24 ore |
| `volume` | Volume di scambio nelle ultime 24 ore (normalizzato) |
| `market_cap_rank` | Posizione nella classifica per capitalizzazione di mercato |
| `anomaly` | Rilevazione di comportamenti anomali rispetto alla media storica (spike di volume, movimenti di prezzo insoliti) |

Ogni parametro contribuisce con un peso specifico allo score finale, che varia da `0.0` (nessun segnale) a `1.0` (segnale massimo).

### Come leggere la tabella

La tabella CryptoDiscovery mostra una riga per ogni coin analizzato:

| Colonna | Descrizione |
|---|---|
| **Simbolo** | Ticker del coin (es. BTC, ETH, ADA) |
| **Score** | Valore composito da 0.0 a 1.0 — più alto, più forte il segnale |
| **Prezzo** | Prezzo corrente in USD |
| **Variazione 24h** | Variazione percentuale nelle ultime 24 ore |
| **Azione** | Suggerimento basato sullo score: `watch`, `buy_candidate`, `sell_candidate` |

### Azioni consigliate

- **`watch`**: il coin mostra segnali interessanti ma non abbastanza forti da giustificare un'azione immediata. Tienilo d'occhio.
- **`buy_candidate`**: score elevato con indicatori positivi. Potrebbe essere un buon momento per approfondire l'analisi prima di un potenziale acquisto.
- **`sell_candidate`**: segnali che suggeriscono possibile debolezza o inversione di tendenza. Valuta se ridurre l'esposizione.

> **Ricorda:** le azioni consigliate sono segnali informativi, non istruzioni di trading. Fai sempre la tua analisi prima di operare.

---

## 5. Segnali — WhaleIntelligence (Pro+)

### Cos'è WhaleIntelligence

WhaleIntelligence traccia i movimenti di grandi quantità di criptovaluta da parte dei cosiddetti "whale" (balene) — wallet o entità che muovono volumi talmente elevati da poter influenzare il mercato. Disponibile per i piani **Pro** e **Premium**.

Accessibile dal menu **Segnali → WhaleIntelligence**.

### Parametri di Analisi

| Parametro | Significato |
|---|---|
| `turnover_ratio` | Rapporto tra volume giornaliero e capitalizzazione del coin. Un valore alto indica che una parte significativa della supply sta cambiando mani. |
| `anomaly_score` | Deviazione standard del volume corrente rispetto alla media storica. Più alto il valore, più inusuale il movimento. |
| `volume_24h` | Volume assoluto di scambio nelle ultime 24 ore |

### Come Interpretare i Dati

La combinazione di questi tre parametri racconta una storia sul comportamento dei grandi player:

- **Alta anomalia + alto turnover**: possibile accumulo o distribuzione massiccia in corso. Spesso precede un movimento significativo di prezzo.
  - Esempio: `anomaly_score > 2.5` e `turnover_ratio > 0.15` su ETH potrebbe indicare che le whale stanno accumulando prima di un annuncio importante.
- **Alto volume + bassa anomalia**: il volume è elevato ma rientra nei pattern normali — potrebbe essere semplicemente un giorno di alta liquidità.
- **Bassa anomalia + basso turnover**: situazione di mercato tranquilla, poco segnale di whale activity.

> **Suggerimento pratico:** combina i dati WhaleIntelligence con quelli CryptoDiscovery per avere una visione più completa. Un coin con `buy_candidate` in CryptoDiscovery e alta anomalia whale è un candidato più forte per un'analisi approfondita.

---

## 6. Suggerimenti AI (Pro+)

### Come funziona

Il motore di suggerimenti AI analizza automaticamente i segnali CryptoDiscovery e WhaleIntelligence e genera raccomandazioni di trade strutturate. Disponibile per i piani **Pro** e **Premium**.

Accessibile dal menu **Suggerimenti AI**.

### Struttura di un Suggerimento

Ogni suggerimento contiene:

| Campo | Descrizione |
|---|---|
| **Simbolo** | Il coin analizzato (es. BTC, ETH) |
| **Side** | Direzione proposta: `buy` o `sell` |
| **Confidence** | Livello di fiducia da `0.0` a `1.0` (es. `0.78` = 78%) |
| **Rationale** | Spiegazione testuale del motivo del suggerimento |
| **Risk Level** | Livello di rischio stimato: `low`, `medium`, `high` |

### Esempio di suggerimento

```
Simbolo:    ETH
Side:       buy
Confidence: 0.74
Rationale:  Score composito elevato (0.82) con anomalia whale significativa.
            Volume nelle ultime 24h superiore del 180% alla media.
            Sentiment generale positivo post-aggiornamento di rete.
Risk Level: medium
```

> **Avviso:** I suggerimenti AI NON sono consulenza finanziaria. Sono il risultato di algoritmi automatici che analizzano dati di mercato. Non garantiscono rendimenti e possono essere errati. Agisci sempre con giudizio critico.

---

## 7. Ordini — Flusso Prepare → Confirm (Premium)

### Principio fondamentale

> **IMPORTANTE: nessun ordine viene mai inviato a un exchange senza la tua esplicita conferma.**

Il flusso degli ordini in AurumGuard è progettato in due fasi distinte e separate:
1. **Prepare**: l'ordine viene costruito e valutato dal Risk Engine — nessun contatto con l'exchange.
2. **Confirm**: solo se il Risk Engine approva l'ordine e tu clicchi "Conferma", l'ordine viene effettivamente inviato.

Questa separazione è il nucleo del design legale di AurumGuard (conformità EU MiCA).

### Prerequisiti

Prima di poter inviare ordini, devi collegare una chiave API di un exchange. Vai a **Impostazioni → Exchange Keys** e segui le istruzioni della sezione 12.

### Step 1 — Compilare il modulo ordine

Vai su **Ordini → Nuovo Ordine** e compila i campi:

| Campo | Descrizione | Esempio |
|---|---|---|
| **Simbolo** | Coppia di trading | `BTC/USDT` |
| **Quantità** | Quantità del coin da acquistare o vendere | `0.05` |
| **Side** | Direzione dell'ordine | `buy` o `sell` |
| **Tipo ordine** | Esecuzione | `market` (prezzo corrente) o `limit` (prezzo specificato) |
| **Prezzo limite** | Solo per ordini `limit` | `62000` |

### Step 2 — Prepare (Valutazione del rischio)

Clicca su **"Prepara Ordine"**. Il sistema:

1. Invia i parametri al Risk Engine (nessun contatto con l'exchange)
2. Valida: quantità > 0, side valido, dati di mercato freschi, spread ≤ 1%, edge > fee + slippage stimata
3. Restituisce un **OrderPreview** con:
   - `risk_status`: `approved` o `rejected`
   - `estimated_price`: prezzo stimato di esecuzione
   - `reason`: motivazione (in caso di rejection)

### Step 3 — Lettura del Preview

Il sistema mostra un pannello di anteprima dell'ordine:

```
Ordine n. #a3f71c2d
Simbolo:          BTC/USDT
Side:             buy
Quantità:         0.05 BTC
Prezzo stimato:   $62,450.00
Valore totale:    $3,122.50
Risk Status:      APPROVED
```

### Step 4 — Conferma o Rifiuto

**Se `risk_status == "approved"`:**
- Il sistema mostra il pulsante **"Conferma Ordine"**
- Clicca per inviare definitivamente l'ordine all'exchange tramite la tua chiave API
- Riceverai una notifica con l'esito (successo o errore dell'exchange)

**Se `risk_status == "rejected"`:**
- Il motivo viene mostrato chiaramente (esempi: "Spread troppo alto: 1.8% > 1% massimo", "Edge insufficiente dopo fee e slippage", "Dati di mercato non aggiornati")
- Non è possibile confermare un ordine rifiutato
- Modifica i parametri e riprova

### Scadenza degli ordini in sospeso

> Gli ordini in stato "prepared" scadono automaticamente dopo **5 minuti** se non confermati. Nessun ordine viene inviato alla scadenza — l'anteprima semplicemente scompare. Devi ripetere il Prepare se vuoi procedere.

---

## 8. Obiettivi Finanziari — GoalPlanner (Free+)

### Cos'è GoalPlanner

GoalPlanner ti permette di definire obiettivi finanziari legati al tuo percorso di investimento in criptovalute e di monitorarne il progresso nel tempo. Disponibile per tutti i piani, a partire dal **Free**.

Accessibile dal menu **Obiettivi**.

### Creare un Obiettivo

Clicca su **"Nuovo Obiettivo"** e compila il modulo:

| Campo | Descrizione | Esempio |
|---|---|---|
| **Nome** | Titolo descrittivo dell'obiettivo | "Accumula 1 BTC" |
| **Importo target** | Valore finale da raggiungere (in USD) | `65000` |
| **Importo corrente** | Quanto hai già accumulato | `12500` |
| **Data target** | Scadenza entro cui raggiungere l'obiettivo | `2026-12-31` |

### Monitorare il Progresso

Ogni obiettivo mostra:

- **Barra di progresso** con percentuale di completamento
- **Importo mancante** al target
- **Giorni rimanenti** alla scadenza
- **Ritmo necessario** (quanto devi accumulare al giorno/settimana per arrivare in tempo)

### Esempi pratici

```
Obiettivo 1: "Accumula 1 BTC entro dicembre 2026"
  Target:    $65,000
  Corrente:  $12,500
  Progresso: 19.2%
  Mancante:  $52,500
  Scadenza:  2026-12-31

Obiettivo 2: "Risparmia $5,000 per ETH"
  Target:    $5,000
  Corrente:  $3,200
  Progresso: 64.0%
  Mancante:  $1,800
  Scadenza:  2026-09-30
```

Puoi modificare o eliminare un obiettivo in qualsiasi momento cliccando sull'icona corrispondente.

---

## 9. Backtest (Pro+)

### Cos'è il Backtest

Il Backtest ti permette di testare storicamente una strategia di trading senza rischiare denaro reale. Il sistema applica la strategia ai dati storici di mercato e restituisce statistiche di performance simulate. Disponibile per i piani **Pro** e **Premium**.

Accessibile dal menu **Backtest**.

### Parametri di Input

| Parametro | Descrizione | Esempio |
|---|---|---|
| **Simbolo** | Coin su cui testare la strategia | `BTC` |
| **Periodo** | Intervallo temporale per il test | `2024-01-01` → `2024-12-31` |
| **Strategia** | Algoritmo di trading da testare | `moving_average_crossover`, `rsi_oversold`, ecc. |

### Output del Backtest

Al termine del calcolo, il sistema restituisce:

| Metrica | Descrizione |
|---|---|
| **P&L simulato** | Profitto o perdita totale del periodo in USD e % |
| **Sharpe Ratio** | Misura del rendimento aggiustato per il rischio. Valori > 1 sono considerati buoni; > 2 eccellenti |
| **Max Drawdown** | Perdita massima dal picco al minimo durante il periodo — indica la peggiore perdita che avresti subito |
| **Numero di trade** | Totale delle operazioni simulativamente eseguite |
| **Win rate** | Percentuale di trade in profitto sul totale |

> **Attenzione:** i risultati del backtest si basano su dati storici. Le performance passate non garantiscono risultati futuri. Il backtest non tiene conto di slippage reale, liquidità del mercato e latenza di esecuzione.

---

## 10. Agente Autonomo — Policy

### Cos'è l'Agente Autonomo

L'Agente Autonomo ti permette di configurare una **policy** — un insieme di regole che il sistema valuta automaticamente sui mercati selezionati. L'agente può operare in due modalità:

- **Dry Run** (simulazione, disponibile da **Pro+**): l'agente analizza i mercati e registra le operazioni che avrebbe eseguito, senza inviare nulla all'exchange.
- **Live** (operativo reale, disponibile solo su **Premium**): l'agente invia ordini reali tramite la tua chiave API, seguendo il normale flusso Prepare → Confirm.

Accessibile dal menu **Agente**.

### Creare una Policy

Clicca su **"Nuova Policy"** e configura i seguenti parametri:

| Parametro | Descrizione | Esempio |
|---|---|---|
| **Nome policy** | Etichetta identificativa | "Strategia BTC conservativa" |
| **Simboli** | Coin monitorati dall'agente | `BTC, ETH, SOL` |
| **Side** | Tipo di operazioni consentite | `buy`, `sell`, o `both` |
| **Max per trade (USD)** | Importo massimo per singola operazione | `500` |
| **Max trade giornalieri** | Numero massimo di operazioni al giorno | `3` |
| **Max perdita giornaliera %** | Stop loss automatico — l'agente si blocca se supera questa soglia | `2.5` |
| **Modalità** | `DRY_RUN` o `LIVE` | `DRY_RUN` |
| **Trigger** | Quando l'agente si attiva | `manual`, `hourly`, o `daily` |

### Avviare una Policy

Dalla lista delle policy, clicca su **"Avvia"** sulla policy desiderata. Il sistema:

1. Recupera i prezzi live da CoinGecko per ogni simbolo configurato
2. Costruisce un `OrderCandidate` per ogni simbolo che soddisfa le condizioni della policy
3. Esegue il Risk Engine su ogni candidato
4. Registra il risultato nel log dell'agente (approvato, rifiutato, dry-run, live inviato)

### Log di Esecuzione

Ogni run dell'agente produce un log dettagliato consultabile nella tab **"Storico Esecuzioni"**:

```
Run #42 — 2026-06-10 14:30:00
Policy: "Strategia BTC conservativa"
Modalità: DRY_RUN

  BTC: APPROVED — prezzo $62,450 — simulato buy 0.008 BTC ($499.60)
  ETH: REJECTED — spread 1.4% > limite 1%
  SOL: APPROVED — prezzo $145.20 — simulato buy 3.44 SOL ($499.49)

Totale operazioni simulate: 2 | Rifiutate: 1
```

### Disclaimer Modalità Live

> **ATTENZIONE:** la modalità **LIVE** invia ordini reali tramite la tua chiave API exchange. Le operazioni eseguite in modalità Live comportano rischi finanziari reali. **L'utente è l'unico responsabile delle perdite derivanti dall'esecuzione live dell'agente.** Assicurati di aver testato la tua policy in modalità Dry Run prima di attivarla in Live.

---

## 11. Analisi AI (Pro+)

### Cos'è l'Analisi AI

L'Analisi AI sfrutta modelli LLM (Anthropic Claude o OpenAI GPT) per produrre un'analisi testuale e strutturata dei mercati. Il modello riceve dati di mercato, segnali CryptoDiscovery e opzionalmente dati whale, e produce un'analisi approfondita per ogni simbolo selezionato. Disponibile per i piani **Pro** e **Premium**.

Accessibile dal menu **Analisi AI**.

### Collegare la Chiave LLM

1. Vai su **Impostazioni → LLM Keys**
2. Clicca su **"Aggiungi Chiave"**
3. Seleziona il provider: `Anthropic` o `OpenAI`
4. Inserisci la tua chiave API (es. `sk-ant-...` per Anthropic, `sk-...` per OpenAI)
5. Salva — la chiave viene cifrata con Fernet e mai esposta in chiaro

> Le chiavi LLM sono cifrate a riposo e non vengono mai trasmesse a terze parti al di fuori della chiamata al provider selezionato. AurumGuard non memorizza i risultati delle analisi.

### Eseguire un'Analisi

1. Dalla schermata Analisi AI, seleziona i **simboli** da analizzare (es. BTC, ETH, SOL)
2. Abilita o disabilita i **dati whale** (se abilitati, il modello riceve anche i dati WhaleIntelligence)
3. Clicca su **"Avvia Analisi"**
4. Attendi il completamento (generalmente 15–40 secondi in base al numero di simboli)

### Output dell'Analisi

Per ogni simbolo, il sistema restituisce:

| Campo | Descrizione |
|---|---|
| **Analisi testuale** | Testo narrativo che descrive contesto di mercato, catalizzatori, rischi |
| **Action** | Raccomandazione strutturata: `watch`, `buy_candidate`, `sell_candidate`, `neutral` |
| **Confidence** | Livello di fiducia del modello (0.0 → 1.0) |
| **Rationale** | Sintesi dei motivi principali che supportano la raccomandazione |

### Esempio di output

```
=== BTC — Analisi AI ===

Analisi: Bitcoin mostra segnali di consolidamento dopo il recente rally.
Il volume delle ultime 24h è superiore del 40% alla media settimanale,
con whale activity elevata (anomaly_score 2.1). Il livello tecnico
$60,000 ha tenuto come supporto nelle ultime 72 ore.

Action:     buy_candidate
Confidence: 0.71
Rationale:  Consolidamento sopra supporto chiave con whale accumulation positiva.
            Rischio principale: correzione macro se i mercati azionari cedono.
```

---

## 12. Impostazioni

Accessibile cliccando sull'icona del profilo in alto a destra, poi **"Impostazioni"**.

### Profilo

Modifica le tue informazioni personali:

- **Email**: aggiorna l'indirizzo email del tuo account
- **Profilo di rischio**: modifica tra `conservative`, `moderate`, `aggressive` — questo influenza i parametri di default del Risk Engine

### Exchange Keys (BYOK)

Le chiavi exchange ti permettono di collegare i tuoi account di trading ad AurumGuard per l'esecuzione degli ordini.

**Per aggiungere una chiave:**

1. Vai su **Impostazioni → Exchange Keys**
2. Clicca su **"Aggiungi Chiave"**
3. Seleziona l'exchange: `Binance`, `Kraken`, `Coinbase`, o `Alpaca`
4. Inserisci **API Key** e **API Secret** generati dal pannello del tuo exchange
5. Assegna un nome descrittivo (es. "Binance Principale")
6. Salva

**Limite per piano:**

| Piano | Chiavi exchange massime |
|---|---|
| Free | 1 |
| Pro | 3 |
| Premium | Illimitate |

> **AVVISO CRITICO:** Le chiavi API inserite in AurumGuard **NON devono mai avere permessi di prelievo (withdrawal)**. Crea sempre chiavi con soli permessi di trading (spot, futures secondo necessità). Questo è un confine di sicurezza e di conformità legale — il mancato rispetto può esporre il tuo account exchange a rischi gravi. AurumGuard non è responsabile per perdite derivanti dall'uso improprio dei permessi delle chiavi API.
>
> Le chiavi sono cifrate con **crittografia Fernet** (simmetrica autenticata) a riposo nel database e vengono decifrate in memoria solo al momento dell'invio di un ordine confermato.

### LLM Keys

Collega le tue chiavi API per i modelli AI (necessarie per la funzionalità Analisi AI):

1. Vai su **Impostazioni → LLM Keys**
2. Clicca su **"Aggiungi Chiave LLM"**
3. Seleziona provider: `Anthropic` o `OpenAI`
4. Inserisci la chiave e salva

Come le chiavi exchange, le chiavi LLM sono cifrate a riposo.

### Abbonamento

La tab **Abbonamento** mostra:

- **Piano attuale** (Free / Pro / Premium)
- **Data di scadenza** o **prossimo rinnovo**
- **Metodo di pagamento** collegato
- Pulsante **"Upgrade Piano"** per passare a un piano superiore
- Pulsante **"Gestisci Abbonamento"** per modificare o cancellare via Stripe

---

## 13. Referral Program

### Come funziona

Ogni account AurumGuard ha un **codice referral unico**. Condividilo con altri utenti per guadagnare crediti sulla piattaforma.

Accessibile dal menu **Referral** o dalla Dashboard.

### Struttura dei livelli

| Livello | Evento | Premio |
|---|---|---|
| **Livello 1 (diretto)** | Il tuo referral si registra usando il tuo codice | Crediti alla registrazione |
| **Livello 2 (indiretto)** | Il referral del tuo referral passa a un piano pagamento | Crediti alla conversione |

### Monitorare le statistiche

La schermata Referral mostra:

- **Link referral personalizzato**: copia e condividi direttamente
- **Referral Livello 1**: numero di utenti registrati con il tuo codice
- **Referral Livello 2**: numero di utenti indiretti
- **Conversioni**: quanti referral hanno attivato un piano pagamento
- **Crediti totali guadagnati**

---

## 14. Notifiche

### La campanella delle notifiche

In alto a destra nell'interfaccia trovi l'icona a campanella. Il numero in rosso indica le notifiche non lette.

Clicca sulla campanella per aprire il pannello notifiche.

### Tipi di notifica

| Tipo | Descrizione |
|---|---|
| **Abbonamento attivato** | Conferma che il tuo piano Pro o Premium è attivo |
| **Pagamento fallito** | Il tentativo di addebito Stripe non è andato a buon fine |
| **Promemoria rinnovo** | Avviso prima della scadenza dell'abbonamento |
| **Pagamento crypto in attesa** | Il tuo pagamento BTC/ETH/USDT è stato ricevuto e attende conferma dell'admin |

### Gestire le notifiche

- Clicca su una singola notifica per segnarla come letta
- Clicca **"Segna tutte come lette"** per azzerare il contatore
- Le notifiche più vecchie vengono archiviate automaticamente

---

## 15. Guida Pagamento con Bitcoin

AurumGuard supporta il pagamento dell'abbonamento in criptovaluta (BTC, ETH, USDT) come alternativa a Stripe. La procedura è leggermente diversa dal pagamento con carta: richiede l'intervento manuale dell'admin per la conferma.

### Procedura passo-passo

**1. Seleziona il piano**

Vai su **Impostazioni → Abbonamento** e clicca su **"Upgrade"** oppure vai alla pagina dei prezzi.

**2. Scegli "Paga con Bitcoin"**

Nel checkout, seleziona **"Paga con Bitcoin"** (o ETH/USDT) come metodo di pagamento.

**3. Leggi le istruzioni di pagamento**

Il sistema mostrerà:

```
Piano:              Pro ($29.00/mese)
Importo BTC:        0.00044 BTC
Tasso di cambio:    $65,909 / BTC (valido per 24 ore)
Indirizzo wallet:   bc1qxy2kgdygjrsqtzq2n0yrf2493p83kkfjhx0wlh
Payment ID:         PAY-20260610-a3f7
```

**4. Invia il pagamento**

Apri il tuo wallet Bitcoin e invia:
- L'importo **ESATTO** mostrato (0.00044 BTC nell'esempio)
- All'indirizzo wallet indicato
- **OBBLIGATORIO**: inserisci il **Payment ID** (`PAY-20260610-a3f7`) nel campo **memo / nota della transazione**

> **IMPORTANTE:** Il Payment ID nel memo è essenziale per permettere all'admin di abbinare la tua transazione al tuo account. Senza di esso, l'attivazione potrebbe ritardare.

**5. Attendi la conferma**

- Il tasso di cambio è valido per **24 ore** dalla creazione dell'ordine di pagamento
- Una volta ricevuta la transazione, l'admin la verifica e conferma manualmente
- L'abbonamento si attiva entro **30 minuti** dalla conferma dell'admin
- Riceverai una **notifica in-app** e una **email di conferma** con la fattura

**6. Verifica lo stato**

Puoi monitorare lo stato del pagamento in **Impostazioni → Abbonamento → Storico Pagamenti**.

| Stato | Descrizione |
|---|---|
| `pending` | Pagamento in attesa di ricezione / conferma admin |
| `confirmed` | Admin ha confermato, abbonamento attivato |
| `expired` | Il tasso di cambio è scaduto — riprova dal punto 2 |

---

## 16. Pannello Admin (solo amministratori)

Questa sezione è riservata agli utenti con ruolo **admin**. Accessibile dalla barra di navigazione quando si è loggati con un account admin.

### Statistiche Generali

La Dashboard admin mostra:

- **Utenti totali**: numero di account registrati
- **Ordini totali**: ordini processati sulla piattaforma
- **Referral totali**: link referral attivi e conversioni

### Gestione Utenti

La sezione **Utenti** permette di:

- **Consultare** la lista completa degli utenti con piano, data registrazione, stato
- **Cambiare tier**: promuovi o declassa un utente a Free / Pro / Premium
- **Bannare / Sbannare**: blocca l'accesso di un utente senza eliminare l'account
- **Promuovere ad admin**: concedi privilegi di amministrazione

> Attenzione: le modifiche al tier degli utenti hanno effetto immediato e vengono registrate nel ledger.

### Revenue

La sezione **Revenue** mostra le metriche di fatturato:

| Metrica | Descrizione |
|---|---|
| **MRR** | Monthly Recurring Revenue — ricavo mensile ricorrente |
| **ARR** | Annual Recurring Revenue — proiezione annuale |
| **Crescita mensile** | Variazione percentuale MRR rispetto al mese precedente |

### Gestione Billing

#### Prezzi dei Piani

Modifica i prezzi mensili e annuali di ciascun piano e aggiorna il corrispondente **Stripe Price ID**. Le modifiche si applicano ai nuovi abbonamenti; quelli esistenti mantengono il prezzo di sottoscrizione.

#### Metodi di Pagamento

- **Abilita / Disabilita** provider di pagamento (Stripe, crypto)
- **Configura wallet crypto**: inserisci gli indirizzi dei wallet della piattaforma per BTC, ETH, USDT

#### Pagamenti

La lista di tutti i pagamenti ricevuti (Stripe e crypto). Per i pagamenti crypto con stato `pending`:

1. Verifica la transazione sul block explorer
2. Clicca **"Conferma Pagamento"** sulla riga corrispondente
3. Il sistema attiva l'abbonamento, inserisce una voce nel ledger e invia l'email di fattura all'utente

#### Libro Mastro (Ledger)

Il Libro Mastro è un registro immutabile di tutti gli eventi finanziari, implementato come catena di hash SHA-256. Ogni voce include il proprio hash derivato dal contenuto + hash della voce precedente, rendendo qualsiasi modifica retroattiva rilevabile.

Le azioni disponibili:

- **Consulta voci**: visualizza la lista completa degli eventi con tipo, importo, utente, timestamp e hash
- **Verifica integrità catena**: clicca **"Verifica Catena"** — il sistema percorre tutte le voci e segnala il primo anello rotto (se presente)
- **Esporta CSV**: scarica l'intero ledger in formato CSV per reportistica o audit esterni

---

## 17. FAQ

**D: I miei fondi sono al sicuro?**
R: AurumGuard non detiene mai fondi. Le chiavi API exchange che inserisci vengono cifrate con Fernet a riposo e vengono decifrate in memoria solo al momento dell'invio di un ordine confermato. Raccomandiamo di creare sempre chiavi con soli permessi di trading (mai prelievo). Per ulteriore sicurezza, usa chiavi read-only per le funzionalità di analisi e chiavi di trading separate per gli ordini.

---

**D: Cosa succede se non confermo un ordine?**
R: L'ordine preparato scade automaticamente dopo 5 minuti senza inviare nulla all'exchange. Non c'è nessun rischio che un ordine venga inviato senza la tua azione esplicita. Dopo la scadenza, puoi semplicemente ri-preparare l'ordine con parametri aggiornati.

---

**D: Posso collegare più exchange?**
R: Sì. Il numero di chiavi exchange collegabili dipende dal tuo piano:
- **Free**: 1 chiave
- **Pro**: 3 chiavi
- **Premium**: numero illimitato

---

**D: Come cancello l'abbonamento?**
R: La cancellazione è gestita tramite Stripe. Vai su **Impostazioni → Abbonamento → Gestisci Abbonamento** per accedere al portale Stripe, oppure contatta il supporto. L'abbonamento resta attivo fino alla fine del periodo già pagato.

---

**D: I dati dell'analisi AI sono sicuri?**
R: La tua chiave API LLM (Anthropic o OpenAI) è cifrata con lo stesso sistema Fernet usato per le chiavi exchange. AurumGuard non memorizza i risultati delle analisi nel database. Le chiamate ai provider LLM vengono effettuate direttamente usando la tua chiave — il contenuto della chiamata è soggetto alla privacy policy del provider che hai scelto (Anthropic o OpenAI).

---

**D: Cosa significa "profilo di rischio" e come influenza la piattaforma?**
R: Il profilo di rischio (conservative / moderate / aggressive) viene usato come parametro di default dal Risk Engine durante la preparazione degli ordini. Un profilo conservativo applica soglie più restrittive su spread e edge minimi. Puoi modificarlo in qualsiasi momento da **Impostazioni → Profilo**.

---

**D: Posso usare AurumGuard senza collegare un exchange?**
R: Sì. Le funzionalità di analisi (CryptoDiscovery, WhaleIntelligence, Suggerimenti AI, Backtest, GoalPlanner) non richiedono chiavi exchange. Solo le funzionalità di esecuzione ordini e l'agente in modalità Live richiedono una chiave API exchange collegata.

---

**D: Il Backtest garantisce che la strategia funzionerà in futuro?**
R: No. I backtest mostrano come una strategia avrebbe performato su dati storici. Non garantiscono risultati futuri. I mercati crypto sono altamente volatili e non lineari — strategie che hanno funzionato in passato possono fallire in condizioni di mercato diverse.

---

**D: Cosa succede se l'agente autonomo perde più del massimo configurato?**
R: Il parametro **Max perdita giornaliera %** è uno stop automatico: quando la perdita accumulata nelle operazioni del giorno supera quella soglia, l'agente si blocca automaticamente e non esegue ulteriori operazioni fino al giorno seguente. Riceverai una notifica in-app.

---

*Guida mantenuta dal team AurumGuard. Per supporto tecnico o domande, apri una issue su https://github.com/ScientistMe/aurumguard/issues.*

---

> **Versione documento:** 1.0 | **Ultimo aggiornamento:** 2026-06-10 | **Lingua:** Italiano
