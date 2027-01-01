export type AssetClass = 'CRYPTO' | 'FOREX';

export type HorizonMode = 'SCALP_M1_M5' | 'INTRADAY_M15_H1' | 'MTF_H4_M5';

export type DirectionBias = 'LONG' | 'SHORT' | 'NEUTRAL';

export type FeedSource = 'BINANCE_LIVE' | 'SYNTHETIC_INSTITUTIONAL' | 'FOREX_SESSION_ENGINE';

export type SignalStrength = 'A+' | 'A' | 'B' | 'WAIT';

export type OrderValidationMode = 'AUTO' | 'MANUAL';
export type ManualOrderUx = 'QUEUE' | 'BANNER' | 'MODAL';
export type TelegramDispatchMode = 'AUTO' | 'MANUAL';
export type TelegramCoupling = 'INDEPENDENT' | 'ON_ORDER_APPROVAL' | 'MANUAL_BUTTON';
export type MarketScope = 'CORE_16' | 'EXPANDED_28' | 'DYNAMIC_TOP';
export type ValidationOrigin = 'AUTO' | 'MANUAL_APPROVED' | 'MANUAL_DIRECT';

export interface MarketInstrument {
  symbol: string;
  label: string;
  assetClass: AssetClass;
  baseAsset: string;
  quoteAsset: string;
  decimals: number;
  tickSize: number;
  contractSize: number;
  price: number;
  change24hPct: number;
  atrPct: number;
  volume24hUsd: number;
  spreadBps: number;
  fundingRatePct?: number;
  openInterestUsd?: number;
  feedSource: FeedSource;
  htfBias: DirectionBias;
  confluenceScore: number;
  signalDirection: DirectionBias;
  signalGrade: SignalStrength;
  killzoneActive: boolean;
  killzoneName: string;
  cvdSlope: 'RISING' | 'FALLING' | 'FLAT';
  cvdDivergence: 'BULLISH' | 'BEARISH' | 'NONE';
  domImbalancePct: number;
  lastUpdated: number;
  isCore?: boolean;
  isDynamic?: boolean;
}

export interface OrderBookLevel {
  price: number;
  size: number;
  total: number;
  isWall: boolean;
  heatIntensity: number;
}

export interface OrderBookState {
  symbol: string;
  timestamp: number;
  spread: number;
  spreadBps: number;
  midPrice: number;
  bids: OrderBookLevel[];
  asks: OrderBookLevel[];
  bidDepthTotal: number;
  askDepthTotal: number;
  imbalancePct: number;
  largestBidWall: { price: number; size: number } | null;
  largestAskWall: { price: number; size: number } | null;
}

export interface TapePrint {
  id: string;
  time: number;
  price: number;
  size: number;
  side: 'BUY' | 'SELL';
  notionalUsd: number;
  isInstitutional: boolean;
  isSweep: boolean;
}

export interface FootprintCluster {
  price: number;
  bidVol: number;
  askVol: number;
  delta: number;
  totalVol: number;
  imbalance: 'BUY' | 'SELL' | 'NONE';
  isPoc: boolean;
}

export interface FootprintCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
  delta: number;
  cvd: number;
  pocPrice: number;
  stackedImbalance: 'BUY' | 'SELL' | 'NONE';
  absorption: 'BULLISH' | 'BEARISH' | 'NONE';
  clusters: FootprintCluster[];
}

export type IpdaZoneType = 'FVG' | 'OB' | 'BREAKER' | 'BSL' | 'SSL';

export interface IpdaZone {
  id: string;
  type: IpdaZoneType;
  side: 'BULLISH' | 'BEARISH';
  top: number;
  bottom: number;
  label: string;
  mitigated: boolean;
  strength: number;
  createdAt: number;
}

export interface IpdaAnalysis {
  symbol: string;
  horizon: HorizonMode;
  timeframeLabel: string;
  executionTf: string;
  biasTf: string;
  killzoneActive: boolean;
  killzoneName: string;
  silverBulletActive: boolean;
  ipdaRangeHigh: number;
  ipdaRangeLow: number;
  equilibrium: number;
  priceZone: 'PREMIUM' | 'DISCOUNT' | 'EQUILIBRIUM';
  oteTop: number;
  oteBottom: number;
  structureShift: 'MSS_BULLISH' | 'MSS_BEARISH' | 'BOS_BULLISH' | 'BOS_BEARISH' | 'RANGE';
  liquiditySweep: 'SSL_SWEPT' | 'BSL_SWEPT' | 'NONE';
  displacementActive: boolean;
  zones: IpdaZone[];
}

