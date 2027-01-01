import 'dotenv/config';
import cors from 'cors';
import express from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';
import { WebSocket, WebSocketServer } from 'ws';
import { z } from 'zod';
import type {
  EngineStatusPayload,
  InitialStatePayload,
  OrchestratorSettings,
  ServerWsMessage,
  ServiceTelemetry,
} from './src/shared/types.ts';
import { isAuthEnforced, requireApiKey, verifyAccessKey } from './server/auth.ts';
import { getInstrumentSeed, SYMBOL_SET } from './server/instruments.ts';
import { MarketOrchestratorService } from './server/marketService.ts';
import { OpportunityQueue, toPillarSnapshot } from './server/opportunityRouter.ts';
import { PaperBroker } from './server/paperBroker.ts';
import { repository } from './server/repository.ts';
import { DEFAULT_SETTINGS } from './server/storage.ts';
import { TelegramService } from './server/telegramService.ts';

const PORT = Number(process.env.PORT ?? 3000);
const isProduction = process.env.NODE_ENV === 'production';
const backendOnly = process.env.BACKEND_ONLY === 'true';

// Build explicit CORS allowlist from FRONTEND_ORIGIN (never wildcard when auth is enforced)
const allowedOrigins = (process.env.FRONTEND_ORIGIN ?? '')
  .split(',')
  .map((o) => o.trim().replace(/\/+$/, ''))
  .filter(Boolean);

interface ClientSession {
  ws: WebSocket;
  symbol: string;
  authenticated: boolean;
}

const clients = new Set<ClientSession>();

function sendToClient(ws: WebSocket, message: ServerWsMessage): void {
  if (ws.readyState === WebSocket.OPEN) {
    ws.send(JSON.stringify(message));
  }
}

function broadcast(message: ServerWsMessage): void {
  const serialized = JSON.stringify(message);
  for (const client of clients) {
    if (client.authenticated && client.ws.readyState === WebSocket.OPEN) {
      client.ws.send(serialized);
    }
  }
}

function formatPythonHost(url?: string): string {
  if (!url) return '';
  try {
    return new URL(url).host;
  } catch {
    return 'URL invalide';
  }
}

// Runtime instances hydrated during start()
let settings: OrchestratorSettings = { ...DEFAULT_SETTINGS };
let paperBroker: PaperBroker;
let opportunityQueue: OpportunityQueue;
let telegramService: TelegramService;
let marketService: MarketOrchestratorService;
let opportunitiesDirty = false;
let paperDirty = false;

function persistNow(): void {
  const raw = paperBroker.getRawState();
  repository.scheduleSave({
    settings,
    ...raw,
    opportunities: opportunityQueue.getAll(),
    telegramLogs: telegramService.getLogs(),
  });
}

