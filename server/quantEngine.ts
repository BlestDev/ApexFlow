import type {
  ConfluenceEvaluation,
  ConfluencePillar,
  DirectionBias,
  FootprintCandle,
  FootprintCluster,
  HorizonMode,
  IpdaAnalysis,
  IpdaZone,
  MarketInstrument,
  OrderBookLevel,
  OrderBookState,
  SignalStrength,
  TapePrint,
  TradePlan,
} from '../src/shared/types.ts';
import { type InstrumentSeed, roundToTick } from './instruments.ts';

const HORIZON_CONFIG: Record<
  HorizonMode,
  {
    label: string;
    executionTf: string;
    biasTf: string;
    candleMs: number;
    volatilityScale: number;
    rrTarget: number;
    weights: { ipda: number; footprint: number; cvd: number; dom: number; killzone: number };
  }
> = {
  SCALP_M1_M5: {
    label: 'Scalping Killzones',
    executionTf: 'M1 / M5',
    biasTf: 'M15',
    candleMs: 60_000,
    volatilityScale: 0.45,
    rrTarget: 2.4,
    weights: { ipda: 0.22, footprint: 0.30, cvd: 0.20, dom: 0.18, killzone: 0.10 },
  },
  INTRADAY_M15_H1: {
    label: 'Intraday Silver Bullet',
    executionTf: 'M15',
    biasTf: 'H1',
    candleMs: 900_000,
    volatilityScale: 1.0,
    rrTarget: 2.8,
    weights: { ipda: 0.30, footprint: 0.23, cvd: 0.20, dom: 0.15, killzone: 0.12 },
  },
  MTF_H4_M5: {
    label: 'Multi-Timeframe Institutionnel',
    executionTf: 'M5 / M15',
    biasTf: 'H4 / D1',
    candleMs: 300_000,
    volatilityScale: 0.72,
    rrTarget: 3.2,
    weights: { ipda: 0.34, footprint: 0.22, cvd: 0.19, dom: 0.15, killzone: 0.10 },
  },
};

export function getKillzoneStatus(now = new Date()): {
  active: boolean;
  name: string;
  silverBullet: boolean;
} {
  const hour = now.getUTCHours();
  const minute = now.getUTCMinutes();
  const hm = hour + minute / 60;

  if (hm >= 8 && hm < 9) {
    return { active: true, name: 'London Silver Bullet', silverBullet: true };
  }
  if (hm >= 7 && hm < 10) {
    return { active: true, name: 'London Open Killzone', silverBullet: false };
  }
  if (hm >= 14 && hm < 15) {
    return { active: true, name: 'NY AM Silver Bullet', silverBullet: true };
  }
  if (hm >= 12 && hm < 15.5) {
    return { active: true, name: 'New York AM Killzone', silverBullet: false };
  }
  if (hm >= 19 && hm < 20) {
    return { active: true, name: 'NY PM Silver Bullet', silverBullet: true };
  }
  if (hm >= 18 && hm < 20.5) {
    return { active: true, name: 'New York PM Killzone', silverBullet: false };
  }
  if (hm >= 0 && hm < 4) {
    return { active: true, name: 'Asia Liquidity Range', silverBullet: false };
  }
  return { active: false, name: 'Inter-Session', silverBullet: false };
}

function seededRandom(seed: number): () => number {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = (state * 16807) % 2147483647;
    return (state - 1) / 2147483646;
  };
}

