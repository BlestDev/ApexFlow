import { useMemo, useState } from 'react';
import { Check, ExternalLink, Send, X } from 'lucide-react';
import { ScannerView } from './ScannerView.tsx';
import type {
  AssetClass,
  ManualOrderUx,
  MarketInstrument,
  MarketScope,
  OrchestratorSettings,
  PendingOpportunity,
  TelegramCoupling,
} from '../shared/types.ts';
import { formatPrice, formatTime, horizonLabel } from '../utils/format.ts';

interface RadarViewProps {
  instruments: MarketInstrument[];
  opportunities: PendingOpportunity[];
  settings: OrchestratorSettings;
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
  onUpdateSettings: (patch: Partial<OrchestratorSettings>) => Promise<unknown>;
  onApproveOrder: (id: string) => Promise<void>;
  onRejectOrder: (id: string) => Promise<void>;
  onSendTelegram: (id: string) => Promise<void>;
  onDismissTelegram: (id: string) => Promise<void>;
}

export function RadarView({
  instruments,
  opportunities,
  settings,
  selectedSymbol,
  onSelectSymbol,
  onUpdateSettings,
  onApproveOrder,
  onRejectOrder,
  onSendTelegram,
  onDismissTelegram,
}: RadarViewProps) {
  const [subTab, setSubTab] = useState<'QUEUE' | 'SCANNER'>('QUEUE');
  const [statusFilter, setStatusFilter] = useState<'PENDING' | 'ALL'>('PENDING');
  const [marketFilter, setMarketFilter] = useState<'ALL' | AssetClass>('ALL');
  const [busyId, setBusyId] = useState<string | null>(null);

  const visibleOpps = useMemo(() => {
    return opportunities.filter((opp) => {
      if (marketFilter !== 'ALL' && opp.assetClass !== marketFilter) return false;
      if (statusFilter === 'PENDING') {
        return opp.orderStatus === 'PENDING' || opp.telegramStatus === 'PENDING';
      }
      return true;
    });
  }, [opportunities, marketFilter, statusFilter]);

  const pendingOrdersCount = opportunities.filter((o) => o.orderStatus === 'PENDING').length;
  const pendingTgCount = opportunities.filter((o) => o.telegramStatus === 'PENDING').length;

  const [actionError, setActionError] = useState<string | null>(null);

  const runAction = async (id: string, fn: () => Promise<void>) => {
    setBusyId(id);
    setActionError(null);
    try {
      await fn();
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Action impossible pour cette opportunité.');
    } finally {
      setBusyId(null);
    }
  };

  return (
    <section className="space-y-4">
      {/* Configurable Governance Control Panel */}
      <div className="border border-[#232C3B] bg-[#11161E] p-5">
        <div className="flex flex-wrap items-baseline justify-between gap-3 border-b border-[#232C3B] pb-3.5">
          <div>
            <h1 className="text-base font-semibold text-[#E6EDF5]">
              Radar multi-marchés &amp; Gouvernance paramétrable
            </h1>
            <p className="mt-0.5 text-xs text-[#8E9DB0]">
              Analyse continue des paires Crypto Futures et Forex disponibles avec validation des ordres et alertes Telegram réglables à chaud.
            </p>
          </div>
          <div className="font-mono text-xs tabular-nums text-[#8E9DB0]">
            {instruments.length} paires actives ·{' '}
            <span className="text-[#F59E0B]">{pendingOrdersCount} ordre(s) en attente</span> ·{' '}
            <span className="text-[#38BDF8]">{pendingTgCount} alerte(s) file</span>
          </div>
        </div>

        <div className="mt-4 grid grid-cols-1 md:grid-cols-3 gap-4">
          {/* Order Validation Mode */}
          <div className="space-y-2 border border-[#232C3B] bg-[#0A0D12] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E6EDF5]">Validation des ordres</span>
              <div className="flex border border-[#232C3B] bg-[#11161E] p-0.5">
                {(['AUTO', 'MANUAL'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => void onUpdateSettings({ orderValidationMode: m })}
                    className={`px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      settings.orderValidationMode === m
                        ? m === 'AUTO'
                          ? 'bg-[#10B981]/20 text-[#10B981]'
                          : 'bg-[#F59E0B]/20 text-[#F59E0B]'
                        : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
                    }`}
                  >
                    {m === 'AUTO' ? 'Automatique' : 'Manuel'}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="text-[11px] text-[#64748B]">Workflow en mode manuel</span>
              <select
                value={settings.manualOrderUx}
                onChange={(e) =>
                  void onUpdateSettings({ manualOrderUx: e.target.value as ManualOrderUx })
                }
                className="mt-1 w-full border border-[#232C3B] bg-[#11161E] px-2.5 py-1.5 text-xs text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              >
                <option value="QUEUE">File d’approbation (Radar)</option>
                <option value="BANNER">Bandeau de validation (Terminal)</option>
                <option value="MODAL">Modale de confirmation immédiate</option>
              </select>
            </label>
          </div>

          {/* Telegram Dispatch Mode */}
          <div className="space-y-2 border border-[#232C3B] bg-[#0A0D12] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E6EDF5]">Envoi signal Telegram</span>
              <div className="flex border border-[#232C3B] bg-[#11161E] p-0.5">
                {(['AUTO', 'MANUAL'] as const).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => void onUpdateSettings({ telegramDispatchMode: m })}
                    className={`px-2.5 py-0.5 text-[11px] font-medium transition-colors ${
                      settings.telegramDispatchMode === m
                        ? m === 'AUTO'
                          ? 'bg-[#10B981]/20 text-[#10B981]'
                          : 'bg-[#38BDF8]/20 text-[#38BDF8]'
                        : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
                    }`}
                  >
                    {m === 'AUTO' ? 'Automatique' : 'Manuel'}
                  </button>
                ))}
              </div>
            </div>
            <label className="block">
              <span className="text-[11px] text-[#64748B]">Couplage avec les ordres</span>
              <select
                value={settings.telegramCoupling}
                onChange={(e) =>
                  void onUpdateSettings({ telegramCoupling: e.target.value as TelegramCoupling })
                }
                className="mt-1 w-full border border-[#232C3B] bg-[#11161E] px-2.5 py-1.5 text-xs text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              >
                <option value="INDEPENDENT">File Telegram indépendante</option>
                <option value="ON_ORDER_APPROVAL">Lié à l’approbation d’ordre</option>
                <option value="MANUAL_BUTTON">Bouton manuel uniquement</option>
              </select>
            </label>
          </div>

          {/* Market Scope */}
          <div className="space-y-2 border border-[#232C3B] bg-[#0A0D12] p-3.5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-[#E6EDF5]">Périmètre d’analyse</span>
              <span className="font-mono text-[11px] tabular-nums text-[#F59E0B]">
                Seuil {settings.minConfluenceScore}/100
              </span>
            </div>
            <label className="block">
              <span className="text-[11px] text-[#64748B]">Marchés Crypto &amp; Forex scannés</span>
              <select
                value={settings.marketScope}
                onChange={(e) =>
                  void onUpdateSettings({ marketScope: e.target.value as MarketScope })
                }
                className="mt-1 w-full border border-[#232C3B] bg-[#11161E] px-2.5 py-1.5 text-xs text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              >
                <option value="CORE_16">Core rapide (16 paires majeures)</option>
                <option value="EXPANDED_28">Élargi complet (28 paires Crypto + FX)</option>
                <option value="DYNAMIC_TOP">Découverte dynamique (Binance + FX)</option>
              </select>
            </label>
          </div>
        </div>
      </div>

      {/* Sub-navigation: Queue vs Full Scanner */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center border border-[#232C3B] bg-[#11161E] p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('QUEUE')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'QUEUE' ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Opportunités &amp; Validation ({pendingOrdersCount})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('SCANNER')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              subTab === 'SCANNER' ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Scanner complet ({instruments.length})
          </button>
        </div>

        {subTab === 'QUEUE' && (
          <div className="flex flex-wrap items-center gap-2">
            <div className="flex items-center border border-[#232C3B] bg-[#11161E] p-0.5">
              {(['PENDING', 'ALL'] as const).map((s) => (
                <button
                  key={s}
                  type="button"
                  onClick={() => setStatusFilter(s)}
                  className={`px-2.5 py-1 text-[11px] font-medium ${
                    statusFilter === s ? 'bg-[#171E28] text-[#F59E0B]' : 'text-[#8E9DB0]'
                  }`}
                >
                  {s === 'PENDING' ? 'En attente' : 'Toutes'}
                </button>
              ))}
            </div>
            <div className="flex items-center border border-[#232C3B] bg-[#11161E] p-0.5">
              {(['ALL', 'CRYPTO', 'FOREX'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setMarketFilter(m)}
                  className={`px-2.5 py-1 text-[11px] font-medium ${
                    marketFilter === m ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0]'
                  }`}
                >
                  {m === 'ALL' ? 'Tous' : m}
                </button>
              ))}
            </div>
          </div>
        )}
      </div>

      {actionError && subTab === 'QUEUE' && (
        <div className="flex items-center justify-between gap-3 border border-[#EF4444]/40 bg-[#EF4444]/10 px-4 py-2.5 text-xs text-[#FCA5A5]">
          <span>{actionError}</span>
          <button
            type="button"
            onClick={() => setActionError(null)}
            aria-label="Fermer"
            className="p-0.5 text-[#FCA5A5] hover:text-[#E6EDF5]"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      )}

      {subTab === 'SCANNER' ? (
        <ScannerView
          instruments={instruments}
          selectedSymbol={selectedSymbol}
          onSelectSymbol={onSelectSymbol}
        />
      ) : (
        <div className="border border-[#232C3B] bg-[#11161E]">
          {visibleOpps.length === 0 ? (
            <div className="px-4 py-12 text-center text-xs text-[#8E9DB0]">
              Aucune opportunité valide en attente avec les filtres actuels (seuil {settings.minConfluenceScore}/100, grade {settings.minSignalGrade}+). Le radar continue d’analyser les {instruments.length} paires actives.
            </div>
          ) : (
            <div className="divide-y divide-[#232C3B]">
              {visibleOpps.map((opp) => {
                const isBusy = busyId === opp.id;
                const dirColor = opp.direction === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]';
                return (
                  <div key={opp.id} className="p-4 transition-colors hover:bg-[#171E28]/50">
                    <div className="flex flex-wrap items-start justify-between gap-4">
                      <div className="space-y-1.5 min-w-[260px] flex-1">
                        <div className="flex flex-wrap items-center gap-2 font-mono text-xs tabular-nums">
                          <span className="font-semibold text-[#E6EDF5] text-sm">{opp.symbol}</span>
                          <span className={dirColor}>{opp.direction}</span>
                          <span className="text-[#F59E0B]">
                            {opp.score}/100 · {opp.grade}
                          </span>
                          <span className="text-[#64748B]">
                            {opp.assetClass} · {horizonLabel(opp.horizon)} · {formatTime(opp.detectedAt)}
                          </span>
                        </div>

                        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 font-mono text-[11px] tabular-nums text-[#8E9DB0]">
                          <span>Entrée {formatPrice(opp.entryPrice, opp.decimals)}</span>
                          <span className="text-[#EF4444]">
                            SL {formatPrice(opp.stopLoss, opp.decimals)}
                          </span>
                          <span className="text-[#10B981]">
                            TP2 {formatPrice(opp.tp2, opp.decimals)}
                          </span>
                          <span>R/R 1:{opp.riskReward.toFixed(2)}</span>
                          <span>
                            Piliers : IPDA {opp.pillarSnapshot.ipda} / FP {opp.pillarSnapshot.footprint} / CVD{' '}
                            {opp.pillarSnapshot.cvd} / DOM {opp.pillarSnapshot.dom}
                          </span>
                        </div>

                        <p className="text-xs text-[#8E9DB0]">{opp.narrative}</p>
                        {opp.triggers.length > 0 && (
                          <div className="text-[11px] text-[#F59E0B]">
                            {opp.triggers.join(' · ')}
                          </div>
                        )}
                      </div>

                      {/* Independent Action Controls: Order & Telegram */}
                      <div className="flex flex-col items-end gap-2 shrink-0">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {opp.orderStatus === 'PENDING' ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void runAction(opp.id, () => onApproveOrder(opp.id))}
                                className="inline-flex items-center gap-1 bg-[#10B981] px-3 py-1.5 text-[11px] font-semibold text-[#0A0D12] hover:opacity-90 disabled:opacity-50 whitespace-nowrap"
                              >
                                <Check className="h-3 w-3" />
                                Approuver ordre
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void runAction(opp.id, () => onRejectOrder(opp.id))}
                                className="inline-flex items-center gap-1 border border-[#232C3B] px-2.5 py-1.5 text-[11px] text-[#EF4444] hover:border-[#EF4444] disabled:opacity-50 whitespace-nowrap"
                              >
                                <X className="h-3 w-3" />
                                Rejeter
                              </button>
                            </>
                          ) : (
                            <span
                              className={`font-mono text-[11px] font-medium ${
                                opp.orderStatus === 'APPROVED' || opp.orderStatus === 'AUTO_OPENED'
                                  ? 'text-[#10B981]'
                                  : opp.orderStatus === 'REJECTED'
                                    ? 'text-[#EF4444]'
                                    : 'text-[#64748B]'
                              }`}
                            >
                              Ordre : {opp.orderStatus}
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={() => onSelectSymbol(opp.symbol)}
                            className="inline-flex items-center gap-1 border border-[#232C3B] px-2.5 py-1.5 text-[11px] text-[#E6EDF5] hover:border-[#F59E0B] whitespace-nowrap"
                          >
                            <ExternalLink className="h-3 w-3" />
                            Graphique
                          </button>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          {opp.telegramStatus === 'PENDING' ? (
                            <>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void runAction(opp.id, () => onSendTelegram(opp.id))}
                                className="inline-flex items-center gap-1 border border-[#38BDF8]/50 bg-[#38BDF8]/10 px-2.5 py-1 text-[11px] text-[#38BDF8] hover:bg-[#38BDF8]/20 disabled:opacity-50 whitespace-nowrap"
                              >
                                <Send className="h-3 w-3" />
                                Envoyer Telegram
                              </button>
                              <button
                                type="button"
                                disabled={isBusy}
                                onClick={() => void runAction(opp.id, () => onDismissTelegram(opp.id))}
                                className="border border-[#232C3B] px-2 py-1 text-[11px] text-[#8E9DB0] hover:text-[#E6EDF5] disabled:opacity-50 whitespace-nowrap"
                              >
                                Ignorer alerte
                              </button>
                            </>
                          ) : (
                            <span className="font-mono text-[10px] text-[#64748B]">
                              Telegram : {opp.telegramStatus}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