function buildEngineStatus(activeSymbol: string): EngineStatusPayload {
  const feed = marketService.getFeedTelemetry();
  const tgStatus = telegramService.getStatus();
  const persistence = repository.getStatus();
  const pythonUrl = process.env.PYTHON_QUANT_URL?.trim();
  const pendingOrdersCount = opportunityQueue.getPendingOrdersCount();
  const pendingTelegramCount = opportunityQueue.getPendingTelegramCount();
  const authEnforced = isAuthEnforced();

  const services: ServiceTelemetry[] = [
    {
      name: 'Ingestion & Volatility Scanner',
      role: 'Agrégation Crypto Futures (Binance WS/REST) & Forex Sessions',
      runtime: 'NODE_TS',
      status: feed.cryptoFeedMode === 'BINANCE_LIVE' ? 'ACTIVE' : 'FALLBACK',
      detail: feed.cryptoFeedNote,
      rateLabel: `${feed.activeMarketCount} paires actives`,
    },
    {
      name: 'Persistance Supabase PostgreSQL',
      role: 'Prisma ORM (pooler PgBouncer) + relais JSON en aperçu local',
      runtime: 'EXTERNAL_API',
      status:
        persistence.driver === 'PRISMA_SUPABASE'
          ? persistence.connected
            ? 'ACTIVE'
            : 'FALLBACK'
          : 'STANDBY',
      detail: persistence.note,
      rateLabel: persistence.driver === 'PRISMA_SUPABASE' ? 'PostgreSQL' : 'JSON local',
    },
    {
      name: 'Routeur de Gouvernance & Files',
      role: 'Validation ordres (Auto/Manuel) & signaux Telegram indépendants',
      runtime: 'NODE_TS',
      status: 'ACTIVE',
      detail: `Ordres: ${settings.orderValidationMode} (${settings.manualOrderUx}) · Telegram: ${settings.telegramDispatchMode}`,
      rateLabel: `${pendingOrdersCount} en attente`,
    },
    {
      name: 'Order Flow & Footprint Engine',
      role: 'Clusters Bid/Ask, POC, Imbalances diagonales & Absorption',
      runtime: 'NODE_TS',
      status: 'ACTIVE',
      detail: `Analyse continue sur ${feed.activeMarketCount} marchés (${settings.marketScope})`,
      rateLabel: `${feed.ticksProcessed.toLocaleString('fr-FR')} ticks`,
    },
    {
      name: 'Microservice Python Quant',
      role: 'FastAPI optionnel (CVD vectorisé, FVG, backtest quant)',
      runtime: 'PYTHON_FASTAPI',
      status: pythonUrl && settings.pythonQuantEnabled ? 'ACTIVE' : 'STANDBY',
      detail: pythonUrl
        ? `Endpoint configuré côté serveur (${formatPythonHost(pythonUrl)})`
        : 'Optionnel · Moteur Node.js tout-en-un actif sur Render',
      rateLabel: 'REST JSON',
    },
    {
      name: 'Dispatcher Alertes Telegram',
      role: 'API Telegram Bot officielle avec filtrage, file manuelle et cooldown',
      runtime: 'EXTERNAL_API',
      status: tgStatus.configured ? 'ACTIVE' : 'UNCONFIGURED',
      detail: tgStatus.configured
        ? 'Secrets serveur présents · Envoi réel actif'
        : 'Mode aperçu interne (définir TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID)',
      rateLabel: `${tgStatus.totalSent} envoyés · ${pendingTelegramCount} file`,
    },
    {
      name: 'Frontend Vercel & Sécurité',
      role: 'React/Vite découplé (VITE_API_URL / VITE_WS_URL) + clé API serveur',
      runtime: 'REACT_CLIENT',
      status: 'ACTIVE',
      detail: authEnforced
        ? 'Protection mono-utilisateur API_ACCESS_KEY active'
        : 'Mode aperçu ouvert (définir API_ACCESS_KEY sur Render)',
      rateLabel: `${clients.size} client(s)`,
    },
  ];

  return {
    serverTime: Date.now(),
    cryptoFeedMode: feed.cryptoFeedMode,
    cryptoFeedNote: feed.cryptoFeedNote,
    activeMarketCount: feed.activeMarketCount,
    marketScope: settings.marketScope,
    ticksProcessed: feed.ticksProcessed,
    connectedClients: clients.size,
    activeSymbol,
    pendingOrdersCount,
    pendingTelegramCount,
    authEnforced,
    persistence,
    telegram: tgStatus,
    services,
  };
}

// Validation schemas
const settingsSchema = z.object({
  horizon: z.enum(['SCALP_M1_M5', 'INTRADAY_M15_H1', 'MTF_H4_M5']).optional(),
  minConfluenceScore: z.number().min(40).max(95).optional(),
  defaultRiskPct: z.number().min(0.1).max(5).optional(),
  defaultLeverage: z.number().int().min(1).max(50).optional(),
  autoPaperExecution: z.boolean().optional(),
  orderValidationMode: z.enum(['AUTO', 'MANUAL']).optional(),
  manualOrderUx: z.enum(['QUEUE', 'BANNER', 'MODAL']).optional(),
  telegramDispatchMode: z.enum(['AUTO', 'MANUAL']).optional(),
  telegramCoupling: z.enum(['INDEPENDENT', 'ON_ORDER_APPROVAL', 'MANUAL_BUTTON']).optional(),
  marketScope: z.enum(['CORE_16', 'EXPANDED_28', 'DYNAMIC_TOP']).optional(),
  autoTelegramAlerts: z.boolean().optional(),
  telegramCooldownMinutes: z.number().int().min(1).max(60).optional(),
  telegramMarkets: z.array(z.enum(['CRYPTO', 'FOREX'])).min(1).optional(),
  telegramHorizons: z
    .array(z.enum(['SCALP_M1_M5', 'INTRADAY_M15_H1', 'MTF_H4_M5']))
    .min(1)
    .optional(),
  minSignalGrade: z.enum(['A+', 'A', 'B', 'WAIT']).optional(),
  pythonQuantEnabled: z.boolean().optional(),
});

