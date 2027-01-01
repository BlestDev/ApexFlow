// server.ts
import "dotenv/config";
import cors from "cors";
import express from "express";
import http from "http";
import path2 from "path";
import { createServer as createViteServer } from "vite";
import { WebSocket as WebSocket2, WebSocketServer } from "ws";
import { z } from "zod";

// server/auth.ts
import crypto from "crypto";
function isAuthEnforced() {
  return Boolean(process.env.API_ACCESS_KEY?.trim());
}
function verifyAccessKey(provided) {
  const expected = process.env.API_ACCESS_KEY?.trim();
  if (!expected) return true;
  if (!provided || typeof provided !== "string") return false;
  const expectedBuf = Buffer.from(expected, "utf8");
  const providedBuf = Buffer.from(provided.trim(), "utf8");
  if (expectedBuf.length !== providedBuf.length) {
    return false;
  }
  return crypto.timingSafeEqual(expectedBuf, providedBuf);
}
function extractBearerToken(headerValue) {
  if (!headerValue || !headerValue.startsWith("Bearer ")) return null;
  const token = headerValue.slice(7).trim();
  return token.length > 0 ? token : null;
}
function requireApiKey(req, res, next) {
  if (!isAuthEnforced()) {
    next();
    return;
  }
  const token = extractBearerToken(req.headers.authorization);
  if (!verifyAccessKey(token)) {
    res.status(401).json({
      error: "Acc\xE8s non autoris\xE9. Cl\xE9 API_ACCESS_KEY requise.",
      authRequired: true
    });
    return;
  }
  next();
}

// server/instruments.ts
var INSTRUMENT_CATALOG = [
  // Crypto Futures — Core (9) + Extended (8) = 17 pairs
  {
    symbol: "SOLUSDT",
    label: "SOL / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "SOL",
    quoteAsset: "USDT",
    decimals: 2,
    tickSize: 0.05,
    contractSize: 1,
    initialPrice: 189.45,
    initialChange24h: 6.84,
    initialAtrPct: 5.42,
    initialVolume24h: 482e7,
    spreadBps: 0.8,
    fundingRatePct: 0.0182,
    openInterestUsd: 194e7,
    binanceSymbol: "solusdt",
    isCore: true
  },
  {
    symbol: "BTCUSDT",
    label: "BTC / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "BTC",
    quoteAsset: "USDT",
    decimals: 1,
    tickSize: 1,
    contractSize: 1,
    initialPrice: 94280.5,
    initialChange24h: 2.91,
    initialAtrPct: 3.18,
    initialVolume24h: 1845e7,
    spreadBps: 0.2,
    fundingRatePct: 0.0104,
    openInterestUsd: 985e7,
    binanceSymbol: "btcusdt",
    isCore: true
  },
  {
    symbol: "ETHUSDT",
    label: "ETH / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "ETH",
    quoteAsset: "USDT",
    decimals: 2,
    tickSize: 0.5,
    contractSize: 1,
    initialPrice: 3418.2,
    initialChange24h: 4.12,
    initialAtrPct: 3.94,
    initialVolume24h: 962e7,
    spreadBps: 0.3,
    fundingRatePct: 0.0135,
    openInterestUsd: 512e7,
    binanceSymbol: "ethusdt",
    isCore: true
  },
  {
    symbol: "WIFUSDT",
    label: "WIF / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "WIF",
    quoteAsset: "USDT",
    decimals: 4,
    tickSize: 1e-3,
    contractSize: 1,
    initialPrice: 2.482,
    initialChange24h: -9.15,
    initialAtrPct: 8.76,
    initialVolume24h: 119e7,
    spreadBps: 2.4,
    fundingRatePct: -85e-4,
    openInterestUsd: 42e7,
    binanceSymbol: "wifusdt",
    isCore: true
  },
  {
    symbol: "SUIUSDT",
    label: "SUI / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "SUI",
    quoteAsset: "USDT",
    decimals: 4,
    tickSize: 1e-3,
    contractSize: 1,
    initialPrice: 4.126,
    initialChange24h: 11.4,
    initialAtrPct: 7.35,
    initialVolume24h: 231e7,
    spreadBps: 1.6,
    fundingRatePct: 0.0241,
    openInterestUsd: 89e7,
    binanceSymbol: "suiusdt",
    isCore: true
  },
  {
    symbol: "XRPUSDT",
    label: "XRP / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "XRP",
    quoteAsset: "USDT",
    decimals: 4,
    tickSize: 5e-4,
    contractSize: 1,
    initialPrice: 2.3185,
    initialChange24h: -3.72,
    initialAtrPct: 5.14,
    initialVolume24h: 544e7,
    spreadBps: 0.9,
    fundingRatePct: 72e-4,
    openInterestUsd: 218e7,
    binanceSymbol: "xrpusdt",
    isCore: true
  },
  {
    symbol: "DOGEUSDT",
    label: "DOGE / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "DOGE",
    quoteAsset: "USDT",
    decimals: 5,
    tickSize: 1e-4,
    contractSize: 1,
    initialPrice: 0.3482,
    initialChange24h: 5.26,
    initialAtrPct: 6.19,
    initialVolume24h: 368e7,
    spreadBps: 1.2,
    fundingRatePct: 0.0159,
    openInterestUsd: 142e7,
    binanceSymbol: "dogeusdt",
    isCore: true
  },
  {
    symbol: "AVAXUSDT",
    label: "AVAX / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "AVAX",
    quoteAsset: "USDT",
    decimals: 2,
    tickSize: 0.02,
    contractSize: 1,
    initialPrice: 41.86,
    initialChange24h: -4.45,
    initialAtrPct: 4.88,
    initialVolume24h: 98e7,
    spreadBps: 1.4,
    fundingRatePct: 41e-4,
    openInterestUsd: 54e7,
    binanceSymbol: "avaxusdt",
    isCore: true
  },
  {
    symbol: "BNBUSDT",
    label: "BNB / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "BNB",
    quoteAsset: "USDT",
    decimals: 2,
    tickSize: 0.1,
    contractSize: 1,
    initialPrice: 688.4,
    initialChange24h: 1.84,
    initialAtrPct: 2.74,
    initialVolume24h: 182e7,
    spreadBps: 0.5,
    fundingRatePct: 92e-4,
    openInterestUsd: 91e7,
    binanceSymbol: "bnbusdt",
    isCore: true
  },
  // Extended Crypto Futures (8)
  {
    symbol: "LINKUSDT",
    label: "LINK / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "LINK",
    quoteAsset: "USDT",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1,
    initialPrice: 23.84,
    initialChange24h: 5.92,
    initialAtrPct: 5.65,
    initialVolume24h: 112e7,
    spreadBps: 1.1,
    fundingRatePct: 0.014,
    openInterestUsd: 62e7,
    binanceSymbol: "linkusdt",
    isCore: false
  },
  {
    symbol: "NEARUSDT",
    label: "NEAR / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "NEAR",
    quoteAsset: "USDT",
    decimals: 3,
    tickSize: 2e-3,
    contractSize: 1,
    initialPrice: 5.42,
    initialChange24h: -6.18,
    initialAtrPct: 6.44,
    initialVolume24h: 79e7,
    spreadBps: 1.5,
    fundingRatePct: 6e-3,
    openInterestUsd: 38e7,
    binanceSymbol: "nearusdt",
    isCore: false
  },
  {
    symbol: "APTUSDT",
    label: "APT / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "APT",
    quoteAsset: "USDT",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1,
    initialPrice: 9.86,
    initialChange24h: 8.15,
    initialAtrPct: 6.82,
    initialVolume24h: 72e7,
    spreadBps: 1.4,
    fundingRatePct: 0.019,
    openInterestUsd: 34e7,
    binanceSymbol: "aptusdt",
    isCore: false
  },
  {
    symbol: "ARBUSDT",
    label: "ARB / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "ARB",
    quoteAsset: "USDT",
    decimals: 4,
    tickSize: 5e-4,
    contractSize: 1,
    initialPrice: 0.842,
    initialChange24h: -2.94,
    initialAtrPct: 5.21,
    initialVolume24h: 64e7,
    spreadBps: 1.6,
    fundingRatePct: 8e-3,
    openInterestUsd: 29e7,
    binanceSymbol: "arbusdt",
    isCore: false
  },
  {
    symbol: "OPUSDT",
    label: "OP / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "OP",
    quoteAsset: "USDT",
    decimals: 4,
    tickSize: 1e-3,
    contractSize: 1,
    initialPrice: 1.984,
    initialChange24h: 3.45,
    initialAtrPct: 5.48,
    initialVolume24h: 53e7,
    spreadBps: 1.7,
    fundingRatePct: 0.011,
    openInterestUsd: 26e7,
    binanceSymbol: "opusdt",
    isCore: false
  },
  {
    symbol: "INJUSDT",
    label: "INJ / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "INJ",
    quoteAsset: "USDT",
    decimals: 3,
    tickSize: 0.01,
    contractSize: 1,
    initialPrice: 22.14,
    initialChange24h: -5.32,
    initialAtrPct: 6.95,
    initialVolume24h: 495e6,
    spreadBps: 1.8,
    fundingRatePct: -4e-3,
    openInterestUsd: 235e6,
    binanceSymbol: "injusdt",
    isCore: false
  },
  {
    symbol: "RENDERUSDT",
    label: "RENDER / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "RENDER",
    quoteAsset: "USDT",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1,
    initialPrice: 7.56,
    initialChange24h: 9.24,
    initialAtrPct: 7.62,
    initialVolume24h: 61e7,
    spreadBps: 1.9,
    fundingRatePct: 0.021,
    openInterestUsd: 28e7,
    binanceSymbol: "renderusdt",
    isCore: false
  },
  {
    symbol: "LTCUSDT",
    label: "LTC / USDT Perp",
    assetClass: "CRYPTO",
    baseAsset: "LTC",
    quoteAsset: "USDT",
    decimals: 2,
    tickSize: 0.05,
    contractSize: 1,
    initialPrice: 106.45,
    initialChange24h: 4.18,
    initialAtrPct: 4.12,
    initialVolume24h: 81e7,
    spreadBps: 0.9,
    fundingRatePct: 0.01,
    openInterestUsd: 43e7,
    binanceSymbol: "ltcusdt",
    isCore: false
  },
  // Forex & Métaux — Core (7) + Extended (4) = 11 pairs
  {
    symbol: "XAUUSD",
    label: "XAU / USD Gold",
    assetClass: "FOREX",
    baseAsset: "XAU",
    quoteAsset: "USD",
    decimals: 2,
    tickSize: 0.1,
    contractSize: 100,
    initialPrice: 2664.8,
    initialChange24h: 1.18,
    initialAtrPct: 1.42,
    initialVolume24h: 124e9,
    spreadBps: 1.1,
    isCore: true
  },
  {
    symbol: "GBPJPY",
    label: "GBP / JPY",
    assetClass: "FOREX",
    baseAsset: "GBP",
    quoteAsset: "JPY",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1e5,
    initialPrice: 196.425,
    initialChange24h: 0.94,
    initialAtrPct: 1.28,
    initialVolume24h: 88e9,
    spreadBps: 1.5,
    isCore: true
  },
  {
    symbol: "EURUSD",
    label: "EUR / USD",
    assetClass: "FOREX",
    baseAsset: "EUR",
    quoteAsset: "USD",
    decimals: 5,
    tickSize: 5e-5,
    contractSize: 1e5,
    initialPrice: 1.04285,
    initialChange24h: -0.46,
    initialAtrPct: 0.78,
    initialVolume24h: 41e10,
    spreadBps: 0.6,
    isCore: true
  },
  {
    symbol: "GBPUSD",
    label: "GBP / USD",
    assetClass: "FOREX",
    baseAsset: "GBP",
    quoteAsset: "USD",
    decimals: 5,
    tickSize: 5e-5,
    contractSize: 1e5,
    initialPrice: 1.2546,
    initialChange24h: 0.31,
    initialAtrPct: 0.92,
    initialVolume24h: 245e9,
    spreadBps: 0.8,
    isCore: true
  },
  {
    symbol: "USDJPY",
    label: "USD / JPY",
    assetClass: "FOREX",
    baseAsset: "USD",
    quoteAsset: "JPY",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1e5,
    initialPrice: 156.58,
    initialChange24h: 0.62,
    initialAtrPct: 1.04,
    initialVolume24h: 318e9,
    spreadBps: 0.7,
    isCore: true
  },
  {
    symbol: "EURJPY",
    label: "EUR / JPY",
    assetClass: "FOREX",
    baseAsset: "EUR",
    quoteAsset: "JPY",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1e5,
    initialPrice: 163.285,
    initialChange24h: -0.28,
    initialAtrPct: 1.12,
    initialVolume24h: 112e9,
    spreadBps: 1.1,
    isCore: true
  },
  {
    symbol: "AUDJPY",
    label: "AUD / JPY",
    assetClass: "FOREX",
    baseAsset: "AUD",
    quoteAsset: "JPY",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1e5,
    initialPrice: 97.64,
    initialChange24h: 0.78,
    initialAtrPct: 1.19,
    initialVolume24h: 74e9,
    spreadBps: 1.4,
    isCore: true
  },
  // Extended Forex & Métaux (4)
  {
    symbol: "XAGUSD",
    label: "XAG / USD Silver",
    assetClass: "FOREX",
    baseAsset: "XAG",
    quoteAsset: "USD",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 5e3,
    initialPrice: 29.845,
    initialChange24h: 2.14,
    initialAtrPct: 2.15,
    initialVolume24h: 38e9,
    spreadBps: 2.1,
    isCore: false
  },
  {
    symbol: "NZDJPY",
    label: "NZD / JPY",
    assetClass: "FOREX",
    baseAsset: "NZD",
    quoteAsset: "JPY",
    decimals: 3,
    tickSize: 5e-3,
    contractSize: 1e5,
    initialPrice: 88.42,
    initialChange24h: -0.58,
    initialAtrPct: 1.14,
    initialVolume24h: 49e9,
    spreadBps: 1.6,
    isCore: false
  },
  {
    symbol: "USDCAD",
    label: "USD / CAD",
    assetClass: "FOREX",
    baseAsset: "USD",
    quoteAsset: "CAD",
    decimals: 5,
    tickSize: 5e-5,
    contractSize: 1e5,
    initialPrice: 1.4368,
    initialChange24h: 0.24,
    initialAtrPct: 0.68,
    initialVolume24h: 132e9,
    spreadBps: 0.9,
    isCore: false
  },
  {
    symbol: "EURGBP",
    label: "EUR / GBP",
    assetClass: "FOREX",
    baseAsset: "EUR",
    quoteAsset: "GBP",
    decimals: 5,
    tickSize: 5e-5,
    contractSize: 1e5,
    initialPrice: 0.8312,
    initialChange24h: -0.32,
    initialAtrPct: 0.56,
    initialVolume24h: 95e9,
    spreadBps: 1,
    isCore: false
  }
];
var SYMBOL_SET = new Set(INSTRUMENT_CATALOG.map((item) => item.symbol));
function registerDynamicSymbol(symbol) {
  SYMBOL_SET.add(symbol);
}
function roundToTick(price, tickSize, decimals) {
  const stepped = Math.round(price / tickSize) * tickSize;
  return Number(stepped.toFixed(decimals));
}

// server/marketService.ts
import WebSocket from "ws";

