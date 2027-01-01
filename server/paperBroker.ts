import crypto from 'crypto';
import type {
  AssetClass,
  ClosedTrade,
  ExecutionLogEntry,
  HorizonMode,
  PaperAccountStats,
  PaperPosition,
  PaperState,
  PillarSnapshot,
  SymbolPerformanceStat,
  ValidationOrigin,
} from '../src/shared/types.ts';

export interface OpenOrderRequest {
  symbol: string;
  assetClass: AssetClass;
  side: 'LONG' | 'SHORT';
  entryPrice: number;
  stopLoss: number;
  takeProfit: number;
  tp1?: number;
  leverage: number;
  riskPct: number;
  confluenceScore: number;
  horizon: HorizonMode;
  source: 'MANUAL' | 'AUTO_ENGINE';
  validationMode: ValidationOrigin;
  pillarSnapshot?: PillarSnapshot;
  triggers?: string[];
  reason: string;
}

export class PaperBroker {
  private balanceUsd: number;
  private startingBalanceUsd: number;
  private peakEquityUsd: number;
  private maxDrawdownPct: number;
  private positions: PaperPosition[];
  private history: ClosedTrade[];
  private executionLog: ExecutionLogEntry[];
  private autoCooldown = new Map<string, number>();

  constructor(initial: {
    balanceUsd: number;
    startingBalanceUsd: number;
    peakEquityUsd: number;
    maxDrawdownPct: number;
    positions: PaperPosition[];
    history: ClosedTrade[];
    executionLog?: ExecutionLogEntry[];
  }) {
    this.balanceUsd = initial.balanceUsd;
    this.startingBalanceUsd = initial.startingBalanceUsd;
    this.peakEquityUsd = initial.peakEquityUsd;
    this.maxDrawdownPct = initial.maxDrawdownPct;
    this.positions = initial.positions;
    this.history = initial.history;
    this.executionLog = Array.isArray(initial.executionLog) ? initial.executionLog : [];
  }

  public getRawState() {
    return {
      balanceUsd: this.balanceUsd,
      startingBalanceUsd: this.startingBalanceUsd,
      peakEquityUsd: this.peakEquityUsd,
      maxDrawdownPct: this.maxDrawdownPct,
      positions: this.positions,
      history: this.history,
      executionLog: this.executionLog,
    };
  }

