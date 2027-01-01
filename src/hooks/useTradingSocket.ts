import { useCallback, useEffect, useRef, useState } from 'react';
import type {
  EngineStatusPayload,
  MarketInstrument,
  OrchestratorSettings,
  PaperState,
  PendingOpportunity,
  ServerWsMessage,
  SymbolDetailPayload,
  TelegramLogEntry,
} from '../shared/types.ts';
import { buildAuthHeaders, getApiUrl, getWsUrl } from '../utils/api.ts';

export type ConnectionState = 'connecting' | 'connected' | 'reconnecting' | 'offline';

export interface TradingState {
  connected: ConnectionState;
  loading: boolean;
  authRequired: boolean;
  authUnlocked: boolean;
  authError: string | null;
  error: string | null;
  instruments: MarketInstrument[];
  detail: SymbolDetailPayload | null;
  settings: OrchestratorSettings | null;
  paper: PaperState | null;
  opportunities: PendingOpportunity[];
  telegramLogs: TelegramLogEntry[];
  engine: EngineStatusPayload | null;
  selectedSymbol: string;
}

export function useTradingSocket() {
  const wsRef = useRef<WebSocket | null>(null);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const retryCountRef = useRef(0);
  const mountedRef = useRef(true);
  const selectedSymbolRef = useRef('SOLUSDT');
  // In-memory only: never persisted to localStorage or sessionStorage
  const authTokenRef = useRef<string | null>(null);

  const [state, setState] = useState<TradingState>({
    connected: 'connecting',
    loading: true,
    authRequired: false,
    authUnlocked: true,
    authError: null,
    error: null,
    instruments: [],
    detail: null,
    settings: null,
    paper: null,
    opportunities: [],
    telegramLogs: [],
    engine: null,
    selectedSymbol: 'SOLUSDT',
  });

  const applyInit = useCallback(
    (payload: {
      instruments: MarketInstrument[];
      detail: SymbolDetailPayload;
      settings: OrchestratorSettings;
      paper: PaperState;
      opportunities?: PendingOpportunity[];
      telegramLogs: TelegramLogEntry[];
      engine: EngineStatusPayload;
    }) => {
      setState((prev) => ({
        ...prev,
        loading: false,
        error: null,
        authUnlocked: true,
        authError: null,
        instruments: payload.instruments,
        detail: payload.detail,
        settings: payload.settings,
        paper: payload.paper,
        opportunities: Array.isArray(payload.opportunities) ? payload.opportunities : prev.opportunities,
        telegramLogs: payload.telegramLogs,
        engine: payload.engine,
      }));
    },
    [],
  );

  const connect = useCallback(() => {
    if (!mountedRef.current) return;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }

    const wsUrl = getWsUrl();

    try {
      const ws = new WebSocket(wsUrl);
      wsRef.current = ws;

      ws.onopen = () => {
        if (!mountedRef.current) return;
        retryCountRef.current = 0;
        setState((prev) => ({ ...prev, connected: 'connected', error: null }));
        if (authTokenRef.current) {
          ws.send(JSON.stringify({ type: 'auth', token: authTokenRef.current }));
        } else if (selectedSymbolRef.current !== 'SOLUSDT') {
          ws.send(JSON.stringify({ type: 'subscribe:symbol', symbol: selectedSymbolRef.current }));
        }
      };

      ws.onmessage = (event) => {
        if (!mountedRef.current) return;
        try {
          const msg = JSON.parse(event.data as string) as ServerWsMessage;
          if (msg.type === 'auth:required') {
            setState((prev) => ({ ...prev, authRequired: true, authUnlocked: false, loading: false }));
          } else if (msg.type === 'auth:ok') {
            setState((prev) => ({ ...prev, authUnlocked: true, authError: null }));
            if (selectedSymbolRef.current !== 'SOLUSDT') {
              ws.send(JSON.stringify({ type: 'subscribe:symbol', symbol: selectedSymbolRef.current }));
            }
          } else if (msg.type === 'init') {
            applyInit(msg.payload);
          } else if (msg.type === 'market:ticks') {
            setState((prev) => ({
              ...prev,
              instruments: msg.payload.instruments,
              engine: msg.payload.engine,
            }));
          } else if (msg.type === 'symbol:detail') {
            if (msg.payload.symbol === selectedSymbolRef.current) {
              setState((prev) => ({ ...prev, detail: msg.payload, loading: false }));
            }
          } else if (msg.type === 'paper:update') {
            setState((prev) => ({ ...prev, paper: msg.payload }));
          } else if (msg.type === 'opportunities:update') {
            setState((prev) => ({ ...prev, opportunities: msg.payload }));
          } else if (msg.type === 'settings:updated') {
            setState((prev) => ({ ...prev, settings: msg.payload }));
          } else if (msg.type === 'telegram:log') {
            setState((prev) => {
              const exists = prev.telegramLogs.some((l) => l.id === msg.payload.entry.id);
              const nextLogs = exists
                ? prev.telegramLogs
                : [msg.payload.entry, ...prev.telegramLogs].slice(0, 150);
              return {
                ...prev,
                telegramLogs: nextLogs,
                engine: prev.engine ? { ...prev.engine, telegram: msg.payload.status } : prev.engine,
              };
            });
          } else if (msg.type === 'error') {
            setState((prev) => ({ ...prev, error: msg.payload.message }));
          }
        } catch {
          // Ignore malformed JSON frames
        }
      };

      ws.onclose = () => {
        if (!mountedRef.current) return;
        wsRef.current = null;
        const delay = Math.min(8000, 800 * Math.pow(1.6, retryCountRef.current));
        retryCountRef.current += 1;
        setState((prev) => ({ ...prev, connected: 'reconnecting' }));
        reconnectTimerRef.current = setTimeout(connect, delay);
      };

      ws.onerror = () => {
        ws.close();
      };
    } catch {
      setState((prev) => ({ ...prev, connected: 'offline' }));
    }
  }, [applyInit]);

  const bootstrap = useCallback(async () => {
    try {
      const authRes = await fetch(getApiUrl('/api/auth/status'));
      const authData = (await authRes.json().catch(() => ({ authRequired: false }))) as {
        authRequired?: boolean;
      };

      if (authData.authRequired && !authTokenRef.current) {
        if (mountedRef.current) {
          setState((prev) => ({
            ...prev,
            authRequired: true,
            authUnlocked: false,
            loading: false,
          }));
        }
        return;
      }

      const res = await fetch(
        getApiUrl(`/api/state?symbol=${encodeURIComponent(selectedSymbolRef.current)}`),
        { headers: buildAuthHeaders(authTokenRef.current) },
      );

      if (res.status === 401) {
        authTokenRef.current = null;
        if (mountedRef.current) {
          setState((prev) => ({
            ...prev,
            authRequired: true,
            authUnlocked: false,
            loading: false,
          }));
        }
        return;
      }

      if (res.ok) {
        const data = await res.json();
        if (mountedRef.current) {
          applyInit(data);
        }
      }
      connect();
    } catch {
      connect();
    }
  }, [applyInit, connect]);

  useEffect(() => {
    mountedRef.current = true;
    void bootstrap();

    return () => {
      mountedRef.current = false;
      if (reconnectTimerRef.current) clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [bootstrap]);

  const unlock = useCallback(
    async (key: string) => {
      setState((prev) => ({ ...prev, authError: null }));
      const res = await fetch(getApiUrl('/api/auth/verify'), {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ key }),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        setState((prev) => ({
          ...prev,
          authError: err.error ?? 'Clé d’accès invalide.',
        }));
        return;
      }
      authTokenRef.current = key;
      setState((prev) => ({ ...prev, authUnlocked: true, authError: null, loading: true }));
      await bootstrap();
    },
    [bootstrap],
  );

  const lock = useCallback(() => {
    authTokenRef.current = null;
    if (wsRef.current) {
      wsRef.current.close();
      wsRef.current = null;
    }
    setState((prev) => ({
      ...prev,
      authUnlocked: false,
      authError: null,
    }));
  }, []);

  const authFetch = useCallback(async (path: string, init?: RequestInit) => {
    const res = await fetch(getApiUrl(path), {
      ...init,
      headers: buildAuthHeaders(
        authTokenRef.current,
        init?.headers as Record<string, string> | undefined,
      ),
    });
    if (res.status === 401) {
      authTokenRef.current = null;
      setState((prev) => ({ ...prev, authRequired: true, authUnlocked: false }));
    }
    return res;
  }, []);

  const selectSymbol = useCallback(
    (symbol: string) => {
      selectedSymbolRef.current = symbol;
      setState((prev) => ({ ...prev, selectedSymbol: symbol }));
      if (wsRef.current && wsRef.current.readyState === WebSocket.OPEN) {
        wsRef.current.send(JSON.stringify({ type: 'subscribe:symbol', symbol }));
      }
      void authFetch(`/api/state?symbol=${encodeURIComponent(symbol)}`)
        .then((r) => (r.ok ? r.json() : null))
        .then((data) => {
          if (data?.detail && selectedSymbolRef.current === symbol) {
            setState((prev) => ({ ...prev, detail: data.detail }));
          }
        })
        .catch(() => {
          // Rely on active WebSocket stream
        });
    },
    [authFetch],
  );

  const updateSettings = useCallback(
    async (patch: Partial<OrchestratorSettings>) => {
      const res = await authFetch('/api/settings', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(patch),
      });
      if (!res.ok) {
        const err = (await res.json().catch(() => ({}))) as { error?: string };
        throw new Error(err.error ?? 'Échec de la mise à jour des paramètres.');
      }
      const data = (await res.json()) as { settings: OrchestratorSettings };
      setState((prev) => ({ ...prev, settings: data.settings }));
      return data.settings;
    },
    [authFetch],
  );

  const openOrder = useCallback(
    async (payload: {
      symbol: string;
      side: 'LONG' | 'SHORT';
      stopLoss: number;
      takeProfit: number;
      tp1?: number;
      leverage?: number;
      riskPct?: number;
      reason?: string;
    }) => {
      const res = await authFetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(payload),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; paper?: PaperState };
      if (!res.ok) {
        throw new Error(data.error ?? 'Ordre refusé par le moteur de risque.');
      }
      if (data.paper) {
        setState((prev) => ({ ...prev, paper: data.paper! }));
      }
      return data;
    },
    [authFetch],
  );

  const approveOpportunity = useCallback(
    async (id: string) => {
      const res = await authFetch(`/api/opportunities/${encodeURIComponent(id)}/approve`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        paper?: PaperState;
        opportunities?: PendingOpportunity[];
      };
      if (!res.ok) throw new Error(data.error ?? 'Approbation impossible.');
      setState((prev) => ({
        ...prev,
        paper: data.paper ?? prev.paper,
        opportunities: data.opportunities ?? prev.opportunities,
      }));
    },
    [authFetch],
  );

  const rejectOpportunity = useCallback(
    async (id: string, note?: string) => {
      const res = await authFetch(`/api/opportunities/${encodeURIComponent(id)}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ note }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        paper?: PaperState;
        opportunities?: PendingOpportunity[];
      };
      if (!res.ok) throw new Error(data.error ?? 'Rejet impossible.');
      setState((prev) => ({
        ...prev,
        paper: data.paper ?? prev.paper,
        opportunities: data.opportunities ?? prev.opportunities,
      }));
    },
    [authFetch],
  );

  const sendOpportunityTelegram = useCallback(
    async (id: string) => {
      const res = await authFetch(`/api/opportunities/${encodeURIComponent(id)}/telegram/send`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        entry?: TelegramLogEntry;
        opportunities?: PendingOpportunity[];
      };
      if (!res.ok) throw new Error(data.error ?? 'Envoi Telegram impossible.');
      if (data.opportunities) {
        setState((prev) => ({ ...prev, opportunities: data.opportunities! }));
      }
      return data.entry;
    },
    [authFetch],
  );

  const dismissOpportunityTelegram = useCallback(
    async (id: string) => {
      const res = await authFetch(`/api/opportunities/${encodeURIComponent(id)}/telegram/dismiss`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as {
        opportunities?: PendingOpportunity[];
      };
      if (res.ok && data.opportunities) {
        setState((prev) => ({ ...prev, opportunities: data.opportunities! }));
      }
    },
    [authFetch],
  );

  const closePosition = useCallback(
    async (positionId: string) => {
      const res = await authFetch(`/api/positions/${encodeURIComponent(positionId)}/close`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; paper?: PaperState };
      if (!res.ok) throw new Error(data.error ?? 'Clôture impossible.');
      if (data.paper) setState((prev) => ({ ...prev, paper: data.paper! }));
    },
    [authFetch],
  );

  const moveToBreakEven = useCallback(
    async (positionId: string) => {
      const res = await authFetch(`/api/positions/${encodeURIComponent(positionId)}/be`, {
        method: 'POST',
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string; paper?: PaperState };
      if (!res.ok) throw new Error(data.error ?? 'Mise à BE impossible.');
      if (data.paper) setState((prev) => ({ ...prev, paper: data.paper! }));
    },
    [authFetch],
  );

  const resetPaperAccount = useCallback(async () => {
    const res = await authFetch('/api/paper/reset', { method: 'POST' });
    const data = (await res.json().catch(() => ({}))) as { paper?: PaperState };
    if (res.ok && data.paper) {
      setState((prev) => ({ ...prev, paper: data.paper! }));
    }
  }, [authFetch]);

  const sendTelegramTest = useCallback(
    async (symbol?: string) => {
      const res = await authFetch('/api/telegram/test', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ symbol: symbol ?? selectedSymbolRef.current }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        entry?: TelegramLogEntry;
        error?: string;
      };
      if (!res.ok) throw new Error(data.error ?? 'Erreur d’envoi Telegram.');
      return data.entry;
    },
    [authFetch],
  );

  const getPythonContract = useCallback(
    async (symbol: string) => {
      const res = await authFetch(`/api/python/contract?symbol=${encodeURIComponent(symbol)}`);
      if (!res.ok) throw new Error('Contrat indisponible');
      return res.json();
    },
    [authFetch],
  );

  return {
    ...state,
    unlock,
    lock,
    selectSymbol,
    updateSettings,
    openOrder,
    approveOpportunity,
    rejectOpportunity,
    sendOpportunityTelegram,
    dismissOpportunityTelegram,
    closePosition,
    moveToBreakEven,
    resetPaperAccount,
    sendTelegramTest,
    getPythonContract,
  };
}
