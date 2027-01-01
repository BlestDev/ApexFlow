import { PrismaClient } from '@prisma/client';
import type {
  AssetClass,
  ClosedTrade,
  DirectionBias,
  ExecutionLogEntry,
  FeedSource,
  HorizonMode,
  OpportunityOrderStatus,
  OpportunityTelegramStatus,
  OrchestratorSettings,
  PaperPosition,
  PendingOpportunity,
  PillarSnapshot,
  SignalStrength,
  TelegramLogEntry,
  ValidationOrigin,
} from '../src/shared/types.ts';
import {
  DEFAULT_PERSISTED_STATE,
  DEFAULT_SETTINGS,
  loadPersistedState,
  type PersistedState,
  savePersistedState,
} from './storage.ts';

export type PersistenceDriver = 'PRISMA_SUPABASE' | 'JSON_LOCAL';

export interface RepositoryStatus {
  driver: PersistenceDriver;
  configured: boolean;
  connected: boolean;
  note: string;
}

class StateRepository {
  private prisma: PrismaClient | null = null;
  private driver: PersistenceDriver = 'JSON_LOCAL';
  private connected = false;
  private note = 'Relais JSON local (DATABASE_URL non configuré)';
  private syncTimer: ReturnType<typeof setTimeout> | null = null;
  private pendingState: PersistedState | null = null;

  constructor() {
    if (process.env.DATABASE_URL?.trim()) {
      this.driver = 'PRISMA_SUPABASE';
      this.note = 'Prisma vers Supabase PostgreSQL configuré';
      this.prisma = new PrismaClient({
        log: process.env.NODE_ENV === 'production' ? ['error'] : ['warn', 'error'],
      });
    }
  }

  public getStatus(): RepositoryStatus {
    return {
      driver: this.driver,
      configured: Boolean(process.env.DATABASE_URL?.trim()),
      connected: this.connected,
      note: this.note,
    };
  }

