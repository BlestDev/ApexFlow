import WebSocket from 'ws';
import type {
  ConfluenceEvaluation,
  FootprintCandle,
  IpdaAnalysis,
  MarketInstrument,
  OrderBookState,
  OrchestratorSettings,
  SymbolDetailPayload,
  TapePrint,
} from '../src/shared/types.ts';
import {
  INSTRUMENT_CATALOG,
  type InstrumentSeed,
  registerDynamicSymbol,
  roundToTick,
} from './instruments.ts';
import {
  analyzeIpda,
  buildFootprintClusters,
  buildOrderBook,
  createTapePrint,
  detectCvdDynamics,
  evaluateConfluence,
  generateInitialCandles,
  getKillzoneStatus,
} from './quantEngine.ts';

interface SymbolRuntime {
  seed: InstrumentSeed;
  price: number;
  change24hPct: number;
  volume24hUsd: number;
  atrPct: number;
  candles: FootprintCandle[];
  orderBook: OrderBookState;
  tape: TapePrint[];
  ipda: IpdaAnalysis;
  confluence: ConfluenceEvaluation;
  instrument: MarketInstrument;
  biasDrift: number;
  lastCandleRollTs: number;
}

export class MarketOrchestratorService {
  private states = new Map<string, SymbolRuntime>();
  private binanceWs: WebSocket | null = null;
  private cryptoFeedMode: 'BINANCE_LIVE' | 'SYNTHETIC_INSTITUTIONAL' = 'SYNTHETIC_INSTITUTIONAL';
  private cryptoFeedNote = 'Connexion au flux public Binance Futures...';
  private ticksProcessed = 0;
  private tapeSeq = 1;
  private getSettings: () => OrchestratorSettings;
  private getEquityUsd: () => number;
  private onTickHooks: (
    instrument: MarketInstrument,
    confluence: ConfluenceEvaluation,
  ) => void;

  constructor(
    getSettings: () => OrchestratorSettings,
    getEquityUsd: () => number,
    onTickHooks: (instrument: MarketInstrument, confluence: ConfluenceEvaluation) => void,
  ) {
    this.getSettings = getSettings;
    this.getEquityUsd = getEquityUsd;
    this.onTickHooks = onTickHooks;
    this.initializeAll();
  }

  private createRuntime(seed: InstrumentSeed, priceOverride?: number): SymbolRuntime {
    const settings = this.getSettings();
    const equity = this.getEquityUsd();
    const kz = getKillzoneStatus();
    const startPrice = priceOverride ?? seed.initialPrice;

    const candles = generateInitialCandles(seed, settings.horizon, startPrice, 34);
    const biasDrift = (Math.random() - 0.48) * 0.45;
    const orderBook = buildOrderBook(seed, startPrice, biasDrift);
    const ipda = analyzeIpda(seed, candles, settings.horizon);
    const cvdInfo = detectCvdDynamics(candles);

    const tape: TapePrint[] = [];
    for (let i = 0; i < 24; i++) {
      tape.push(
        createTapePrint(
          seed,
          startPrice + (Math.random() - 0.5) * seed.tickSize * 6,
          Math.random() > 0.48 ? 'BUY' : 'SELL',
          this.tapeSeq++,
        ),
      );
    }

    const instrument: MarketInstrument = {
      symbol: seed.symbol,
      label: seed.label,
      assetClass: seed.assetClass,
      baseAsset: seed.baseAsset,
      quoteAsset: seed.quoteAsset,
      decimals: seed.decimals,
      tickSize: seed.tickSize,
      contractSize: seed.contractSize,
      price: startPrice,
      change24hPct: seed.initialChange24h,
      atrPct: seed.initialAtrPct,
      volume24hUsd: seed.initialVolume24h,
      spreadBps: seed.spreadBps,
      fundingRatePct: seed.fundingRatePct,
      openInterestUsd: seed.openInterestUsd,
      feedSource:
        seed.assetClass === 'FOREX' ? 'FOREX_SESSION_ENGINE' : 'SYNTHETIC_INSTITUTIONAL',
      htfBias: biasDrift > 0.05 ? 'LONG' : biasDrift < -0.05 ? 'SHORT' : 'NEUTRAL',
      confluenceScore: 50,
      signalDirection: 'NEUTRAL',
      signalGrade: 'WAIT',
      killzoneActive: kz.active,
      killzoneName: kz.name,
      cvdSlope: cvdInfo.slope,
      cvdDivergence: cvdInfo.divergence,
      domImbalancePct: orderBook.imbalancePct,
      lastUpdated: Date.now(),
      isCore: Boolean(seed.isCore),
      isDynamic: Boolean(seed.isDynamic),
    };

    const confluence = evaluateConfluence(
      seed,
      instrument,
      candles,
      orderBook,
      ipda,
      settings.horizon,
      settings.minConfluenceScore,
      equity,
      settings.defaultRiskPct,
    );

    instrument.confluenceScore = confluence.totalScore;
    instrument.signalDirection = confluence.direction;
    instrument.signalGrade = confluence.grade;
    instrument.htfBias =
      confluence.direction === 'NEUTRAL' ? instrument.htfBias : confluence.direction;

    return {
      seed,
      price: startPrice,
      change24hPct: seed.initialChange24h,
      volume24hUsd: seed.initialVolume24h,
      atrPct: seed.initialAtrPct,
      candles,
      orderBook,
      tape,
      ipda,
      confluence,
      instrument,
      biasDrift,
      lastCandleRollTs: Date.now(),
    };
  }

