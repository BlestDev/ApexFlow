import crypto from 'crypto';
import type {
  ConfluenceEvaluation,
  HorizonMode,
  MarketInstrument,
  OrchestratorSettings,
  PendingOpportunity,
  SignalStrength,
  TelegramLogEntry,
  TelegramStatus,
} from '../src/shared/types.ts';

const GRADE_RANK: Record<SignalStrength, number> = {
  WAIT: 0,
  B: 1,
  A: 2,
  'A+': 3,
};

const HORIZON_LABEL: Record<HorizonMode, string> = {
  SCALP_M1_M5: 'Scalping Killzones (M1/M5)',
  INTRADAY_M15_H1: 'Intraday Silver Bullet (M15/H1)',
  MTF_H4_M5: 'Multi-Timeframe (H4/D1 -> M5)',
};

function formatNumber(value: number, decimals: number): string {
  return value.toLocaleString('fr-FR', {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

function escapeTelegramPlainText(text: string): string {
  return text.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F]/g, '');
}

export class TelegramService {
  private logs: TelegramLogEntry[];
  private lastBySymbol = new Map<string, number>();
  private lastDispatchAt: number | null = null;
  private onLog: (entry: TelegramLogEntry, status: TelegramStatus) => void;
  private getPendingCount: () => number;

  constructor(
    initialLogs: TelegramLogEntry[],
    onLog: (entry: TelegramLogEntry, status: TelegramStatus) => void,
    getPendingCount: () => number = () => 0,
  ) {
    this.logs = initialLogs.slice(0, 150);
    this.onLog = onLog;
    this.getPendingCount = getPendingCount;
    if (this.logs.length > 0) {
      this.lastDispatchAt = this.logs[0].timestamp;
    }
  }

  public getLogs(): TelegramLogEntry[] {
    return this.logs;
  }

  public getStatus(): TelegramStatus {
    const botTokenPresent = Boolean(process.env.TELEGRAM_BOT_TOKEN?.trim());
    const chatIdPresent = Boolean(process.env.TELEGRAM_CHAT_ID?.trim());
    let totalSent = 0;
    let totalPreview = 0;
    let totalErrors = 0;
    for (const log of this.logs) {
      if (log.status === 'SENT') totalSent += 1;
      else if (log.status === 'PREVIEW') totalPreview += 1;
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
      pendingCount: this.getPendingCount(),
    };
  }

  public buildMessage(
    instrument: MarketInstrument,
    confluence: ConfluenceEvaluation,
    triggerType: TelegramLogEntry['triggerType'],
  ): string {
    const d = instrument.decimals;
    const headerTag =
      triggerType === 'ORDER_OPENED'
        ? 'ORDRE PAPER OUVERT'
        : triggerType === 'MANUAL_APPROVED'
          ? 'SIGNAL APPROUVE'
          : triggerType === 'MANUAL_TEST'
            ? 'TEST ALERTE APEXFLOW'
            : 'SIGNAL INSTITUTIONNEL';

    const lines = [
      `[${headerTag}] ${instrument.symbol} (${instrument.assetClass})`,
      `Direction: ${confluence.direction} | Grade: ${confluence.grade} | Score: ${confluence.totalScore}/100`,
      `Horizon: ${HORIZON_LABEL[confluence.horizon]}`,
      `Source: ${instrument.feedSource === 'BINANCE_LIVE' ? 'Binance Futures Live' : instrument.assetClass === 'FOREX' ? 'Session Forex' : 'Synthetique Institutionnel'}`,
      `---`,
      `Entree: ${formatNumber(confluence.plan.entry, d)}`,
      `Stop Loss: ${formatNumber(confluence.plan.stopLoss, d)}`,
      `TP1: ${formatNumber(confluence.plan.tp1, d)} | TP2: ${formatNumber(confluence.plan.tp2, d)} | TP3: ${formatNumber(confluence.plan.tp3, d)}`,
      `Ratio R/R: 1:${confluence.plan.riskReward.toFixed(2)} | Risque: ${confluence.plan.riskPct.toFixed(2)}%`,
      `---`,
      `Confluence: ${confluence.pillars.map((p) => `${p.label} ${p.score}`).join(' | ')}`,
      `Synthese: ${confluence.narrative}`,
      `Triggers: ${confluence.triggers.slice(0, 4).join(' · ') || 'Alignement standard'}`,
    ];

    return escapeTelegramPlainText(lines.join('\n'));
  }

  public buildMessageFromOpportunity(
    opp: PendingOpportunity,
    triggerType: TelegramLogEntry['triggerType'],
  ): string {
    const d = opp.decimals;
    const headerTag =
      triggerType === 'ORDER_OPENED'
        ? 'ORDRE APPROUVE & OUVERT'
        : triggerType === 'MANUAL_APPROVED'
          ? 'ALERTE TELEGRAM VALIDEE'
          : 'SIGNAL INSTITUTIONNEL';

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
      `Triggers: ${opp.triggers.slice(0, 4).join(' · ') || 'Alignement standard'}`,
    ];

    return escapeTelegramPlainText(lines.join('\n'));
  }

  public canAutoAlert(
    instrument: MarketInstrument,
    confluence: ConfluenceEvaluation,
    settings: OrchestratorSettings,
  ): boolean {
    if (settings.telegramDispatchMode !== 'AUTO' || !settings.autoTelegramAlerts) return false;
    if (confluence.direction === 'NEUTRAL') return false;
    if (!settings.telegramMarkets.includes(instrument.assetClass)) return false;
    if (!settings.telegramHorizons.includes(confluence.horizon)) return false;
    if (confluence.totalScore < settings.minConfluenceScore) return false;
    if (GRADE_RANK[confluence.grade] < GRADE_RANK[settings.minSignalGrade]) return false;

    const cooldownMs = Math.max(1, settings.telegramCooldownMinutes) * 60_000;
    const lastTs = this.lastBySymbol.get(instrument.symbol) ?? 0;
    return Date.now() - lastTs >= cooldownMs;
  }

  public async maybeSendAutoAlert(
    instrument: MarketInstrument,
    confluence: ConfluenceEvaluation,
    settings: OrchestratorSettings,
  ): Promise<TelegramLogEntry | null> {
    if (!this.canAutoAlert(instrument, confluence, settings)) return null;
    return this.dispatchAlert(instrument, confluence, 'AUTO_SIGNAL');
  }

  private async sendRaw(
    meta: {
      symbol: string;
      direction: TelegramLogEntry['direction'];
      grade: SignalStrength;
      score: number;
      horizon: HorizonMode;
      triggerType: TelegramLogEntry['triggerType'];
    },
    message: string,
  ): Promise<TelegramLogEntry> {
    const now = Date.now();
    this.lastBySymbol.set(meta.symbol, now);

    const token = process.env.TELEGRAM_BOT_TOKEN?.trim();
    const chatId = process.env.TELEGRAM_CHAT_ID?.trim();

    let status: TelegramLogEntry['status'] = 'PREVIEW';
    let errorDetail: string | undefined;

    if (token && chatId) {
      try {
        const endpoint = `https://api.telegram.org/bot${token}/sendMessage`;
        const controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 5000);
        const response = await fetch(endpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text: message,
            disable_web_page_preview: true,
          }),
          signal: controller.signal,
        });
        clearTimeout(timeout);
        if (response.ok) {
          status = 'SENT';
        } else {
          status = 'ERROR';
          errorDetail = `HTTP ${response.status} depuis api.telegram.org`;
        }
      } catch (err) {
        status = 'ERROR';
        errorDetail = err instanceof Error ? err.message : 'Erreur reseau Telegram';
      }
    }

    const entry: TelegramLogEntry = {
      id: `tg_${crypto.randomUUID().slice(0, 8)}`,
      timestamp: now,
      symbol: meta.symbol,
      direction: meta.direction,
      grade: meta.grade,
      score: meta.score,
      horizon: meta.horizon,
      status,
      message,
      errorDetail,
      triggerType: meta.triggerType,
    };

    this.lastDispatchAt = now;
    this.logs.unshift(entry);
    if (this.logs.length > 150) {
      this.logs.length = 150;
    }

    this.onLog(entry, this.getStatus());
    return entry;
  }

  public async dispatchAlert(
    instrument: MarketInstrument,
    confluence: ConfluenceEvaluation,
    triggerType: TelegramLogEntry['triggerType'],
  ): Promise<TelegramLogEntry> {
    const message = this.buildMessage(instrument, confluence, triggerType);
    return this.sendRaw(
      {
        symbol: instrument.symbol,
        direction: confluence.direction,
        grade: confluence.grade,
        score: confluence.totalScore,
        horizon: confluence.horizon,
        triggerType,
      },
      message,
    );
  }

  public async dispatchOpportunityAlert(
    opp: PendingOpportunity,
    triggerType: TelegramLogEntry['triggerType'],
  ): Promise<TelegramLogEntry> {
    const message = this.buildMessageFromOpportunity(opp, triggerType);
    return this.sendRaw(
      {
        symbol: opp.symbol,
        direction: opp.direction,
        grade: opp.grade,
        score: opp.score,
        horizon: opp.horizon,
        triggerType,
      },
      message,
    );
  }
}