  public async loadInitialState(): Promise<PersistedState> {
    if (!this.prisma) {
      return loadPersistedState();
    }

    try {
      const [settingRow, accountRow, positionRows, tradeRows, logRows, oppRows, tgRows] =
        await Promise.all([
          this.prisma.orchestratorSetting.findUnique({ where: { id: 'default' } }),
          this.prisma.paperAccount.findUnique({ where: { id: 'default' } }),
          this.prisma.paperPosition.findMany({ orderBy: { openedAt: 'desc' } }),
          this.prisma.closedTrade.findMany({ orderBy: { closedAt: 'desc' }, take: 300 }),
          this.prisma.executionLog.findMany({ orderBy: { timestamp: 'desc' }, take: 400 }),
          this.prisma.pendingOpportunity.findMany({ orderBy: { detectedAt: 'desc' }, take: 100 }),
          this.prisma.telegramLog.findMany({ orderBy: { timestamp: 'desc' }, take: 150 }),
        ]);

      this.connected = true;
      this.note = 'Connecté à Supabase PostgreSQL via Prisma';

      const settings: OrchestratorSettings = settingRow
        ? {
            horizon: settingRow.horizon as HorizonMode,
            minConfluenceScore: settingRow.minConfluenceScore,
            defaultRiskPct: settingRow.defaultRiskPct,
            defaultLeverage: settingRow.defaultLeverage,
            autoPaperExecution: settingRow.autoPaperExecution,
            orderValidationMode: settingRow.orderValidationMode as OrchestratorSettings['orderValidationMode'],
            manualOrderUx: settingRow.manualOrderUx as OrchestratorSettings['manualOrderUx'],
            telegramDispatchMode: settingRow.telegramDispatchMode as OrchestratorSettings['telegramDispatchMode'],
            telegramCoupling: settingRow.telegramCoupling as OrchestratorSettings['telegramCoupling'],
            marketScope: settingRow.marketScope as OrchestratorSettings['marketScope'],
            autoTelegramAlerts: settingRow.autoTelegramAlerts,
            telegramCooldownMinutes: settingRow.telegramCooldownMinutes,
            telegramMarkets: settingRow.telegramMarkets as AssetClass[],
            telegramHorizons: settingRow.telegramHorizons as HorizonMode[],
            minSignalGrade: settingRow.minSignalGrade as SignalStrength,
            pythonQuantEnabled: settingRow.pythonQuantEnabled,
          }
        : { ...DEFAULT_SETTINGS };

      const positions: PaperPosition[] = positionRows.map((p) => ({
        id: p.id,
        symbol: p.symbol,
        assetClass: p.assetClass as AssetClass,
        side: p.side as 'LONG' | 'SHORT',
        entryPrice: p.entryPrice,
        markPrice: p.markPrice,
        quantity: p.quantity,
        notionalUsd: p.notionalUsd,
        leverage: p.leverage,
        marginUsd: p.marginUsd,
        stopLoss: p.stopLoss,
        takeProfit: p.takeProfit,
        tp1: p.tp1 ?? undefined,
        unrealizedPnlUsd: p.unrealizedPnlUsd,
        unrealizedPnlPct: p.unrealizedPnlPct,
        riskReward: p.riskReward,
        confluenceScore: p.confluenceScore,
        horizon: p.horizon as HorizonMode,
        source: p.source as 'MANUAL' | 'AUTO_ENGINE',
        validationMode: p.validationMode as ValidationOrigin,
        pillarSnapshot: (p.pillarSnapshot as PillarSnapshot | null) ?? undefined,
        triggers: p.triggers,
        reason: p.reason,
        breakEvenMoved: p.breakEvenMoved,
        openedAt: Number(p.openedAt),
      }));

      const history: ClosedTrade[] = tradeRows.map((t) => ({
        id: t.id,
        symbol: t.symbol,
        assetClass: t.assetClass as AssetClass,
        side: t.side as 'LONG' | 'SHORT',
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
        closeReason: t.closeReason as ClosedTrade['closeReason'],
        confluenceScore: t.confluenceScore,
        horizon: t.horizon as HorizonMode,
        source: t.source as 'MANUAL' | 'AUTO_ENGINE',
        validationMode: t.validationMode as ValidationOrigin,
        pillarSnapshot: (t.pillarSnapshot as PillarSnapshot | null) ?? undefined,
        triggers: t.triggers,
        reason: t.reason,
        durationMs: t.durationMs,
        openedAt: Number(t.openedAt),
        closedAt: Number(t.closedAt),
      }));

      const executionLog: ExecutionLogEntry[] = logRows.map((l) => ({
        id: l.id,
        timestamp: Number(l.timestamp),
        symbol: l.symbol,
        assetClass: l.assetClass as AssetClass,
        side: l.side as 'LONG' | 'SHORT',
        eventType: l.eventType as ExecutionLogEntry['eventType'],
        validationMode: l.validationMode as ValidationOrigin,
        entryPrice: l.entryPrice ?? undefined,
        exitPrice: l.exitPrice ?? undefined,
        stopLoss: l.stopLoss ?? undefined,
        takeProfit: l.takeProfit ?? undefined,
        notionalUsd: l.notionalUsd ?? undefined,
        realizedPnlUsd: l.realizedPnlUsd ?? undefined,
        confluenceScore: l.confluenceScore,
        horizon: l.horizon as HorizonMode,
        pillarSnapshot: (l.pillarSnapshot as PillarSnapshot | null) ?? undefined,
        triggers: l.triggers,
        note: l.note,
      }));

      const opportunities: PendingOpportunity[] = oppRows.map((o) => ({
        id: o.id,
        symbol: o.symbol,
        assetClass: o.assetClass as AssetClass,
        feedSource: o.feedSource as FeedSource,
        direction: o.direction as 'LONG' | 'SHORT',
        grade: o.grade as SignalStrength,
        score: o.score,
        horizon: o.horizon as HorizonMode,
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
        pillarSnapshot: o.pillarSnapshot as unknown as PillarSnapshot,
        orderStatus: o.orderStatus as OpportunityOrderStatus,
        telegramStatus: o.telegramStatus as OpportunityTelegramStatus,
        detectedAt: Number(o.detectedAt),
        expiresAt: Number(o.expiresAt),
        decidedAt: o.decidedAt !== null ? Number(o.decidedAt) : undefined,
        decisionNote: o.decisionNote ?? undefined,
      }));

      const telegramLogs: TelegramLogEntry[] = tgRows.map((tg) => ({
        id: tg.id,
        timestamp: Number(tg.timestamp),
        symbol: tg.symbol,
        direction: tg.direction as DirectionBias,
        grade: tg.grade as SignalStrength,
        score: tg.score,
        horizon: tg.horizon as HorizonMode,
        status: tg.status as TelegramLogEntry['status'],
        message: tg.message,
        errorDetail: tg.errorDetail ?? undefined,
        triggerType: tg.triggerType as TelegramLogEntry['triggerType'],
      }));

      return {
        settings,
        balanceUsd: accountRow?.balanceUsd ?? DEFAULT_PERSISTED_STATE.balanceUsd,
        startingBalanceUsd: accountRow?.startingBalanceUsd ?? DEFAULT_PERSISTED_STATE.startingBalanceUsd,
        peakEquityUsd: accountRow?.peakEquityUsd ?? DEFAULT_PERSISTED_STATE.peakEquityUsd,
        maxDrawdownPct: accountRow?.maxDrawdownPct ?? 0,
        positions,
        history,
        executionLog,
        opportunities,
        telegramLogs,
      };
    } catch {
      this.connected = false;
      this.note = 'Supabase indisponible · Relais JSON local actif (vérifier DATABASE_URL)';
      return loadPersistedState();
    }
  }