// server/quantEngine.ts
var HORIZON_CONFIG = {
  SCALP_M1_M5: {
    label: "Scalping Killzones",
    executionTf: "M1 / M5",
    biasTf: "M15",
    candleMs: 6e4,
    volatilityScale: 0.45,
    rrTarget: 2.4,
    weights: { ipda: 0.22, footprint: 0.3, cvd: 0.2, dom: 0.18, killzone: 0.1 }
  },
  INTRADAY_M15_H1: {
    label: "Intraday Silver Bullet",
    executionTf: "M15",
    biasTf: "H1",
    candleMs: 9e5,
    volatilityScale: 1,
    rrTarget: 2.8,
    weights: { ipda: 0.3, footprint: 0.23, cvd: 0.2, dom: 0.15, killzone: 0.12 }
  },
  MTF_H4_M5: {
    label: "Multi-Timeframe Institutionnel",
    executionTf: "M5 / M15",
    biasTf: "H4 / D1",
    candleMs: 3e5,
    volatilityScale: 0.72,
    rrTarget: 3.2,
    weights: { ipda: 0.34, footprint: 0.22, cvd: 0.19, dom: 0.15, killzone: 0.1 }
  }
};
function getKillzoneStatus(now = /* @__PURE__ */ new Date()) {
  const hour = now.getUTCHours();
  const minute = now.getUTCMinutes();
  const hm = hour + minute / 60;
  if (hm >= 8 && hm < 9) {
    return { active: true, name: "London Silver Bullet", silverBullet: true };
  }
  if (hm >= 7 && hm < 10) {
    return { active: true, name: "London Open Killzone", silverBullet: false };
  }
  if (hm >= 14 && hm < 15) {
    return { active: true, name: "NY AM Silver Bullet", silverBullet: true };
  }
  if (hm >= 12 && hm < 15.5) {
    return { active: true, name: "New York AM Killzone", silverBullet: false };
  }
  if (hm >= 19 && hm < 20) {
    return { active: true, name: "NY PM Silver Bullet", silverBullet: true };
  }
  if (hm >= 18 && hm < 20.5) {
    return { active: true, name: "New York PM Killzone", silverBullet: false };
  }
  if (hm >= 0 && hm < 4) {
    return { active: true, name: "Asia Liquidity Range", silverBullet: false };
  }
  return { active: false, name: "Inter-Session", silverBullet: false };
}
function seededRandom(seed) {
  let state = seed % 2147483647;
  if (state <= 0) state += 2147483646;
  return () => {
    state = state * 16807 % 2147483647;
    return (state - 1) / 2147483646;
  };
}
function buildFootprintClusters(low, high, open, close, volume, tickSize, decimals, rand) {
  const levelCount = 7;
  const span = Math.max(high - low, tickSize * levelCount);
  const step = Math.max(tickSize, span / (levelCount - 1));
  const isBull = close >= open;
  const bodyCenter = (open + close) / 2;
  const rawLevels = [];
  for (let i = 0; i < levelCount; i++) {
    const rawPrice = low + step * i;
    const price = roundToTick(rawPrice, tickSize, decimals);
    const distFromCenter = Math.abs(price - bodyCenter) / Math.max(span, tickSize);
    const weight = Math.max(0.28, 1.15 - distFromCenter * 0.9);
    const levelVol = volume / levelCount * weight * (0.65 + rand() * 0.75);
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
  const clusters = rawLevels.map((lvl, idx) => {
    const delta = lvl.askVol - lvl.bidVol;
    const totalVol = lvl.askVol + lvl.bidVol;
    totalDelta += delta;
    if (totalVol > maxVol) {
      maxVol = totalVol;
      pocPrice = lvl.price;
    }
    let imbalance = "NONE";
    const prevBid = idx > 0 ? rawLevels[idx - 1].bidVol : lvl.bidVol;
    const nextAsk = idx < rawLevels.length - 1 ? rawLevels[idx + 1].askVol : lvl.askVol;
    if (lvl.askVol >= prevBid * 2.25 && lvl.askVol > volume * 0.08) {
      imbalance = "BUY";
      buyRun += 1;
      sellRun = 0;
    } else if (lvl.bidVol >= nextAsk * 2.25 && lvl.bidVol > volume * 0.08) {
      imbalance = "SELL";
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
      isPoc: false
    };
  });
  for (const c of clusters) {
    if (c.price === pocPrice) {
      c.isPoc = true;
    }
  }
  const stackedImbalance = maxBuyRun >= 2 ? "BUY" : maxSellRun >= 2 ? "SELL" : "NONE";
  let absorption = "NONE";
  if (totalDelta < -volume * 0.14 && close > open) {
    absorption = "BULLISH";
  } else if (totalDelta > volume * 0.14 && close < open) {
    absorption = "BEARISH";
  }
  return { clusters, delta: totalDelta, pocPrice, stackedImbalance, absorption };
}
function generateInitialCandles(seed, horizon, currentPrice, count = 36) {
  const cfg = HORIZON_CONFIG[horizon];
  const hash = seed.symbol.split("").reduce((acc, ch) => acc + ch.charCodeAt(0) * 17, 0);
  const rand = seededRandom(hash + horizon.length * 91);
  const stepPct = Math.max(9e-4, seed.initialAtrPct / 100 * 0.16 * cfg.volatilityScale);
  const prices = [currentPrice];
  for (let i = 1; i < count; i++) {
    const prev = prices[0];
    const drift = (rand() - 0.5) * 2.1 * stepPct;
    const wave = Math.sin(i * 0.42 + hash * 0.01) * stepPct * 0.55;
    prices.unshift(Math.max(seed.tickSize * 10, prev / (1 + drift + wave)));
  }
  const now = Date.now();
  let cvd = 0;
  const candles = [];
  for (let i = 0; i < count; i++) {
    const open = roundToTick(i === 0 ? prices[0] : candles[i - 1].close, seed.tickSize, seed.decimals);
    const close = roundToTick(prices[i], seed.tickSize, seed.decimals);
    const body = Math.abs(close - open);
    const wickUp = Math.max(seed.tickSize, body * (0.25 + rand() * 0.85) + open * stepPct * 0.25);
    const wickDown = Math.max(seed.tickSize, body * (0.25 + rand() * 0.85) + open * stepPct * 0.25);
    const high = roundToTick(Math.max(open, close) + wickUp, seed.tickSize, seed.decimals);
    const low = roundToTick(Math.min(open, close) - wickDown, seed.tickSize, seed.decimals);
    const baseVol = seed.assetClass === "CRYPTO" ? Math.round(900 + rand() * 2400) : Math.round(450 + rand() * 1400);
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
      clusters: fp.clusters
    });
  }
  return candles;
}
function buildOrderBook(seed, midPrice, biasDrift) {
  const spreadAbs = Math.max(seed.tickSize, midPrice * (seed.spreadBps / 1e4));
  const levels = 14;
  const step = Math.max(seed.tickSize, midPrice * 28e-5);
  const rawBids = [];
  const rawAsks = [];
  let bidSum = 0;
  let askSum = 0;
  for (let i = 0; i < levels; i++) {
    const bidPrice = roundToTick(midPrice - spreadAbs / 2 - i * step, seed.tickSize, seed.decimals);
    const askPrice = roundToTick(midPrice + spreadAbs / 2 + i * step, seed.tickSize, seed.decimals);
    const baseLiquidity = seed.assetClass === "CRYPTO" ? 40 + 14e3 / Math.max(midPrice, 0.25) : 120;
    const distanceFactor = 0.7 + i / levels * 1.15;
    const bidWallSpike = i === 3 || i === 8 ? Math.random() < 0.45 ? 3.2 : 1 : Math.random() < 0.09 ? 2.9 : 1;
    const askWallSpike = i === 4 || i === 9 ? Math.random() < 0.45 ? 3.2 : 1 : Math.random() < 0.09 ? 2.9 : 1;
    const bidBiasBoost = biasDrift >= 0 ? 1.16 : 0.88;
    const askBiasBoost = biasDrift <= 0 ? 1.16 : 0.88;
    const bidSize = Number(
      Math.max(1, baseLiquidity * distanceFactor * bidWallSpike * bidBiasBoost * (0.65 + Math.random() * 0.7)).toFixed(
        midPrice > 1e3 ? 2 : 1
      )
    );
    const askSize = Number(
      Math.max(1, baseLiquidity * distanceFactor * askWallSpike * askBiasBoost * (0.65 + Math.random() * 0.7)).toFixed(
        midPrice > 1e3 ? 2 : 1
      )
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
  let largestBidWall = null;
  const bids = rawBids.map((b) => {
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
      heatIntensity: Number(Math.min(1, b.size / Math.max(maxBid, 1)).toFixed(3))
    };
  });
  let runningAsk = 0;
  let largestAskWall = null;
  const asks = rawAsks.map((a) => {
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
      heatIntensity: Number(Math.min(1, a.size / Math.max(maxAsk, 1)).toFixed(3))
    };
  });
  const denom = bidSum + askSum;
  const imbalancePct = denom > 0 ? Number(((bidSum - askSum) / denom * 100).toFixed(1)) : 0;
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
    largestAskWall
  };
}
function createTapePrint(seed, price, sideHint, idSeq) {
  const isInstRoll = Math.random();
  const isInstitutional = isInstRoll > 0.86;
  const isSweep = isInstRoll > 0.94;
  const baseQty = seed.assetClass === "CRYPTO" ? 600 / Math.max(price, 0.25) : 18;
  const mult = isSweep ? 6.5 : isInstitutional ? 3.2 : 0.45 + Math.random() * 1.1;
  const size = Number(Math.max(0.05, baseQty * mult).toFixed(price > 5e3 ? 3 : price > 100 ? 2 : 1));
  const notionalUsd = Math.round(size * price * (seed.assetClass === "FOREX" ? 120 : 1));
  return {
    id: `${seed.symbol}_${idSeq}`,
    time: Date.now(),
    price: roundToTick(price, seed.tickSize, seed.decimals),
    size,
    side: sideHint,
    notionalUsd,
    isInstitutional,
    isSweep
  };
}
function detectCvdDynamics(candles) {
  if (candles.length < 10) {
    return { slope: "FLAT", divergence: "NONE" };
  }
  const recent = candles.slice(-6);
  const prev = candles.slice(-14, -6);
  const cvdDelta = recent[recent.length - 1].cvd - recent[0].cvd;
  const slope = cvdDelta > 150 ? "RISING" : cvdDelta < -150 ? "FALLING" : "FLAT";
  const recentLow = Math.min(...recent.map((c) => c.low));
  const prevLow = Math.min(...prev.map((c) => c.low));
  const recentHigh = Math.max(...recent.map((c) => c.high));
  const prevHigh = Math.max(...prev.map((c) => c.high));
  const recentCvdMin = Math.min(...recent.map((c) => c.cvd));
  const prevCvdMin = Math.min(...prev.map((c) => c.cvd));
  const recentCvdMax = Math.max(...recent.map((c) => c.cvd));
  const prevCvdMax = Math.max(...prev.map((c) => c.cvd));
  if (recentLow < prevLow && recentCvdMin > prevCvdMin) {
    return { slope, divergence: "BULLISH" };
  }
  if (recentHigh > prevHigh && recentCvdMax < prevCvdMax) {
    return { slope, divergence: "BEARISH" };
  }
  return { slope, divergence: "NONE" };
}
function analyzeIpda(seed, candles, horizon) {
  const cfg = HORIZON_CONFIG[horizon];
  const kz = getKillzoneStatus();
  const windowCandles = candles.slice(-30);
  const current = windowCandles[windowCandles.length - 1]?.close ?? seed.initialPrice;
  const ipdaRangeHigh = Math.max(...windowCandles.map((c) => c.high));
  const ipdaRangeLow = Math.min(...windowCandles.map((c) => c.low));
  const equilibrium = roundToTick((ipdaRangeHigh + ipdaRangeLow) / 2, seed.tickSize, seed.decimals);
  const rangeSpan = Math.max(ipdaRangeHigh - ipdaRangeLow, seed.tickSize * 5);
  const relPos = (current - ipdaRangeLow) / rangeSpan;
  const priceZone = relPos >= 0.56 ? "PREMIUM" : relPos <= 0.44 ? "DISCOUNT" : "EQUILIBRIUM";
  const isUptrend = current >= candles[0]?.open;
  const oteTop = roundToTick(
    isUptrend ? ipdaRangeHigh - rangeSpan * 0.618 : ipdaRangeLow + rangeSpan * 0.786,
    seed.tickSize,
    seed.decimals
  );
  const oteBottom = roundToTick(
    isUptrend ? ipdaRangeHigh - rangeSpan * 0.786 : ipdaRangeLow + rangeSpan * 0.618,
    seed.tickSize,
    seed.decimals
  );
  const zones = [];
  zones.push({
    id: `${seed.symbol}_BSL`,
    type: "BSL",
    side: "BEARISH",
    top: ipdaRangeHigh,
    bottom: roundToTick(ipdaRangeHigh - rangeSpan * 0.03, seed.tickSize, seed.decimals),
    label: "BSL \xB7 Buy-Side Liquidity",
    mitigated: false,
    strength: 92,
    createdAt: windowCandles[0]?.time ?? Date.now()
  });
  zones.push({
    id: `${seed.symbol}_SSL`,
    type: "SSL",
    side: "BULLISH",
    top: roundToTick(ipdaRangeLow + rangeSpan * 0.03, seed.tickSize, seed.decimals),
    bottom: ipdaRangeLow,
    label: "SSL \xB7 Sell-Side Liquidity",
    mitigated: false,
    strength: 90,
    createdAt: windowCandles[0]?.time ?? Date.now()
  });
  for (let i = windowCandles.length - 1; i >= 2; i--) {
    const c1 = windowCandles[i - 2];
    const c2 = windowCandles[i - 1];
    const c3 = windowCandles[i];
    if (c3.low > c1.high && zones.filter((z2) => z2.type === "FVG").length < 3) {
      const mitigated = windowCandles.slice(i + 1).some((f) => f.low <= c3.low);
      zones.push({
        id: `${seed.symbol}_FVG_B_${i}`,
        type: "FVG",
        side: "BULLISH",
        top: c3.low,
        bottom: c1.high,
        label: "FVG Haussier",
        mitigated,
        strength: Math.min(96, Math.round(62 + (c3.low - c1.high) / rangeSpan * 280)),
        createdAt: c2.time
      });
    } else if (c3.high < c1.low && zones.filter((z2) => z2.type === "FVG").length < 3) {
      const mitigated = windowCandles.slice(i + 1).some((f) => f.high >= c3.high);
      zones.push({
        id: `${seed.symbol}_FVG_S_${i}`,
        type: "FVG",
        side: "BEARISH",
        top: c1.low,
        bottom: c3.high,
        label: "FVG Baissier",
        mitigated,
        strength: Math.min(96, Math.round(62 + (c1.low - c3.high) / rangeSpan * 280)),
        createdAt: c2.time
      });
    }
  }
  const avgBody = windowCandles.reduce((sum, c) => sum + Math.abs(c.close - c.open), 0) / Math.max(1, windowCandles.length);
  for (let i = windowCandles.length - 2; i >= 1; i--) {
    const prev = windowCandles[i - 1];
    const impulse = windowCandles[i];
    const impulseBody = Math.abs(impulse.close - impulse.open);
    if (impulseBody > avgBody * 1.45 && zones.filter((z2) => z2.type === "OB").length < 2) {
      if (impulse.close > impulse.open && prev.close < prev.open) {
        zones.push({
          id: `${seed.symbol}_OB_B_${i}`,
          type: "OB",
          side: "BULLISH",
          top: prev.open,
          bottom: prev.low,
          label: "OB Haussier",
          mitigated: current < prev.open,
          strength: 84,
          createdAt: prev.time
        });
      } else if (impulse.close < impulse.open && prev.close > prev.open) {
        zones.push({
          id: `${seed.symbol}_OB_S_${i}`,
          type: "OB",
          side: "BEARISH",
          top: prev.high,
          bottom: prev.open,
          label: "OB Baissier",
          mitigated: current > prev.open,
          strength: 84,
          createdAt: prev.time
        });
      }
    }
  }
  if (!zones.some((z2) => z2.type === "FVG")) {
    const bull = isUptrend;
    const fTop = roundToTick(
      bull ? equilibrium - rangeSpan * 0.06 : equilibrium + rangeSpan * 0.14,
      seed.tickSize,
      seed.decimals
    );
    const fBot = roundToTick(
      bull ? equilibrium - rangeSpan * 0.14 : equilibrium + rangeSpan * 0.06,
      seed.tickSize,
      seed.decimals
    );
    zones.push({
      id: `${seed.symbol}_FVG_SYN`,
      type: "FVG",
      side: bull ? "BULLISH" : "BEARISH",
      top: fTop,
      bottom: fBot,
      label: bull ? "FVG Haussier" : "FVG Baissier",
      mitigated: false,
      strength: 71,
      createdAt: windowCandles[windowCandles.length - 4]?.time ?? Date.now()
    });
  }
  const last = windowCandles[windowCandles.length - 1];
  const prev5 = windowCandles.slice(-8, -2);
  const prev5High = Math.max(...prev5.map((c) => c.high));
  const prev5Low = Math.min(...prev5.map((c) => c.low));
  let structureShift = "RANGE";
  if (last.close > prev5High) {
    structureShift = isUptrend ? "BOS_BULLISH" : "MSS_BULLISH";
  } else if (last.close < prev5Low) {
    structureShift = !isUptrend ? "BOS_BEARISH" : "MSS_BEARISH";
  } else {
    structureShift = isUptrend ? "BOS_BULLISH" : "BOS_BEARISH";
  }
  let liquiditySweep = "NONE";
  if (last.low <= ipdaRangeLow * 1.001 && last.close > last.open) {
    liquiditySweep = "SSL_SWEPT";
  } else if (last.high >= ipdaRangeHigh * 0.999 && last.close < last.open) {
    liquiditySweep = "BSL_SWEPT";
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
    zones
  };
}
function evaluateConfluence(seed, instrument, candles, orderBook, ipda, horizon, threshold, equityUsd, riskPct) {
  const cfg = HORIZON_CONFIG[horizon];
  const last = candles[candles.length - 1];
  const cvdInfo = detectCvdDynamics(candles);
  let ipdaScore = 54;
  let ipdaBullVotes = 0;
  let ipdaBearVotes = 0;
  const triggers = [];
  if (ipda.structureShift === "MSS_BULLISH" || ipda.structureShift === "BOS_BULLISH") {
    ipdaBullVotes += 2;
    ipdaScore += 14;
    triggers.push(ipda.structureShift === "MSS_BULLISH" ? "MSS Haussier" : "BOS Haussier");
  } else if (ipda.structureShift === "MSS_BEARISH" || ipda.structureShift === "BOS_BEARISH") {
    ipdaBearVotes += 2;
    ipdaScore += 14;
    triggers.push(ipda.structureShift === "MSS_BEARISH" ? "MSS Baissier" : "BOS Baissier");
  }
  if (ipda.priceZone === "DISCOUNT") {
    ipdaBullVotes += 1.5;
    ipdaScore += 12;
    triggers.push("Zone Discount (<50%)");
  } else if (ipda.priceZone === "PREMIUM") {
    ipdaBearVotes += 1.5;
    ipdaScore += 12;
    triggers.push("Zone Premium (>50%)");
  }
  if (ipda.liquiditySweep === "SSL_SWEPT") {
    ipdaBullVotes += 2;
    ipdaScore += 14;
    triggers.push("Sweep SSL d\xE9tect\xE9");
  } else if (ipda.liquiditySweep === "BSL_SWEPT") {
    ipdaBearVotes += 2;
    ipdaScore += 14;
    triggers.push("Sweep BSL d\xE9tect\xE9");
  }
  if (ipda.displacementActive) {
    ipdaScore += 8;
    triggers.push("Displacement actif");
  }
  const ipdaBias = ipdaBullVotes > ipdaBearVotes ? "LONG" : ipdaBearVotes > ipdaBullVotes ? "SHORT" : "NEUTRAL";
  ipdaScore = Math.min(98, Math.max(30, ipdaScore));
  let fpScore = 52;
  let fpBias = "NEUTRAL";
  if (last) {
    if (last.stackedImbalance === "BUY") {
      fpScore += 28;
      fpBias = "LONG";
      triggers.push("Stacked Imbalance Ask");
    } else if (last.stackedImbalance === "SELL") {
      fpScore += 28;
      fpBias = "SHORT";
      triggers.push("Stacked Imbalance Bid");
    } else if (last.delta > last.volume * 0.1) {
      fpScore += 16;
      fpBias = "LONG";
    } else if (last.delta < -last.volume * 0.1) {
      fpScore += 16;
      fpBias = "SHORT";
    }
    if (last.absorption === "BULLISH") {
      fpScore += 16;
      fpBias = "LONG";
      triggers.push("Absorption vendeuse");
    } else if (last.absorption === "BEARISH") {
      fpScore += 16;
      fpBias = "SHORT";
      triggers.push("Absorption acheteuse");
    }
  }
  fpScore = Math.min(97, Math.max(30, fpScore));
  let cvdScore = 50;
  let cvdBias = "NEUTRAL";
  if (cvdInfo.divergence === "BULLISH") {
    cvdScore = 92;
    cvdBias = "LONG";
    triggers.push("Divergence CVD haussi\xE8re");
  } else if (cvdInfo.divergence === "BEARISH") {
    cvdScore = 92;
    cvdBias = "SHORT";
    triggers.push("Divergence CVD baissi\xE8re");
  } else if (cvdInfo.slope === "RISING") {
    cvdScore = 72;
    cvdBias = "LONG";
  } else if (cvdInfo.slope === "FALLING") {
    cvdScore = 72;
    cvdBias = "SHORT";
  }
  const imb = orderBook.imbalancePct;
  const domBias = imb > 8 ? "LONG" : imb < -8 ? "SHORT" : "NEUTRAL";
  let domScore = Math.min(96, Math.round(48 + Math.abs(imb) * 1.45));
  if (orderBook.largestBidWall && domBias === "LONG") {
    domScore = Math.min(98, domScore + 10);
    triggers.push("Mur Bid institutionnel");
  } else if (orderBook.largestAskWall && domBias === "SHORT") {
    domScore = Math.min(98, domScore + 10);
    triggers.push("Mur Ask institutionnel");
  }
  let kzScore = ipda.silverBulletActive ? 95 : ipda.killzoneActive ? 82 : 52;
  if (instrument.atrPct >= 3.5 || instrument.assetClass === "FOREX" && instrument.atrPct >= 1.1) {
    kzScore = Math.min(98, kzScore + 8);
  }
  if (ipda.silverBulletActive) {
    triggers.push("Fen\xEAtre Silver Bullet");
  }
  const weightedLong = (ipdaBias === "LONG" ? cfg.weights.ipda * ipdaScore : 0) + (fpBias === "LONG" ? cfg.weights.footprint * fpScore : 0) + (cvdBias === "LONG" ? cfg.weights.cvd * cvdScore : 0) + (domBias === "LONG" ? cfg.weights.dom * domScore : 0);
  const weightedShort = (ipdaBias === "SHORT" ? cfg.weights.ipda * ipdaScore : 0) + (fpBias === "SHORT" ? cfg.weights.footprint * fpScore : 0) + (cvdBias === "SHORT" ? cfg.weights.cvd * cvdScore : 0) + (domBias === "SHORT" ? cfg.weights.dom * domScore : 0);
  const direction = weightedLong - weightedShort > 6 ? "LONG" : weightedShort - weightedLong > 6 ? "SHORT" : "NEUTRAL";
  const pillars = [
    {
      key: "IPDA",
      label: "IPDA / ICT",
      weight: Math.round(cfg.weights.ipda * 100),
      score: Math.round(ipdaScore),
      weightedScore: Number((ipdaScore * cfg.weights.ipda).toFixed(1)),
      bias: ipdaBias,
      summary: `${ipda.structureShift.replace("_", " ")} \xB7 ${ipda.priceZone}`
    },
    {
      key: "FOOTPRINT",
      label: "Footprint",
      weight: Math.round(cfg.weights.footprint * 100),
      score: Math.round(fpScore),
      weightedScore: Number((fpScore * cfg.weights.footprint).toFixed(1)),
      bias: fpBias,
      summary: last?.absorption !== "NONE" ? `Absorption ${last?.absorption === "BULLISH" ? "haussi\xE8re" : "baissi\xE8re"}` : last?.stackedImbalance !== "NONE" ? `Stacked ${last?.stackedImbalance}` : `Delta bougie ${last?.delta ?? 0}`
    },
    {
      key: "CVD",
      label: "CVD",
      weight: Math.round(cfg.weights.cvd * 100),
      score: Math.round(cvdScore),
      weightedScore: Number((cvdScore * cfg.weights.cvd).toFixed(1)),
      bias: cvdBias,
      summary: cvdInfo.divergence !== "NONE" ? `Divergence ${cvdInfo.divergence === "BULLISH" ? "haussi\xE8re" : "baissi\xE8re"}` : `Pente ${cvdInfo.slope === "RISING" ? "haussi\xE8re" : cvdInfo.slope === "FALLING" ? "baissi\xE8re" : "plate"}`
    },
    {
      key: "DOM",
      label: "Carnet DOM",
      weight: Math.round(cfg.weights.dom * 100),
      score: Math.round(domScore),
      weightedScore: Number((domScore * cfg.weights.dom).toFixed(1)),
      bias: domBias,
      summary: `Imbalance ${imb >= 0 ? "+" : ""}${imb.toFixed(1)}%`
    },
    {
      key: "KILLZONE",
      label: "Killzone & Vol.",
      weight: Math.round(cfg.weights.killzone * 100),
      score: Math.round(kzScore),
      weightedScore: Number((kzScore * cfg.weights.killzone).toFixed(1)),
      bias: direction,
      summary: `${ipda.killzoneName} \xB7 ATR ${instrument.atrPct.toFixed(2)}%`
    }
  ];
  const alignedCount = pillars.slice(0, 4).filter((p) => p.bias === direction && direction !== "NEUTRAL").length;
  const rawTotal = pillars.reduce((sum, p) => sum + p.weightedScore, 0);
  const alignmentFactor = direction === "NEUTRAL" ? 0.72 : alignedCount === 4 ? 1.04 : alignedCount === 3 ? 0.96 : 0.82;
  const totalScore = Math.min(98, Math.max(25, Math.round(rawTotal * alignmentFactor)));
  const grade = direction === "NEUTRAL" ? "WAIT" : totalScore >= 84 ? "A+" : totalScore >= 72 ? "A" : totalScore >= 60 ? "B" : "WAIT";
  const entry = instrument.price;
  const atrDistance = Math.max(
    seed.tickSize * 6,
    entry * (seed.initialAtrPct / 100) * 0.14 * cfg.volatilityScale
  );
  const isLong = direction !== "SHORT";
  const stopLoss = roundToTick(
    isLong ? entry - atrDistance : entry + atrDistance,
    seed.tickSize,
    seed.decimals
  );
  const tp1 = roundToTick(
    isLong ? entry + atrDistance * 1.4 : entry - atrDistance * 1.4,
    seed.tickSize,
    seed.decimals
  );
  const tp2 = roundToTick(
    isLong ? entry + atrDistance * cfg.rrTarget : entry - atrDistance * cfg.rrTarget,
    seed.tickSize,
    seed.decimals
  );
  const tp3 = roundToTick(
    isLong ? entry + atrDistance * (cfg.rrTarget + 1.2) : entry - atrDistance * (cfg.rrTarget + 1.2),
    seed.tickSize,
    seed.decimals
  );
  const riskUsd = equityUsd * (riskPct / 100);
  const stopDist = Math.max(Math.abs(entry - stopLoss), seed.tickSize);
  const suggestedPositionSize = Number((riskUsd / stopDist).toFixed(entry > 500 ? 3 : 2));
  const suggestedNotionalUsd = Math.round(suggestedPositionSize * entry);
  const plan = {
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
    invalidationReason: isLong ? `Cassure franche sous ${stopLoss} (invalidation structurelle / OB haussier).` : `Cl\xF4ture au-dessus de ${stopLoss} (invalidation structurelle / OB baissier).`
  };
  const narrative = direction === "NEUTRAL" ? `Confluence insuffisante sur ${seed.symbol} (${alignedCount}/4 piliers align\xE9s). Attendre une prise de liquidit\xE9 BSL/SSL ou un d\xE9s\xE9quilibre CVD.` : direction === "LONG" ? `Alignement haussier (${alignedCount}/4 piliers) : ${ipda.priceZone === "DISCOUNT" ? "prix en zone Discount" : "dynamique de rupture"} avec pression acheteuse DOM/CVD (${imb >= 0 ? "+" : ""}${imb.toFixed(1)}%).` : `Alignement baissier (${alignedCount}/4 piliers) : ${ipda.priceZone === "PREMIUM" ? "prix en zone Premium" : "rejet structurel"} confirm\xE9 par un flux vendeur agressif (${imb.toFixed(1)}%).`;
  return {
    symbol: seed.symbol,
    horizon,
    timestamp: Date.now(),
    totalScore,
    direction,
    grade,
    meetsThreshold: totalScore >= threshold && direction !== "NEUTRAL",
    threshold,
    pillars,
    plan,
    narrative,
    triggers: triggers.slice(0, 5)
  };
}