const orderSchema = z.object({
  symbol: z.string().refine((s) => SYMBOL_SET.has(s), { message: 'Symbole non autorisé' }),
  side: z.enum(['LONG', 'SHORT']),
  stopLoss: z.number().positive(),
  takeProfit: z.number().positive(),
  tp1: z.number().positive().optional(),
  leverage: z.number().int().min(1).max(50).optional(),
  riskPct: z.number().min(0.1).max(5).optional(),
  reason: z.string().max(400).optional(),
});

const telegramTestSchema = z.object({
  symbol: z.string().refine((s) => SYMBOL_SET.has(s), { message: 'Symbole invalide' }).optional(),
});

const app = express();
app.set('trust proxy', 1);

// Strict CORS configuration for Vercel -> Render communication
app.use(
  cors({
    origin: (origin, callback) => {
      // Allow same-origin / server-to-server / curl requests without Origin header
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, '');
      if (allowedOrigins.length > 0) {
        if (allowedOrigins.includes(normalized)) {
          callback(null, true);
        } else {
          callback(new Error('Origine non autorisée par la politique CORS.'));
        }
        return;
      }
      // In local/preview mode (when FRONTEND_ORIGIN is not set), allow same-host/localhost
      if (
        normalized.startsWith('http://localhost:') ||
        normalized.startsWith('http://127.0.0.1:') ||
        !isProduction
      ) {
        callback(null, true);
        return;
      }
      callback(new Error('Configurez FRONTEND_ORIGIN sur Render pour autoriser Vercel.'));
    },
    credentials: true,
    allowedHeaders: ['Content-Type', 'Authorization'],
    methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE', 'OPTIONS'],
  }),
);

app.use(express.json({ limit: '64kb' }));

// Public endpoints (Render health check & frontend auth probe)
app.get('/api/health', (_req, res) => {
  res.json({
    ok: true,
    mode: marketService ? marketService.getFeedTelemetry().cryptoFeedMode : 'STARTING',
    persistence: repository.getStatus().driver,
    authEnforced: isAuthEnforced(),
  });
});

app.get('/api/auth/status', (_req, res) => {
  res.json({
    authRequired: isAuthEnforced(),
    persistence: repository.getStatus(),
  });
});

// Verify a submitted key cleanly without modifying state
app.post('/api/auth/verify', (req, res) => {
  if (!isAuthEnforced()) {
    res.json({ ok: true, authRequired: false });
    return;
  }
  const provided = typeof req.body?.key === 'string' ? req.body.key : '';
  if (!verifyAccessKey(provided)) {
    res.status(401).json({ ok: false, error: 'Clé API_ACCESS_KEY invalide.' });
    return;
  }
  res.json({ ok: true, authRequired: true });
});

// Protect all operational API routes when API_ACCESS_KEY is configured
app.use('/api', (req, res, next) => {
  if (req.path === '/health' || req.path === '/auth/status' || req.path === '/auth/verify') {
    next();
    return;
  }
  requireApiKey(req, res, next);
});

app.get('/api/state', (req, res) => {
  const requestedSymbol =
    typeof req.query.symbol === 'string' && SYMBOL_SET.has(req.query.symbol)
      ? req.query.symbol
      : 'SOLUSDT';
  const detail = marketService.getDetail(requestedSymbol)!;
  const payload: InitialStatePayload = {
    instruments: marketService.getAllInstruments(),
    detail,
    settings,
    paper: paperBroker.getState(),
    opportunities: opportunityQueue.getAll(),
    telegramLogs: telegramService.getLogs(),
    engine: buildEngineStatus(requestedSymbol),
  };
  res.json(payload);
});

