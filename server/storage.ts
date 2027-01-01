import fs from 'fs';
import path from 'path';
import type {
  ClosedTrade,
  ExecutionLogEntry,
  OrchestratorSettings,
  PaperPosition,
  PendingOpportunity,
  TelegramLogEntry,
} from '../src/shared/types.ts';

export interface PersistedState {
  settings: OrchestratorSettings;
  balanceUsd: number;
  startingBalanceUsd: number;
  peakEquityUsd: number;
  maxDrawdownPct: number;
  positions: PaperPosition[];
  history: ClosedTrade[];
  executionLog: ExecutionLogEntry[];
  opportunities: PendingOpportunity[];
  telegramLogs: TelegramLogEntry[];
}

export const DEFAULT_SETTINGS: OrchestratorSettings = {
  horizon: 'MTF_H4_M5',
  minConfluenceScore: 72,
  defaultRiskPct: 1.0,
  defaultLeverage: 10,
  autoPaperExecution: false,
  orderValidationMode: 'MANUAL',
  manualOrderUx: 'QUEUE',
  telegramDispatchMode: 'MANUAL',
  telegramCoupling: 'INDEPENDENT',
  marketScope: 'EXPANDED_28',
  autoTelegramAlerts: true,
  telegramCooldownMinutes: 5,
  telegramMarkets: ['CRYPTO', 'FOREX'],
  telegramHorizons: ['SCALP_M1_M5', 'INTRADAY_M15_H1', 'MTF_H4_M5'],
  minSignalGrade: 'A',
  pythonQuantEnabled: false,
};

export const DEFAULT_PERSISTED_STATE: PersistedState = {
  settings: DEFAULT_SETTINGS,
  balanceUsd: 100_000,
  startingBalanceUsd: 100_000,
  peakEquityUsd: 100_000,
  maxDrawdownPct: 0,
  positions: [],
  history: [],
  executionLog: [],
  opportunities: [],
  telegramLogs: [],
};

const DATA_DIR = path.resolve(process.cwd(), 'data');
const STATE_FILE = path.resolve(DATA_DIR, 'state.json');

function assertConfinedPath(targetPath: string): void {
  const resolvedBase = path.resolve(DATA_DIR);
  const resolvedTarget = path.resolve(targetPath);
  if (!resolvedTarget.startsWith(resolvedBase + path.sep)) {
    throw new Error('Chemin de persistance invalide');
  }
}

export function loadPersistedState(): PersistedState {
  try {
    assertConfinedPath(STATE_FILE);
    if (!fs.existsSync(STATE_FILE)) {
      return structuredClone(DEFAULT_PERSISTED_STATE);
    }
    const raw = fs.readFileSync(STATE_FILE, 'utf-8');
    const parsed = JSON.parse(raw) as Partial<PersistedState>;
    const mergedSettings: OrchestratorSettings = {
      ...DEFAULT_SETTINGS,
      ...(parsed.settings ?? {}),
    };
    // Keep autoPaperExecution synced with orderValidationMode
    if (parsed.settings?.orderValidationMode) {
      mergedSettings.autoPaperExecution = parsed.settings.orderValidationMode === 'AUTO';
    } else if (parsed.settings?.autoPaperExecution !== undefined) {
      mergedSettings.orderValidationMode = parsed.settings.autoPaperExecution ? 'AUTO' : 'MANUAL';
    }

    return {
      settings: mergedSettings,
      balanceUsd:
        typeof parsed.balanceUsd === 'number' && Number.isFinite(parsed.balanceUsd)
          ? parsed.balanceUsd
          : DEFAULT_PERSISTED_STATE.balanceUsd,
      startingBalanceUsd:
        typeof parsed.startingBalanceUsd === 'number' && Number.isFinite(parsed.startingBalanceUsd)
          ? parsed.startingBalanceUsd
          : DEFAULT_PERSISTED_STATE.startingBalanceUsd,
      peakEquityUsd:
        typeof parsed.peakEquityUsd === 'number' && Number.isFinite(parsed.peakEquityUsd)
          ? parsed.peakEquityUsd
          : DEFAULT_PERSISTED_STATE.peakEquityUsd,
      maxDrawdownPct:
        typeof parsed.maxDrawdownPct === 'number' && Number.isFinite(parsed.maxDrawdownPct)
          ? parsed.maxDrawdownPct
          : 0,
      positions: Array.isArray(parsed.positions) ? parsed.positions : [],
      history: Array.isArray(parsed.history) ? parsed.history.slice(0, 300) : [],
      executionLog: Array.isArray(parsed.executionLog) ? parsed.executionLog.slice(0, 400) : [],
      opportunities: Array.isArray(parsed.opportunities) ? parsed.opportunities.slice(0, 100) : [],
      telegramLogs: Array.isArray(parsed.telegramLogs) ? parsed.telegramLogs.slice(0, 150) : [],
    };
  } catch {
    return structuredClone(DEFAULT_PERSISTED_STATE);
  }
}

let writeTimer: ReturnType<typeof setTimeout> | null = null;
let pendingState: PersistedState | null = null;

export function savePersistedState(state: PersistedState): void {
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
      const tempFile = path.resolve(DATA_DIR, 'state.json.tmp');
      assertConfinedPath(tempFile);
      fs.writeFileSync(tempFile, JSON.stringify(pendingState, null, 2), 'utf-8');
      fs.renameSync(tempFile, STATE_FILE);
    } catch {
      // Ignore transient disk write failures to keep real-time loop responsive
    }
  }, 400);
}