// server/marketService.ts
var MarketOrchestratorService = class {
  constructor(getSettings, getEquityUsd, onTickHooks) {
    this.states = /* @__PURE__ */ new Map();
    this.binanceWs = null;
    this.cryptoFeedMode = "SYNTHETIC_INSTITUTIONAL";
    this.cryptoFeedNote = "Connexion au flux public Binance Futures...";
    this.ticksProcessed = 0;
    this.tapeSeq = 1;
    this.getSettings = getSettings;
    this.getEquityUsd = getEquityUsd;
    this.onTickHooks = onTickHooks;
    this.initializeAll();
  }
  createRuntime(seed, priceOverride) {
    const settings2 = this.getSettings();
    const equity = this.getEquityUsd();
    const kz = getKillzoneStatus();
    const startPrice = priceOverride ?? seed.initialPrice;
    const candles = generateInitialCandles(seed, settings2.horizon, startPrice, 34);
    const biasDrift = (Math.random() - 0.48) * 0.45;
    const orderBook = buildOrderBook(seed, startPrice, biasDrift);
    const ipda = analyzeIpda(seed, candles, settings2.horizon);
    const cvdInfo = detectCvdDynamics(candles);
    const tape = [];
    for (let i = 0; i < 24; i++) {
      tape.push(
        createTapePrint(
          seed,
          startPrice + (Math.random() - 0.5) * seed.tickSize * 6,
          Math.random() > 0.48 ? "BUY" : "SELL",
          this.tapeSeq++
        )
      );
    }
    const instrument = {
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
      feedSource: seed.assetClass === "FOREX" ? "FOREX_SESSION_ENGINE" : "SYNTHETIC_INSTITUTIONAL",
      htfBias: biasDrift > 0.05 ? "LONG" : biasDrift < -0.05 ? "SHORT" : "NEUTRAL",
      confluenceScore: 50,
      signalDirection: "NEUTRAL",
      signalGrade: "WAIT",
      killzoneActive: kz.active,
      killzoneName: kz.name,
      cvdSlope: cvdInfo.slope,
      cvdDivergence: cvdInfo.divergence,
      domImbalancePct: orderBook.imbalancePct,
      lastUpdated: Date.now(),
      isCore: Boolean(seed.isCore),
      isDynamic: Boolean(seed.isDynamic)
    };
    const confluence = evaluateConfluence(
      seed,
      instrument,
      candles,
      orderBook,
      ipda,
      settings2.horizon,
      settings2.minConfluenceScore,
      equity,
      settings2.defaultRiskPct
    );
    instrument.confluenceScore = confluence.totalScore;
    instrument.signalDirection = confluence.direction;
    instrument.signalGrade = confluence.grade;
    instrument.htfBias = confluence.direction === "NEUTRAL" ? instrument.htfBias : confluence.direction;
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
      lastCandleRollTs: Date.now()
    };
  }
  initializeAll() {
    for (const seed of INSTRUMENT_CATALOG) {
      this.states.set(seed.symbol, this.createRuntime(seed));
    }
  }
  isSymbolInActiveScope(runtime) {
    const scope = this.getSettings().marketScope;
    if (scope === "CORE_16") {
      return Boolean(runtime.seed.isCore);
    }
    if (scope === "EXPANDED_28") {
      return !runtime.seed.isDynamic;
    }
    return true;
  }
  async connectLiveCryptoFeeds() {
    try {
      const controller = new AbortController();
      const timeout = setTimeout(() => controller.abort(), 3500);
      const res = await fetch("https://fapi.binance.com/fapi/v1/ticker/24hr", {
        signal: controller.signal
      });
      clearTimeout(timeout);
      if (res.ok) {
        const tickers = await res.json();
        let matched = 0;
        for (const t of tickers) {
          const runtime = this.states.get(t.symbol);
          if (!runtime || runtime.seed.assetClass !== "CRYPTO") continue;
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
              runtime.atrPct = Number(((liveHigh - liveLow) / livePrice * 100).toFixed(2));
            }
            runtime.candles = generateInitialCandles(
              runtime.seed,
              this.getSettings().horizon,
              runtime.price,
              34
            );
            runtime.instrument.feedSource = "BINANCE_LIVE";
            matched += 1;
          }
        }
        const dynamicCandidates = tickers.filter(
          (t) => t.symbol.endsWith("USDT") && !this.states.has(t.symbol) && Number(t.quoteVolume) > 18e7 && Number(t.lastPrice) > 0
        ).map((t) => {
          const p = Number(t.lastPrice);
          const h = Number(t.highPrice);
          const l = Number(t.lowPrice);
          const atr = h > l && p > 0 ? (h - l) / p * 100 : 0;
          return { ...t, atr, p, vol: Number(t.quoteVolume), chg: Number(t.priceChangePercent) };
        }).sort((a, b) => b.atr - a.atr).slice(0, 6);
        for (const d of dynamicCandidates) {
          const base = d.symbol.replace(/USDT$/, "");
          const decimals = d.p >= 100 ? 2 : d.p >= 1 ? 3 : 5;
          const tickSize = d.p >= 100 ? 0.05 : d.p >= 1 ? 2e-3 : 1e-4;
          const seed = {
            symbol: d.symbol,
            label: `${base} / USDT Perp`,
            assetClass: "CRYPTO",
            baseAsset: base,
            quoteAsset: "USDT",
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
            isDynamic: true
          };
          registerDynamicSymbol(d.symbol);
          const rt = this.createRuntime(seed, d.p);
          rt.instrument.feedSource = "BINANCE_LIVE";
          this.states.set(d.symbol, rt);
        }
        if (matched > 0) {
          this.cryptoFeedMode = "BINANCE_LIVE";
          this.cryptoFeedNote = `Flux Binance Futures actif (${matched} paires + ${dynamicCandidates.length} d\xE9couvertes dynamiques)`;
        }
      } else {
        this.cryptoFeedMode = "SYNTHETIC_INSTITUTIONAL";
        this.cryptoFeedNote = `API Binance indisponible (HTTP ${res.status}) \xB7 Mode microstructurel synth\xE9tique actif`;
      }
    } catch {
      this.cryptoFeedMode = "SYNTHETIC_INSTITUTIONAL";
      this.cryptoFeedNote = "Acc\xE8s r\xE9seau externe restreint \xB7 Mode microstructurel synth\xE9tique actif";
    }
    if (this.cryptoFeedMode === "BINANCE_LIVE") {
      try {
        const streams = Array.from(this.states.values()).filter((r) => r.seed.binanceSymbol).slice(0, 24).map((r) => `${r.seed.binanceSymbol}@ticker`).join("/");
        const ws = new WebSocket(`wss://fstream.binance.com/stream?streams=${streams}`);
        ws.on("message", (raw) => {
          try {
            const msg = JSON.parse(raw.toString());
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
              true
            );
          } catch {
          }
        });
        ws.on("error", () => {
          this.cryptoFeedMode = "SYNTHETIC_INSTITUTIONAL";
          this.cryptoFeedNote = "Flux WebSocket Binance interrompu \xB7 Relais synth\xE9tique actif";
        });
        ws.on("close", () => {
          if (this.cryptoFeedMode === "BINANCE_LIVE") {
            this.cryptoFeedMode = "SYNTHETIC_INSTITUTIONAL";
            this.cryptoFeedNote = "Connexion Binance ferm\xE9e \xB7 Relais synth\xE9tique actif";
          }
        });
        this.binanceWs = ws;
      } catch {
        this.cryptoFeedMode = "SYNTHETIC_INSTITUTIONAL";
        this.cryptoFeedNote = "WebSocket Binance non disponible \xB7 Relais synth\xE9tique actif";
      }
    }
  }
  rebuildForHorizon() {
    const settings2 = this.getSettings();
    const equity = this.getEquityUsd();
    for (const runtime of this.states.values()) {
      runtime.candles = generateInitialCandles(runtime.seed, settings2.horizon, runtime.price, 34);
      runtime.ipda = analyzeIpda(runtime.seed, runtime.candles, settings2.horizon);
      runtime.confluence = evaluateConfluence(
        runtime.seed,
        runtime.instrument,
        runtime.candles,
        runtime.orderBook,
        runtime.ipda,
        settings2.horizon,
        settings2.minConfluenceScore,
        equity,
        settings2.defaultRiskPct
      );
      runtime.instrument.confluenceScore = runtime.confluence.totalScore;
      runtime.instrument.signalDirection = runtime.confluence.direction;
      runtime.instrument.signalGrade = runtime.confluence.grade;
    }
  }
  stepSimulationTick() {
    const now = Date.now();
    for (const runtime of this.states.values()) {
      if (!this.isSymbolInActiveScope(runtime)) continue;
      const isLiveCrypto = runtime.seed.assetClass === "CRYPTO" && this.cryptoFeedMode === "BINANCE_LIVE";
      if (isLiveCrypto) {
        this.recalculateRuntime(runtime, runtime.price, "BUY", false);
        continue;
      }
      if (Math.random() < 0.08) {
        runtime.biasDrift = Math.max(-1, Math.min(1, runtime.biasDrift + (Math.random() - 0.5) * 0.65));
      }
      const stepPct = runtime.seed.initialAtrPct / 100 * (runtime.seed.assetClass === "CRYPTO" ? 0.032 : 0.024);
      const shock = (Math.random() - 0.5 + runtime.biasDrift * 0.14) * stepPct;
      const nextPrice = roundToTick(
        Math.max(runtime.seed.tickSize * 5, runtime.price * (1 + shock)),
        runtime.seed.tickSize,
        runtime.seed.decimals
      );
      const sideHint = nextPrice >= runtime.price ? "BUY" : "SELL";
      const nextChange = Number((runtime.change24hPct + shock * 100 * 0.35).toFixed(2));
      this.applyTickToRuntime(runtime, nextPrice, nextChange, runtime.volume24hUsd, false, sideHint, now);
    }
  }
  applyTickToRuntime(runtime, nextPrice, nextChange, nextVol24h, isLive, sideOverride, nowTs = Date.now()) {
    const sideHint = sideOverride ?? (nextPrice >= runtime.price ? "BUY" : "SELL");
    runtime.price = nextPrice;
    runtime.change24hPct = Number.isFinite(nextChange) ? Number(nextChange.toFixed(2)) : runtime.change24hPct;
    runtime.volume24hUsd = Number.isFinite(nextVol24h) ? nextVol24h : runtime.volume24hUsd;
    runtime.instrument.feedSource = runtime.seed.assetClass === "FOREX" ? "FOREX_SESSION_ENGINE" : isLive ? "BINANCE_LIVE" : "SYNTHETIC_INSTITUTIONAL";
    const lastCandle = runtime.candles[runtime.candles.length - 1];
    if (nowTs - runtime.lastCandleRollTs > 18e3) {
      runtime.lastCandleRollTs = nowTs;
      const open = lastCandle.close;
      const close = nextPrice;
      const high = Math.max(open, close);
      const low = Math.min(open, close);
      const vol = runtime.seed.assetClass === "CRYPTO" ? 420 : 210;
      const fp = buildFootprintClusters(
        low,
        high,
        open,
        close,
        vol,
        runtime.seed.tickSize,
        runtime.seed.decimals,
        Math.random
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
        clusters: fp.clusters
      });
      if (runtime.candles.length > 42) {
        runtime.candles.shift();
      }
    } else if (lastCandle) {
      lastCandle.close = nextPrice;
      lastCandle.high = Math.max(lastCandle.high, nextPrice);
      lastCandle.low = Math.min(lastCandle.low, nextPrice);
      lastCandle.volume += runtime.seed.assetClass === "CRYPTO" ? Math.round(45 + Math.random() * 140) : Math.round(25 + Math.random() * 80);
      const prevCvd = runtime.candles.length > 1 ? runtime.candles[runtime.candles.length - 2].cvd : 0;
      const fp = buildFootprintClusters(
        lastCandle.low,
        lastCandle.high,
        lastCandle.open,
        lastCandle.close,
        lastCandle.volume,
        runtime.seed.tickSize,
        runtime.seed.decimals,
        Math.random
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
  recalculateRuntime(runtime, price, sideHint, addTape) {
    const settings2 = this.getSettings();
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
    runtime.ipda = analyzeIpda(runtime.seed, runtime.candles, settings2.horizon);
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
      lastUpdated: Date.now()
    };
    runtime.confluence = evaluateConfluence(
      runtime.seed,
      runtime.instrument,
      runtime.candles,
      runtime.orderBook,
      runtime.ipda,
      settings2.horizon,
      settings2.minConfluenceScore,
      equity,
      settings2.defaultRiskPct
    );
    runtime.instrument.confluenceScore = runtime.confluence.totalScore;
    runtime.instrument.signalDirection = runtime.confluence.direction;
    runtime.instrument.signalGrade = runtime.confluence.grade;
    if (runtime.confluence.direction !== "NEUTRAL") {
      runtime.instrument.htfBias = runtime.confluence.direction;
    }
    this.ticksProcessed += 1;
    this.onTickHooks(runtime.instrument, runtime.confluence);
  }
  getAllInstruments() {
    return Array.from(this.states.values()).filter((rt) => this.isSymbolInActiveScope(rt)).map((s) => s.instrument).sort((a, b) => b.atrPct - a.atrPct);
  }
  getPriceMap() {
    const map = /* @__PURE__ */ new Map();
    for (const [symbol, runtime] of this.states.entries()) {
      map.set(symbol, runtime.price);
    }
    return map;
  }
  getDetail(symbol) {
    const runtime = this.states.get(symbol) ?? this.states.get("SOLUSDT");
    if (!runtime) return void 0;
    return {
      symbol: runtime.seed.symbol,
      instrument: runtime.instrument,
      orderBook: runtime.orderBook,
      tape: runtime.tape,
      candles: runtime.candles,
      ipda: runtime.ipda,
      confluence: runtime.confluence
    };
  }
  getFeedTelemetry() {
    return {
      cryptoFeedMode: this.cryptoFeedMode,
      cryptoFeedNote: this.cryptoFeedNote,
      ticksProcessed: this.ticksProcessed,
      activeMarketCount: this.getAllInstruments().length
    };
  }
  dispose() {
    if (this.binanceWs) {
      try {
        this.binanceWs.close();
      } catch {
      }
      this.binanceWs = null;
    }
  }
};