app.post('/api/settings', (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Paramètres invalides', details: parsed.error.flatten() });
    return;
  }

  const prevHorizon = settings.horizon;
  const next = { ...settings, ...parsed.data };

  if (parsed.data.orderValidationMode !== undefined) {
    next.autoPaperExecution = parsed.data.orderValidationMode === 'AUTO';
  } else if (parsed.data.autoPaperExecution !== undefined) {
    next.orderValidationMode = parsed.data.autoPaperExecution ? 'AUTO' : 'MANUAL';
  }

  settings = next;

  if (parsed.data.horizon && parsed.data.horizon !== prevHorizon) {
    marketService.rebuildForHorizon();
  }
  persistNow();
  broadcast({ type: 'settings:updated', payload: settings });

  for (const client of clients) {
    if (!client.authenticated) continue;
    const detail = marketService.getDetail(client.symbol);
    if (detail) sendToClient(client.ws, { type: 'symbol:detail', payload: detail });
  }
  broadcast({
    type: 'market:ticks',
    payload: {
      instruments: marketService.getAllInstruments(),
      engine: buildEngineStatus('SOLUSDT'),
    },
  });

  res.json({ settings });
});

app.post('/api/orders', (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Requête d’ordre invalide', details: parsed.error.flatten() });
    return;
  }

  const detail = marketService.getDetail(parsed.data.symbol);
  if (!detail) {
    res.status(404).json({ error: 'Instrument introuvable' });
    return;
  }

  const result = paperBroker.openOrder({
    symbol: detail.instrument.symbol,
    assetClass: detail.instrument.assetClass,
    side: parsed.data.side,
    entryPrice: detail.instrument.price,
    stopLoss: parsed.data.stopLoss,
    takeProfit: parsed.data.takeProfit,
    tp1: parsed.data.tp1,
    leverage: parsed.data.leverage ?? settings.defaultLeverage,
    riskPct: parsed.data.riskPct ?? settings.defaultRiskPct,
    confluenceScore: detail.confluence.totalScore,
    horizon: settings.horizon,
    source: 'MANUAL',
    validationMode: 'MANUAL_DIRECT',
    pillarSnapshot: toPillarSnapshot(detail.confluence),
    triggers: detail.confluence.triggers,
    reason: parsed.data.reason?.trim() || detail.confluence.narrative,
  });

  if (result.error || !result.position) {
    res.status(400).json({ error: result.error ?? 'Impossible d’ouvrir la position' });
    return;
  }

  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: 'paper:update', payload: paper });
  if (settings.telegramCoupling === 'ON_ORDER_APPROVAL' || settings.telegramDispatchMode === 'AUTO') {
    void telegramService.dispatchAlert(detail.instrument, detail.confluence, 'ORDER_OPENED');
  }

  res.status(201).json({ position: result.position, paper });
});

app.post('/api/opportunities/:id/approve', async (req, res) => {
  const id = String(req.params.id ?? '');
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: 'Opportunité introuvable' });
    return;
  }
  if (opp.orderStatus !== 'PENDING') {
    res.status(409).json({ error: `Opportunité déjà traitée (${opp.orderStatus}).` });
    return;
  }

  const detail = marketService.getDetail(opp.symbol);
  const entryPrice = detail ? detail.instrument.price : opp.entryPrice;
  const dist = Math.abs(opp.entryPrice - opp.stopLoss);
  const rewardDist = Math.abs(opp.tp2 - opp.entryPrice);
  const stopLoss = opp.direction === 'LONG' ? entryPrice - dist : entryPrice + dist;
  const takeProfit = opp.direction === 'LONG' ? entryPrice + rewardDist : entryPrice - rewardDist;

  const result = paperBroker.openOrder({
    symbol: opp.symbol,
    assetClass: opp.assetClass,
    side: opp.direction,
    entryPrice,
    stopLoss: Number(stopLoss.toFixed(opp.decimals)),
    takeProfit: Number(takeProfit.toFixed(opp.decimals)),
    tp1: opp.tp1,
    leverage: settings.defaultLeverage,
    riskPct: settings.defaultRiskPct,
    confluenceScore: opp.score,
    horizon: opp.horizon,
    source: 'MANUAL',
    validationMode: 'MANUAL_APPROVED',
    pillarSnapshot: opp.pillarSnapshot,
    triggers: opp.triggers,
    reason: opp.narrative,
  });

  if (result.error || !result.position) {
    res.status(400).json({ error: result.error ?? 'Impossible d’ouvrir l’ordre.' });
    return;
  }

  opportunityQueue.markOrderStatus(id, 'APPROVED', 'Approuvé manuellement depuis le Radar');

  if (settings.telegramCoupling === 'ON_ORDER_APPROVAL') {
    const entry = await telegramService.dispatchOpportunityAlert(opp, 'ORDER_OPENED');
    opportunityQueue.markTelegramStatus(id, entry.status === 'SENT' ? 'SENT' : 'PREVIEW');
  }

  persistNow();
  const paper = paperBroker.getState();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: 'paper:update', payload: paper });
  broadcast({ type: 'opportunities:update', payload: opportunities });
  res.json({ position: result.position, paper, opportunities });
});