  public recordRejectedOpportunity(entry: {
    symbol: string;
    assetClass: AssetClass;
    side: 'LONG' | 'SHORT';
    entryPrice: number;
    stopLoss: number;
    takeProfit: number;
    confluenceScore: number;
    horizon: HorizonMode;
    pillarSnapshot?: PillarSnapshot;
    triggers?: string[];
    note: string;
  }): void {
    this.pushExecutionLog({
      id: `log_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: Date.now(),
      symbol: entry.symbol,
      assetClass: entry.assetClass,
      side: entry.side,
      eventType: 'REJECTED',
      validationMode: 'MANUAL_APPROVED',
      entryPrice: entry.entryPrice,
      stopLoss: entry.stopLoss,
      takeProfit: entry.takeProfit,
      confluenceScore: entry.confluenceScore,
      horizon: entry.horizon,
      pillarSnapshot: entry.pillarSnapshot,
      triggers: entry.triggers,
      note: entry.note,
    });
  }

  private pushExecutionLog(entry: ExecutionLogEntry): void {
    this.executionLog.unshift(entry);
    if (this.executionLog.length > 400) {
      this.executionLog.length = 400;
    }
  }

  private computeSymbolStats(): SymbolPerformanceStat[] {
    const map = new Map<
      string,
      {
        symbol: string;
        assetClass: AssetClass;
        totalTrades: number;
        wins: number;
        losses: number;
        breakEvens: number;
        grossProfitUsd: number;
        grossLossUsd: number;
        netPnlUsd: number;
        rrSum: number;
        bestTradeUsd: number;
        worstTradeUsd: number;
        autoTrades: number;
        manualTrades: number;
        lastTradeAt: number;
      }
    >();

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
          lastTradeAt: 0,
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
      if (tr.validationMode === 'AUTO' || tr.source === 'AUTO_ENGINE') {
        bucket.autoTrades += 1;
      } else {
        bucket.manualTrades += 1;
      }
      if (tr.closedAt > bucket.lastTradeAt) bucket.lastTradeAt = tr.closedAt;
    }

    return Array.from(map.values())
      .map((b) => ({
        symbol: b.symbol,
        assetClass: b.assetClass,
        totalTrades: b.totalTrades,
        wins: b.wins,
        losses: b.losses,
        breakEvens: b.breakEvens,
        winRatePct: b.totalTrades > 0 ? Number(((b.wins / b.totalTrades) * 100).toFixed(1)) : 0,
        grossProfitUsd: Number(b.grossProfitUsd.toFixed(2)),
        grossLossUsd: Number(b.grossLossUsd.toFixed(2)),
        netPnlUsd: Number(b.netPnlUsd.toFixed(2)),
        profitFactor:
          b.grossLossUsd > 0
            ? Number((b.grossProfitUsd / b.grossLossUsd).toFixed(2))
            : b.grossProfitUsd > 0
              ? 9.99
              : 0,
        avgRiskReward: b.totalTrades > 0 ? Number((b.rrSum / b.totalTrades).toFixed(2)) : 0,
        bestTradeUsd: Number((b.bestTradeUsd === -Infinity ? 0 : b.bestTradeUsd).toFixed(2)),
        worstTradeUsd: Number((b.worstTradeUsd === Infinity ? 0 : b.worstTradeUsd).toFixed(2)),
        autoTrades: b.autoTrades,
        manualTrades: b.manualTrades,
        lastTradeAt: b.lastTradeAt,
      }))
      .sort((a, b) => b.netPnlUsd - a.netPnlUsd);
  }

  public getState(): PaperState {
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
    const currentDd =
      this.peakEquityUsd > 0 ? ((this.peakEquityUsd - equityUsd) / this.peakEquityUsd) * 100 : 0;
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
    const winRatePct = totalTrades > 0 ? (wins / totalTrades) * 100 : 0;
    const profitFactor = grossLoss > 0 ? grossWin / grossLoss : grossWin > 0 ? 9.99 : 0;
    const expectancyUsd = totalTrades > 0 ? totalRealized / totalTrades : 0;

    const stats: PaperAccountStats = {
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
      worstTradeUsd: Number(worstTrade.toFixed(2)),
    };

    return {
      stats,
      positions: [...this.positions],
      history: [...this.history],
      executionLog: [...this.executionLog],
      symbolStats: this.computeSymbolStats(),
    };
  }

  public canAutoOpen(symbol: string): boolean {
    if (this.positions.some((p) => p.symbol === symbol)) return false;
    if (this.positions.length >= 8) return false;
    const lastTs = this.autoCooldown.get(symbol) ?? 0;
    return Date.now() - lastTs > 120_000;
  }

  public openOrder(req: OpenOrderRequest): { position?: PaperPosition; error?: string } {
    if (req.entryPrice <= 0 || req.stopLoss <= 0 || req.takeProfit <= 0) {
      return { error: 'Prix d’entrée, Stop Loss et Take Profit doivent être positifs.' };
    }
    if (req.side === 'LONG' && (req.stopLoss >= req.entryPrice || req.takeProfit <= req.entryPrice)) {
      return { error: 'Incohérence LONG : SL doit être sous l’entrée et TP au-dessus.' };
    }
    if (req.side === 'SHORT' && (req.stopLoss <= req.entryPrice || req.takeProfit >= req.entryPrice)) {
      return { error: 'Incohérence SHORT : SL doit être au-dessus de l’entrée et TP en dessous.' };
    }

    const leverage = Math.min(50, Math.max(1, req.leverage));
    const riskPct = Math.min(5, Math.max(0.1, req.riskPct));
    const stopDistance = Math.abs(req.entryPrice - req.stopLoss);
    const rewardDistance = Math.abs(req.takeProfit - req.entryPrice);
    if (stopDistance / req.entryPrice < 0.0001) {
      return { error: 'Distance de Stop Loss trop faible pour un dimensionnement sécurisé.' };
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
        error: `Marge libre insuffisante (${state.stats.freeMarginUsd.toFixed(0)} $ disponible). Clôturez une position ou réinitialisez le compte Paper.`,
      };
    }

    const marginUsd = notionalUsd / leverage;
    const riskReward = rewardDistance / stopDistance;
    const now = Date.now();

    const position: PaperPosition = {
      id: `pos_${crypto.randomUUID().slice(0, 8)}`,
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
      openedAt: now,
    };

    this.positions.unshift(position);
    this.pushExecutionLog({
      id: `log_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: now,
      symbol: req.symbol,
      assetClass: req.assetClass,
      side: req.side,
      eventType: 'OPENED',
      validationMode: req.validationMode,
      entryPrice: req.entryPrice,
      stopLoss: req.stopLoss,
      takeProfit: req.takeProfit,
      notionalUsd: position.notionalUsd,
      confluenceScore: req.confluenceScore,
      horizon: req.horizon,
      pillarSnapshot: req.pillarSnapshot,
      triggers: req.triggers,
      note: req.reason,
    });

    if (req.source === 'AUTO_ENGINE') {
      this.autoCooldown.set(req.symbol, now);
    }
    return { position };
  }