  private initializeAll(): void {
    for (const seed of INSTRUMENT_CATALOG) {
      this.states.set(seed.symbol, this.createRuntime(seed));
    }
  }

  public isSymbolInActiveScope(runtime: SymbolRuntime): boolean {
    const scope = this.getSettings().marketScope;
    if (scope === 'CORE_16') {
      return Boolean(runtime.seed.isCore);
    }
    if (scope === 'EXPANDED_28') {
      return !runtime.seed.isDynamic;
    }
    // DYNAMIC_TOP: include all discovered dynamic + core + extended
    return true;
  }

  public async connectLiveCryptoFeeds(): Promise<void> {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch('https://fapi.binance.com/fapi/v1/ticker/24hr', {
        signal: controller.signal,
      });
      clearTimeout(timeout);

      if (res.ok) {
        const tickers = (await res.json()) as Array<{
          symbol: string;
          lastPrice: string;
          priceChangePercent: string;
          quoteVolume: string;
          highPrice: string;
          lowPrice: string;
        }>;
        let matched = 0;

        for (const t of tickers) {
          const runtime = this.states.get(t.symbol);
          if (!runtime || runtime.seed.assetClass !== 'CRYPTO') continue;
          const livePrice = Number(t.lastPrice);
          const liveChange = Number(t.priceChangePercent);
          const liveVol = Number(t.quoteVolume);
          const liveHigh = Number(t.highPrice);
          const liveLow = Number(t.lowPrice);
          if (Number.isFinite(livePrice) && livePrice > 0) {
            runtime.price = roundToTick(livePrice, runtime.seed.tickSize, runtime.seed.decimals);
            runtime.change24hPct = Number.isFinite(liveChange) ? liveChange : runtime.change24hPct;
            runtime.volume24hUsd = Number.isFinite(liveVol) ? liveVol : runtime.volume24hUsd;
            if (liveHigh > liveLow && livePrice > 0) {
              runtime.atrPct = Number((((liveHigh - liveLow) / livePrice) * 100).toFixed(2));
            }
            runtime.candles = generateInitialCandles(
              runtime.seed,
              this.getSettings().horizon,
              runtime.price,
              34,
            );
            runtime.instrument.feedSource = 'BINANCE_LIVE';
            matched += 1;
          }
        }

        // Dynamic top-volatility discovery for DYNAMIC_TOP scope (up to 6 extra high-volume USDT perpetuals)
        const dynamicCandidates = tickers
          .filter(
            (t) =>
              t.symbol.endsWith('USDT') &&
              !this.states.has(t.symbol) &&
              Number(t.quoteVolume) > 180_000_000 &&
              Number(t.lastPrice) > 0,
          )
          .map((t) => {
            const p = Number(t.lastPrice);
            const h = Number(t.highPrice);
            const l = Number(t.lowPrice);
            const atr = h > l && p > 0 ? ((h - l) / p) * 100 : 0;
            return { ...t, atr, p, vol: Number(t.quoteVolume), chg: Number(t.priceChangePercent) };
          })
          .sort((a, b) => b.atr - a.atr)
          .slice(0, 6);

        for (const d of dynamicCandidates) {
          const base = d.symbol.replace(/USDT$/, '');
          const decimals = d.p >= 100 ? 2 : d.p >= 1 ? 3 : 5;
          const tickSize = d.p >= 100 ? 0.05 : d.p >= 1 ? 0.002 : 0.0001;
          const seed: InstrumentSeed = {
            symbol: d.symbol,
            label: `${base} / USDT Perp`,
            assetClass: 'CRYPTO',
            baseAsset: base,
            quoteAsset: 'USDT',
            decimals,
            tickSize,
            contractSize: 1,
            initialPrice: d.p,
            initialChange24h: Number(d.chg.toFixed(2)),
            initialAtrPct: Number(d.atr.toFixed(2)),
            initialVolume24h: d.vol,
            spreadBps: 1.8,
            binanceSymbol: d.symbol.toLowerCase(),
            isCore: false,
            isDynamic: true,
          };
          registerDynamicSymbol(d.symbol);
          const rt = this.createRuntime(seed, d.p);
          rt.instrument.feedSource = 'BINANCE_LIVE';
          this.states.set(d.symbol, rt);
        }

        if (matched > 0) {
          this.cryptoFeedMode = 'BINANCE_LIVE';
          this.cryptoFeedNote = `Flux Binance Futures actif (${matched} paires + ${dynamicCandidates.length} découvertes dynamiques)`;
        }
      } else {
        this.cryptoFeedMode = 'SYNTHETIC_INSTITUTIONAL';
        this.cryptoFeedNote = `API Binance indisponible (HTTP ${res.status}) · Mode microstructurel synthétique actif`;
      }
    } catch {
      this.cryptoFeedMode = 'SYNTHETIC_INSTITUTIONAL';
      this.cryptoFeedNote = 'Accès réseau externe restreint · Mode microstructurel synthétique actif';
    }

