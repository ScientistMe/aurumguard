/**
 * Guided tour via driver.js — highlight components with step-by-step explanations.
 * Auto-starts on first login (localStorage flag). Can be re-triggered from Settings.
 */
import { useCallback } from 'react'
import { driver } from 'driver.js'
import 'driver.js/dist/driver.css'

const TOUR_KEY = 'ag_tour_seen'

type TourStep = {
  element: string
  title: string
  description: string
}

const STEPS_BY_LANG: Record<string, TourStep[]> = {
  it: [
    {
      element: '#tour-logo',
      title: '👋 Benvenuto in AurumGuard',
      description: 'La piattaforma AI per l\'analisi del mercato crypto. Segnali intelligenti, obiettivi finanziari e agenti autonomi — tutto sotto il tuo controllo.',
    },
    {
      element: '#tour-nav',
      title: '🧭 Navigazione',
      description: 'Da qui puoi accedere a tutte le sezioni: Dashboard, Ordini, Segnali, Obiettivi, Agent AI e Analisi AI. Le sezioni grigie richiedono un piano superiore.',
    },
    {
      element: '#tour-dashboard',
      title: '📊 Dashboard',
      description: 'Il centro di comando: KPI del portafoglio, variazioni giornaliere, ordini attivi e segnali recenti. Tutto a colpo d\'occhio.',
    },
    {
      element: '#tour-signals',
      title: '📡 Segnali Crypto',
      description: 'CryptoDiscovery analizza automaticamente i top coin per score composito (prezzo, volume, market cap). WhaleIntelligence traccia i movimenti delle "balene".',
    },
    {
      element: '#tour-orders',
      title: '📋 Ordini — Flusso Sicuro',
      description: 'Ogni ordine passa da due fasi: PREPARE (analisi del rischio) → CONFIRM (invio all\'exchange). Nessun ordine viene mai inviato senza la tua conferma esplicita. Conformità EU MiCA.',
    },
    {
      element: '#tour-agent',
      title: '🤖 Agente Autonomo',
      description: 'Crea policy con i tuoi parametri (simboli, budget, limiti di perdita). L\'agente opera entro questi limiti. Modalità DRY RUN per testare senza rischi, LIVE per operazioni reali.',
    },
    {
      element: '#tour-ai-analysis',
      title: '✨ Analisi AI',
      description: 'Collega la tua chiave Anthropic o OpenAI (BYOK). L\'AI analizza i dati di mercato reali e produce segnali strutturati con rationale. La tua chiave è cifrata a riposo.',
    },
    {
      element: '#tour-tier',
      title: '⭐ Piano Attivo',
      description: 'Il tuo piano corrente e le funzioni disponibili. Passa a PRO ($29/mese) per agenti e analisi AI, o a PREMIUM ($99/mese) per ordini live e agente autonomo reale.',
    },
  ],
  en: [
    {
      element: '#tour-logo',
      title: '👋 Welcome to AurumGuard',
      description: 'The AI platform for crypto market analysis. Smart signals, financial goals, and autonomous agents — all under your control.',
    },
    {
      element: '#tour-nav',
      title: '🧭 Navigation',
      description: 'Access all sections from here: Dashboard, Orders, Signals, Goals, AI Agent and AI Analysis. Greyed-out sections require a higher plan.',
    },
    {
      element: '#tour-dashboard',
      title: '📊 Dashboard',
      description: 'Your command center: portfolio KPIs, daily changes, active orders, and recent signals — all at a glance.',
    },
    {
      element: '#tour-signals',
      title: '📡 Crypto Signals',
      description: 'CryptoDiscovery automatically scores the top coins (price, volume, market cap). WhaleIntelligence tracks large-wallet movements.',
    },
    {
      element: '#tour-orders',
      title: '📋 Orders — Safe Flow',
      description: 'Every order goes through two phases: PREPARE (risk analysis) → CONFIRM (send to exchange). Nothing is sent without your explicit confirmation. EU MiCA compliant.',
    },
    {
      element: '#tour-agent',
      title: '🤖 Autonomous Agent',
      description: 'Create policies with your parameters (symbols, budget, loss limits). The agent acts within those bounds. DRY RUN mode to test risk-free, LIVE for real operations.',
    },
    {
      element: '#tour-ai-analysis',
      title: '✨ AI Analysis',
      description: 'Connect your Anthropic or OpenAI key (BYOK). The AI analyzes real market data and produces structured signals with rationale. Your key is encrypted at rest.',
    },
    {
      element: '#tour-tier',
      title: '⭐ Active Plan',
      description: 'Your current plan and available features. Upgrade to PRO ($29/mo) for agents and AI analysis, or PREMIUM ($99/mo) for live orders and real autonomous agent.',
    },
  ],
  de: [
    {
      element: '#tour-logo',
      title: '👋 Willkommen bei AurumGuard',
      description: 'Die KI-Plattform für Krypto-Marktanalyse. Intelligente Signale, Finanzziele und autonome Agenten — alles unter Ihrer Kontrolle.',
    },
    { element: '#tour-nav', title: '🧭 Navigation', description: 'Greifen Sie von hier auf alle Bereiche zu. Ausgegraute Bereiche erfordern einen höheren Plan.' },
    { element: '#tour-dashboard', title: '📊 Dashboard', description: 'Ihr Kommandozentrum: Portfolio-KPIs, Tagesveränderungen, aktive Aufträge und aktuelle Signale.' },
    { element: '#tour-signals', title: '📡 Krypto-Signale', description: 'CryptoDiscovery bewertet automatisch Top-Coins. WhaleIntelligence verfolgt Großanleger-Bewegungen.' },
    { element: '#tour-orders', title: '📋 Aufträge — Sicherer Ablauf', description: 'Jeder Auftrag durchläuft zwei Phasen: VORBEREITEN → BESTÄTIGEN. Kein Auftrag wird ohne Ihre explizite Bestätigung gesendet. EU MiCA konform.' },
    { element: '#tour-agent', title: '🤖 Autonomer Agent', description: 'Erstellen Sie Richtlinien mit Ihren Parametern. DRY RUN zum risikofreien Testen, LIVE für echte Operationen.' },
    { element: '#tour-ai-analysis', title: '✨ KI-Analyse', description: 'Verbinden Sie Ihren Anthropic- oder OpenAI-Schlüssel (BYOK). Die KI analysiert echte Marktdaten.' },
    { element: '#tour-tier', title: '⭐ Aktiver Plan', description: 'Ihr aktueller Plan. Upgrade auf PRO (29$/Monat) oder PREMIUM (99$/Monat).' },
  ],
  fr: [
    {
      element: '#tour-logo',
      title: '👋 Bienvenue sur AurumGuard',
      description: 'La plateforme IA pour l\'analyse du marché crypto. Signaux intelligents, objectifs financiers et agents autonomes.',
    },
    { element: '#tour-nav', title: '🧭 Navigation', description: 'Accédez à toutes les sections. Les sections grisées nécessitent un plan supérieur.' },
    { element: '#tour-dashboard', title: '📊 Tableau de bord', description: 'Votre centre de commande: KPIs du portefeuille, variations journalières, ordres actifs.' },
    { element: '#tour-signals', title: '📡 Signaux Crypto', description: 'CryptoDiscovery analyse les meilleurs coins. WhaleIntelligence suit les mouvements des baleines.' },
    { element: '#tour-orders', title: '📋 Ordres — Flux Sécurisé', description: 'Chaque ordre passe par deux phases: PRÉPARER → CONFIRMER. Rien n\'est envoyé sans votre confirmation. Conforme EU MiCA.' },
    { element: '#tour-agent', title: '🤖 Agent Autonome', description: 'Créez des politiques avec vos paramètres. Mode DRY RUN pour tester, LIVE pour les opérations réelles.' },
    { element: '#tour-ai-analysis', title: '✨ Analyse IA', description: 'Connectez votre clé Anthropic ou OpenAI (BYOK). L\'IA analyse les données de marché réelles.' },
    { element: '#tour-tier', title: '⭐ Plan Actif', description: 'Votre plan actuel. Passez à PRO (29$/mois) ou PREMIUM (99$/mois).' },
  ],
  es: [
    {
      element: '#tour-logo',
      title: '👋 Bienvenido a AurumGuard',
      description: 'La plataforma de IA para el análisis del mercado cripto. Señales inteligentes, objetivos financieros y agentes autónomos.',
    },
    { element: '#tour-nav', title: '🧭 Navegación', description: 'Accede a todas las secciones. Las secciones en gris requieren un plan superior.' },
    { element: '#tour-dashboard', title: '📊 Panel de Control', description: 'Tu centro de mando: KPIs del portafolio, variaciones diarias, órdenes activas.' },
    { element: '#tour-signals', title: '📡 Señales Cripto', description: 'CryptoDiscovery puntúa las mejores monedas. WhaleIntelligence rastrea movimientos de ballenas.' },
    { element: '#tour-orders', title: '📋 Órdenes — Flujo Seguro', description: 'Cada orden pasa por dos fases: PREPARAR → CONFIRMAR. Nada se envía sin tu confirmación. Cumple con EU MiCA.' },
    { element: '#tour-agent', title: '🤖 Agente Autónomo', description: 'Crea políticas con tus parámetros. DRY RUN para probar sin riesgos, LIVE para operaciones reales.' },
    { element: '#tour-ai-analysis', title: '✨ Análisis IA', description: 'Conecta tu clave Anthropic u OpenAI (BYOK). La IA analiza datos de mercado reales.' },
    { element: '#tour-tier', title: '⭐ Plan Activo', description: 'Tu plan actual. Actualiza a PRO ($29/mes) o PREMIUM ($99/mes).' },
  ],
  ru: [
    {
      element: '#tour-logo',
      title: '👋 Добро пожаловать в AurumGuard',
      description: 'AI-платформа для анализа крипторынка. Умные сигналы, финансовые цели и автономные агенты.',
    },
    { element: '#tour-nav', title: '🧭 Навигация', description: 'Доступ ко всем разделам. Серые разделы требуют более высокого тарифа.' },
    { element: '#tour-dashboard', title: '📊 Дашборд', description: 'Командный центр: KPI портфеля, дневные изменения, активные ордера.' },
    { element: '#tour-signals', title: '📡 Крипто-сигналы', description: 'CryptoDiscovery автоматически оценивает топ-монеты. WhaleIntelligence отслеживает движения китов.' },
    { element: '#tour-orders', title: '📋 Ордера — Безопасный поток', description: 'Каждый ордер проходит два этапа: ПОДГОТОВИТЬ → ПОДТВЕРДИТЬ. Ничего не отправляется без явного подтверждения.' },
    { element: '#tour-agent', title: '🤖 Автономный агент', description: 'Создайте политики с вашими параметрами. DRY RUN для тестирования, LIVE для реальных операций.' },
    { element: '#tour-ai-analysis', title: '✨ AI-анализ', description: 'Подключите ключ Anthropic или OpenAI (BYOK). AI анализирует реальные рыночные данные.' },
    { element: '#tour-tier', title: '⭐ Активный план', description: 'Ваш текущий план. Обновитесь до PRO ($29/мес) или PREMIUM ($99/мес).' },
  ],
  ja: [
    {
      element: '#tour-logo',
      title: '👋 AurumGuardへようこそ',
      description: '仮想通貨市場分析のAIプラットフォーム。スマートシグナル、財務目標、自律エージェント。',
    },
    { element: '#tour-nav', title: '🧭 ナビゲーション', description: 'すべてのセクションにアクセスできます。グレーアウトされたセクションは上位プランが必要です。' },
    { element: '#tour-dashboard', title: '📊 ダッシュボード', description: 'コマンドセンター：ポートフォリオKPI、日次変動、アクティブな注文。' },
    { element: '#tour-signals', title: '📡 クリプトシグナル', description: 'CryptoDiscoveryがトップコインを自動評価。WhaleIntelligenceが大口投資家の動きを追跡。' },
    { element: '#tour-orders', title: '📋 注文 — 安全なフロー', description: '各注文は2フェーズ：PREPARE → CONFIRM。明示的な確認なしには何も送信されません。' },
    { element: '#tour-agent', title: '🤖 自律エージェント', description: 'パラメータを設定してポリシーを作成。DRY RUNでリスクなくテスト、LIVEで実際の取引。' },
    { element: '#tour-ai-analysis', title: '✨ AI分析', description: 'AnthropicまたはOpenAIキーを接続（BYOK）。AIがリアルな市場データを分析。' },
    { element: '#tour-tier', title: '⭐ アクティブプラン', description: '現在のプラン。PRO（月$29）またはPREMIUM（月$99）にアップグレード。' },
  ],
  zh: [
    {
      element: '#tour-logo',
      title: '👋 欢迎来到 AurumGuard',
      description: '加密货币市场分析AI平台。智能信号、财务目标和自主代理。',
    },
    { element: '#tour-nav', title: '🧭 导航', description: '从这里访问所有功能。灰色部分需要更高级别的订阅计划。' },
    { element: '#tour-dashboard', title: '📊 仪表板', description: '您的指挥中心：投资组合KPI、日涨跌幅、活跃订单和最新信号。' },
    { element: '#tour-signals', title: '📡 加密信号', description: 'CryptoDiscovery自动评分顶级币种。WhaleIntelligence追踪大额持仓变动。' },
    { element: '#tour-orders', title: '📋 订单 — 安全流程', description: '每个订单经过两个阶段：准备 → 确认。没有您的明确确认，任何内容都不会发送。符合EU MiCA。' },
    { element: '#tour-agent', title: '🤖 自主代理', description: '使用您的参数创建策略。DRY RUN模式无风险测试，LIVE模式实盘操作。' },
    { element: '#tour-ai-analysis', title: '✨ AI分析', description: '连接您的Anthropic或OpenAI密钥（BYOK）。AI分析真实市场数据并产生信号。' },
    { element: '#tour-tier', title: '⭐ 当前计划', description: '您的当前计划。升级到PRO（$29/月）或PREMIUM（$99/月）。' },
  ],
}