app.post('/api/opportunities/:id/reject', (req, res) => {
  const id = String(req.params.id ?? '');
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: 'Opportunité introuvable' });
    return;
  }
  if (opp.orderStatus !== 'PENDING') {
    res.status(409).json({ error: `Opportunité déjà traitée (${opp.orderStatus}).` });
    return;
  }

  const note =
    typeof req.body?.note === 'string' && req.body.note.trim()
      ? req.body.note.trim().slice(0, 180)
      : 'Rejeté manuellement par le trader';

  opportunityQueue.markOrderStatus(id, 'REJECTED', note);
  paperBroker.recordRejectedOpportunity({
    symbol: opp.symbol,
    assetClass: opp.assetClass,
    side: opp.direction,
    entryPrice: opp.entryPrice,
    stopLoss: opp.stopLoss,
    takeProfit: opp.tp2,
    confluenceScore: opp.score,
    horizon: opp.horizon,
    pillarSnapshot: opp.pillarSnapshot,
    triggers: opp.triggers,
    note,
  });

  persistNow();
  const paper = paperBroker.getState();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: 'paper:update', payload: paper });
  broadcast({ type: 'opportunities:update', payload: opportunities });
  res.json({ ok: true, paper, opportunities });
});

app.post('/api/opportunities/:id/telegram/send', async (req, res) => {
  const id = String(req.params.id ?? '');
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: 'Opportunité introuvable' });
    return;
  }
  const entry = await telegramService.dispatchOpportunityAlert(opp, 'MANUAL_APPROVED');
  opportunityQueue.markTelegramStatus(id, entry.status === 'SENT' ? 'SENT' : 'PREVIEW');
  persistNow();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: 'opportunities:update', payload: opportunities });
  res.json({ entry, opportunities });
});

app.post('/api/opportunities/:id/telegram/dismiss', (req, res) => {
  const id = String(req.params.id ?? '');
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: 'Opportunité introuvable' });
    return;
  }
  opportunityQueue.markTelegramStatus(id, 'DISMISSED');
  persistNow();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: 'opportunities:update', payload: opportunities });
  res.json({ ok: true, opportunities });
});

app.post('/api/positions/:id/close', (req, res) => {
  const id = String(req.params.id ?? '');
  const result = paperBroker.closePosition(id);
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: 'paper:update', payload: paper });
  res.json({ closed: result.closed, paper });
});

app.post('/api/positions/:id/be', (req, res) => {
  const id = String(req.params.id ?? '');
  const result = paperBroker.moveToBreakEven(id);
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: 'paper:update', payload: paper });
  res.json({ ok: true, paper });
});

app.post('/api/paper/reset', (_req, res) => {
  paperBroker.reset(100_000);
  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: 'paper:update', payload: paper });
  res.json({ ok: true, paper });
});

app.post('/api/telegram/test', async (req, res) => {
  const parsed = telegramTestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: 'Symbole invalide pour le test Telegram' });
    return;
  }
  const symbol = parsed.data.symbol ?? 'SOLUSDT';
  const detail = marketService.getDetail(symbol);
  if (!detail) {
    res.status(404).json({ error: 'Instrument introuvable' });
    return;
  }
  const entry = await telegramService.dispatchAlert(
    detail.instrument,
    detail.confluence,
    'MANUAL_TEST',
  );
  res.json({ entry, status: telegramService.getStatus() });
});

