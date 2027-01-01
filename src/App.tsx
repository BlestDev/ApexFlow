/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import { useState } from 'react';
import { Check, X } from 'lucide-react';
import { ConfluenceMatrix } from './components/ConfluenceMatrix.tsx';
import { FootprintChart } from './components/FootprintChart.tsx';
import { MicroservicesView } from './components/MicroservicesView.tsx';
import { OrderBookPanel } from './components/OrderBookPanel.tsx';
import { OrderTicketModal } from './components/OrderTicketModal.tsx';
import { PortfolioView } from './components/PortfolioView.tsx';
import { RadarView } from './components/RadarView.tsx';
import { TelegramView } from './components/TelegramView.tsx';
import { UnlockScreen } from './components/UnlockScreen.tsx';
import { useTradingSocket } from './hooks/useTradingSocket.ts';
import type { HorizonMode } from './shared/types.ts';
import {
  formatPrice,
  formatSignedPct,
  formatSignedUsd,
  formatUsd,
  horizonLabel,
} from './utils/format.ts';

type ActiveTab = 'TERMINAL' | 'RADAR' | 'PORTFOLIO' | 'TELEGRAM' | 'SYSTEM';

const NAV_ITEMS: Array<{ id: ActiveTab; label: string }> = [
  { id: 'TERMINAL', label: 'Terminal' },
  { id: 'RADAR', label: 'Radar' },
  { id: 'PORTFOLIO', label: 'Portefeuille' },
  { id: 'TELEGRAM', label: 'Telegram' },
  { id: 'SYSTEM', label: 'Système' },
];