// server/opportunityRouter.ts
import crypto2 from "crypto";
var GRADE_RANK = {
  WAIT: 0,
  B: 1,
  A: 2,
  "A+": 3
};
function toPillarSnapshot(confluence) {
  const byKey = new Map(confluence.pillars.map((p) => [p.key, p.score]));
  return {
    ipda: byKey.get("IPDA") ?? 50,
    footprint: byKey.get("FOOTPRINT") ?? 50,
    cvd: byKey.get("CVD") ?? 50,
    dom: byKey.get("DOM") ?? 50,
    killzone: byKey.get("KILLZONE") ?? 50
  };
}
var OpportunityQueue = class {
  constructor(initial = []) {
    this.lastCreatedBySymbol = /* @__PURE__ */ new Map();
    this.items = initial.slice(0, 120);
  }
  getAll() {
    return this.items;
  }
  getById(id) {
    return this.items.find((o) => o.id === id);
  }
  getPendingOrdersCount() {
    return this.items.filter((o) => o.orderStatus === "PENDING").length;
  }
  getPendingTelegramCount() {
    return this.items.filter((o) => o.telegramStatus === "PENDING").length;
  }
  expireStale() {
    const now = Date.now();
    let changed = false;
    for (const item of this.items) {
      if (item.orderStatus === "PENDING" && now > item.expiresAt) {
        item.orderStatus = "EXPIRED";
        item.decidedAt = now;
        item.decisionNote = "Expir\xE9 (fen\xEAtre IPDA d\xE9pass\xE9e)";
        changed = true;
      }
      if (item.telegramStatus === "PENDING" && now > item.expiresAt) {
        item.telegramStatus = "DISMISSED";
        changed = true;
      }
    }
    return changed;
  }
  registerCandidate(instrument, confluence, settings2) {
    if (confluence.direction === "NEUTRAL") return null;
    if (confluence.totalScore < settings2.minConfluenceScore) return null;
    if (GRADE_RANK[confluence.grade] < GRADE_RANK[settings2.minSignalGrade]) return null;
    const now = Date.now();
    const activeSame = this.items.find(
      (o) => o.symbol === instrument.symbol && o.direction === confluence.direction && (o.orderStatus === "PENDING" || o.telegramStatus === "PENDING")
    );
    if (activeSame) return null;
    const lastTs = this.lastCreatedBySymbol.get(instrument.symbol) ?? 0;
    const minIntervalMs = Math.max(9e4, settings2.telegramCooldownMinutes * 6e4 * 0.6);
    if (now - lastTs < minIntervalMs) return null;
    const isAutoOrder = settings2.orderValidationMode === "AUTO";
    const isAutoTg = settings2.telegramDispatchMode === "AUTO";
    const marketAllowedForTg = settings2.telegramMarkets.includes(instrument.assetClass);
    const horizonAllowedForTg = settings2.telegramHorizons.includes(confluence.horizon);
    const opp = {
      id: `opp_${crypto2.randomUUID().slice(0, 8)}`,
      symbol: instrument.symbol,
      assetClass: instrument.assetClass,
      feedSource: instrument.feedSource,
      direction: confluence.direction,
      grade: confluence.grade,
      score: confluence.totalScore,
      horizon: confluence.horizon,
      decimals: instrument.decimals,
      entryPrice: confluence.plan.entry,
      stopLoss: confluence.plan.stopLoss,
      tp1: confluence.plan.tp1,
      tp2: confluence.plan.tp2,
      tp3: confluence.plan.tp3,
      riskReward: confluence.plan.riskReward,
      suggestedNotionalUsd: confluence.plan.suggestedNotionalUsd,
      riskPct: confluence.plan.riskPct,
      narrative: confluence.narrative,
      triggers: confluence.triggers,
      pillarSnapshot: toPillarSnapshot(confluence),
      orderStatus: isAutoOrder ? "PENDING" : "PENDING",
      telegramStatus: !marketAllowedForTg || !horizonAllowedForTg ? "SKIPPED" : isAutoTg ? "PENDING" : settings2.telegramCoupling === "ON_ORDER_APPROVAL" ? "SKIPPED" : "PENDING",
      detectedAt: now,
      expiresAt: now + 15 * 6e4
    };
    this.lastCreatedBySymbol.set(instrument.symbol, now);
    this.items.unshift(opp);
    if (this.items.length > 100) {
      this.items.length = 100;
    }
    return opp;
  }
  markOrderStatus(id, status, note) {
    const opp = this.getById(id);
    if (!opp) return void 0;
    opp.orderStatus = status;
    opp.decidedAt = Date.now();
    if (note) opp.decisionNote = note;
    return opp;
  }
  markTelegramStatus(id, status) {
    const opp = this.getById(id);
    if (!opp) return void 0;
    opp.telegramStatus = status;
    return opp;
  }
};