app.get('/api/python/contract', (req, res) => {
  const symbol =
    typeof req.query.symbol === 'string' && SYMBOL_SET.has(req.query.symbol)
      ? req.query.symbol
      : 'SOLUSDT';
  const detail = marketService.getDetail(symbol)!;
  res.json({
    schema: 'apexflow.quant.v1',
    symbol: detail.symbol,
    horizon: settings.horizon,
    candles: detail.candles.slice(-20).map((c) => ({
      time: c.time,
      open: c.open,
      high: c.high,
      low: c.low,
      close: c.close,
      volume: c.volume,
      delta: c.delta,
      cvd: c.cvd,
    })),
    order_book_imbalance_pct: detail.orderBook.imbalancePct,
    python_endpoint_env: 'PYTHON_QUANT_URL',
  });
});

void getInstrumentSeed;

const server = http.createServer(app);
const wss = new WebSocketServer({ server, path: '/ws' });

function sendInitialSync(session: ClientSession): void {
  const detail = marketService.getDetail(session.symbol)!;
  sendToClient(session.ws, {
    type: 'init',
    payload: {
      instruments: marketService.getAllInstruments(),
      detail,
      settings,
      paper: paperBroker.getState(),
      opportunities: opportunityQueue.getAll(),
      telegramLogs: telegramService.getLogs(),
      engine: buildEngineStatus(session.symbol),
    },
  });
}

wss.on('connection', (ws) => {
  const enforced = isAuthEnforced();
  const session: ClientSession = {
    ws,
    symbol: 'SOLUSDT',
    authenticated: !enforced,
  };
  clients.add(session);

  if (session.authenticated) {
    sendInitialSync(session);
  } else {
    sendToClient(ws, { type: 'auth:required' });
  }

  ws.on('message', (raw) => {
    try {
      const msg = JSON.parse(raw.toString()) as {
        type?: string;
        token?: string;
        symbol?: string;
      };

      if (msg.type === 'auth') {
        if (verifyAccessKey(msg.token)) {
          session.authenticated = true;
          sendToClient(ws, { type: 'auth:ok' });
          sendInitialSync(session);
        } else {
          sendToClient(ws, { type: 'error', payload: { message: 'Clé d’accès invalide.' } });
          ws.close(1008, 'Unauthorized');
        }
        return;
      }

      if (!session.authenticated) {
        sendToClient(ws, { type: 'auth:required' });
        return;
      }

      if (
        msg.type === 'subscribe:symbol' &&
        typeof msg.symbol === 'string' &&
        SYMBOL_SET.has(msg.symbol)
      ) {
        session.symbol = msg.symbol;
        const nextDetail = marketService.getDetail(session.symbol);
        if (nextDetail) {
          sendToClient(ws, { type: 'symbol:detail', payload: nextDetail });
        }
      } else if (msg.type === 'request:sync') {
        sendInitialSync(session);
      }
    } catch {
      sendToClient(ws, { type: 'error', payload: { message: 'Message WebSocket invalide' } });
    }
  });

  ws.on('close', () => {
    clients.delete(session);
  });
});

let engineLoop: ReturnType<typeof setInterval> | null = null;