function getSteps(lang: string): TourStep[] {
  const base = lang.split('-')[0].toLowerCase()
  return STEPS_BY_LANG[base] ?? STEPS_BY_LANG['en']
}

export function useTour() {
  const start = useCallback((lang = 'it') => {
    const steps = getSteps(lang)

    const driverObj = driver({
      showProgress: true,
      showButtons: ['next', 'previous', 'close'],
      nextBtnText: lang === 'it' ? 'Avanti →' : lang === 'de' ? 'Weiter →' : lang === 'fr' ? 'Suivant →' : lang === 'es' ? 'Siguiente →' : 'Next →',
      prevBtnText: lang === 'it' ? '← Indietro' : lang === 'de' ? '← Zurück' : lang === 'fr' ? '← Précédent' : lang === 'es' ? '← Anterior' : '← Back',
      doneBtnText: lang === 'it' ? 'Inizia!' : lang === 'de' ? 'Los geht\'s!' : lang === 'fr' ? 'C\'est parti!' : lang === 'es' ? '¡Empezar!' : 'Let\'s go!',
      progressText: `{current} / {total}`,
      popoverClass: 'ag-tour-popover',
      onDestroyed: () => {
        localStorage.setItem(TOUR_KEY, 'true')
      },
      steps: steps.map(s => ({
        element: s.element,
        popover: {
          title: s.title,
          description: s.description,
          side: 'right' as const,
          align: 'start' as const,
        },
      })),
    })

    driverObj.drive()
  }, [])

  const hasSeenTour = () => localStorage.getItem(TOUR_KEY) === 'true'
  const resetTour   = () => localStorage.removeItem(TOUR_KEY)

  return { start, hasSeenTour, resetTour }
}