// server/paperBroker.ts
import crypto3 from "crypto";
var PaperBroker = class {
  constructor(initial) {
    this.autoCooldown = /* @__PURE__ */ new Map();
    this.balanceUsd = initial.balanceUsd;
    this.startingBalanceUsd = initial.startingBalanceUsd;
    this.peakEquityUsd = initial.peakEquityUsd;
    this.maxDrawdownPct = initial.maxDrawdownPct;
    this.positions = initial.positions;
    this.history = initial.history;
    this.executionLog = Array.isArray(initial.executionLog) ? initial.executionLog : [];
  }
  getRawState() {
    return {
      balanceUsd: this.balanceUsd,
      startingBalanceUsd: this.startingBalanceUsd,
      peakEquityUsd: this.peakEquityUsd,
      maxDrawdownPct: this.maxDrawdownPct,
      positions: this.positions,
      history: this.history,
      executionLog: this.executionLog
    };
  }
  recordRejectedOpportunity(entry) {
    this.pushExecutionLog({
      id: `log_${crypto3.randomUUID().slice(0, 8)}`,
      timestamp: Date.now(),
      symbol: entry.symbol,
      assetClass: entry.assetClass,
      side: entry.side,
      eventType: "REJECTED",
      validationMode: "MANUAL_APPROVED",
      entryPrice: entry.entryPrice,
      stopLoss: entry.stopLoss,
      takeProfit: entry.takeProfit,
      confluenceScore: entry.confluenceScore,
      horizon: entry.horizon,
      pillarSnapshot: entry.pillarSnapshot,
      triggers: entry.triggers,
      note: entry.note
    });
  }
  pushExecutionLog(entry) {
    this.executionLog.unshift(entry);
    if (this.executionLog.length > 400) {
      this.executionLog.length = 400;
    }
  }
  computeSymbolStats() {
    const map = /* @__PURE__ */ new Map();
    for (const tr of this.history) {
      let bucket = map.get(tr.symbol);
      if (!bucket) {
        bucket = {
          symbol: tr.symbol,
          assetClass: tr.assetClass,
          totalTrades: 0,
          wins: 0,
          losses: 0,
          breakEvens: 0,
          grossProfitUsd: 0,
          grossLossUsd: 0,
          netPnlUsd: 0,
          rrSum: 0,
          bestTradeUsd: -Infinity,
          worstTradeUsd: Infinity,
          autoTrades: 0,
          manualTrades: 0,
          lastTradeAt: 0
        };
        map.set(tr.symbol, bucket);
      }
      bucket.totalTrades += 1;
      bucket.netPnlUsd += tr.realizedPnlUsd;
      bucket.rrSum += tr.riskReward || 0;
      if (tr.realizedPnlUsd > 0.5) {
        bucket.wins += 1;
        bucket.grossProfitUsd += tr.realizedPnlUsd;
      } else if (tr.realizedPnlUsd < -0.5) {
        bucket.losses += 1;
        bucket.grossLossUsd += Math.abs(tr.realizedPnlUsd);
      } else {
        bucket.breakEvens += 1;
      }
      if (tr.realizedPnlUsd > bucket.bestTradeUsd) bucket.bestTradeUsd = tr.realizedPnlUsd;
      if (tr.realizedPnlUsd < bucket.worstTradeUsd) bucket.worstTradeUsd = tr.realizedPnlUsd;
      if (tr.validationMode === "AUTO" || tr.source === "AUTO_ENGINE") {
        bucket.autoTrades += 1;
      } else {
        bucket.manualTrades += 1;
      }
      if (tr.closedAt > bucket.lastTradeAt) bucket.lastTradeAt = tr.closedAt;
    }
    return Array.from(map.values()).map((b) => ({
      symbol: b.symbol,
      assetClass: b.assetClass,
      totalTrades: b.totalTrades,
      wins: b.wins,
      losses: b.losses,
      breakEvens: b.breakEvens,
      winRatePct: b.totalTrades > 0 ? Number((b.wins / b.totalTrades * 100).toFixed(1)) : 0,
      grossProfitUsd: Number(b.grossProfitUsd.toFixed(2)),
      grossLossUsd: Number(b.grossLossUsd.toFixed(2)),
      netPnlUsd: Number(b.netPnlUsd.toFixed(2)),
      profitFactor: b.grossLossUsd > 0 ? Number((b.grossProfitUsd / b.grossLossUsd).toFixed(2)) : b.grossProfitUsd > 0 ? 9.99 : 0,
      avgRiskReward: b.totalTrades > 0 ? Number((b.rrSum / b.totalTrades).toFixed(2)) : 0,
      bestTradeUsd: Number((b.bestTradeUsd === -Infinity ? 0 : b.bestTradeUsd).toFixed(2)),
      worstTradeUsd: Number((b.worstTradeUsd === Infinity ? 0 : b.worstTradeUsd).toFixed(2)),
      autoTrades: b.autoTrades,
      manualTrades: b.manualTrades,
      lastTradeAt: b.lastTradeAt
    })).sort((a, b) => b.netPnlUsd - a.netPnlUsd);
  }
  getState() {
    let totalUnrealized = 0;
    let usedMargin = 0;
    for (const pos of this.positions) {
      totalUnrealized += pos.unrealizedPnlUsd;
      usedMargin += pos.marginUsd;
    }
    const equityUsd = this.balanceUsd + totalUnrealized;
    if (equityUsd > this.peakEquityUsd) {
      this.peakEquityUsd = equityUsd;
    }
    const currentDd = this.peakEquityUsd > 0 ? (this.peakEquityUsd - equityUsd) / this.peakEquityUsd * 100 : 0;
    if (currentDd > this.maxDrawdownPct) {
      this.maxDrawdownPct = currentDd;
    }
    let totalRealized = 0;
    let wins = 0;
    let grossWin = 0;
    let grossLoss = 0;
    let bestTrade = 0;
    let worstTrade = 0;
    for (const t of this.history) {
      totalRealized += t.realizedPnlUsd;
      if (t.realizedPnlUsd > 0) {
        wins += 1;
        grossWin += t.realizedPnlUsd;
      } else if (t.realizedPnlUsd < 0) {
        grossLoss += Math.abs(t.realizedPnlUsd);
      }
      if (t.realizedPnlUsd > bestTrade) bestTrade = t.realizedPnlUsd;
      if (t.realizedPnlUsd < worstTrade) worstTrade = t.realizedPnlUsd;
    }
    const totalTrades = this.history.length;
    const winRatePct = totalTrades > 0 ? wins / totalTrades * 100 : 0;
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
    const expectancyUsd = totalTrades > 0 ? totalRealized / totalTrades : 0;
    const stats = {
      balanceUsd: Number(this.balanceUsd.toFixed(2)),
      startingBalanceUsd: Number(this.startingBalanceUsd.toFixed(2)),
      equityUsd: Number(equityUsd.toFixed(2)),
      usedMarginUsd: Number(usedMargin.toFixed(2)),
      freeMarginUsd: Number(Math.max(0, equityUsd - usedMargin).toFixed(2)),
      totalUnrealizedPnlUsd: Number(totalUnrealized.toFixed(2)),
      totalRealizedPnlUsd: Number(totalRealized.toFixed(2)),
      totalTrades,
      winRatePct: Number(winRatePct.toFixed(1)),
      profitFactor: Number(profitFactor.toFixed(2)),
      expectancyUsd: Number(expectancyUsd.toFixed(2)),
      maxDrawdownPct: Number(this.maxDrawdownPct.toFixed(2)),
      bestTradeUsd: Number(bestTrade.toFixed(2)),
      worstTradeUsd: Number(worstTrade.toFixed(2))
    };
    return {
      stats,
      positions: [...this.positions],
      history: [...this.history],
      executionLog: [...this.executionLog],
      symbolStats: this.computeSymbolStats()
    };
  }
  canAutoOpen(symbol) {
    if (this.positions.some((p) => p.symbol === symbol)) return false;
    if (this.positions.length >= 8) return false;
    const lastTs = this.autoCooldown.get(symbol) ?? 0;
    return Date.now() - lastTs > 12e4;
  }
  openOrder(req) {
    if (req.entryPrice <= 0 || req.stopLoss <= 0 || req.takeProfit <= 0) {
      return { error: "Prix d\u2019entr\xE9e, Stop Loss et Take Profit doivent \xEAtre positifs." };
    }
    if (req.side === "LONG" && (req.stopLoss >= req.entryPrice || req.takeProfit <= req.entryPrice)) {
      return { error: "Incoh\xE9rence LONG : SL doit \xEAtre sous l\u2019entr\xE9e et TP au-dessus." };
    }
    if (req.side === "SHORT" && (req.stopLoss <= req.entryPrice || req.takeProfit >= req.entryPrice)) {
      return { error: "Incoh\xE9rence SHORT : SL doit \xEAtre au-dessus de l\u2019entr\xE9e et TP en dessous." };
    }
    const leverage = Math.min(50, Math.max(1, req.leverage));
    const riskPct = Math.min(5, Math.max(0.1, req.riskPct));
    const stopDistance = Math.abs(req.entryPrice - req.stopLoss);
    const rewardDistance = Math.abs(req.takeProfit - req.entryPrice);
    if (stopDistance / req.entryPrice < 1e-4) {
      return { error: "Distance de Stop Loss trop faible pour un dimensionnement s\xE9curis\xE9." };
    }
    const state = this.getState();
    const riskUsd = state.stats.equityUsd * (riskPct / 100);
    const maxMarginPerTrade = state.stats.equityUsd * 0.15;
    const availableMarginForTrade = Math.min(maxMarginPerTrade, state.stats.freeMarginUsd * 0.92);
    const maxNotional = availableMarginForTrade * leverage;
    let quantity = riskUsd / stopDistance;
    let notionalUsd = quantity * req.entryPrice;
    if (notionalUsd > maxNotional) {
      notionalUsd = maxNotional;
      quantity = notionalUsd / req.entryPrice;
    }
    if (state.stats.freeMarginUsd < 50 || notionalUsd < 50) {
      return {
        error: `Marge libre insuffisante (${state.stats.freeMarginUsd.toFixed(0)} $ disponible). Cl\xF4turez une position ou r\xE9initialisez le compte Paper.`
      };
    }
    const marginUsd = notionalUsd / leverage;
    const riskReward = rewardDistance / stopDistance;
    const now = Date.now();
    const position = {
      id: `pos_${crypto3.randomUUID().slice(0, 8)}`,
      symbol: req.symbol,
      assetClass: req.assetClass,
      side: req.side,
      entryPrice: req.entryPrice,
      markPrice: req.entryPrice,
      quantity: Number(quantity.toFixed(req.entryPrice < 5 ? 2 : 4)),
      notionalUsd: Number(notionalUsd.toFixed(2)),
      leverage,
      marginUsd: Number(marginUsd.toFixed(2)),
      stopLoss: req.stopLoss,
      takeProfit: req.takeProfit,
      tp1: req.tp1,
      unrealizedPnlUsd: 0,
      unrealizedPnlPct: 0,
      riskReward: Number(riskReward.toFixed(2)),
      confluenceScore: req.confluenceScore,
      horizon: req.horizon,
      source: req.source,
      validationMode: req.validationMode,
      pillarSnapshot: req.pillarSnapshot,
      triggers: req.triggers,
      reason: req.reason,
      breakEvenMoved: false,
      openedAt: now
    };
    this.positions.unshift(position);
    this.pushExecutionLog({
      id: `log_${crypto3.randomUUID().slice(0, 8)}`,
      timestamp: now,
      symbol: req.symbol,
      assetClass: req.assetClass,
      side: req.side,
      eventType: "OPENED",
      validationMode: req.validationMode,
      entryPrice: req.entryPrice,
      stopLoss: req.stopLoss,
      takeProfit: req.takeProfit,
      notionalUsd: position.notionalUsd,
      confluenceScore: req.confluenceScore,
      horizon: req.horizon,
      pillarSnapshot: req.pillarSnapshot,
      triggers: req.triggers,
      note: req.reason
    });
    if (req.source === "AUTO_ENGINE") {
      this.autoCooldown.set(req.symbol, now);
    }
    return { position };
  }
  updateMarksAndEvaluate(priceBySymbol) {
    let changed = false;
    const toClose = [];
    for (const pos of this.positions) {
      const mark = priceBySymbol.get(pos.symbol);
      if (mark === void 0 || !Number.isFinite(mark)) continue;
      if (mark !== pos.markPrice) {
        pos.markPrice = mark;
        const rawPnl = pos.side === "LONG" ? (mark - pos.entryPrice) * pos.quantity : (pos.entryPrice - mark) * pos.quantity;
        pos.unrealizedPnlUsd = Number(rawPnl.toFixed(2));
        pos.unrealizedPnlPct = pos.marginUsd > 0 ? Number((rawPnl / pos.marginUsd * 100).toFixed(2)) : 0;
        changed = true;
      }
      if (pos.side === "LONG") {
        if (mark <= pos.stopLoss) {
          toClose.push({
            id: pos.id,
            exitPrice: pos.stopLoss,
            reason: pos.breakEvenMoved ? "BE_HIT" : "SL_HIT"
          });
        } else if (mark >= pos.takeProfit) {
          toClose.push({ id: pos.id, exitPrice: pos.takeProfit, reason: "TP_HIT" });
        }
      } else {
        if (mark >= pos.stopLoss) {
          toClose.push({
            id: pos.id,
            exitPrice: pos.stopLoss,
            reason: pos.breakEvenMoved ? "BE_HIT" : "SL_HIT"
          });
        } else if (mark <= pos.takeProfit) {
          toClose.push({ id: pos.id, exitPrice: pos.takeProfit, reason: "TP_HIT" });
        }
      }
    }
    for (const item of toClose) {
      this.closePosition(item.id, item.exitPrice, item.reason);
      changed = true;
    }
    return changed;
  }
  moveToBreakEven(positionId) {
    const pos = this.positions.find((p) => p.id === positionId);
    if (!pos) return { ok: false, error: "Position introuvable." };
    pos.stopLoss = pos.entryPrice;
    pos.breakEvenMoved = true;
    this.pushExecutionLog({
      id: `log_${crypto3.randomUUID().slice(0, 8)}`,
      timestamp: Date.now(),
      symbol: pos.symbol,
      assetClass: pos.assetClass,
      side: pos.side,
      eventType: "BREAK_EVEN",
      validationMode: pos.validationMode,
      entryPrice: pos.entryPrice,
      stopLoss: pos.entryPrice,
      takeProfit: pos.takeProfit,
      notionalUsd: pos.notionalUsd,
      confluenceScore: pos.confluenceScore,
      horizon: pos.horizon,
      pillarSnapshot: pos.pillarSnapshot,
      note: "Stop Loss ramen\xE9 au prix d\u2019entr\xE9e (Break-Even)."
    });
    return { ok: true };
  }
  closePosition(positionId, exitPriceOverride, closeReason = "MANUAL") {
    const idx = this.positions.findIndex((p) => p.id === positionId);
    if (idx === -1) return { error: "Position introuvable." };
    const [pos] = this.positions.splice(idx, 1);
    const exitPrice = exitPriceOverride ?? pos.markPrice;
    const now = Date.now();
    const rawPnl = pos.side === "LONG" ? (exitPrice - pos.entryPrice) * pos.quantity : (pos.entryPrice - exitPrice) * pos.quantity;
    const feeUsd = Number((pos.notionalUsd * 4e-4 * 2).toFixed(2));
    const realizedPnlUsd = Number((rawPnl - feeUsd).toFixed(2));
    const realizedPnlPct = pos.marginUsd > 0 ? Number((realizedPnlUsd / pos.marginUsd * 100).toFixed(2)) : 0;
    this.balanceUsd = Number((this.balanceUsd + realizedPnlUsd).toFixed(2));
    const closed = {
      id: `trd_${crypto3.randomUUID().slice(0, 8)}`,
      symbol: pos.symbol,
      assetClass: pos.assetClass,
      side: pos.side,
      entryPrice: pos.entryPrice,
      exitPrice,
      quantity: pos.quantity,
      notionalUsd: pos.notionalUsd,
      leverage: pos.leverage,
      riskReward: pos.riskReward,
      grossPnlUsd: Number(rawPnl.toFixed(2)),
      feeUsd,
      realizedPnlUsd,
      realizedPnlPct,
      closeReason,
      confluenceScore: pos.confluenceScore,
      horizon: pos.horizon,
      source: pos.source,
      validationMode: pos.validationMode,
      pillarSnapshot: pos.pillarSnapshot,
      triggers: pos.triggers,
      reason: pos.reason,
      durationMs: Math.max(0, now - pos.openedAt),
      openedAt: pos.openedAt,
      closedAt: now
    };
    this.history.unshift(closed);
    if (this.history.length > 300) {
      this.history.length = 300;
    }
    this.pushExecutionLog({
      id: `log_${crypto3.randomUUID().slice(0, 8)}`,
      timestamp: now,
      symbol: pos.symbol,
      assetClass: pos.assetClass,
      side: pos.side,
      eventType: "CLOSED",
      validationMode: pos.validationMode,
      entryPrice: pos.entryPrice,
      exitPrice,
      stopLoss: pos.stopLoss,
      takeProfit: pos.takeProfit,
      notionalUsd: pos.notionalUsd,
      realizedPnlUsd,
      confluenceScore: pos.confluenceScore,
      horizon: pos.horizon,
      pillarSnapshot: pos.pillarSnapshot,
      triggers: pos.triggers,
      note: `Cl\xF4tur\xE9 (${closeReason}) \xB7 Net ${realizedPnlUsd >= 0 ? "+" : ""}${realizedPnlUsd.toFixed(2)} $ (frais ${feeUsd.toFixed(2)} $)`
    });
    return { closed };
  }
  reset(startingBalanceUsd = 1e5) {
    this.balanceUsd = startingBalanceUsd;
    this.startingBalanceUsd = startingBalanceUsd;
    this.peakEquityUsd = startingBalanceUsd;
    this.maxDrawdownPct = 0;
    this.positions = [];
    this.history = [];
    this.executionLog = [];
    this.autoCooldown.clear();
  }
};

// server/repository.ts
import { PrismaClient } from "@prisma/client";

// server/storage.ts
import fs from "fs";
import path from "path";
var DEFAULT_SETTINGS = {
  horizon: "MTF_H4_M5",
  minConfluenceScore: 72,
  defaultRiskPct: 1,
  defaultLeverage: 10,
  autoPaperExecution: false,
  orderValidationMode: "MANUAL",
  manualOrderUx: "QUEUE",
  telegramDispatchMode: "MANUAL",
  telegramCoupling: "INDEPENDENT",
  marketScope: "EXPANDED_28",
  autoTelegramAlerts: true,
  telegramCooldownMinutes: 5,
  telegramMarkets: ["CRYPTO", "FOREX"],
  telegramHorizons: ["SCALP_M1_M5", "INTRADAY_M15_H1", "MTF_H4_M5"],
  minSignalGrade: "A",
  pythonQuantEnabled: false
};
var DEFAULT_PERSISTED_STATE = {
  settings: DEFAULT_SETTINGS,
  balanceUsd: 1e5,
  startingBalanceUsd: 1e5,
  peakEquityUsd: 1e5,
  maxDrawdownPct: 0,
  positions: [],
  history: [],
  executionLog: [],
  opportunities: [],
  telegramLogs: []
};
var DATA_DIR = path.resolve(process.cwd(), "data");
var STATE_FILE = path.resolve(DATA_DIR, "state.json");
function assertConfinedPath(targetPath) {
  const resolvedBase = path.resolve(DATA_DIR);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error("Chemin de persistance invalide");
  }
}
function loadPersistedState() {
  try {
    assertConfinedPath(STATE_FILE);
    if (!fs.existsSync(STATE_FILE)) {
      return structuredClone(DEFAULT_PERSISTED_STATE);
    }
    const raw = fs.readFileSync(STATE_FILE, "utf-8");
    const parsed = JSON.parse(raw);
    const mergedSettings = {
      ...DEFAULT_SETTINGS,
      ...parsed.settings ?? {}
    };
    if (parsed.settings?.orderValidationMode) {
      mergedSettings.autoPaperExecution = parsed.settings.orderValidationMode === "AUTO";
    } else if (parsed.settings?.autoPaperExecution !== void 0) {
      mergedSettings.orderValidationMode = parsed.settings.autoPaperExecution ? "AUTO" : "MANUAL";
    }
    return {
      settings: mergedSettings,
      balanceUsd: typeof parsed.balanceUsd === "number" && Number.isFinite(parsed.balanceUsd) ? parsed.balanceUsd : DEFAULT_PERSISTED_STATE.balanceUsd,
      startingBalanceUsd: typeof parsed.startingBalanceUsd === "number" && Number.isFinite(parsed.startingBalanceUsd) ? parsed.startingBalanceUsd : DEFAULT_PERSISTED_STATE.startingBalanceUsd,
      peakEquityUsd: typeof parsed.peakEquityUsd === "number" && Number.isFinite(parsed.peakEquityUsd) ? parsed.peakEquityUsd : DEFAULT_PERSISTED_STATE.peakEquityUsd,
      maxDrawdownPct: typeof parsed.maxDrawdownPct === "number" && Number.isFinite(parsed.maxDrawdownPct) ? parsed.maxDrawdownPct : 0,
      positions: Array.isArray(parsed.positions) ? parsed.positions : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 300) : [],
      executionLog: Array.isArray(parsed.executionLog) ? parsed.executionLog.slice(0, 400) : [],
      opportunities: Array.isArray(parsed.opportunities) ? parsed.opportunities.slice(0, 100) : [],
      telegramLogs: Array.isArray(parsed.telegramLogs) ? parsed.telegramLogs.slice(0, 150) : []
    };
  } catch {
    return structuredClone(DEFAULT_PERSISTED_STATE);
  }
}
var writeTimer = null;
var pendingState = null;
function savePersistedState(state) {
  pendingState = state;
  if (writeTimer) {
    return;
  }
  writeTimer = setTimeout(() => {
    writeTimer = null;
    if (!pendingState) {
      return;
    }
    try {
      assertConfinedPath(STATE_FILE);
      if (!fs.existsSync(DATA_DIR)) {
        fs.mkdirSync(DATA_DIR, { recursive: true });
      }
      const tempFile = path.resolve(DATA_DIR, "state.json.tmp");
      assertConfinedPath(tempFile);
      fs.writeFileSync(tempFile, JSON.stringify(pendingState, null, 2), "utf-8");
      fs.renameSync(tempFile, STATE_FILE);
    } catch {
    }
  }, 400);
}