async function start(): Promise<void> {
  // Hydrate state from Supabase PostgreSQL (Prisma) or local JSON fallback
  const persisted = await repository.loadInitialState();
  settings = persisted.settings;

  paperBroker = new PaperBroker({
    balanceUsd: persisted.balanceUsd,
    startingBalanceUsd: persisted.startingBalanceUsd,
    peakEquityUsd: persisted.peakEquityUsd,
    maxDrawdownPct: persisted.maxDrawdownPct,
    positions: persisted.positions,
    history: persisted.history,
    executionLog: persisted.executionLog,
  });

  opportunityQueue = new OpportunityQueue(persisted.opportunities);

  telegramService = new TelegramService(
    persisted.telegramLogs,
    (entry, status) => {
      broadcast({ type: 'telegram:log', payload: { entry, status } });
      persistNow();
    },
    () => opportunityQueue.getPendingTelegramCount(),
  );

  marketService = new MarketOrchestratorService(
    () => settings,
    () => paperBroker.getState().stats.equityUsd,
    (instrument, confluence) => {
      const opp = opportunityQueue.registerCandidate(instrument, confluence, settings);
      if (!opp) return;

      opportunitiesDirty = true;

      if (settings.orderValidationMode === 'AUTO' && paperBroker.canAutoOpen(instrument.symbol)) {
        const result = paperBroker.openOrder({
          symbol: instrument.symbol,
          assetClass: instrument.assetClass,
          side: opp.direction,
          entryPrice: opp.entryPrice,
          stopLoss: opp.stopLoss,
          takeProfit: opp.tp2,
          tp1: opp.tp1,
          leverage: settings.defaultLeverage,
          riskPct: settings.defaultRiskPct,
          confluenceScore: opp.score,
          horizon: opp.horizon,
          source: 'AUTO_ENGINE',
          validationMode: 'AUTO',
          pillarSnapshot: opp.pillarSnapshot,
          triggers: opp.triggers,
          reason: opp.narrative,
        });

        if (result.position) {
          opportunityQueue.markOrderStatus(
            opp.id,
            'AUTO_OPENED',
            'Exécuté automatiquement par l’orchestrateur',
          );
          paperDirty = true;
        }
      }

      if (settings.telegramDispatchMode === 'AUTO') {
        if (telegramService.canAutoAlert(instrument, confluence, settings)) {
          void telegramService.dispatchOpportunityAlert(opp, 'AUTO_SIGNAL').then((entry) => {
            opportunityQueue.markTelegramStatus(
              opp.id,
              entry.status === 'SENT' ? 'AUTO_SENT' : 'PREVIEW',
            );
            broadcast({ type: 'opportunities:update', payload: opportunityQueue.getAll() });
            persistNow();
          });
        }
      } else if (
        settings.telegramCoupling === 'ON_ORDER_APPROVAL' &&
        opp.orderStatus === 'AUTO_OPENED'
      ) {
        void telegramService.dispatchOpportunityAlert(opp, 'ORDER_OPENED').then((entry) => {
          opportunityQueue.markTelegramStatus(
            opp.id,
            entry.status === 'SENT' ? 'SENT' : 'PREVIEW',
          );
          broadcast({ type: 'opportunities:update', payload: opportunityQueue.getAll() });
          persistNow();
        });
      }
    },
  );

  engineLoop = setInterval(() => {
    opportunitiesDirty = false;
    paperDirty = false;

    marketService.stepSimulationTick();
    if (opportunityQueue.expireStale()) opportunitiesDirty = true;
    if (paperBroker.updateMarksAndEvaluate(marketService.getPriceMap())) paperDirty = true;

    const authedCount = Array.from(clients).filter((c) => c.authenticated).length;
    if (authedCount > 0) {
      broadcast({
        type: 'market:ticks',
        payload: {
          instruments: marketService.getAllInstruments(),
          engine: buildEngineStatus('SOLUSDT'),
        },
      });
      for (const client of clients) {
        if (!client.authenticated) continue;
        const detail = marketService.getDetail(client.symbol);
        if (detail) sendToClient(client.ws, { type: 'symbol:detail', payload: detail });
      }
      if (opportunitiesDirty) {
        broadcast({ type: 'opportunities:update', payload: opportunityQueue.getAll() });
      }
      if (paperDirty) {
        broadcast({ type: 'paper:update', payload: paperBroker.getState() });
      }
    }

    if (opportunitiesDirty || paperDirty) {
      persistNow();
    }
  }, 1200);

  if (backendOnly) {
    app.get('/', (_req, res) => {
      res.json({
        service: 'apexflow-backend',
        status: 'running',
        persistence: repository.getStatus().driver,
      });
    });
  } else if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.resolve(distDir, 'index.html'));
    });
  }

  server.listen(PORT, '0.0.0.0', () => {
    console.log(
      `ApexFlow server listening on :${PORT} [db=${repository.getStatus().driver}, auth=${isAuthEnforced()}]`,
    );
    void marketService.connectLiveCryptoFeeds();
  });
}

async function shutdown(): Promise<void> {
  if (engineLoop) clearInterval(engineLoop);
  if (marketService) marketService.dispose();
  await repository.disconnect();
  server.close(() => process.exit(0));
}

process.on('SIGTERM', () => {
  void shutdown();
});
process.on('SIGINT', () => {
  void shutdown();
});

void start();