  public scheduleSave(state: PersistedState): void {
    // Always keep atomic JSON fallback updated in non-DB preview environments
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

  private async flushToPrisma(state: PersistedState): Promise<void> {
    if (!this.prisma) return;
    try {
      const s = state.settings;
      await this.prisma.$transaction(async (tx) => {
        await tx.orchestratorSetting.upsert({
          where: { id: 'default' },
          create: {
            id: 'default',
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
            pythonQuantEnabled: s.pythonQuantEnabled,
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
            pythonQuantEnabled: s.pythonQuantEnabled,
          },
        });

        await tx.paperAccount.upsert({
          where: { id: 'default' },
          create: {
            id: 'default',
            balanceUsd: state.balanceUsd,
            startingBalanceUsd: state.startingBalanceUsd,
            peakEquityUsd: state.peakEquityUsd,
            maxDrawdownPct: state.maxDrawdownPct,
          },
          update: {
            balanceUsd: state.balanceUsd,
            startingBalanceUsd: state.startingBalanceUsd,
            peakEquityUsd: state.peakEquityUsd,
            maxDrawdownPct: state.maxDrawdownPct,
          },
        });

        // Replace active open positions atomically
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
              pillarSnapshot: p.pillarSnapshot ? (p.pillarSnapshot as object) : undefined,
              triggers: p.triggers ?? [],
              reason: p.reason,
              breakEvenMoved: p.breakEvenMoved,
              openedAt: BigInt(p.openedAt),
            })),
          });
        }

        // Upsert recent closed trades & logs (skip duplicates efficiently)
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
              pillarSnapshot: t.pillarSnapshot ? (t.pillarSnapshot as object) : undefined,
              triggers: t.triggers ?? [],
              reason: t.reason,
              durationMs: t.durationMs,
              openedAt: BigInt(t.openedAt),
              closedAt: BigInt(t.closedAt),
            })),
            skipDuplicates: true,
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
              pillarSnapshot: l.pillarSnapshot ? (l.pillarSnapshot as object) : undefined,
              triggers: l.triggers ?? [],
              note: l.note,
            })),
            skipDuplicates: true,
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
              pillarSnapshot: opp.pillarSnapshot as unknown as object,
              orderStatus: opp.orderStatus,
              telegramStatus: opp.telegramStatus,
              detectedAt: BigInt(opp.detectedAt),
              expiresAt: BigInt(opp.expiresAt),
              decidedAt: opp.decidedAt !== undefined ? BigInt(opp.decidedAt) : null,
              decisionNote: opp.decisionNote ?? null,
            },
            update: {
              orderStatus: opp.orderStatus,
              telegramStatus: opp.telegramStatus,
              decidedAt: opp.decidedAt !== undefined ? BigInt(opp.decidedAt) : null,
              decisionNote: opp.decisionNote ?? null,
            },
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
              triggerType: tg.triggerType,
            })),
            skipDuplicates: true,
          });
        }
      });

      this.connected = true;
      this.note = 'Connecté à Supabase PostgreSQL via Prisma';
    } catch {
      this.connected = false;
      this.note = 'Échec synchro Supabase · Sauvegarde JSON de secours utilisée';
      savePersistedState(state);
    }
  }

  public async disconnect(): Promise<void> {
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
}

export const repository = new StateRepository();