// server/repository.ts
var StateRepository = class {
  constructor() {
    this.prisma = null;
    this.driver = "JSON_LOCAL";
    this.connected = false;
    this.note = "Relais JSON local (DATABASE_URL non configur\xE9)";
    this.syncTimer = null;
    this.pendingState = null;
    if (process.env.DATABASE_URL?.trim()) {
      this.driver = "PRISMA_SUPABASE";
      this.note = "Prisma vers Supabase PostgreSQL configur\xE9";
      this.prisma = new PrismaClient({
        log: process.env.NODE_ENV === "production" ? ["error"] : ["warn", "error"]
      });
    }
  }
  getStatus() {
    return {
      driver: this.driver,
      configured: Boolean(process.env.DATABASE_URL?.trim()),
      connected: this.connected,
      note: this.note
    };
  }
  async loadInitialState() {
    if (!this.prisma) {
      return loadPersistedState();
    }
    try {
      const [settingRow, accountRow, positionRows, tradeRows, logRows, oppRows, tgRows] = await Promise.all([
        this.prisma.orchestratorSetting.findUnique({ where: { id: "default" } }),
        this.prisma.paperAccount.findUnique({ where: { id: "default" } }),
        this.prisma.paperPosition.findMany({ orderBy: { openedAt: "desc" } }),
        this.prisma.closedTrade.findMany({ orderBy: { closedAt: "desc" }, take: 300 }),
        this.prisma.executionLog.findMany({ orderBy: { timestamp: "desc" }, take: 400 }),
        this.prisma.pendingOpportunity.findMany({ orderBy: { detectedAt: "desc" }, take: 100 }),
        this.prisma.telegramLog.findMany({ orderBy: { timestamp: "desc" }, take: 150 })
      ]);
      this.connected = true;
      this.note = "Connect\xE9 \xE0 Supabase PostgreSQL via Prisma";
      const settings2 = settingRow ? {
        horizon: settingRow.horizon,
        minConfluenceScore: settingRow.minConfluenceScore,
        defaultRiskPct: settingRow.defaultRiskPct,
        defaultLeverage: settingRow.defaultLeverage,
        autoPaperExecution: settingRow.autoPaperExecution,
        orderValidationMode: settingRow.orderValidationMode,
        manualOrderUx: settingRow.manualOrderUx,
        telegramDispatchMode: settingRow.telegramDispatchMode,
        telegramCoupling: settingRow.telegramCoupling,
        marketScope: settingRow.marketScope,
        autoTelegramAlerts: settingRow.autoTelegramAlerts,
        telegramCooldownMinutes: settingRow.telegramCooldownMinutes,
        telegramMarkets: settingRow.telegramMarkets,
        telegramHorizons: settingRow.telegramHorizons,
        minSignalGrade: settingRow.minSignalGrade,
        pythonQuantEnabled: settingRow.pythonQuantEnabled
      } : { ...DEFAULT_SETTINGS };
      const positions = positionRows.map((p) => ({
        id: p.id,
        symbol: p.symbol,
        assetClass: p.assetClass,
        side: p.side,
        entryPrice: p.entryPrice,
        markPrice: p.markPrice,
        quantity: p.quantity,
        notionalUsd: p.notionalUsd,
        leverage: p.leverage,
        marginUsd: p.marginUsd,
        stopLoss: p.stopLoss,
        takeProfit: p.takeProfit,
        tp1: p.tp1 ?? void 0,
        unrealizedPnlUsd: p.unrealizedPnlUsd,
        unrealizedPnlPct: p.unrealizedPnlPct,
        riskReward: p.riskReward,
        confluenceScore: p.confluenceScore,
        horizon: p.horizon,
        source: p.source,
        validationMode: p.validationMode,
        pillarSnapshot: p.pillarSnapshot ?? void 0,
        triggers: p.triggers,
        reason: p.reason,
        breakEvenMoved: p.breakEvenMoved,
        openedAt: Number(p.openedAt)
      }));
      const history = tradeRows.map((t) => ({
        id: t.id,
        symbol: t.symbol,
        assetClass: t.assetClass,
        side: t.side,
        entryPrice: t.entryPrice,
        exitPrice: t.exitPrice,
        quantity: t.quantity,
        notionalUsd: t.notionalUsd,
        leverage: t.leverage,
        riskReward: t.riskReward,
        grossPnlUsd: t.grossPnlUsd,
        feeUsd: t.feeUsd,
        realizedPnlUsd: t.realizedPnlUsd,
        realizedPnlPct: t.realizedPnlPct,
        closeReason: t.closeReason,
        confluenceScore: t.confluenceScore,
        horizon: t.horizon,
        source: t.source,
        validationMode: t.validationMode,
        pillarSnapshot: t.pillarSnapshot ?? void 0,
        triggers: t.triggers,
        reason: t.reason,
        durationMs: t.durationMs,
        openedAt: Number(t.openedAt),
        closedAt: Number(t.closedAt)
      }));
      const executionLog = logRows.map((l) => ({
        id: l.id,
        timestamp: Number(l.timestamp),
        symbol: l.symbol,
        assetClass: l.assetClass,
        side: l.side,
        eventType: l.eventType,
        validationMode: l.validationMode,
        entryPrice: l.entryPrice ?? void 0,
        exitPrice: l.exitPrice ?? void 0,
        stopLoss: l.stopLoss ?? void 0,
        takeProfit: l.takeProfit ?? void 0,
        notionalUsd: l.notionalUsd ?? void 0,
        realizedPnlUsd: l.realizedPnlUsd ?? void 0,
        confluenceScore: l.confluenceScore,
        horizon: l.horizon,
        pillarSnapshot: l.pillarSnapshot ?? void 0,
        triggers: l.triggers,
        note: l.note
      }));
      const opportunities = oppRows.map((o) => ({
        id: o.id,
        symbol: o.symbol,
        assetClass: o.assetClass,
        feedSource: o.feedSource,
        direction: o.direction,
        grade: o.grade,
        score: o.score,
        horizon: o.horizon,
        decimals: o.decimals,
        entryPrice: o.entryPrice,
        stopLoss: o.stopLoss,
        tp1: o.tp1,
        tp2: o.tp2,
        tp3: o.tp3,
        riskReward: o.riskReward,
        suggestedNotionalUsd: o.suggestedNotionalUsd,
        riskPct: o.riskPct,
        narrative: o.narrative,
        triggers: o.triggers,
        pillarSnapshot: o.pillarSnapshot,
        orderStatus: o.orderStatus,
        telegramStatus: o.telegramStatus,
        detectedAt: Number(o.detectedAt),
        expiresAt: Number(o.expiresAt),
        decidedAt: o.decidedAt !== null ? Number(o.decidedAt) : void 0,
        decisionNote: o.decisionNote ?? void 0
      }));
      const telegramLogs = tgRows.map((tg) => ({
        id: tg.id,
        timestamp: Number(tg.timestamp),
        symbol: tg.symbol,
        direction: tg.direction,
        grade: tg.grade,
        score: tg.score,
        horizon: tg.horizon,
        status: tg.status,
        message: tg.message,
        errorDetail: tg.errorDetail ?? void 0,
        triggerType: tg.triggerType
      }));
      return {
        settings: settings2,
        balanceUsd: accountRow?.balanceUsd ?? DEFAULT_PERSISTED_STATE.balanceUsd,
        startingBalanceUsd: accountRow?.startingBalanceUsd ?? DEFAULT_PERSISTED_STATE.startingBalanceUsd,
        peakEquityUsd: accountRow?.peakEquityUsd ?? DEFAULT_PERSISTED_STATE.peakEquityUsd,
        maxDrawdownPct: accountRow?.maxDrawdownPct ?? 0,
        positions,
        history,
        executionLog,
        opportunities,
        telegramLogs
      };
    } catch {
      this.connected = false;
      this.note = "Supabase indisponible \xB7 Relais JSON local actif (v\xE9rifier DATABASE_URL)";
      return loadPersistedState();
    }
  }
  scheduleSave(state) {
    if (!this.prisma) {
      savePersistedState(state);
      return;
    }
    this.pendingState = state;
    if (this.syncTimer) return;
    this.syncTimer = setTimeout(() => {
      this.syncTimer = null;
      const snapshot = this.pendingState;
      this.pendingState = null;
      if (!snapshot) return;
      void this.flushToPrisma(snapshot);
    }, 900);
  }
  async flushToPrisma(state) {
    if (!this.prisma) return;
    try {
      const s = state.settings;
      await this.prisma.$transaction(async (tx) => {
        await tx.orchestratorSetting.upsert({
          where: { id: "default" },
          create: {
            id: "default",
            horizon: s.horizon,
            minConfluenceScore: s.minConfluenceScore,
            defaultRiskPct: s.defaultRiskPct,
            defaultLeverage: s.defaultLeverage,
            autoPaperExecution: s.autoPaperExecution,
            orderValidationMode: s.orderValidationMode,
            manualOrderUx: s.manualOrderUx,
            telegramDispatchMode: s.telegramDispatchMode,
            telegramCoupling: s.telegramCoupling,
            marketScope: s.marketScope,
            autoTelegramAlerts: s.autoTelegramAlerts,
            telegramCooldownMinutes: s.telegramCooldownMinutes,
            telegramMarkets: s.telegramMarkets,
            telegramHorizons: s.telegramHorizons,
            minSignalGrade: s.minSignalGrade,
            pythonQuantEnabled: s.pythonQuantEnabled
          },
          update: {
            horizon: s.horizon,
            minConfluenceScore: s.minConfluenceScore,
            defaultRiskPct: s.defaultRiskPct,
            defaultLeverage: s.defaultLeverage,
            autoPaperExecution: s.autoPaperExecution,
            orderValidationMode: s.orderValidationMode,
            manualOrderUx: s.manualOrderUx,
            telegramDispatchMode: s.telegramDispatchMode,
            telegramCoupling: s.telegramCoupling,
            marketScope: s.marketScope,
            autoTelegramAlerts: s.autoTelegramAlerts,
            telegramCooldownMinutes: s.telegramCooldownMinutes,
            telegramMarkets: s.telegramMarkets,
            telegramHorizons: s.telegramHorizons,
            minSignalGrade: s.minSignalGrade,
            pythonQuantEnabled: s.pythonQuantEnabled
          }
        });
        await tx.paperAccount.upsert({
          where: { id: "default" },
          create: {
            id: "default",
            balanceUsd: state.balanceUsd,
            startingBalanceUsd: state.startingBalanceUsd,
            peakEquityUsd: state.peakEquityUsd,
            maxDrawdownPct: state.maxDrawdownPct
          },
          update: {
            balanceUsd: state.balanceUsd,
            startingBalanceUsd: state.startingBalanceUsd,
            peakEquityUsd: state.peakEquityUsd,
            maxDrawdownPct: state.maxDrawdownPct
          }
        });
        await tx.paperPosition.deleteMany({});
        if (state.positions.length > 0) {
          await tx.paperPosition.createMany({
            data: state.positions.map((p) => ({
              id: p.id,
              symbol: p.symbol,
              assetClass: p.assetClass,
              side: p.side,
              entryPrice: p.entryPrice,
              markPrice: p.markPrice,
              quantity: p.quantity,
              notionalUsd: p.notionalUsd,
              leverage: p.leverage,
              marginUsd: p.marginUsd,
              stopLoss: p.stopLoss,
              takeProfit: p.takeProfit,
              tp1: p.tp1 ?? null,
              unrealizedPnlUsd: p.unrealizedPnlUsd,
              unrealizedPnlPct: p.unrealizedPnlPct,
              riskReward: p.riskReward,
              confluenceScore: p.confluenceScore,
              horizon: p.horizon,
              source: p.source,
              validationMode: p.validationMode,
              pillarSnapshot: p.pillarSnapshot ? p.pillarSnapshot : void 0,
              triggers: p.triggers ?? [],
              reason: p.reason,
              breakEvenMoved: p.breakEvenMoved,
              openedAt: BigInt(p.openedAt)
            }))
          });
        }
        if (state.history.length > 0) {
          await tx.closedTrade.createMany({
            data: state.history.slice(0, 60).map((t) => ({
              id: t.id,
              symbol: t.symbol,
              assetClass: t.assetClass,
              side: t.side,
              entryPrice: t.entryPrice,
              exitPrice: t.exitPrice,
              quantity: t.quantity,
              notionalUsd: t.notionalUsd,
              leverage: t.leverage,
              riskReward: t.riskReward,
              grossPnlUsd: t.grossPnlUsd,
              feeUsd: t.feeUsd,
              realizedPnlUsd: t.realizedPnlUsd,
              realizedPnlPct: t.realizedPnlPct,
              closeReason: t.closeReason,
              confluenceScore: t.confluenceScore,
              horizon: t.horizon,
              source: t.source,
              validationMode: t.validationMode,
              pillarSnapshot: t.pillarSnapshot ? t.pillarSnapshot : void 0,
              triggers: t.triggers ?? [],
              reason: t.reason,
              durationMs: t.durationMs,
              openedAt: BigInt(t.openedAt),
              closedAt: BigInt(t.closedAt)
            })),
            skipDuplicates: true
          });
        }
        if (state.executionLog.length > 0) {
          await tx.executionLog.createMany({
            data: state.executionLog.slice(0, 80).map((l) => ({
              id: l.id,
              timestamp: BigInt(l.timestamp),
              symbol: l.symbol,
              assetClass: l.assetClass,
              side: l.side,
              eventType: l.eventType,
              validationMode: l.validationMode,
              entryPrice: l.entryPrice ?? null,
              exitPrice: l.exitPrice ?? null,
              stopLoss: l.stopLoss ?? null,
              takeProfit: l.takeProfit ?? null,
              notionalUsd: l.notionalUsd ?? null,
              realizedPnlUsd: l.realizedPnlUsd ?? null,
              confluenceScore: l.confluenceScore,
              horizon: l.horizon,
              pillarSnapshot: l.pillarSnapshot ? l.pillarSnapshot : void 0,
              triggers: l.triggers ?? [],
              note: l.note
            })),
            skipDuplicates: true
          });
        }
        for (const opp of state.opportunities.slice(0, 30)) {
          await tx.pendingOpportunity.upsert({
            where: { id: opp.id },
            create: {
              id: opp.id,
              symbol: opp.symbol,
              assetClass: opp.assetClass,
              feedSource: opp.feedSource,
              direction: opp.direction,
              grade: opp.grade,
              score: opp.score,
              horizon: opp.horizon,
              decimals: opp.decimals,
              entryPrice: opp.entryPrice,
              stopLoss: opp.stopLoss,
              tp1: opp.tp1,
              tp2: opp.tp2,
              tp3: opp.tp3,
              riskReward: opp.riskReward,
              suggestedNotionalUsd: opp.suggestedNotionalUsd,
              riskPct: opp.riskPct,
              narrative: opp.narrative,
              triggers: opp.triggers,
              pillarSnapshot: opp.pillarSnapshot,
              orderStatus: opp.orderStatus,
              telegramStatus: opp.telegramStatus,
              detectedAt: BigInt(opp.detectedAt),
              expiresAt: BigInt(opp.expiresAt),
              decidedAt: opp.decidedAt !== void 0 ? BigInt(opp.decidedAt) : null,
              decisionNote: opp.decisionNote ?? null
            },
            update: {
              orderStatus: opp.orderStatus,
              telegramStatus: opp.telegramStatus,
              decidedAt: opp.decidedAt !== void 0 ? BigInt(opp.decidedAt) : null,
              decisionNote: opp.decisionNote ?? null
            }
          });
        }
        if (state.telegramLogs.length > 0) {
          await tx.telegramLog.createMany({
            data: state.telegramLogs.slice(0, 50).map((tg) => ({
              id: tg.id,
              timestamp: BigInt(tg.timestamp),
              symbol: tg.symbol,
              direction: tg.direction,
              grade: tg.grade,
              score: tg.score,
              horizon: tg.horizon,
              status: tg.status,
              message: tg.message,
              errorDetail: tg.errorDetail ?? null,
              triggerType: tg.triggerType
            })),
            skipDuplicates: true
          });
        }
      });
      this.connected = true;
      this.note = "Connect\xE9 \xE0 Supabase PostgreSQL via Prisma";
    } catch {
      this.connected = false;
      this.note = "\xC9chec synchro Supabase \xB7 Sauvegarde JSON de secours utilis\xE9e";
      savePersistedState(state);
    }
  }
  async disconnect() {
    if (this.syncTimer) {
      clearTimeout(this.syncTimer);
      this.syncTimer = null;
    }
    if (this.pendingState && this.prisma) {
      await this.flushToPrisma(this.pendingState);
      this.pendingState = null;
    }
    if (this.prisma) {
      await this.prisma.$disconnect();
    }
  }
};
var repository = new StateRepository();