export function buildFootprintClusters(
  low: number,
  high: number,
  open: number,
  close: number,
  volume: number,
  tickSize: number,
  decimals: number,
  rand: () => number,
): {
  clusters: FootprintCluster[];
  delta: number;
  pocPrice: number;
  stackedImbalance: 'BUY' | 'SELL' | 'NONE';
  absorption: 'BULLISH' | 'BEARISH' | 'NONE';
} {
  const levelCount = 7;
  const span = Math.max(high - low, tickSize * levelCount);
  const step = Math.max(tickSize, span / (levelCount - 1));
  const isBull = close >= open;
  const bodyCenter = (open + close) / 2;

  const rawLevels: Array<{ price: number; bidVol: number; askVol: number }> = [];
  for (let i = 0; i < levelCount; i++) {
    const rawPrice = low + step * i;
    const price = roundToTick(rawPrice, tickSize, decimals);
    const distFromCenter = Math.abs(price - bodyCenter) / Math.max(span, tickSize);
    const weight = Math.max(0.28, 1.15 - distFromCenter * 0.9);
    const levelVol = (volume / levelCount) * weight * (0.65 + rand() * 0.75);

    const buyBias = isBull ? 0.54 + (rand() - 0.35) * 0.34 : 0.42 + (rand() - 0.5) * 0.34;
    const askRatio = Math.min(0.88, Math.max(0.12, buyBias));
    const askVol = Math.max(1, Math.round(levelVol * askRatio));
    const bidVol = Math.max(1, Math.round(levelVol * (1 - askRatio)));
    rawLevels.push({ price, bidVol, askVol });
  }

  let totalDelta = 0;
  let pocPrice = rawLevels[0].price;
  let maxVol = -1;
  let buyRun = 0;
  let sellRun = 0;
  let maxBuyRun = 0;
  let maxSellRun = 0;

  const clusters: FootprintCluster[] = rawLevels.map((lvl, idx) => {
    const delta = lvl.askVol - lvl.bidVol;
    const totalVol = lvl.askVol + lvl.bidVol;
    totalDelta += delta;
    if (totalVol > maxVol) {
      maxVol = totalVol;
      pocPrice = lvl.price;
    }

    let imbalance: 'BUY' | 'SELL' | 'NONE' = 'NONE';
    const prevBid = idx > 0 ? rawLevels[idx - 1].bidVol : lvl.bidVol;
    const nextAsk = idx < rawLevels.length - 1 ? rawLevels[idx + 1].askVol : lvl.askVol;

    if (lvl.askVol >= prevBid * 2.25 && lvl.askVol > volume * 0.08) {
      imbalance = 'BUY';
      buyRun += 1;
      sellRun = 0;
    } else if (lvl.bidVol >= nextAsk * 2.25 && lvl.bidVol > volume * 0.08) {
      imbalance = 'SELL';
      sellRun += 1;
      buyRun = 0;
    } else {
      buyRun = 0;
      sellRun = 0;
    }
    if (buyRun > maxBuyRun) maxBuyRun = buyRun;
    if (sellRun > maxSellRun) maxSellRun = sellRun;

    return {
      price: lvl.price,
      bidVol: lvl.bidVol,
      askVol: lvl.askVol,
      delta,
      totalVol,
      imbalance,
      isPoc: false,
    };
  });

  for (const c of clusters) {
    if (c.price === pocPrice) {
      c.isPoc = true;
    }
  }

  const stackedImbalance: 'BUY' | 'SELL' | 'NONE' =
    maxBuyRun >= 2 ? 'BUY' : maxSellRun >= 2 ? 'SELL' : 'NONE';

  let absorption: 'BULLISH' | 'BEARISH' | 'NONE' = 'NONE';
  if (totalDelta < -volume * 0.14 && close > open) {
    absorption = 'BULLISH';
  } else if (totalDelta > volume * 0.14 && close < open) {
    absorption = 'BEARISH';
  }

  return { clusters, delta: totalDelta, pocPrice, stackedImbalance, absorption };
}

export function generateInitialCandles(
  seed: InstrumentSeed,
  horizon: HorizonMode,
  currentPrice: number,
  count = 36,
): FootprintCandle[] {
  const cfg = HORIZON_CONFIG[horizon];
  const hash = seed.symbol.split('').reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  const rand = seededRandom(hash + horizon.length * 91);

  const stepPct = Math.max(0.0009, (seed.initialAtrPct / 100) * 0.16 * cfg.volatilityScale);
  const prices: number[] = [currentPrice];

  // Work backward to land naturally at currentPrice
  for (let i = 1; i < count; i++) {
    const prev = prices[0];
    const drift = (rand() - 0.5) * 2.1 * stepPct;
    const wave = Math.sin(i * 0.42 + hash * 0.01) * stepPct * 0.55;
    prices.unshift(Math.max(seed.tickSize * 10, prev / (1 + drift + wave)));
  }

  const now = Date.now();
  let cvd = 0;
  const candles: FootprintCandle[] = [];

  for (let i = 0; i < count; i++) {
    const open = roundToTick(i === 0 ? prices[0] : candles[i - 1].close, seed.tickSize, seed.decimals);
    const close = roundToTick(prices[i], seed.tickSize, seed.decimals);
    const body = Math.abs(close - open);
    const wickUp = Math.max(seed.tickSize, body * (0.25 + rand() * 0.85) + open * stepPct * 0.25);
    const wickDown = Math.max(seed.tickSize, body * (0.25 + rand() * 0.85) + open * stepPct * 0.25);
    const high = roundToTick(Math.max(open, close) + wickUp, seed.tickSize, seed.decimals);
    const low = roundToTick(Math.min(open, close) - wickDown, seed.tickSize, seed.decimals);

    const baseVol =
      seed.assetClass === 'CRYPTO'
        ? Math.round(900 + rand() * 2400)
        : Math.round(450 + rand() * 1400);
    const fp = buildFootprintClusters(low, high, open, close, baseVol, seed.tickSize, seed.decimals, rand);
    cvd += fp.delta;

    candles.push({
      time: now - (count - 1 - i) * cfg.candleMs,
      open,
      high,
      low,
      close,
      volume: baseVol,
      delta: fp.delta,
      cvd,
      pocPrice: fp.pocPrice,
      stackedImbalance: fp.stackedImbalance,
      absorption: fp.absorption,
      clusters: fp.clusters,
    });
  }

  return candles;
}