  public updateMarksAndEvaluate(priceBySymbol: Map<string, number>): boolean {
    let changed = false;
    const toClose: Array<{ id: string; exitPrice: number; reason: ClosedTrade['closeReason'] }> = [];

    for (const pos of this.positions) {
      const mark = priceBySymbol.get(pos.symbol);
      if (mark === undefined || !Number.isFinite(mark)) continue;

      if (mark !== pos.markPrice) {
        pos.markPrice = mark;
        const rawPnl =
          pos.side === 'LONG'
            ? (mark - pos.entryPrice) * pos.quantity
            : (pos.entryPrice - mark) * pos.quantity;
        pos.unrealizedPnlUsd = Number(rawPnl.toFixed(2));
        pos.unrealizedPnlPct =
          pos.marginUsd > 0 ? Number(((rawPnl / pos.marginUsd) * 100).toFixed(2)) : 0;
        changed = true;
      }

      if (pos.side === 'LONG') {
        if (mark <= pos.stopLoss) {
          toClose.push({
            id: pos.id,
            exitPrice: pos.stopLoss,
            reason: pos.breakEvenMoved ? 'BE_HIT' : 'SL_HIT',
          });
        } else if (mark >= pos.takeProfit) {
          toClose.push({ id: pos.id, exitPrice: pos.takeProfit, reason: 'TP_HIT' });
        }
      } else {
        if (mark >= pos.stopLoss) {
          toClose.push({
            id: pos.id,
            exitPrice: pos.stopLoss,
            reason: pos.breakEvenMoved ? 'BE_HIT' : 'SL_HIT',
          });
        } else if (mark <= pos.takeProfit) {
          toClose.push({ id: pos.id, exitPrice: pos.takeProfit, reason: 'TP_HIT' });
        }
      }
    }

    for (const item of toClose) {
      this.closePosition(item.id, item.exitPrice, item.reason);
      changed = true;
    }

    return changed;
  }

  public moveToBreakEven(positionId: string): { ok: boolean; error?: string } {
    const pos = this.positions.find((p) => p.id === positionId);
    if (!pos) return { ok: false, error: 'Position introuvable.' };
    pos.stopLoss = pos.entryPrice;
    pos.breakEvenMoved = true;
    this.pushExecutionLog({
      id: `log_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: Date.now(),
      symbol: pos.symbol,
      assetClass: pos.assetClass,
      side: pos.side,
      eventType: 'BREAK_EVEN',
      validationMode: pos.validationMode,
      entryPrice: pos.entryPrice,
      stopLoss: pos.entryPrice,
      takeProfit: pos.takeProfit,
      notionalUsd: pos.notionalUsd,
      confluenceScore: pos.confluenceScore,
      horizon: pos.horizon,
      pillarSnapshot: pos.pillarSnapshot,
      note: 'Stop Loss ramené au prix d’entrée (Break-Even).',
    });
    return { ok: true };
  }

  public closePosition(
    positionId: string,
    exitPriceOverride?: number,
    closeReason: ClosedTrade['closeReason'] = 'MANUAL',
  ): { closed?: ClosedTrade; error?: string } {
    const idx = this.positions.findIndex((p) => p.id === positionId);
    if (idx === -1) return { error: 'Position introuvable.' };
    const [pos] = this.positions.splice(idx, 1);
    const exitPrice = exitPriceOverride ?? pos.markPrice;
    const now = Date.now();

    const rawPnl =
      pos.side === 'LONG'
        ? (exitPrice - pos.entryPrice) * pos.quantity
        : (pos.entryPrice - exitPrice) * pos.quantity;
    const feeUsd = Number((pos.notionalUsd * 0.0004 * 2).toFixed(2));
    const realizedPnlUsd = Number((rawPnl - feeUsd).toFixed(2));
    const realizedPnlPct =
      pos.marginUsd > 0 ? Number(((realizedPnlUsd / pos.marginUsd) * 100).toFixed(2)) : 0;

    this.balanceUsd = Number((this.balanceUsd + realizedPnlUsd).toFixed(2));

    const closed: ClosedTrade = {
      id: `trd_${crypto.randomUUID().slice(0, 8)}`,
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
      closedAt: now,
    };

    this.history.unshift(closed);
    if (this.history.length > 300) {
      this.history.length = 300;
    }

    this.pushExecutionLog({
      id: `log_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: now,
      symbol: pos.symbol,
      assetClass: pos.assetClass,
      side: pos.side,
      eventType: 'CLOSED',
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
      note: `Clôturé (${closeReason}) · Net ${realizedPnlUsd >= 0 ? '+' : ''}${realizedPnlUsd.toFixed(2)} $ (frais ${feeUsd.toFixed(2)} $)`,
    });

    return { closed };
  }

  public reset(startingBalanceUsd = 100_000): void {
    this.balanceUsd = startingBalanceUsd;
    this.startingBalanceUsd = startingBalanceUsd;
    this.peakEquityUsd = startingBalanceUsd;
    this.maxDrawdownPct = 0;
    this.positions = [];
    this.history = [];
    this.executionLog = [];
    this.autoCooldown.clear();
  }
}
