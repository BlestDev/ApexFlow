import crypto from 'crypto';
import type {
  ConfluenceEvaluation,
  MarketInstrument,
  OrchestratorSettings,
  PendingOpportunity,
  PillarSnapshot,
  SignalStrength,
} from '../src/shared/types.ts';

const GRADE_RANK: Record<SignalStrength, number> = {
  WAIT: 0,
  B: 1,
  A: 2,
  'A+': 3,
};

export function toPillarSnapshot(confluence: ConfluenceEvaluation): PillarSnapshot {
  const byKey = new Map(confluence.pillars.map((p) => [p.key, p.score]));
  return {
    ipda: byKey.get('IPDA') ?? 50,
    footprint: byKey.get('FOOTPRINT') ?? 50,
    cvd: byKey.get('CVD') ?? 50,
    dom: byKey.get('DOM') ?? 50,
    killzone: byKey.get('KILLZONE') ?? 50,
  };
}

export class OpportunityQueue {
  private items: PendingOpportunity[];
  private lastCreatedBySymbol = new Map<string, number>();

  constructor(initial: PendingOpportunity[] = []) {
    this.items = initial.slice(0, 120);
  }

  public getAll(): PendingOpportunity[] {
    return this.items;
  }

  public getById(id: string): PendingOpportunity | undefined {
    return this.items.find((o) => o.id === id);
  }

  public getPendingOrdersCount(): number {
    return this.items.filter((o) => o.orderStatus === 'PENDING').length;
  }

  public getPendingTelegramCount(): number {
    return this.items.filter((o) => o.telegramStatus === 'PENDING').length;
  }

  public expireStale(): boolean {
    const now = Date.now();
    let changed = false;
    for (const item of this.items) {
      if (item.orderStatus === 'PENDING' && now > item.expiresAt) {
        item.orderStatus = 'EXPIRED';
        item.decidedAt = now;
        item.decisionNote = 'Expiré (fenêtre IPDA dépassée)';
        changed = true;
      }
      if (item.telegramStatus === 'PENDING' && now > item.expiresAt) {
        item.telegramStatus = 'DISMISSED';
        changed = true;
      }
    }
    return changed;
  }

  public registerCandidate(
    instrument: MarketInstrument,
    confluence: ConfluenceEvaluation,
    settings: OrchestratorSettings,
  ): PendingOpportunity | null {
    if (confluence.direction === 'NEUTRAL') return null;
    if (confluence.totalScore < settings.minConfluenceScore) return null;
    if (GRADE_RANK[confluence.grade] < GRADE_RANK[settings.minSignalGrade]) return null;

    const now = Date.now();
    // Avoid spamming duplicate active opportunities for the same symbol & direction
    const activeSame = this.items.find(
      (o) =>
        o.symbol === instrument.symbol &&
        o.direction === confluence.direction &&
        (o.orderStatus === 'PENDING' || o.telegramStatus === 'PENDING'),
    );
    if (activeSame) return null;

    const lastTs = this.lastCreatedBySymbol.get(instrument.symbol) ?? 0;
    const minIntervalMs = Math.max(90_000, settings.telegramCooldownMinutes * 60_000 * 0.6);
    if (now - lastTs < minIntervalMs) return null;

    const isAutoOrder = settings.orderValidationMode === 'AUTO';
    const isAutoTg = settings.telegramDispatchMode === 'AUTO';
    const marketAllowedForTg = settings.telegramMarkets.includes(instrument.assetClass);
    const horizonAllowedForTg = settings.telegramHorizons.includes(confluence.horizon);

    const opp: PendingOpportunity = {
      id: `opp_${crypto.randomUUID().slice(0, 8)}`,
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
      orderStatus: isAutoOrder ? 'PENDING' : 'PENDING',
      telegramStatus:
        !marketAllowedForTg || !horizonAllowedForTg
          ? 'SKIPPED'
          : isAutoTg
            ? 'PENDING'
            : settings.telegramCoupling === 'ON_ORDER_APPROVAL'
              ? 'SKIPPED'
              : 'PENDING',
      detectedAt: now,
      expiresAt: now + 15 * 60_000,
    };

    this.lastCreatedBySymbol.set(instrument.symbol, now);
    this.items.unshift(opp);
    if (this.items.length > 100) {
      this.items.length = 100;
    }
    return opp;
  }

  public markOrderStatus(
    id: string,
    status: PendingOpportunity['orderStatus'],
    note?: string,
  ): PendingOpportunity | undefined {
    const opp = this.getById(id);
    if (!opp) return undefined;
    opp.orderStatus = status;
    opp.decidedAt = Date.now();
    if (note) opp.decisionNote = note;
    return opp;
  }

  public markTelegramStatus(
    id: string,
    status: PendingOpportunity['telegramStatus'],
  ): PendingOpportunity | undefined {
    const opp = this.getById(id);
    if (!opp) return undefined;
    opp.telegramStatus = status;
    return opp;
  }
}