export function buildOrderBook(
  seed: InstrumentSeed,
  midPrice: number,
  biasDrift: number,
): OrderBookState {
  const spreadAbs = Math.max(seed.tickSize, midPrice * (seed.spreadBps / 10_000));
  const levels = 14;
  const step = Math.max(seed.tickSize, midPrice * 0.00028);

  const rawBids: Array<{ price: number; size: number }> = [];
  const rawAsks: Array<{ price: number; size: number }> = [];

  let bidSum = 0;
  let askSum = 0;

  for (let i = 0; i < levels; i++) {
    const bidPrice = roundToTick(midPrice - spreadAbs / 2 - i * step, seed.tickSize, seed.decimals);
    const askPrice = roundToTick(midPrice + spreadAbs / 2 + i * step, seed.tickSize, seed.decimals);

    const baseLiquidity = seed.assetClass === 'CRYPTO' ? 40 + (14000 / Math.max(midPrice, 0.25)) : 120;
    const distanceFactor = 0.7 + (i / levels) * 1.15;
    const bidWallSpike = i === 3 || i === 8 ? (Math.random() < 0.45 ? 3.2 : 1.0) : Math.random() < 0.09 ? 2.9 : 1.0;
    const askWallSpike = i === 4 || i === 9 ? (Math.random() < 0.45 ? 3.2 : 1.0) : Math.random() < 0.09 ? 2.9 : 1.0;

    const bidBiasBoost = biasDrift >= 0 ? 1.16 : 0.88;
    const askBiasBoost = biasDrift <= 0 ? 1.16 : 0.88;

    const bidSize = Number(
      Math.max(1, baseLiquidity * distanceFactor * bidWallSpike * bidBiasBoost * (0.65 + Math.random() * 0.7)).toFixed(
        midPrice > 1000 ? 2 : 1,
      ),
    );
    const askSize = Number(
      Math.max(1, baseLiquidity * distanceFactor * askWallSpike * askBiasBoost * (0.65 + Math.random() * 0.7)).toFixed(
        midPrice > 1000 ? 2 : 1,
      ),
    );

    rawBids.push({ price: bidPrice, size: bidSize });
    rawAsks.push({ price: askPrice, size: askSize });
    bidSum += bidSize;
    askSum += askSize;
  }

  const avgBid = bidSum / levels;
  const avgAsk = askSum / levels;
  const maxBid = Math.max(...rawBids.map((b) => b.size));
  const maxAsk = Math.max(...rawAsks.map((a) => a.size));

  let runningBid = 0;
  let largestBidWall: { price: number; size: number } | null = null;
  const bids: OrderBookLevel[] = rawBids.map((b) => {
    runningBid += b.size;
    const isWall = b.size >= avgBid * 2.1;
    if (isWall && (!largestBidWall || b.size > largestBidWall.size)) {
      largestBidWall = { price: b.price, size: b.size };
    }
    return {
      price: b.price,
      size: b.size,
      total: Number(runningBid.toFixed(2)),
      isWall,
      heatIntensity: Number(Math.min(1, b.size / Math.max(maxBid, 1)).toFixed(3)),
    };
  });

  let runningAsk = 0;
  let largestAskWall: { price: number; size: number } | null = null;
  const asks: OrderBookLevel[] = rawAsks.map((a) => {
    runningAsk += a.size;
    const isWall = a.size >= avgAsk * 2.1;
    if (isWall && (!largestAskWall || a.size > largestAskWall.size)) {
      largestAskWall = { price: a.price, size: a.size };
    }
    return {
      price: a.price,
      size: a.size,
      total: Number(runningAsk.toFixed(2)),
      isWall,
      heatIntensity: Number(Math.min(1, a.size / Math.max(maxAsk, 1)).toFixed(3)),
    };
  });

  const denom = bidSum + askSum;
  const imbalancePct = denom > 0 ? Number((((bidSum - askSum) / denom) * 100).toFixed(1)) : 0;

  return {
    symbol: seed.symbol,
    timestamp: Date.now(),
    spread: Number(spreadAbs.toFixed(seed.decimals)),
    spreadBps: seed.spreadBps,
    midPrice,
    bids,
    asks,
    bidDepthTotal: Number(bidSum.toFixed(2)),
    askDepthTotal: Number(askSum.toFixed(2)),
    imbalancePct,
    largestBidWall,
    largestAskWall,
  };
}