// server/telegramService.ts
import crypto4 from "crypto";
var GRADE_RANK2 = {
  WAIT: 0,
  B: 1,
  A: 2,
  "A+": 3
};
var HORIZON_LABEL = {
  SCALP_M1_M5: "Scalping Killzones (M1/M5)",
  INTRADAY_M15_H1: "Intraday Silver Bullet (M15/H1)",
  MTF_H4_M5: "Multi-Timeframe (H4/D1 -> M5)"
};
function formatNumber(value, decimals) {
  return value.toLocaleString("fr-FR", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals
  });
}
function escapeTelegramPlainText(text) {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, "");
}
var TelegramService = class {
  constructor(initialLogs, onLog, getPendingCount = () => 0) {
    this.lastBySymbol = /* @__PURE__ */ new Map();
    this.lastDispatchAt = null;
    this.logs = initialLogs.slice(0, 150);
    this.onLog = onLog;
    this.getPendingCount = getPendingCount;
    if (this.logs.length > 0) {
      this.lastDispatchAt = this.logs[0].timestamp;
    }
  }
  getLogs() {
    return this.logs;
  }
  getStatus() {
    const botTokenPresent = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
    const chatIdPresent = Boolean(process.env.TELEGRAM_CHAT_ID?.trim());
    let totalSent = 0;
    let totalPreview = 0;
    let totalErrors = 0;
    for (const log of this.logs) {
      if (log.status === "SENT") totalSent += 1;
      else if (log.status === "PREVIEW") totalPreview += 1;
      else totalErrors += 1;
    }
    return {
      configured: botTokenPresent && chatIdPresent,
      botTokenPresent,
      chatIdPresent,
      lastDispatchAt: this.lastDispatchAt,
      totalSent,
      totalPreview,
      totalErrors,
      pendingCount: this.getPendingCount()
    };
  }
  buildMessage(instrument, confluence, triggerType) {
    const d = instrument.decimals;
    const headerTag = triggerType === "ORDER_OPENED" ? "ORDRE PAPER OUVERT" : triggerType === "MANUAL_APPROVED" ? "SIGNAL APPROUVE" : triggerType === "MANUAL_TEST" ? "TEST ALERTE APEXFLOW" : "SIGNAL INSTITUTIONNEL";
    const lines = [
      `[${headerTag}] ${instrument.symbol} (${instrument.assetClass})`,
      `Direction: ${confluence.direction} | Grade: ${confluence.grade} | Score: ${confluence.totalScore}/100`,
      `Horizon: ${HORIZON_LABEL[confluence.horizon]}`,
      `Source: ${instrument.feedSource === "BINANCE_LIVE" ? "Binance Futures Live" : instrument.assetClass === "FOREX" ? "Session Forex" : "Synthetique Institutionnel"}`,
      `---`,
      `Entree: ${formatNumber(confluence.plan.entry, d)}`,
      `Stop Loss: ${formatNumber(confluence.plan.stopLoss, d)}`,
      `TP1: ${formatNumber(confluence.plan.tp1, d)} | TP2: ${formatNumber(confluence.plan.tp2, d)} | TP3: ${formatNumber(confluence.plan.tp3, d)}`,
      `Ratio R/R: 1:${confluence.plan.riskReward.toFixed(2)} | Risque: ${confluence.plan.riskPct.toFixed(2)}%`,
      `---`,
      `Confluence: ${confluence.pillars.map((p) => `${p.label} ${p.score}`).join(" | ")}`,
      `Synthese: ${confluence.narrative}`,
      `Triggers: ${confluence.triggers.slice(0, 4).join(" \xB7 ") || "Alignement standard"}`
    ];
    return escapeTelegramPlainText(lines.join("\n"));
  }
  buildMessageFromOpportunity(opp, triggerType) {
    const d = opp.decimals;
    const headerTag = triggerType === "ORDER_OPENED" ? "ORDRE APPROUVE & OUVERT" : triggerType === "MANUAL_APPROVED" ? "ALERTE TELEGRAM VALIDEE" : "SIGNAL INSTITUTIONNEL";
    const lines = [
      `[${headerTag}] ${opp.symbol} (${opp.assetClass})`,
      `Direction: ${opp.direction} | Grade: ${opp.grade} | Score: ${opp.score}/100`,
      `Horizon: ${HORIZON_LABEL[opp.horizon]}`,
      `---`,
      `Entree: ${formatNumber(opp.entryPrice, d)}`,
      `Stop Loss: ${formatNumber(opp.stopLoss, d)}`,
      `TP1: ${formatNumber(opp.tp1, d)} | TP2: ${formatNumber(opp.tp2, d)} | TP3: ${formatNumber(opp.tp3, d)}`,
      `Ratio R/R: 1:${opp.riskReward.toFixed(2)} | Risque: ${opp.riskPct.toFixed(2)}%`,
      `---`,
      `Piliers: IPDA ${opp.pillarSnapshot.ipda} | FP ${opp.pillarSnapshot.footprint} | CVD ${opp.pillarSnapshot.cvd} | DOM ${opp.pillarSnapshot.dom} | KZ ${opp.pillarSnapshot.killzone}`,
      `Synthese: ${opp.narrative}`,
      `Triggers: ${opp.triggers.slice(0, 4).join(" \xB7 ") || "Alignement standard"}`
    ];
    return escapeTelegramPlainText(lines.join("\n"));
  }
  canAutoAlert(instrument, confluence, settings2) {
    if (settings2.telegramDispatchMode !== "AUTO" || !settings2.autoTelegramAlerts) return false;
    if (confluence.direction === "NEUTRAL") return false;
    if (!settings2.telegramMarkets.includes(instrument.assetClass)) return false;
    if (!settings2.telegramHorizons.includes(confluence.horizon)) return false;
    if (confluence.totalScore < settings2.minConfluenceScore) return false;
    if (GRADE_RANK2[confluence.grade] < GRADE_RANK2[settings2.minSignalGrade]) return false;
    const cooldownMs = Math.max(1, settings2.telegramCooldownMinutes) * 6e4;
    const lastTs = this.lastBySymbol.get(instrument.symbol) ?? 0;
    return Date.now() - lastTs >= cooldownMs;
  }
  async maybeSendAutoAlert(instrument, confluence, settings2) {
    if (!this.canAutoAlert(instrument, confluence, settings2)) return null;
    return this.dispatchAlert(instrument, confluence, "AUTO_SIGNAL");
  }
  async sendRaw(meta, message) {
    const now = Date.now();
    this.lastBySymbol.set(meta.symbol, now);
    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = process.env.TELEGRAM_CHAT_ID?.trim();
    let status = "PREVIEW";
    let errorDetail;
    if (token && chatId) {
      try {
        const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5e3);
        const response = await fetch(endpoint, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({
            chat_id: chatId,
            text: message,
            disable_web_page_preview: true
          }),
          signal: controller.signal
        });
        clearTimeout(timeout);
        if (response.ok) {
          status = "SENT";
        } else {
          status = "ERROR";
          errorDetail = `HTTP ${response.status} depuis api.telegram.org`;
        }
      } catch (err) {
        status = "ERROR";
        errorDetail = err instanceof Error ? err.message : "Erreur reseau Telegram";
      }
    }
    const entry = {
      id: `tg_${crypto4.randomUUID().slice(0, 8)}`,
      timestamp: now,
      symbol: meta.symbol,
      direction: meta.direction,
      grade: meta.grade,
      score: meta.score,
      horizon: meta.horizon,
      status,
      message,
      errorDetail,
      triggerType: meta.triggerType
    };
    this.lastDispatchAt = now;
    this.logs.unshift(entry);
    if (this.logs.length > 150) {
      this.logs.length = 150;
    }
    this.onLog(entry, this.getStatus());
    return entry;
  }
  async dispatchAlert(instrument, confluence, triggerType) {
    const message = this.buildMessage(instrument, confluence, triggerType);
    return this.sendRaw(
      {
        symbol: instrument.symbol,
        direction: confluence.direction,
        grade: confluence.grade,
        score: confluence.totalScore,
        horizon: confluence.horizon,
        triggerType
      },
      message
    );
  }
  async dispatchOpportunityAlert(opp, triggerType) {
    const message = this.buildMessageFromOpportunity(opp, triggerType);
    return this.sendRaw(
      {
        symbol: opp.symbol,
        direction: opp.direction,
        grade: opp.grade,
        score: opp.score,
        horizon: opp.horizon,
        triggerType
      },
      message
    );
  }
};