export interface ConfluencePillar {
  key: 'IPDA' | 'FOOTPRINT' | 'CVD' | 'DOM' | 'KILLZONE';
  label: string;
  weight: number;
  score: number;
  weightedScore: number;
  bias: DirectionBias;
  summary: string;
}

export interface PillarSnapshot {
  ipda: number;
  footprint: number;
  cvd: number;
  dom: number;
  killzone: number;
}

export interface TradePlan {
  direction: DirectionBias;
  entry: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  riskReward: number;
  riskPct: number;
  suggestedPositionSize: number;
  suggestedNotionalUsd: number;
  invalidationReason: string;
}

export interface ConfluenceEvaluation {
  symbol: string;
  horizon: HorizonMode;
  timestamp: number;
  totalScore: number;
  direction: DirectionBias;
  grade: SignalStrength;
  meetsThreshold: boolean;
  threshold: number;
  pillars: ConfluencePillar[];
  plan: TradePlan;
  narrative: string;
  triggers: string[];
}

export interface SymbolDetailPayload {
  symbol: string;
  instrument: MarketInstrument;
  orderBook: OrderBookState;
  tape: TapePrint[];
  candles: FootprintCandle[];
  ipda: IpdaAnalysis;
  confluence: ConfluenceEvaluation;
}

export interface OrchestratorSettings {
  horizon: HorizonMode;
  minConfluenceScore: number;
  defaultRiskPct: number;
  defaultLeverage: number;
  autoPaperExecution: boolean;
  orderValidationMode: OrderValidationMode;
  manualOrderUx: ManualOrderUx;
  telegramDispatchMode: TelegramDispatchMode;
  telegramCoupling: TelegramCoupling;
  marketScope: MarketScope;
  autoTelegramAlerts: boolean;
  telegramCooldownMinutes: number;
  telegramMarkets: AssetClass[];
  telegramHorizons: HorizonMode[];
  minSignalGrade: SignalStrength;
  pythonQuantEnabled: boolean;
}

export type OpportunityOrderStatus = 'PENDING' | 'APPROVED' | 'REJECTED' | 'AUTO_OPENED' | 'EXPIRED';
export type OpportunityTelegramStatus = 'PENDING' | 'SENT' | 'PREVIEW' | 'DISMISSED' | 'AUTO_SENT' | 'SKIPPED';

export interface PendingOpportunity {
  id: string;
  symbol: string;
  assetClass: AssetClass;
  feedSource: FeedSource;
  direction: 'LONG' | 'SHORT';
  grade: SignalStrength;
  score: number;
  horizon: HorizonMode;
  decimals: number;
  entryPrice: number;
  stopLoss: number;
  tp1: number;
  tp2: number;
  tp3: number;
  riskReward: number;
  suggestedNotionalUsd: number;
  riskPct: number;
  narrative: string;
  triggers: string[];
  pillarSnapshot: PillarSnapshot;
  orderStatus: OpportunityOrderStatus;
  telegramStatus: OpportunityTelegramStatus;
  detectedAt: number;
  expiresAt: number;
  decidedAt?: number;
  decisionNote?: string;
}

export interface ExecutionLogEntry {
  id: string;
  timestamp: number;
  symbol: string;
  assetClass: AssetClass;
  side: 'LONG' | 'SHORT';
  eventType: 'OPENED' | 'CLOSED' | 'REJECTED' | 'BREAK_EVEN';
  validationMode: ValidationOrigin;
  entryPrice?: number;
  exitPrice?: number;
  stopLoss?: number;
  takeProfit?: number;
  notionalUsd?: number;
  realizedPnlUsd?: number;
  confluenceScore: number;
  horizon: HorizonMode;
  pillarSnapshot?: PillarSnapshot;
  triggers?: string[];
  note: string;
}

export interface PaperPosition {
  id: string;
  symbol: string;
  assetClass: AssetClass;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  markPrice: number;
  quantity: number;
  notionalUsd: number;
  leverage: number;
  marginUsd: number;
  stopLoss: number;
  takeProfit: number;
  tp1?: number;
  unrealizedPnlUsd: number;
  unrealizedPnlPct: number;
  riskReward: number;
  confluenceScore: number;
  horizon: HorizonMode;
  source: 'MANUAL' | 'AUTO_ENGINE';
  validationMode: ValidationOrigin;
  pillarSnapshot?: PillarSnapshot;
  triggers?: string[];
  reason: string;
  breakEvenMoved: boolean;
  openedAt: number;
}