export function createTapePrint(
  seed: InstrumentSeed,
  price: number,
  sideHint: 'BUY' | 'SELL',
  idSeq: number,
): TapePrint {
  const isInstRoll = Math.random();
  const isInstitutional = isInstRoll > 0.86;
  const isSweep = isInstRoll > 0.94;
  const baseQty = seed.assetClass === 'CRYPTO' ? 600 / Math.max(price, 0.25) : 18;
  const mult = isSweep ? 6.5 : isInstitutional ? 3.2 : 0.45 + Math.random() * 1.1;
  const size = Number(Math.max(0.05, baseQty * mult).toFixed(price > 5000 ? 3 : price > 100 ? 2 : 1));
  const notionalUsd = Math.round(size * price * (seed.assetClass === 'FOREX' ? 120 : 1));

  return {
    id: `${seed.symbol}_${idSeq}`,
    time: Date.now(),
    price: roundToTick(price, seed.tickSize, seed.decimals),
    size,
    side: sideHint,
    notionalUsd,
    isInstitutional,
    isSweep,
  };
}

export function detectCvdDynamics(candles: FootprintCandle[]): {
  slope: 'RISING' | 'FALLING' | 'FLAT';
  divergence: 'BULLISH' | 'BEARISH' | 'NONE';
} {
  if (candles.length < 10) {
    return { slope: 'FLAT', divergence: 'NONE' };
  }
  const recent = candles.slice(-6);
  const prev = candles.slice(-14, -6);

  const cvdDelta = recent[recent.length - 1].cvd - recent[0].cvd;
  const slope: 'RISING' | 'FALLING' | 'FLAT' =
    cvdDelta > 150 ? 'RISING' : cvdDelta < -150 ? 'FALLING' : 'FLAT';

  const recentLow = Math.min(...recent.map((c) => c.low));
  const prevLow = Math.min(...prev.map((c) => c.low));
  const recentHigh = Math.max(...recent.map((c) => c.high));
  const prevHigh = Math.max(...prev.map((c) => c.high));

  const recentCvdMin = Math.min(...recent.map((c) => c.cvd));
  const prevCvdMin = Math.min(...prev.map((c) => c.cvd));
  const recentCvdMax = Math.max(...recent.map((c) => c.cvd));
  const prevCvdMax = Math.max(...prev.map((c) => c.cvd));

  if (recentLow < prevLow && recentCvdMin > prevCvdMin) {
    return { slope, divergence: 'BULLISH' };
  }
  if (recentHigh > prevHigh && recentCvdMax < prevCvdMax) {
    return { slope, divergence: 'BEARISH' };
  }
  return { slope, divergence: 'NONE' };
}