    if (this.cryptoFeedMode === 'BINANCE_LIVE') {
      try {
        const streams = Array.from(this.states.values())
          .filter((r) => r.seed.binanceSymbol)
          .slice(0, 24)
          .map((r) => `${r.seed.binanceSymbol}@ticker`)
          .join('/');
        const ws = new WebSocket(`wss://fstream.binance.com/stream?streams=${streams}`);

        ws.on('message', (raw) => {
          try {
            const msg = JSON.parse(raw.toString()) as {
              data?: { s?: string; c?: string; P?: string; q?: string };
            };
            const data = msg?.data;
            if (!data?.s || !data.c) return;
            const runtime = this.states.get(data.s);
            if (!runtime) return;
            const price = Number(data.c);
            if (!Number.isFinite(price) || price <= 0) return;

            this.applyTickToRuntime(
              runtime,
              roundToTick(price, runtime.seed.tickSize, runtime.seed.decimals),
              Number(data.P ?? runtime.change24hPct),
              Number(data.q ?? runtime.volume24hUsd),
              true,
            );
          } catch {
            // Ignore malformed external frames
          }
        });

        ws.on('error', () => {
          this.cryptoFeedMode = 'SYNTHETIC_INSTITUTIONAL';
          this.cryptoFeedNote = 'Flux WebSocket Binance interrompu · Relais synthétique actif';
        });

        ws.on('close', () => {
          if (this.cryptoFeedMode === 'BINANCE_LIVE') {
            this.cryptoFeedMode = 'SYNTHETIC_INSTITUTIONAL';
            this.cryptoFeedNote = 'Connexion Binance fermée · Relais synthétique actif';
          }
        });

        this.binanceWs = ws;
      } catch {
        this.cryptoFeedMode = 'SYNTHETIC_INSTITUTIONAL';
        this.cryptoFeedNote = 'WebSocket Binance non disponible · Relais synthétique actif';
      }
    }
  }

  public rebuildForHorizon(): void {
    const settings = this.getSettings();
    const equity = this.getEquityUsd();

    for (const runtime of this.states.values()) {
      runtime.candles = generateInitialCandles(runtime.seed, settings.horizon, runtime.price, 34);
      runtime.ipda = analyzeIpda(runtime.seed, runtime.candles, settings.horizon);
      runtime.confluence = evaluateConfluence(
        runtime.seed,
        runtime.instrument,
        runtime.candles,
        runtime.orderBook,
        runtime.ipda,
        settings.horizon,
        settings.minConfluenceScore,
        equity,
        settings.defaultRiskPct,
      );
      runtime.instrument.confluenceScore = runtime.confluence.totalScore;
      runtime.instrument.signalDirection = runtime.confluence.direction;
      runtime.instrument.signalGrade = runtime.confluence.grade;
    }
  }

  public stepSimulationTick(): void {
    const now = Date.now();
    for (const runtime of this.states.values()) {
      if (!this.isSymbolInActiveScope(runtime)) continue;

      const isLiveCrypto =
        runtime.seed.assetClass === 'CRYPTO' && this.cryptoFeedMode === 'BINANCE_LIVE';
      if (isLiveCrypto) {
        this.recalculateRuntime(runtime, runtime.price, 'BUY', false);
        continue;
      }

      if (Math.random() < 0.08) {
        runtime.biasDrift = Math.max(-1, Math.min(1, runtime.biasDrift + (Math.random() - 0.5) * 0.65));
      }

      const stepPct =
        (runtime.seed.initialAtrPct / 100) *
        (runtime.seed.assetClass === 'CRYPTO' ? 0.032 : 0.024);
      const shock = (Math.random() - 0.5 + runtime.biasDrift * 0.14) * stepPct;
      const nextPrice = roundToTick(
        Math.max(runtime.seed.tickSize * 5, runtime.price * (1 + shock)),
        runtime.seed.tickSize,
        runtime.seed.decimals,
      );
      const sideHint: 'BUY' | 'SELL' = nextPrice >= runtime.price ? 'BUY' : 'SELL';
      const nextChange = Number((runtime.change24hPct + shock * 100 * 0.35).toFixed(2));
      this.applyTickToRuntime(runtime, nextPrice, nextChange, runtime.volume24hUsd, false, sideHint, now);
    }
  }

  private applyTickToRuntime(
    runtime: SymbolRuntime,
    nextPrice: number,
    nextChange: number,
    nextVol24h: number,
    isLive: boolean,
    sideOverride?: 'BUY' | 'SELL',
    nowTs = Date.now(),
  ): void {
    const sideHint: 'BUY' | 'SELL' = sideOverride ?? (nextPrice >= runtime.price ? 'BUY' : 'SELL');
    runtime.price = nextPrice;
    runtime.change24hPct = Number.isFinite(nextChange)
      ? Number(nextChange.toFixed(2))
      : runtime.change24hPct;
    runtime.volume24hUsd = Number.isFinite(nextVol24h) ? nextVol24h : runtime.volume24hUsd;
    runtime.instrument.feedSource =
      runtime.seed.assetClass === 'FOREX'
        ? 'FOREX_SESSION_ENGINE'
        : isLive
          ? 'BINANCE_LIVE'
          : 'SYNTHETIC_INSTITUTIONAL';

    const lastCandle = runtime.candles[runtime.candles.length - 1];
    if (nowTs - runtime.lastCandleRollTs > 18_000) {
      runtime.lastCandleRollTs = nowTs;
      const open = lastCandle.close;
      const close = nextPrice;
      const high = Math.max(open, close);
      const low = Math.min(open, close);
      const vol = runtime.seed.assetClass === 'CRYPTO' ? 420 : 210;
      const fp = buildFootprintClusters(
        low,
        high,
        open,
        close,
        vol,
        runtime.seed.tickSize,
        runtime.seed.decimals,
        Math.random,
      );
      runtime.candles.push({
        time: nowTs,
        open,
        high,
        low,
        close,
        volume: vol,
        delta: fp.delta,
        cvd: lastCandle.cvd + fp.delta,
        pocPrice: fp.pocPrice,
        stackedImbalance: fp.stackedImbalance,
        absorption: fp.absorption,
        clusters: fp.clusters,
      });
      if (runtime.candles.length > 42) {
        runtime.candles.shift();
      }
    } else if (lastCandle) {
      lastCandle.close = nextPrice;
      lastCandle.high = Math.max(lastCandle.high, nextPrice);
      lastCandle.low = Math.min(lastCandle.low, nextPrice);
      lastCandle.volume +=
        runtime.seed.assetClass === 'CRYPTO'
          ? Math.round(45 + Math.random() * 140)
          : Math.round(25 + Math.random() * 80);
      const prevCvd = runtime.candles.length > 1 ? runtime.candles[runtime.candles.length - 2].cvd : 0;
      const fp = buildFootprintClusters(
        lastCandle.low,
        lastCandle.high,
        lastCandle.open,
        lastCandle.close,
        lastCandle.volume,
        runtime.seed.tickSize,
        runtime.seed.decimals,
        Math.random,
      );
      lastCandle.clusters = fp.clusters;
      lastCandle.delta = fp.delta;
      lastCandle.cvd = prevCvd + fp.delta;
      lastCandle.pocPrice = fp.pocPrice;
      lastCandle.stackedImbalance = fp.stackedImbalance;
      lastCandle.absorption = fp.absorption;
    }

    this.recalculateRuntime(runtime, nextPrice, sideHint, true);
  }

  private recalculateRuntime(
    runtime: SymbolRuntime,
    price: number,
    sideHint: 'BUY' | 'SELL',
    addTape: boolean,
  ): void {
    const settings = this.getSettings();
    const equity = this.getEquityUsd();
    const kz = getKillzoneStatus();

    runtime.orderBook = buildOrderBook(runtime.seed, price, runtime.biasDrift);
    if (addTape) {
      runtime.tape.unshift(createTapePrint(runtime.seed, price, sideHint, this.tapeSeq++));
      if (runtime.tape.length > 36) {
        runtime.tape.pop();
      }
    }

    const cvdInfo = detectCvdDynamics(runtime.candles);
    runtime.ipda = analyzeIpda(runtime.seed, runtime.candles, settings.horizon);

    runtime.instrument = {
      ...runtime.instrument,
      price,
      change24hPct: runtime.change24hPct,
      volume24hUsd: runtime.volume24hUsd,
      atrPct: runtime.atrPct,
      killzoneActive: kz.active,
      killzoneName: kz.name,
      cvdSlope: cvdInfo.slope,
      cvdDivergence: cvdInfo.divergence,
      domImbalancePct: runtime.orderBook.imbalancePct,
      lastUpdated: Date.now(),
    };

    runtime.confluence = evaluateConfluence(
      runtime.seed,
      runtime.instrument,
      runtime.candles,
      runtime.orderBook,
      runtime.ipda,
      settings.horizon,
      settings.minConfluenceScore,
      equity,
      settings.defaultRiskPct,
    );

    runtime.instrument.confluenceScore = runtime.confluence.totalScore;
    runtime.instrument.signalDirection = runtime.confluence.direction;
    runtime.instrument.signalGrade = runtime.confluence.grade;
    if (runtime.confluence.direction !== 'NEUTRAL') {
      runtime.instrument.htfBias = runtime.confluence.direction;
    }

    this.ticksProcessed += 1;
    this.onTickHooks(runtime.instrument, runtime.confluence);
  }

  public getAllInstruments(): MarketInstrument[] {
    return Array.from(this.states.values())
      .filter((rt) => this.isSymbolInActiveScope(rt))
      .map((s) => s.instrument)
      .sort((a, b) => b.atrPct - a.atrPct);
  }

  public getPriceMap(): Map<string, number> {
    const map = new Map<string, number>();
    for (const [symbol, runtime] of this.states.entries()) {
      map.set(symbol, runtime.price);
    }
    return map;
  }

  public getDetail(symbol: string): SymbolDetailPayload | undefined {
    const runtime = this.states.get(symbol) ?? this.states.get('SOLUSDT');
    if (!runtime) return undefined;
    return {
      symbol: runtime.seed.symbol,
      instrument: runtime.instrument,
      orderBook: runtime.orderBook,
      tape: runtime.tape,
      candles: runtime.candles,
      ipda: runtime.ipda,
      confluence: runtime.confluence,
    };
  }

  public getFeedTelemetry() {
    return {
      cryptoFeedMode: this.cryptoFeedMode,
      cryptoFeedNote: this.cryptoFeedNote,
      ticksProcessed: this.ticksProcessed,
      activeMarketCount: this.getAllInstruments().length,
    };
  }

  public dispose(): void {
    if (this.binanceWs) {
      try {
        this.binanceWs.close();
      } catch {
        // ignore close error
      }
      this.binanceWs = null;
    }
  }
}