// server.ts
var PORT = Number(process.env.PORT ?? 3e3);
var isProduction = process.env.NODE_ENV === "production";
var backendOnly = process.env.BACKEND_ONLY === "true";
var allowedOrigins = (process.env.FRONTEND_ORIGIN ?? "").split(",").map((o) => o.trim().replace(/\/+$/, "")).filter(Boolean);
var clients = /* @__PURE__ */ new Set();
function sendToClient(ws, message) {
  if (ws.readyState === WebSocket2.OPEN) {
    ws.send(JSON.stringify(message));
  }
}
function broadcast(message) {
  const serialized = JSON.stringify(message);
  for (const client of clients) {
    if (client.authenticated && client.ws.readyState === WebSocket2.OPEN) {
      client.ws.send(serialized);
    }
  }
}
function formatPythonHost(url) {
  if (!url) return "";
  try {
    return new URL(url).host;
  } catch {
    return "URL invalide";
  }
}
var settings = { ...DEFAULT_SETTINGS };
var paperBroker;
var opportunityQueue;
var telegramService;
var marketService;
var opportunitiesDirty = false;
var paperDirty = false;
function persistNow() {
  const raw = paperBroker.getRawState();
  repository.scheduleSave({
    settings,
    ...raw,
    opportunities: opportunityQueue.getAll(),
    telegramLogs: telegramService.getLogs()
  });
}
function buildEngineStatus(activeSymbol) {
  const feed = marketService.getFeedTelemetry();
  const tgStatus = telegramService.getStatus();
  const persistence = repository.getStatus();
  const pythonUrl = process.env.PYTHON_QUANT_URL?.trim();
  const pendingOrdersCount = opportunityQueue.getPendingOrdersCount();
  const pendingTelegramCount = opportunityQueue.getPendingTelegramCount();
  const authEnforced = isAuthEnforced();
  const services = [
    {
      name: "Ingestion & Volatility Scanner",
      role: "Agr\xE9gation Crypto Futures (Binance WS/REST) & Forex Sessions",
      runtime: "NODE_TS",
      status: feed.cryptoFeedMode === "BINANCE_LIVE" ? "ACTIVE" : "FALLBACK",
      detail: feed.cryptoFeedNote,
      rateLabel: `${feed.activeMarketCount} paires actives`
    },
    {
      name: "Persistance Supabase PostgreSQL",
      role: "Prisma ORM (pooler PgBouncer) + relais JSON en aper\xE7u local",
      runtime: "EXTERNAL_API",
      status: persistence.driver === "PRISMA_SUPABASE" ? persistence.connected ? "ACTIVE" : "FALLBACK" : "STANDBY",
      detail: persistence.note,
      rateLabel: persistence.driver === "PRISMA_SUPABASE" ? "PostgreSQL" : "JSON local"
    },
    {
      name: "Routeur de Gouvernance & Files",
      role: "Validation ordres (Auto/Manuel) & signaux Telegram ind\xE9pendants",
      runtime: "NODE_TS",
      status: "ACTIVE",
      detail: `Ordres: ${settings.orderValidationMode} (${settings.manualOrderUx}) \xB7 Telegram: ${settings.telegramDispatchMode}`,
      rateLabel: `${pendingOrdersCount} en attente`
    },
    {
      name: "Order Flow & Footprint Engine",
      role: "Clusters Bid/Ask, POC, Imbalances diagonales & Absorption",
      runtime: "NODE_TS",
      status: "ACTIVE",
      detail: `Analyse continue sur ${feed.activeMarketCount} march\xE9s (${settings.marketScope})`,
      rateLabel: `${feed.ticksProcessed.toLocaleString("fr-FR")} ticks`
    },
    {
      name: "Microservice Python Quant",
      role: "FastAPI optionnel (CVD vectoris\xE9, FVG, backtest quant)",
      runtime: "PYTHON_FASTAPI",
      status: pythonUrl && settings.pythonQuantEnabled ? "ACTIVE" : "STANDBY",
      detail: pythonUrl ? `Endpoint configur\xE9 c\xF4t\xE9 serveur (${formatPythonHost(pythonUrl)})` : "Optionnel \xB7 Moteur Node.js tout-en-un actif sur Render",
      rateLabel: "REST JSON"
    },
    {
      name: "Dispatcher Alertes Telegram",
      role: "API Telegram Bot officielle avec filtrage, file manuelle et cooldown",
      runtime: "EXTERNAL_API",
      status: tgStatus.configured ? "ACTIVE" : "UNCONFIGURED",
      detail: tgStatus.configured ? "Secrets serveur pr\xE9sents \xB7 Envoi r\xE9el actif" : "Mode aper\xE7u interne (d\xE9finir TELEGRAM_BOT_TOKEN & TELEGRAM_CHAT_ID)",
      rateLabel: `${tgStatus.totalSent} envoy\xE9s \xB7 ${pendingTelegramCount} file`
    },
    {
      name: "Frontend Vercel & S\xE9curit\xE9",
      role: "React/Vite d\xE9coupl\xE9 (VITE_API_URL / VITE_WS_URL) + cl\xE9 API serveur",
      runtime: "REACT_CLIENT",
      status: "ACTIVE",
      detail: authEnforced ? "Protection mono-utilisateur API_ACCESS_KEY active" : "Mode aper\xE7u ouvert (d\xE9finir API_ACCESS_KEY sur Render)",
      rateLabel: `${clients.size} client(s)`
    }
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
    services
  };
}
var settingsSchema = z.object({
  horizon: z.enum(["SCALP_M1_M5", "INTRADAY_M15_H1", "MTF_H4_M5"]).optional(),
  minConfluenceScore: z.number().min(40).max(95).optional(),
  defaultRiskPct: z.number().min(0.1).max(5).optional(),
  defaultLeverage: z.number().int().min(1).max(50).optional(),
  autoPaperExecution: z.boolean().optional(),
  orderValidationMode: z.enum(["AUTO", "MANUAL"]).optional(),
  manualOrderUx: z.enum(["QUEUE", "BANNER", "MODAL"]).optional(),
  telegramDispatchMode: z.enum(["AUTO", "MANUAL"]).optional(),
  telegramCoupling: z.enum(["INDEPENDENT", "ON_ORDER_APPROVAL", "MANUAL_BUTTON"]).optional(),
  marketScope: z.enum(["CORE_16", "EXPANDED_28", "DYNAMIC_TOP"]).optional(),
  autoTelegramAlerts: z.boolean().optional(),
  telegramCooldownMinutes: z.number().int().min(1).max(60).optional(),
  telegramMarkets: z.array(z.enum(["CRYPTO", "FOREX"])).min(1).optional(),
  telegramHorizons: z.array(z.enum(["SCALP_M1_M5", "INTRADAY_M15_H1", "MTF_H4_M5"])).min(1).optional(),
  minSignalGrade: z.enum(["A+", "A", "B", "WAIT"]).optional(),
  pythonQuantEnabled: z.boolean().optional()
});
var orderSchema = z.object({
  symbol: z.string().refine((s) => SYMBOL_SET.has(s), { message: "Symbole non autoris\xE9" }),
  side: z.enum(["LONG", "SHORT"]),
  stopLoss: z.number().positive(),
  takeProfit: z.number().positive(),
  tp1: z.number().positive().optional(),
  leverage: z.number().int().min(1).max(50).optional(),
  riskPct: z.number().min(0.1).max(5).optional(),
  reason: z.string().max(400).optional()
});
var telegramTestSchema = z.object({
  symbol: z.string().refine((s) => SYMBOL_SET.has(s), { message: "Symbole invalide" }).optional()
});
var app = express();
app.set("trust proxy", 1);
app.use(
  cors({
    origin: (origin, callback) => {
      if (!origin) {
        callback(null, true);
        return;
      }
      const normalized = origin.replace(/\/+$/, "");
      if (allowedOrigins.length > 0) {
        if (allowedOrigins.includes(normalized)) {
          callback(null, true);
        } else {
          callback(new Error("Origine non autoris\xE9e par la politique CORS."));
        }
        return;
      }
      if (normalized.startsWith("http://localhost:") || normalized.startsWith("http://127.0.0.1:") || !isProduction) {
        callback(null, true);
        return;
      }
      callback(new Error("Configurez FRONTEND_ORIGIN sur Render pour autoriser Vercel."));
    },
    credentials: true,
    allowedHeaders: ["Content-Type", "Authorization"],
    methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"]
  })
);
app.use(express.json({ limit: "64kb" }));
app.get("/api/health", (_req, res) => {
  res.json({
    ok: true,
    mode: marketService ? marketService.getFeedTelemetry().cryptoFeedMode : "STARTING",
    persistence: repository.getStatus().driver,
    authEnforced: isAuthEnforced()
  });
});
app.get("/api/auth/status", (_req, res) => {
  res.json({
    authRequired: isAuthEnforced(),
    persistence: repository.getStatus()
  });
});
app.post("/api/auth/verify", (req, res) => {
  if (!isAuthEnforced()) {
    res.json({ ok: true, authRequired: false });
    return;
  }
  const provided = typeof req.body?.key === "string" ? req.body.key : "";
  if (!verifyAccessKey(provided)) {
    res.status(401).json({ ok: false, error: "Cl\xE9 API_ACCESS_KEY invalide." });
    return;
  }
  res.json({ ok: true, authRequired: true });
});
app.use("/api", (req, res, next) => {
  if (req.path === "/health" || req.path === "/auth/status" || req.path === "/auth/verify") {
    next();
    return;
  }
  requireApiKey(req, res, next);
});
app.get("/api/state", (req, res) => {
  const requestedSymbol = typeof req.query.symbol === "string" && SYMBOL_SET.has(req.query.symbol) ? req.query.symbol : "SOLUSDT";
  const detail = marketService.getDetail(requestedSymbol);
  const payload = {
    instruments: marketService.getAllInstruments(),
    detail,
    settings,
    paper: paperBroker.getState(),
    opportunities: opportunityQueue.getAll(),
    telegramLogs: telegramService.getLogs(),
    engine: buildEngineStatus(requestedSymbol)
  };
  res.json(payload);
});
app.post("/api/settings", (req, res) => {
  const parsed = settingsSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Param\xE8tres invalides", details: parsed.error.flatten() });
    return;
  }
  const prevHorizon = settings.horizon;
  const next = { ...settings, ...parsed.data };
  if (parsed.data.orderValidationMode !== void 0) {
    next.autoPaperExecution = parsed.data.orderValidationMode === "AUTO";
  } else if (parsed.data.autoPaperExecution !== void 0) {
    next.orderValidationMode = parsed.data.autoPaperExecution ? "AUTO" : "MANUAL";
  }
  settings = next;
  if (parsed.data.horizon && parsed.data.horizon !== prevHorizon) {
    marketService.rebuildForHorizon();
  }
  persistNow();
  broadcast({ type: "settings:updated", payload: settings });
  for (const client of clients) {
    if (!client.authenticated) continue;
    const detail = marketService.getDetail(client.symbol);
    if (detail) sendToClient(client.ws, { type: "symbol:detail", payload: detail });
  }
  broadcast({
    type: "market:ticks",
    payload: {
      instruments: marketService.getAllInstruments(),
      engine: buildEngineStatus("SOLUSDT")
    }
  });
  res.json({ settings });
});
app.post("/api/orders", (req, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: "Requ\xEAte d\u2019ordre invalide", details: parsed.error.flatten() });
    return;
  }
  const detail = marketService.getDetail(parsed.data.symbol);
  if (!detail) {
    res.status(404).json({ error: "Instrument introuvable" });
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
    source: "MANUAL",
    validationMode: "MANUAL_DIRECT",
    pillarSnapshot: toPillarSnapshot(detail.confluence),
    triggers: detail.confluence.triggers,
    reason: parsed.data.reason?.trim() || detail.confluence.narrative
  });
  if (result.error || !result.position) {
    res.status(400).json({ error: result.error ?? "Impossible d\u2019ouvrir la position" });
    return;
  }
  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: "paper:update", payload: paper });
  if (settings.telegramCoupling === "ON_ORDER_APPROVAL" || settings.telegramDispatchMode === "AUTO") {
    void telegramService.dispatchAlert(detail.instrument, detail.confluence, "ORDER_OPENED");
  }
  res.status(201).json({ position: result.position, paper });
});
app.post("/api/opportunities/:id/approve", async (req, res) => {
  const id = String(req.params.id ?? "");
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: "Opportunit\xE9 introuvable" });
    return;
  }
  if (opp.orderStatus !== "PENDING") {
    res.status(409).json({ error: `Opportunit\xE9 d\xE9j\xE0 trait\xE9e (${opp.orderStatus}).` });
    return;
  }
  const detail = marketService.getDetail(opp.symbol);
  const entryPrice = detail ? detail.instrument.price : opp.entryPrice;
  const dist = Math.abs(opp.entryPrice - opp.stopLoss);
  const rewardDist = Math.abs(opp.tp2 - opp.entryPrice);
  const stopLoss = opp.direction === "LONG" ? entryPrice - dist : entryPrice + dist;
  const takeProfit = opp.direction === "LONG" ? entryPrice + rewardDist : entryPrice - rewardDist;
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
    source: "MANUAL",
    validationMode: "MANUAL_APPROVED",
    pillarSnapshot: opp.pillarSnapshot,
    triggers: opp.triggers,
    reason: opp.narrative
  });
  if (result.error || !result.position) {
    res.status(400).json({ error: result.error ?? "Impossible d\u2019ouvrir l\u2019ordre." });
    return;
  }
  opportunityQueue.markOrderStatus(id, "APPROVED", "Approuv\xE9 manuellement depuis le Radar");
  if (settings.telegramCoupling === "ON_ORDER_APPROVAL") {
    const entry = await telegramService.dispatchOpportunityAlert(opp, "ORDER_OPENED");
    opportunityQueue.markTelegramStatus(id, entry.status === "SENT" ? "SENT" : "PREVIEW");
  }
  persistNow();
  const paper = paperBroker.getState();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: "paper:update", payload: paper });
  broadcast({ type: "opportunities:update", payload: opportunities });
  res.json({ position: result.position, paper, opportunities });
});
app.post("/api/opportunities/:id/reject", (req, res) => {
  const id = String(req.params.id ?? "");
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: "Opportunit\xE9 introuvable" });
    return;
  }
  if (opp.orderStatus !== "PENDING") {
    res.status(409).json({ error: `Opportunit\xE9 d\xE9j\xE0 trait\xE9e (${opp.orderStatus}).` });
    return;
  }
  const note = typeof req.body?.note === "string" && req.body.note.trim() ? req.body.note.trim().slice(0, 180) : "Rejet\xE9 manuellement par le trader";
  opportunityQueue.markOrderStatus(id, "REJECTED", note);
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
    note
  });
  persistNow();
  const paper = paperBroker.getState();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: "paper:update", payload: paper });
  broadcast({ type: "opportunities:update", payload: opportunities });
  res.json({ ok: true, paper, opportunities });
});
app.post("/api/opportunities/:id/telegram/send", async (req, res) => {
  const id = String(req.params.id ?? "");
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: "Opportunit\xE9 introuvable" });
    return;
  }
  const entry = await telegramService.dispatchOpportunityAlert(opp, "MANUAL_APPROVED");
  opportunityQueue.markTelegramStatus(id, entry.status === "SENT" ? "SENT" : "PREVIEW");
  persistNow();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: "opportunities:update", payload: opportunities });
  res.json({ entry, opportunities });
});
app.post("/api/opportunities/:id/telegram/dismiss", (req, res) => {
  const id = String(req.params.id ?? "");
  const opp = opportunityQueue.getById(id);
  if (!opp) {
    res.status(404).json({ error: "Opportunit\xE9 introuvable" });
    return;
  }
  opportunityQueue.markTelegramStatus(id, "DISMISSED");
  persistNow();
  const opportunities = opportunityQueue.getAll();
  broadcast({ type: "opportunities:update", payload: opportunities });
  res.json({ ok: true, opportunities });
});
app.post("/api/positions/:id/close", (req, res) => {
  const id = String(req.params.id ?? "");
  const result = paperBroker.closePosition(id);
  if (result.error) {
    res.status(404).json({ error: result.error });
    return;
  }
  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: "paper:update", payload: paper });
  res.json({ closed: result.closed, paper });
});
app.post("/api/positions/:id/be", (req, res) => {
  const id = String(req.params.id ?? "");
  const result = paperBroker.moveToBreakEven(id);
  if (!result.ok) {
    res.status(404).json({ error: result.error });
    return;
  }
  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: "paper:update", payload: paper });
  res.json({ ok: true, paper });
});
app.post("/api/paper/reset", (_req, res) => {
  paperBroker.reset(1e5);
  persistNow();
  const paper = paperBroker.getState();
  broadcast({ type: "paper:update", payload: paper });
  res.json({ ok: true, paper });
});
app.post("/api/telegram/test", async (req, res) => {
  const parsed = telegramTestSchema.safeParse(req.body ?? {});
  if (!parsed.success) {
    res.status(400).json({ error: "Symbole invalide pour le test Telegram" });
    return;
  }
  const symbol = parsed.data.symbol ?? "SOLUSDT";
  const detail = marketService.getDetail(symbol);
  if (!detail) {
    res.status(404).json({ error: "Instrument introuvable" });
    return;
  }
  const entry = await telegramService.dispatchAlert(
    detail.instrument,
    detail.confluence,
    "MANUAL_TEST"
  );
  res.json({ entry, status: telegramService.getStatus() });
});
app.get("/api/python/contract", (req, res) => {
  const symbol = typeof req.query.symbol === "string" && SYMBOL_SET.has(req.query.symbol) ? req.query.symbol : "SOLUSDT";
  const detail = marketService.getDetail(symbol);
  res.json({
    schema: "apexflow.quant.v1",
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
      cvd: c.cvd
    })),
    order_book_imbalance_pct: detail.orderBook.imbalancePct,
    python_endpoint_env: "PYTHON_QUANT_URL"
  });
});
var server = http.createServer(app);
var wss = new WebSocketServer({ server, path: "/ws" });
function sendInitialSync(session) {
  const detail = marketService.getDetail(session.symbol);
  sendToClient(session.ws, {
    type: "init",
    payload: {
      instruments: marketService.getAllInstruments(),
      detail,
      settings,
      paper: paperBroker.getState(),
      opportunities: opportunityQueue.getAll(),
      telegramLogs: telegramService.getLogs(),
      engine: buildEngineStatus(session.symbol)
    }
  });
}
wss.on("connection", (ws) => {
  const enforced = isAuthEnforced();
  const session = {
    ws,
    symbol: "SOLUSDT",
    authenticated: !enforced
  };
  clients.add(session);
  if (session.authenticated) {
    sendInitialSync(session);
  } else {
    sendToClient(ws, { type: "auth:required" });
  }
  ws.on("message", (raw) => {
    try {
      const msg = JSON.parse(raw.toString());
      if (msg.type === "auth") {
        if (verifyAccessKey(msg.token)) {
          session.authenticated = true;
          sendToClient(ws, { type: "auth:ok" });
          sendInitialSync(session);
        } else {
          sendToClient(ws, { type: "error", payload: { message: "Cl\xE9 d\u2019acc\xE8s invalide." } });
          ws.close(1008, "Unauthorized");
        }
        return;
      }
      if (!session.authenticated) {
        sendToClient(ws, { type: "auth:required" });
        return;
      }
      if (msg.type === "subscribe:symbol" && typeof msg.symbol === "string" && SYMBOL_SET.has(msg.symbol)) {
        session.symbol = msg.symbol;
        const nextDetail = marketService.getDetail(session.symbol);
        if (nextDetail) {
          sendToClient(ws, { type: "symbol:detail", payload: nextDetail });
        }
      } else if (msg.type === "request:sync") {
        sendInitialSync(session);
      }
    } catch {
      sendToClient(ws, { type: "error", payload: { message: "Message WebSocket invalide" } });
    }
  });
  ws.on("close", () => {
    clients.delete(session);
  });
});
var engineLoop = null;
async function start() {
  const persisted = await repository.loadInitialState();
  settings = persisted.settings;
  paperBroker = new PaperBroker({
    balanceUsd: persisted.balanceUsd,
    startingBalanceUsd: persisted.startingBalanceUsd,
    peakEquityUsd: persisted.peakEquityUsd,
    maxDrawdownPct: persisted.maxDrawdownPct,
    positions: persisted.positions,
    history: persisted.history,
    executionLog: persisted.executionLog
  });
  opportunityQueue = new OpportunityQueue(persisted.opportunities);
  telegramService = new TelegramService(
    persisted.telegramLogs,
    (entry, status) => {
      broadcast({ type: "telegram:log", payload: { entry, status } });
      persistNow();
    },
    () => opportunityQueue.getPendingTelegramCount()
  );
  marketService = new MarketOrchestratorService(
    () => settings,
    () => paperBroker.getState().stats.equityUsd,
    (instrument, confluence) => {
      const opp = opportunityQueue.registerCandidate(instrument, confluence, settings);
      if (!opp) return;
      opportunitiesDirty = true;
      if (settings.orderValidationMode === "AUTO" && paperBroker.canAutoOpen(instrument.symbol)) {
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
          source: "AUTO_ENGINE",
          validationMode: "AUTO",
          pillarSnapshot: opp.pillarSnapshot,
          triggers: opp.triggers,
          reason: opp.narrative
        });
        if (result.position) {
          opportunityQueue.markOrderStatus(
            opp.id,
            "AUTO_OPENED",
            "Ex\xE9cut\xE9 automatiquement par l\u2019orchestrateur"
          );
          paperDirty = true;
        }
      }
      if (settings.telegramDispatchMode === "AUTO") {
        if (telegramService.canAutoAlert(instrument, confluence, settings)) {
          void telegramService.dispatchOpportunityAlert(opp, "AUTO_SIGNAL").then((entry) => {
            opportunityQueue.markTelegramStatus(
              opp.id,
              entry.status === "SENT" ? "AUTO_SENT" : "PREVIEW"
            );
            broadcast({ type: "opportunities:update", payload: opportunityQueue.getAll() });
            persistNow();
          });
        }
      } else if (settings.telegramCoupling === "ON_ORDER_APPROVAL" && opp.orderStatus === "AUTO_OPENED") {
        void telegramService.dispatchOpportunityAlert(opp, "ORDER_OPENED").then((entry) => {
          opportunityQueue.markTelegramStatus(
            opp.id,
            entry.status === "SENT" ? "SENT" : "PREVIEW"
          );
          broadcast({ type: "opportunities:update", payload: opportunityQueue.getAll() });
          persistNow();
        });
      }
    }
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
        type: "market:ticks",
        payload: {
          instruments: marketService.getAllInstruments(),
          engine: buildEngineStatus("SOLUSDT")
        }
      });
      for (const client of clients) {
        if (!client.authenticated) continue;
        const detail = marketService.getDetail(client.symbol);
        if (detail) sendToClient(client.ws, { type: "symbol:detail", payload: detail });
      }
      if (opportunitiesDirty) {
        broadcast({ type: "opportunities:update", payload: opportunityQueue.getAll() });
      }
      if (paperDirty) {
        broadcast({ type: "paper:update", payload: paperBroker.getState() });
      }
    }
    if (opportunitiesDirty || paperDirty) {
      persistNow();
    }
  }, 1200);
  if (backendOnly) {
    app.get("/", (_req, res) => {
      res.json({
        service: "apexflow-backend",
        status: "running",
        persistence: repository.getStatus().driver
      });
    });
  } else if (!isProduction) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: "spa"
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path2.resolve(process.cwd(), "dist");
    app.use(express.static(distDir));
    app.get("*", (_req, res) => {
      res.sendFile(path2.resolve(distDir, "index.html"));
    });
  }
  server.listen(PORT, "0.0.0.0", () => {
    console.log(
      `ApexFlow server listening on :${PORT} [db=${repository.getStatus().driver}, auth=${isAuthEnforced()}]`
    );
    void marketService.connectLiveCryptoFeeds();
  });
}
async function shutdown() {
  if (engineLoop) clearInterval(engineLoop);
  if (marketService) marketService.dispose();
  await repository.disconnect();
  server.close(() => process.exit(0));
}
process.on("SIGTERM", () => {
  void shutdown();
});
process.on("SIGINT", () => {
  void shutdown();
});
void start();