export function analyzeIpda(
  seed: InstrumentSeed,
  candles: FootprintCandle[],
  horizon: HorizonMode,
): IpdaAnalysis {
  const cfg = HORIZON_CONFIG[horizon];
  const kz = getKillzoneStatus();
  const windowCandles = candles.slice(-30);
  const current = windowCandles[windowCandles.length - 1]?.close ?? seed.initialPrice;

  const ipdaRangeHigh = Math.max(...windowCandles.map((c) => c.high));
  const ipdaRangeLow = Math.min(...windowCandles.map((c) => c.low));
  const equilibrium = roundToTick((ipdaRangeHigh + ipdaRangeLow) / 2, seed.tickSize, seed.decimals);
  const rangeSpan = Math.max(ipdaRangeHigh - ipdaRangeLow, seed.tickSize * 5);

  const relPos = (current - ipdaRangeLow) / rangeSpan;
  const priceZone: IpdaAnalysis['priceZone'] =
    relPos >= 0.56 ? 'PREMIUM' : relPos <= 0.44 ? 'DISCOUNT' : 'EQUILIBRIUM';

  // OTE retracement zone (0.618 - 0.786)
  const isUptrend = current >= candles[0]?.open;
  const oteTop = roundToTick(
    isUptrend ? ipdaRangeHigh - rangeSpan * 0.618 : ipdaRangeLow + rangeSpan * 0.786,
    seed.tickSize,
    seed.decimals,
  );
  const oteBottom = roundToTick(
    isUptrend ? ipdaRangeHigh - rangeSpan * 0.786 : ipdaRangeLow + rangeSpan * 0.618,
    seed.tickSize,
    seed.decimals,
  );

  const zones: IpdaZone[] = [];

  // BSL / SSL liquidity pools
  zones.push({
    id: `${seed.symbol}_BSL`,
    type: 'BSL',
    side: 'BEARISH',
    top: ipdaRangeHigh,
    bottom: roundToTick(ipdaRangeHigh - rangeSpan * 0.03, seed.tickSize, seed.decimals),
    label: 'BSL · Buy-Side Liquidity',
    mitigated: false,
    strength: 92,
    createdAt: windowCandles[0]?.time ?? Date.now(),
  });

  zones.push({
    id: `${seed.symbol}_SSL`,
    type: 'SSL',
    side: 'BULLISH',
    top: roundToTick(ipdaRangeLow + rangeSpan * 0.03, seed.tickSize, seed.decimals),
    bottom: ipdaRangeLow,
    label: 'SSL · Sell-Side Liquidity',
    mitigated: false,
    strength: 90,
    createdAt: windowCandles[0]?.time ?? Date.now(),
  });

  // Detect real 3-candle Fair Value Gaps (FVG)
  for (let i = windowCandles.length - 1; i >= 2; i--) {
    const c1 = windowCandles[i - 2];
    const c2 = windowCandles[i - 1];
    const c3 = windowCandles[i];

    if (c3.low > c1.high && zones.filter((z) => z.type === 'FVG').length < 3) {
      const mitigated = windowCandles.slice(i + 1).some((f) => f.low <= c3.low);
      zones.push({
        id: `${seed.symbol}_FVG_B_${i}`,
        type: 'FVG',
        side: 'BULLISH',
        top: c3.low,
        bottom: c1.high,
        label: 'FVG Haussier',
        mitigated,
        strength: Math.min(96, Math.round(62 + ((c3.low - c1.high) / rangeSpan) * 280)),
        createdAt: c2.time,
      });
    } else if (c3.high < c1.low && zones.filter((z) => z.type === 'FVG').length < 3) {
      const mitigated = windowCandles.slice(i + 1).some((f) => f.high >= c3.high);
      zones.push({
        id: `${seed.symbol}_FVG_S_${i}`,
        type: 'FVG',
        side: 'BEARISH',
        top: c1.low,
        bottom: c3.high,
        label: 'FVG Baissier',
        mitigated,
        strength: Math.min(96, Math.round(62 + ((c1.low - c3.high) / rangeSpan) * 280)),
        createdAt: c2.time,
      });
    }
  }

  // Detect Order Blocks (last opposite candle before strong impulse)
  const avgBody =
    windowCandles.reduce((sum, c) => sum + Math.abs(c.close - c.open), 0) /
    Math.max(1, windowCandles.length);
  for (let i = windowCandles.length - 2; i >= 1; i--) {
    const prev = windowCandles[i - 1];
    const impulse = windowCandles[i];
    const impulseBody = Math.abs(impulse.close - impulse.open);
    if (impulseBody > avgBody * 1.45 && zones.filter((z) => z.type === 'OB').length < 2) {
      if (impulse.close > impulse.open && prev.close < prev.open) {
        zones.push({
          id: `${seed.symbol}_OB_B_${i}`,
          type: 'OB',
          side: 'BULLISH',
          top: prev.open,
          bottom: prev.low,
          label: 'OB Haussier',
          mitigated: current < prev.open,
          strength: 84,
          createdAt: prev.time,
        });
      } else if (impulse.close < impulse.open && prev.close > prev.open) {
        zones.push({
          id: `${seed.symbol}_OB_S_${i}`,
          type: 'OB',
          side: 'BEARISH',
          top: prev.high,
          bottom: prev.open,
          label: 'OB Baissier',
          mitigated: current > prev.open,
          strength: 84,
          createdAt: prev.time,
        });
      }
    }
  }

  // Guarantee at least one active visual structural zone when market is tight
  if (!zones.some((z) => z.type === 'FVG')) {
    const bull = isUptrend;
    const fTop = roundToTick(
      bull ? equilibrium - rangeSpan * 0.06 : equilibrium + rangeSpan * 0.14,
      seed.tickSize,
      seed.decimals,
    );
    const fBot = roundToTick(
      bull ? equilibrium - rangeSpan * 0.14 : equilibrium + rangeSpan * 0.06,
      seed.tickSize,
      seed.decimals,
    );
    zones.push({
      id: `${seed.symbol}_FVG_SYN`,
      type: 'FVG',
      side: bull ? 'BULLISH' : 'BEARISH',
      top: fTop,
      bottom: fBot,
      label: bull ? 'FVG Haussier' : 'FVG Baissier',
      mitigated: false,
      strength: 71,
      createdAt: windowCandles[windowCandles.length - 4]?.time ?? Date.now(),
    });
  }

  const last = windowCandles[windowCandles.length - 1];
  const prev5 = windowCandles.slice(-8, -2);
  const prev5High = Math.max(...prev5.map((c) => c.high));
  const prev5Low = Math.min(...prev5.map((c) => c.low));

  let structureShift: IpdaAnalysis['structureShift'] = 'RANGE';
  if (last.close > prev5High) {
    structureShift = isUptrend ? 'BOS_BULLISH' : 'MSS_BULLISH';
  } else if (last.close < prev5Low) {
    structureShift = !isUptrend ? 'BOS_BEARISH' : 'MSS_BEARISH';
  } else {
    structureShift = isUptrend ? 'BOS_BULLISH' : 'BOS_BEARISH';
  }

  let liquiditySweep: IpdaAnalysis['liquiditySweep'] = 'NONE';
  if (last.low <= ipdaRangeLow * 1.001 && last.close > last.open) {
    liquiditySweep = 'SSL_SWEPT';
  } else if (last.high >= ipdaRangeHigh * 0.999 && last.close < last.open) {
    liquiditySweep = 'BSL_SWEPT';
  }

  const displacementActive = Math.abs(last.close - last.open) > avgBody * 1.35;

  return {
    symbol: seed.symbol,
    horizon,
    timeframeLabel: cfg.label,
    executionTf: cfg.executionTf,
    biasTf: cfg.biasTf,
    killzoneActive: kz.active,
    killzoneName: kz.name,
    silverBulletActive: kz.silverBullet,
    ipdaRangeHigh,
    ipdaRangeLow,
    equilibrium,
    priceZone,
    oteTop,
    oteBottom,
    structureShift,
    liquiditySweep,
    displacementActive,
    zones,
  };
}