export default function App() {
  const {
    connected,
    loading,
    authRequired,
    authUnlocked,
    authError,
    instruments,
    detail,
    settings,
    paper,
    opportunities,
    telegramLogs,
    engine,
    selectedSymbol,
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
  } = useTradingSocket();

  const [activeTab, setActiveTab] = useState<ActiveTab>('TERMINAL');
  const [ticketOpen, setTicketOpen] = useState(false);
  const [sendingTelegram, setSendingTelegram] = useState(false);
  const [dismissedModalOppId, setDismissedModalOppId] = useState<string | null>(null);
  const [toast, setToast] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((curr) => (curr === msg ? null : curr));
    }, 3500);
  };

  const handleQuickTelegram = async () => {
    if (!detail) return;
    setSendingTelegram(true);
    try {
      const entry = await sendTelegramTest(detail.symbol);
      showToast(
        entry?.status === 'SENT'
          ? `Alerte Telegram envoyée pour ${detail.symbol}.`
          : `Aperçu Telegram enregistré pour ${detail.symbol}.`,
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Erreur d’envoi Telegram.');
    } finally {
      setSendingTelegram(false);
    }
  };

  const handleHorizonChange = async (horizon: HorizonMode) => {
    try {
      await updateSettings({ horizon });
      showToast(`Horizon IPDA basculé sur ${horizonLabel(horizon)}.`);
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Impossible de changer d’horizon.');
    }
  };

  const handleSelectSymbolAndOpenChart = (symbol: string) => {
    selectSymbol(symbol);
    setActiveTab('TERMINAL');
  };

  const pendingOrders = opportunities.filter((o) => o.orderStatus === 'PENDING');
  const topPendingOpp = pendingOrders[0] ?? null;
  const showManualModal =
    settings?.orderValidationMode === 'MANUAL' &&
    settings.manualOrderUx === 'MODAL' &&
    topPendingOpp !== null &&
    topPendingOpp.id !== dismissedModalOppId &&
    !ticketOpen;

  const instrument = detail?.instrument;
  const topVolatile = instruments.slice(0, 6);

  if (authRequired && !authUnlocked) {
    return <UnlockScreen error={authError} onUnlock={unlock} />;
  }

  return (
    <div className="min-h-screen bg-[#0A0D12] text-[#E6EDF5] flex flex-col">
      {/* Top Bar — Strict 3-zone contract */}
      <header className="sticky top-0 z-30 flex items-center justify-between gap-8 border-b border-[#232C3B] bg-[#0A0D12]/95 px-5 py-3 backdrop-blur-sm">
        {/* Zone 1: Single-line Brand Wordmark */}
        <button
          type="button"
          onClick={() => setActiveTab('TERMINAL')}
          className="text-base font-bold tracking-tight text-[#E6EDF5] whitespace-nowrap shrink-0"
        >
          ApexFlow
        </button>

        {/* Zone 2: 5 single-line nav links */}
        <nav className="flex items-center gap-5 overflow-x-auto text-xs font-medium">
          {NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setActiveTab(item.id)}
              className={`border-b-2 pb-0.5 transition-colors whitespace-nowrap shrink-0 ${
                activeTab === item.id
                  ? 'border-[#F59E0B] text-[#E6EDF5]'
                  : 'border-transparent text-[#8E9DB0] hover:text-[#E6EDF5]'
              }`}
            >
              {item.label}
              {item.id === 'RADAR' && pendingOrders.length > 0 ? ` (${pendingOrders.length})` : ''}
            </button>
          ))}
        </nav>

        {/* Zone 3: 1 Primary Action */}
        <button
          type="button"
          onClick={() => setTicketOpen(true)}
          disabled={!detail}
          className="bg-[#E6EDF5] px-4 py-1.5 text-xs font-semibold text-[#0A0D12] transition-opacity hover:opacity-90 disabled:opacity-40 whitespace-nowrap shrink-0"
        >
          Nouvel ordre
        </button>
      </header>

      {/* Optional Manual Order Banner (configurable via manualOrderUx === 'BANNER') */}
      {settings?.orderValidationMode === 'MANUAL' &&
        settings.manualOrderUx === 'BANNER' &&
        topPendingOpp &&
        activeTab === 'TERMINAL' && (
          <div className="border-b border-[#F59E0B]/40 bg-[#F59E0B]/10 px-5 py-2">
            <div className="mx-auto flex max-w-[1600px] flex-wrap items-center justify-between gap-3 text-xs">
              <div className="font-mono tabular-nums text-[#E6EDF5]">
                Validation requise · <span className="font-semibold">{topPendingOpp.symbol}</span>{' '}
                <span className={topPendingOpp.direction === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                  {topPendingOpp.direction}
                </span>{' '}
                · Score {topPendingOpp.score}/100 ({topPendingOpp.grade}) · Entrée{' '}
                {formatPrice(topPendingOpp.entryPrice, topPendingOpp.decimals)}
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void approveOpportunity(topPendingOpp.id)
                      .then(() => showToast(`Ordre ${topPendingOpp.symbol} approuvé et ouvert.`))
                      .catch((e) => showToast(e instanceof Error ? e.message : 'Erreur'));
                  }}
                  className="inline-flex items-center gap-1 bg-[#10B981] px-3 py-1 text-[11px] font-semibold text-[#0A0D12]"
                >
                  <Check className="h-3 w-3" />
                  Approuver
                </button>
                <button
                  type="button"
                  onClick={() => {
                    void rejectOpportunity(topPendingOpp.id)
                      .then(() => showToast(`Opportunité ${topPendingOpp.symbol} rejetée.`))
                      .catch((e) => showToast(e instanceof Error ? e.message : 'Erreur'));
                  }}
                  className="inline-flex items-center gap-1 border border-[#232C3B] bg-[#11161E] px-2.5 py-1 text-[11px] text-[#EF4444]"
                >
                  <X className="h-3 w-3" />
                  Rejeter
                </button>
                <button
                  type="button"
                  onClick={() => setActiveTab('RADAR')}
                  className="border border-[#232C3B] bg-[#11161E] px-2.5 py-1 text-[11px] text-[#E6EDF5]"
                >
                  Voir file ({pendingOrders.length})
                </button>
              </div>
            </div>
          </div>
        )}

      {/* Main Workspace */}
      <main className="mx-auto w-full max-w-[1600px] flex-1 space-y-4 px-4 py-4 md:px-5">
        {loading || !detail || !settings || !paper || !engine ? (
          <div className="space-y-4">
            <div className="h-14 w-full animate-pulse border border-[#232C3B] bg-[#11161E]" />
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              <div className="lg:col-span-9 h-[520px] animate-pulse border border-[#232C3B] bg-[#11161E]" />
              <div className="lg:col-span-3 h-[520px] animate-pulse border border-[#232C3B] bg-[#11161E]" />
            </div>
          </div>
        ) : (
          <>
            {activeTab === 'TERMINAL' && instrument && (
              <div className="space-y-3">
                {/* Active Instrument & Live Controls Bar */}
                <div className="flex flex-wrap items-center justify-between gap-4 border border-[#232C3B] bg-[#11161E] px-4 py-3">
                  <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
                    <div className="flex items-center gap-2.5">
                      <select
                        value={selectedSymbol}
                        onChange={(e) => selectSymbol(e.target.value)}
                        aria-label="Sélectionner un instrument"
                        className="border border-[#232C3B] bg-[#0A0D12] px-2.5 py-1.5 font-mono text-sm font-semibold text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
                      >
                        {instruments.map((inst) => (
                          <option key={inst.symbol} value={inst.symbol}>
                            {inst.symbol} ({inst.atrPct.toFixed(1)}% ATR)
                          </option>
                        ))}
                      </select>
                      <span className="font-mono text-lg font-semibold tabular-nums text-[#E6EDF5]">
                        {formatPrice(instrument.price, instrument.decimals)}
                      </span>
                      <span
                        className={`font-mono text-xs tabular-nums ${
                          instrument.change24hPct >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatSignedPct(instrument.change24hPct)}
                      </span>
                    </div>

                    <div className="hidden xl:flex items-center gap-3 text-xs text-[#8E9DB0] tabular-nums">
                      <span>Vol 24h {formatUsd(instrument.volume24hUsd, true)}</span>
                      <span aria-hidden="true">·</span>
                      <span>ATR {instrument.atrPct.toFixed(2)}%</span>
                      <span aria-hidden="true">·</span>
                      <span className={detail.ipda.killzoneActive ? 'text-[#F59E0B]' : 'text-[#8E9DB0]'}>
                        {detail.ipda.killzoneName}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="inline-flex items-center gap-1.5">
                        <span
                          className={`inline-block h-1.5 w-1.5 rounded-full ${
                            connected === 'connected' ? 'bg-[#10B981]' : 'bg-[#F59E0B]'
                          }`}
                        />
                        {engine.cryptoFeedMode === 'BINANCE_LIVE' && instrument.assetClass === 'CRYPTO'
                          ? 'Live Binance'
                          : instrument.assetClass === 'FOREX'
                            ? 'Session FX'
                            : 'Flux Synthétique'}
                      </span>
                    </div>
                  </div>

                  {/* Quick Configurable Controls: Horizon + Order Mode + Telegram Mode */}
                  <div className="flex flex-wrap items-center gap-2">
                    <div className="flex items-center border border-[#232C3B] bg-[#0A0D12] p-0.5">
                      {(['SCALP_M1_M5', 'INTRADAY_M15_H1', 'MTF_H4_M5'] as HorizonMode[]).map((h) => (
                        <button
                          key={h}
                          type="button"
                          onClick={() => void handleHorizonChange(h)}
                          className={`px-2.5 py-1 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                            settings.horizon === h
                              ? 'bg-[#171E28] text-[#F59E0B]'
                              : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
                          }`}
                        >
                          {h === 'SCALP_M1_M5' ? 'M1/M5' : h === 'INTRADAY_M15_H1' ? 'M15/H1' : 'H4→M5'}
                        </button>
                      ))}
                    </div>

                    <button
                      type="button"
                      onClick={() => {
                        const next = settings.orderValidationMode === 'AUTO' ? 'MANUAL' : 'AUTO';
                        void updateSettings({ orderValidationMode: next });
                        showToast(
                          next === 'AUTO'
                            ? 'Validation ordres : Automatique.'
                            : 'Validation ordres : Manuelle.',
                        );
                      }}
                      className={`border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        settings.orderValidationMode === 'AUTO'
                          ? 'border-[#10B981]/60 bg-[#10B981]/12 text-[#10B981]'
                          : 'border-[#F59E0B]/60 bg-[#F59E0B]/10 text-[#F59E0B]'
                      }`}
                    >
                      Ordres : {settings.orderValidationMode === 'AUTO' ? 'Auto' : 'Manuel'}
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        const next = settings.telegramDispatchMode === 'AUTO' ? 'MANUAL' : 'AUTO';
                        void updateSettings({ telegramDispatchMode: next });
                        showToast(
                          next === 'AUTO'
                            ? 'Signaux Telegram : Envoi automatique.'
                            : 'Signaux Telegram : Envoi manuel.',
                        );
                      }}
                      className={`border px-2.5 py-1.5 text-[11px] font-medium whitespace-nowrap shrink-0 transition-colors ${
                        settings.telegramDispatchMode === 'AUTO'
                          ? 'border-[#10B981]/60 bg-[#10B981]/12 text-[#10B981]'
                          : 'border-[#38BDF8]/60 bg-[#38BDF8]/10 text-[#38BDF8]'
                      }`}
                    >
                      Telegram : {settings.telegramDispatchMode === 'AUTO' ? 'Auto' : 'Manuel'}
                    </button>
                  </div>
                </div>

                {/* Quick Volatile Pairs Strip */}
                <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
                  <span className="text-[11px] text-[#64748B] whitespace-nowrap shrink-0 pr-1">
                    Top volatilité ({instruments.length}) :
                  </span>
                  {topVolatile.map((inst) => (
                    <button
                      key={inst.symbol}
                      type="button"
                      onClick={() => selectSymbol(inst.symbol)}
                      className={`flex items-center gap-2 border px-2.5 py-1 font-mono text-[11px] tabular-nums whitespace-nowrap shrink-0 transition-colors ${
                        inst.symbol === selectedSymbol
                          ? 'border-[#F59E0B] bg-[#171E28] text-[#E6EDF5]'
                          : 'border-[#232C3B] bg-[#11161E] text-[#8E9DB0] hover:text-[#E6EDF5]'
                      }`}
                    >
                      <span className="font-semibold">{inst.symbol}</span>
                      <span className="text-[#F59E0B]">{inst.atrPct.toFixed(1)}%</span>
                      <span
                        className={
                          inst.signalDirection === 'LONG'
                            ? 'text-[#10B981]'
                            : inst.signalDirection === 'SHORT'
                              ? 'text-[#EF4444]'
                              : 'text-[#64748B]'
                        }
                      >
                        {inst.confluenceScore}
                      </span>
                    </button>
                  ))}
                  <div className="ml-auto hidden md:flex items-center gap-2 font-mono text-[11px] tabular-nums text-[#8E9DB0] whitespace-nowrap shrink-0">
                    <span>Équité {formatUsd(paper.stats.equityUsd)}</span>
                    <span
                      className={
                        paper.stats.totalUnrealizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }
                    >
                      ({formatSignedUsd(paper.stats.totalUnrealizedPnlUsd)})
                    </span>
                  </div>
                </div>

                {/* Main Terminal Grid */}
                <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
                  <div className="lg:col-span-9 min-w-0">
                    <FootprintChart
                      instrument={instrument}
                      candles={detail.candles}
                      ipda={detail.ipda}
                      confluence={detail.confluence}
                    />
                  </div>
                  <div className="lg:col-span-3 min-w-0">
                    <OrderBookPanel
                      instrument={instrument}
                      orderBook={detail.orderBook}
                      tape={detail.tape}
                    />
                  </div>
                </div>

                {/* Confluence Matrix & Executable Trade Plan */}
                <ConfluenceMatrix
                  instrument={instrument}
                  confluence={detail.confluence}
                  onExecutePlan={() => setTicketOpen(true)}
                  onSendTelegram={() => void handleQuickTelegram()}
                  sendingTelegram={sendingTelegram}
                />
              </div>
            )}

            {activeTab === 'RADAR' && (
              <RadarView
                instruments={instruments}
                opportunities={opportunities}
                settings={settings}
                selectedSymbol={selectedSymbol}
                onSelectSymbol={handleSelectSymbolAndOpenChart}
                onUpdateSettings={updateSettings}
                onApproveOrder={async (id) => {
                  try {
                    await approveOpportunity(id);
                    showToast('Opportunité approuvée et position Paper ouverte.');
                  } catch (err) {
                    const msg = err instanceof Error ? err.message : 'Approbation impossible.';
                    showToast(msg);
                    throw err;
                  }
                }}
                onRejectOrder={async (id) => {
                  try {
                    await rejectOpportunity(id);
                    showToast('Opportunité rejetée et journalisée.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Rejet impossible.');
                  }
                }}
                onSendTelegram={async (id) => {
                  try {
                    const entry = await sendOpportunityTelegram(id);
                    showToast(
                      entry?.status === 'SENT'
                        ? 'Signal Telegram envoyé.'
                        : 'Aperçu Telegram enregistré dans le journal.',
                    );
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Envoi Telegram impossible.');
                  }
                }}
                onDismissTelegram={async (id) => {
                  try {
                    await dismissOpportunityTelegram(id);
                    showToast('Alerte Telegram ignorée.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Action impossible.');
                  }
                }}
              />
            )}

            {activeTab === 'PORTFOLIO' && (
              <PortfolioView
                paper={paper}
                onClosePosition={async (id) => {
                  try {
                    await closePosition(id);
                    showToast('Position Paper clôturée.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Clôture impossible.');
                  }
                }}
                onMoveToBe={async (id) => {
                  try {
                    await moveToBreakEven(id);
                    showToast('Stop Loss déplacé à Break-Even.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Mise à BE impossible.');
                  }
                }}
                onResetAccount={async () => {
                  try {
                    await resetPaperAccount();
                    showToast('Compte Paper réinitialisé à 100 000 $.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Réinitialisation impossible.');
                  }
                }}
                onOpenNewOrder={() => setTicketOpen(true)}
              />
            )}

            {activeTab === 'TELEGRAM' && instrument && (
              <TelegramView
                settings={settings}
                status={engine.telegram}
                logs={telegramLogs}
                opportunities={opportunities}
                instrument={instrument}
                confluence={detail.confluence}
                onUpdateSettings={updateSettings}
                onSendTest={handleQuickTelegram}
                onSendOpportunityTelegram={async (id) => {
                  try {
                    const entry = await sendOpportunityTelegram(id);
                    showToast(
                      entry?.status === 'SENT'
                        ? 'Alerte Telegram transmise.'
                        : 'Aperçu Telegram enregistré.',
                    );
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Envoi Telegram impossible.');
                  }
                }}
                onDismissOpportunityTelegram={async (id) => {
                  try {
                    await dismissOpportunityTelegram(id);
                    showToast('Alerte Telegram retirée de la file.');
                  } catch (err) {
                    showToast(err instanceof Error ? err.message : 'Action impossible.');
                  }
                }}
              />
            )}

            {activeTab === 'SYSTEM' && (
              <MicroservicesView
                engine={engine}
                selectedSymbol={selectedSymbol}
                fetchContract={getPythonContract}
                onLock={engine.authEnforced ? lock : undefined}
              />
            )}
          </>
        )}
      </main>

      {/* Order Ticket Modal */}
      {ticketOpen && detail && settings && paper && (
        <OrderTicketModal
          instrument={detail.instrument}
          confluence={detail.confluence}
          settings={settings}
          stats={paper.stats}
          onClose={() => setTicketOpen(false)}
          onSubmit={async (payload) => {
            await openOrder(payload);
            showToast(`Ordre ${payload.side} ouvert sur ${payload.symbol}.`);
          }}
        />
      )}

      {/* Optional Immediate Confirmation Modal (when manualOrderUx === 'MODAL') */}
      {showManualModal && topPendingOpp && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
          role="dialog"
          aria-modal="true"
        >
          <div className="w-full max-w-md border border-[#F59E0B]/60 bg-[#11161E] p-5 space-y-4">
            <div className="flex items-start justify-between border-b border-[#232C3B] pb-3">
              <div>
                <h2 className="text-sm font-semibold text-[#E6EDF5]">
                  Opportunité valide détectée — {topPendingOpp.symbol}
                </h2>
                <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#8E9DB0]">
                  {topPendingOpp.direction} · Score {topPendingOpp.score}/100 ({topPendingOpp.grade})
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDismissedModalOppId(topPendingOpp.id)}
                className="p-1 text-[#8E9DB0] hover:text-[#E6EDF5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-2 font-mono text-xs tabular-nums border border-[#232C3B] bg-[#0A0D12] p-3">
              <div>Entrée : {formatPrice(topPendingOpp.entryPrice, topPendingOpp.decimals)}</div>
              <div>R/R : 1:{topPendingOpp.riskReward.toFixed(2)}</div>
              <div className="text-[#EF4444]">
                SL : {formatPrice(topPendingOpp.stopLoss, topPendingOpp.decimals)}
              </div>
              <div className="text-[#10B981]">
                TP2 : {formatPrice(topPendingOpp.tp2, topPendingOpp.decimals)}
              </div>
            </div>
            <p className="text-xs text-[#8E9DB0]">{topPendingOpp.narrative}</p>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setDismissedModalOppId(topPendingOpp.id);
                  void rejectOpportunity(topPendingOpp.id)
                    .then(() => showToast(`Opportunité ${topPendingOpp.symbol} rejetée.`))
                    .catch((e) => showToast(e instanceof Error ? e.message : 'Erreur'));
                }}
                className="border border-[#232C3B] px-3 py-1.5 text-xs text-[#EF4444] hover:border-[#EF4444]"
              >
                Rejeter
              </button>
              <button
                type="button"
                onClick={() => {
                  setDismissedModalOppId(topPendingOpp.id);
                  void approveOpportunity(topPendingOpp.id)
                    .then(() => showToast(`Ordre ${topPendingOpp.symbol} approuvé et ouvert.`))
                    .catch((e) => showToast(e instanceof Error ? e.message : 'Erreur'));
                }}
                className="bg-[#10B981] px-4 py-1.5 text-xs font-semibold text-[#0A0D12]"
              >
                Approuver ordre
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Subtle Action Toast */}
      {toast && (
        <div
          role="status"
          className="fixed bottom-4 right-4 z-50 border border-[#F59E0B]/50 bg-[#171E28] px-4 py-2.5 text-xs font-medium text-[#E6EDF5] shadow-lg"
        >
          {toast}
        </div>
      )}
    </div>
  );
}