export interface ClosedTrade {
  id: string;
  symbol: string;
  assetClass: AssetClass;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  exitPrice: number;
  quantity: number;
  notionalUsd: number;
  leverage: number;
  riskReward: number;
  grossPnlUsd: number;
  feeUsd: number;
  realizedPnlUsd: number;
  realizedPnlPct: number;
  closeReason: 'TP_HIT' | 'SL_HIT' | 'MANUAL' | 'BE_HIT';
  confluenceScore: number;
  horizon: HorizonMode;
  source: 'MANUAL' | 'AUTO_ENGINE';
  validationMode: ValidationOrigin;
  pillarSnapshot?: PillarSnapshot;
  triggers?: string[];
  reason: string;
  durationMs: number;
  openedAt: number;
  closedAt: number;
}

export interface SymbolPerformanceStat {
  symbol: string;
  assetClass: AssetClass;
  totalTrades: number;
  wins: number;
  losses: number;
  breakEvens: number;
  winRatePct: number;
  grossProfitUsd: number;
  grossLossUsd: number;
  netPnlUsd: number;
  profitFactor: number;
  avgRiskReward: number;
  bestTradeUsd: number;
  worstTradeUsd: number;
  autoTrades: number;
  manualTrades: number;
  lastTradeAt: number;
}

export interface PaperAccountStats {
  balanceUsd: number;
  startingBalanceUsd: number;
  equityUsd: number;
  usedMarginUsd: number;
  freeMarginUsd: number;
  totalUnrealizedPnlUsd: number;
  totalRealizedPnlUsd: number;
  totalTrades: number;
  winRatePct: number;
  profitFactor: number;
  expectancyUsd: number;
  maxDrawdownPct: number;
  bestTradeUsd: number;
  worstTradeUsd: number;
}

export interface PaperState {
  stats: PaperAccountStats;
  positions: PaperPosition[];
  history: ClosedTrade[];
  executionLog: ExecutionLogEntry[];
  symbolStats: SymbolPerformanceStat[];
}

export interface TelegramLogEntry {
  id: string;
  timestamp: number;
  symbol: string;
  direction: DirectionBias;
  grade: SignalStrength;
  score: number;
  horizon: HorizonMode;
  status: 'SENT' | 'PREVIEW' | 'ERROR';
  message: string;
  errorDetail?: string;
  triggerType: 'AUTO_SIGNAL' | 'ORDER_OPENED' | 'MANUAL_TEST' | 'MANUAL_APPROVED';
}

export interface TelegramStatus {
  configured: boolean;
  botTokenPresent: boolean;
  chatIdPresent: boolean;
  lastDispatchAt: number | null;
  totalSent: number;
  totalPreview: number;
  totalErrors: number;
  pendingCount: number;
}

export interface ServiceTelemetry {
  name: string;
  role: string;
  runtime: 'NODE_TS' | 'PYTHON_FASTAPI' | 'REACT_CLIENT' | 'EXTERNAL_API';
  status: 'ACTIVE' | 'STANDBY' | 'FALLBACK' | 'UNCONFIGURED';
  detail: string;
  rateLabel: string;
}

export interface PersistenceStatus {
  driver: 'PRISMA_SUPABASE' | 'JSON_LOCAL';
  configured: boolean;
  connected: boolean;
  note: string;
}

export interface EngineStatusPayload {
  serverTime: number;
  cryptoFeedMode: 'BINANCE_LIVE' | 'SYNTHETIC_INSTITUTIONAL';
  cryptoFeedNote: string;
  activeMarketCount: number;
  marketScope: MarketScope;
  ticksProcessed: number;
  connectedClients: number;
  activeSymbol: string;
  pendingOrdersCount: number;
  pendingTelegramCount: number;
  authEnforced: boolean;
  persistence: PersistenceStatus;
  telegram: TelegramStatus;
  services: ServiceTelemetry[];
}

export interface InitialStatePayload {
  instruments: MarketInstrument[];
  detail: SymbolDetailPayload;
  settings: OrchestratorSettings;
  paper: PaperState;
  opportunities: PendingOpportunity[];
  telegramLogs: TelegramLogEntry[];
  engine: EngineStatusPayload;
}

export type ServerWsMessage =
  | { type: 'auth:required' }
  | { type: 'auth:ok' }
  | { type: 'init'; payload: InitialStatePayload }
  | { type: 'market:ticks'; payload: { instruments: MarketInstrument[]; engine: EngineStatusPayload } }
  | { type: 'symbol:detail'; payload: SymbolDetailPayload }
  | { type: 'paper:update'; payload: PaperState }
  | { type: 'opportunities:update'; payload: PendingOpportunity[] }
  | { type: 'settings:updated'; payload: OrchestratorSettings }
  | { type: 'telegram:log'; payload: { entry: TelegramLogEntry; status: TelegramStatus } }
  | { type: 'error'; payload: { message: string } };