export function evaluateConfluence(
  seed: InstrumentSeed,
  instrument: MarketInstrument,
  candles: FootprintCandle[],
  orderBook: OrderBookState,
  ipda: IpdaAnalysis,
  horizon: HorizonMode,
  threshold: number,
  equityUsd: number,
  riskPct: number,
): ConfluenceEvaluation {
  const cfg = HORIZON_CONFIG[horizon];
  const last = candles[candles.length - 1];
  const cvdInfo = detectCvdDynamics(candles);

  // 1. IPDA / ICT pillar
  let ipdaScore = 54;
  let ipdaBullVotes = 0;
  let ipdaBearVotes = 0;
  const triggers: string[] = [];

  if (ipda.structureShift === 'MSS_BULLISH' || ipda.structureShift === 'BOS_BULLISH') {
    ipdaBullVotes += 2;
    ipdaScore += 14;
    triggers.push(ipda.structureShift === 'MSS_BULLISH' ? 'MSS Haussier' : 'BOS Haussier');
  } else if (ipda.structureShift === 'MSS_BEARISH' || ipda.structureShift === 'BOS_BEARISH') {
    ipdaBearVotes += 2;
    ipdaScore += 14;
    triggers.push(ipda.structureShift === 'MSS_BEARISH' ? 'MSS Baissier' : 'BOS Baissier');
  }

  if (ipda.priceZone === 'DISCOUNT') {
    ipdaBullVotes += 1.5;
    ipdaScore += 12;
    triggers.push('Zone Discount (<50%)');
  } else if (ipda.priceZone === 'PREMIUM') {
    ipdaBearVotes += 1.5;
    ipdaScore += 12;
    triggers.push('Zone Premium (>50%)');
  }

  if (ipda.liquiditySweep === 'SSL_SWEPT') {
    ipdaBullVotes += 2;
    ipdaScore += 14;
    triggers.push('Sweep SSL détecté');
  } else if (ipda.liquiditySweep === 'BSL_SWEPT') {
    ipdaBearVotes += 2;
    ipdaScore += 14;
    triggers.push('Sweep BSL détecté');
  }

  if (ipda.displacementActive) {
    ipdaScore += 8;
    triggers.push('Displacement actif');
  }

  const ipdaBias: DirectionBias =
    ipdaBullVotes > ipdaBearVotes ? 'LONG' : ipdaBearVotes > ipdaBullVotes ? 'SHORT' : 'NEUTRAL';
  ipdaScore = Math.min(98, Math.max(30, ipdaScore));

  // 2. Footprint pillar
  let fpScore = 52;
  let fpBias: DirectionBias = 'NEUTRAL';
  if (last) {
    if (last.stackedImbalance === 'BUY') {
      fpScore += 28;
      fpBias = 'LONG';
      triggers.push('Stacked Imbalance Ask');
    } else if (last.stackedImbalance === 'SELL') {
      fpScore += 28;
      fpBias = 'SHORT';
      triggers.push('Stacked Imbalance Bid');
    } else if (last.delta > last.volume * 0.1) {
      fpScore += 16;
      fpBias = 'LONG';
    } else if (last.delta < -last.volume * 0.1) {
      fpScore += 16;
      fpBias = 'SHORT';
    }

    if (last.absorption === 'BULLISH') {
      fpScore += 16;
      fpBias = 'LONG';
      triggers.push('Absorption vendeuse');
    } else if (last.absorption === 'BEARISH') {
      fpScore += 16;
      fpBias = 'SHORT';
      triggers.push('Absorption acheteuse');
    }
  }
  fpScore = Math.min(97, Math.max(30, fpScore));

  // 3. CVD pillar
  let cvdScore = 50;
  let cvdBias: DirectionBias = 'NEUTRAL';
  if (cvdInfo.divergence === 'BULLISH') {
    cvdScore = 92;
    cvdBias = 'LONG';
    triggers.push('Divergence CVD haussière');
  } else if (cvdInfo.divergence === 'BEARISH') {
    cvdScore = 92;
    cvdBias = 'SHORT';
    triggers.push('Divergence CVD baissière');
  } else if (cvdInfo.slope === 'RISING') {
    cvdScore = 72;
    cvdBias = 'LONG';
  } else if (cvdInfo.slope === 'FALLING') {
    cvdScore = 72;
    cvdBias = 'SHORT';
  }

  // 4. DOM / Order Book pillar
  const imb = orderBook.imbalancePct;
  const domBias: DirectionBias = imb > 8 ? 'LONG' : imb < -8 ? 'SHORT' : 'NEUTRAL';
  let domScore = Math.min(96, Math.round(48 + Math.abs(imb) * 1.45));
  if (orderBook.largestBidWall && domBias === 'LONG') {
    domScore = Math.min(98, domScore + 10);
    triggers.push('Mur Bid institutionnel');
  } else if (orderBook.largestAskWall && domBias === 'SHORT') {
    domScore = Math.min(98, domScore + 10);
    triggers.push('Mur Ask institutionnel');
  }

  // 5. Killzone & Volatility pillar
  let kzScore = ipda.silverBulletActive ? 95 : ipda.killzoneActive ? 82 : 52;
  if (instrument.atrPct >= 3.5 || (instrument.assetClass === 'FOREX' && instrument.atrPct >= 1.1)) {
    kzScore = Math.min(98, kzScore + 8);
  }
  if (ipda.silverBulletActive) {
    triggers.push('Fenêtre Silver Bullet');
  }

  // Aggregate directional vote & alignment penalty
  const weightedLong =
    (ipdaBias === 'LONG' ? cfg.weights.ipda * ipdaScore : 0) +
    (fpBias === 'LONG' ? cfg.weights.footprint * fpScore : 0) +
    (cvdBias === 'LONG' ? cfg.weights.cvd * cvdScore : 0) +
    (domBias === 'LONG' ? cfg.weights.dom * domScore : 0);

  const weightedShort =
    (ipdaBias === 'SHORT' ? cfg.weights.ipda * ipdaScore : 0) +
    (fpBias === 'SHORT' ? cfg.weights.footprint * fpScore : 0) +
    (cvdBias === 'SHORT' ? cfg.weights.cvd * cvdScore : 0) +
    (domBias === 'SHORT' ? cfg.weights.dom * domScore : 0);

  const direction: DirectionBias =
    weightedLong - weightedShort > 6
      ? 'LONG'
      : weightedShort - weightedLong > 6
        ? 'SHORT'
        : 'NEUTRAL';

  const pillars: ConfluencePillar[] = [
    {
      key: 'IPDA',
      label: 'IPDA / ICT',
      weight: Math.round(cfg.weights.ipda * 100),
      score: Math.round(ipdaScore),
      weightedScore: Number((ipdaScore * cfg.weights.ipda).toFixed(1)),
      bias: ipdaBias,
      summary: `${ipda.structureShift.replace('_', ' ')} · ${ipda.priceZone}`,
    },
    {
      key: 'FOOTPRINT',
      label: 'Footprint',
      weight: Math.round(cfg.weights.footprint * 100),
      score: Math.round(fpScore),
      weightedScore: Number((fpScore * cfg.weights.footprint).toFixed(1)),
      bias: fpBias,
      summary:
        last?.absorption !== 'NONE'
          ? `Absorption ${last?.absorption === 'BULLISH' ? 'haussière' : 'baissière'}`
          : last?.stackedImbalance !== 'NONE'
            ? `Stacked ${last?.stackedImbalance}`
            : `Delta bougie ${last?.delta ?? 0}`,
    },
    {
      key: 'CVD',
      label: 'CVD',
      weight: Math.round(cfg.weights.cvd * 100),
      score: Math.round(cvdScore),
      weightedScore: Number((cvdScore * cfg.weights.cvd).toFixed(1)),
      bias: cvdBias,
      summary:
        cvdInfo.divergence !== 'NONE'
          ? `Divergence ${cvdInfo.divergence === 'BULLISH' ? 'haussière' : 'baissière'}`
          : `Pente ${cvdInfo.slope === 'RISING' ? 'haussière' : cvdInfo.slope === 'FALLING' ? 'baissière' : 'plate'}`,
    },
    {
      key: 'DOM',
      label: 'Carnet DOM',
      weight: Math.round(cfg.weights.dom * 100),
      score: Math.round(domScore),
      weightedScore: Number((domScore * cfg.weights.dom).toFixed(1)),
      bias: domBias,
      summary: `Imbalance ${imb >= 0 ? '+' : ''}${imb.toFixed(1)}%`,
    },
    {
      key: 'KILLZONE',
      label: 'Killzone & Vol.',
      weight: Math.round(cfg.weights.killzone * 100),
      score: Math.round(kzScore),
      weightedScore: Number((kzScore * cfg.weights.killzone).toFixed(1)),
      bias: direction,
      summary: `${ipda.killzoneName} · ATR ${instrument.atrPct.toFixed(2)}%`,
    },
  ];

  // Penalize mixed signals slightly so only true alignments hit A+
  const alignedCount = pillars
    .slice(0, 4)
    .filter((p) => p.bias === direction && direction !== 'NEUTRAL').length;
  const rawTotal = pillars.reduce((sum, p) => sum + p.weightedScore, 0);
  const alignmentFactor =
    direction === 'NEUTRAL' ? 0.72 : alignedCount === 4 ? 1.04 : alignedCount === 3 ? 0.96 : 0.82;
  const totalScore = Math.min(98, Math.max(25, Math.round(rawTotal * alignmentFactor)));

  const grade: SignalStrength =
    direction === 'NEUTRAL'
      ? 'WAIT'
      : totalScore >= 84
        ? 'A+'
        : totalScore >= 72
          ? 'A'
          : totalScore >= 60
            ? 'B'
            : 'WAIT';

  const entry = instrument.price;
  const atrDistance = Math.max(
    seed.tickSize * 6,
    entry * (seed.initialAtrPct / 100) * 0.14 * cfg.volatilityScale,
  );
  const isLong = direction !== 'SHORT';
  const stopLoss = roundToTick(
    isLong ? entry - atrDistance : entry + atrDistance,
    seed.tickSize,
    seed.decimals,
  );
  const tp1 = roundToTick(
    isLong ? entry + atrDistance * 1.4 : entry - atrDistance * 1.4,
    seed.tickSize,
    seed.decimals,
  );
  const tp2 = roundToTick(
    isLong ? entry + atrDistance * cfg.rrTarget : entry - atrDistance * cfg.rrTarget,
    seed.tickSize,
    seed.decimals,
  );
  const tp3 = roundToTick(
    isLong ? entry + atrDistance * (cfg.rrTarget + 1.2) : entry - atrDistance * (cfg.rrTarget + 1.2),
    seed.tickSize,
    seed.decimals,
  );

  const riskUsd = equityUsd * (riskPct / 100);
  const stopDist = Math.max(Math.abs(entry - stopLoss), seed.tickSize);
  const suggestedPositionSize = Number((riskUsd / stopDist).toFixed(entry > 500 ? 3 : 2));
  const suggestedNotionalUsd = Math.round(suggestedPositionSize * entry);

  const plan: TradePlan = {
    direction,
    entry,
    stopLoss,
    tp1,
    tp2,
    tp3,
    riskReward: cfg.rrTarget,
    riskPct,
    suggestedPositionSize,
    suggestedNotionalUsd,
    invalidationReason: isLong
      ? `Cassure franche sous ${stopLoss} (invalidation structurelle / OB haussier).`
      : `Clôture au-dessus de ${stopLoss} (invalidation structurelle / OB baissier).`,
  };

  const narrative =
    direction === 'NEUTRAL'
      ? `Confluence insuffisante sur ${seed.symbol} (${alignedCount}/4 piliers alignés). Attendre une prise de liquidité BSL/SSL ou un déséquilibre CVD.`
      : direction === 'LONG'
        ? `Alignement haussier (${alignedCount}/4 piliers) : ${ipda.priceZone === 'DISCOUNT' ? 'prix en zone Discount' : 'dynamique de rupture'} avec pression acheteuse DOM/CVD (${imb >= 0 ? '+' : ''}${imb.toFixed(1)}%).`
        : `Alignement baissier (${alignedCount}/4 piliers) : ${ipda.priceZone === 'PREMIUM' ? 'prix en zone Premium' : 'rejet structurel'} confirmé par un flux vendeur agressif (${imb.toFixed(1)}%).`;

  return {
    symbol: seed.symbol,
    horizon,
    timestamp: Date.now(),
    totalScore,
    direction,
    grade,
    meetsThreshold: totalScore >= threshold && direction !== 'NEUTRAL',
    threshold,
    pillars,
    plan,
    narrative,
    triggers: triggers.slice(0, 5),
  };
}
