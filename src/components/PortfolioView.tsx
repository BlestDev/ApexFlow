import { useMemo, useState } from 'react';
import { ArrowUpDown, Download, RotateCcw, X } from 'lucide-react';
import type {
  AssetClass,
  ClosedTrade,
  ExecutionLogEntry,
  PaperState,
  SymbolPerformanceStat,
} from '../shared/types.ts';
import {
  formatPrice,
  formatSignedUsd,
  formatTime,
  formatUsd,
  horizonLabel,
} from '../utils/format.ts';

interface PortfolioViewProps {
  paper: PaperState;
  onClosePosition: (id: string) => Promise<void>;
  onMoveToBe: (id: string) => Promise<void>;
  onResetAccount: () => Promise<void>;
  onOpenNewOrder: () => void;
}

function csvSafeCell(value: unknown): string {
  const str = String(value ?? '');
  // Neutralize spreadsheet formula injection
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  return `"${safe.replace(/"/g, '""')}"`;
}

function formatDuration(ms: number): string {
  if (!Number.isFinite(ms) || ms <= 0) return '< 1m';
  const totalSec = Math.floor(ms / 1000);
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  if (mins >= 60) {
    const hrs = Math.floor(mins / 60);
    return `${hrs}h ${mins % 60}m`;
  }
  return mins > 0 ? `${mins}m ${secs}s` : `${secs}s`;
}

export function PortfolioView({
  paper,
  onClosePosition,
  onMoveToBe,
  onResetAccount,
  onOpenNewOrder,
}: PortfolioViewProps) {
  const { stats, positions, history, executionLog, symbolStats } = paper;

  const [subTab, setSubTab] = useState<'POSITIONS' | 'BY_PAIR' | 'HISTORY'>('POSITIONS');
  const [pairFilter, setPairFilter] = useState<'ALL' | AssetClass>('ALL');
  const [pairSort, setPairSort] = useState<'netPnlUsd' | 'winRatePct' | 'totalTrades' | 'profitFactor'>('netPnlUsd');
  const [showRejections, setShowRejections] = useState(true);
  const [selectedTrade, setSelectedTrade] = useState<ClosedTrade | null>(null);
  const [selectedLog, setSelectedLog] = useState<ExecutionLogEntry | null>(null);

  const filteredPairStats = useMemo<SymbolPerformanceStat[]>(() => {
    return symbolStats
      .filter((s) => (pairFilter === 'ALL' ? true : s.assetClass === pairFilter))
      .sort((a, b) => b[pairSort] - a[pairSort]);
  }, [symbolStats, pairFilter, pairSort]);

  const filteredLogs = useMemo(() => {
    return executionLog.filter((entry) =>
      showRejections ? true : entry.eventType !== 'REJECTED',
    );
  }, [executionLog, showRejections]);

  const exportHistoryCsv = () => {
    const headers = [
      'ID',
      'Date_Cloture',
      'Symbole',
      'Marche',
      'Sens',
      'Validation',
      'Horizon',
      'Entree',
      'Sortie',
      'Notionnel_USD',
      'PnL_Brut_USD',
      'Frais_USD',
      'PnL_Net_USD',
      'RR',
      'Score_Confluence',
      'Motif_Cloture',
      'IPDA',
      'Footprint',
      'CVD',
      'DOM',
      'Killzone',
    ];
    const rows = history.map((tr) => [
      tr.id,
      new Date(tr.closedAt).toISOString(),
      tr.symbol,
      tr.assetClass,
      tr.side,
      tr.validationMode,
      tr.horizon,
      tr.entryPrice,
      tr.exitPrice,
      tr.notionalUsd,
      tr.grossPnlUsd,
      tr.feeUsd,
      tr.realizedPnlUsd,
      tr.riskReward,
      tr.confluenceScore,
      tr.closeReason,
      tr.pillarSnapshot?.ipda ?? '',
      tr.pillarSnapshot?.footprint ?? '',
      tr.pillarSnapshot?.cvd ?? '',
      tr.pillarSnapshot?.dom ?? '',
      tr.pillarSnapshot?.killzone ?? '',
    ]);

    const csv = [headers, ...rows]
      .map((line) => line.map(csvSafeCell).join(','))
      .join('\n');

    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.setAttribute('download', `apexflow_historique_${Date.now()}.csv`);
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  return (
    <section className="space-y-4">
      {/* Summary KPI strip */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 border border-[#232C3B] bg-[#11161E] divide-x divide-y md:divide-y-0 divide-[#232C3B]">
        <div className="p-4">
          <div className="text-[11px] text-[#8E9DB0]">Équité temps réel</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#E6EDF5]">
            {formatUsd(stats.equityUsd)}
          </div>
          <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B]">
            Solde {formatUsd(stats.balanceUsd)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[#8E9DB0]">P&amp;L latent</div>
          <div
            className={`mt-1 font-mono text-base font-semibold tabular-nums ${
              stats.totalUnrealizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {formatSignedUsd(stats.totalUnrealizedPnlUsd)}
          </div>
          <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B]">
            Marge util. {formatUsd(stats.usedMarginUsd)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[#8E9DB0]">P&amp;L réalisé</div>
          <div
            className={`mt-1 font-mono text-base font-semibold tabular-nums ${
              stats.totalRealizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
            }`}
          >
            {formatSignedUsd(stats.totalRealizedPnlUsd)}
          </div>
          <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B]">
            {stats.totalTrades} trade(s) clôturé(s)
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[#8E9DB0]">Win Rate global</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#E6EDF5]">
            {stats.winRatePct.toFixed(1)}%
          </div>
          <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B]">
            Profit Factor {stats.profitFactor.toFixed(2)}
          </div>
        </div>
        <div className="p-4">
          <div className="text-[11px] text-[#8E9DB0]">Espérance / trade</div>
          <div className="mt-1 font-mono text-base font-semibold tabular-nums text-[#E6EDF5]">
            {formatSignedUsd(stats.expectancyUsd)}
          </div>
          <div className="mt-0.5 font-mono text-[10px] tabular-nums text-[#64748B]">
            Max DD {stats.maxDrawdownPct.toFixed(2)}%
          </div>
        </div>
        <div className="flex flex-col justify-between p-4">
          <div className="text-[11px] text-[#8E9DB0]">Compte Paper</div>
          <button
            type="button"
            onClick={() => void onResetAccount()}
            className="mt-2 inline-flex items-center justify-center gap-1.5 border border-[#232C3B] bg-[#0A0D12] px-2.5 py-1.5 text-[11px] font-medium text-[#8E9DB0] hover:border-[#F59E0B] hover:text-[#E6EDF5]"
          >
            <RotateCcw className="h-3 w-3" />
            Réinitialiser 100k$
          </button>
        </div>
      </div>

      {/* Sub-navigation bar */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center border border-[#232C3B] bg-[#11161E] p-0.5">
          <button
            type="button"
            onClick={() => setSubTab('POSITIONS')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              subTab === 'POSITIONS' ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Positions ouvertes ({positions.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('BY_PAIR')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              subTab === 'BY_PAIR' ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Performance par paire ({symbolStats.length})
          </button>
          <button
            type="button"
            onClick={() => setSubTab('HISTORY')}
            className={`px-3.5 py-1.5 text-xs font-medium whitespace-nowrap ${
              subTab === 'HISTORY' ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Historique complet ({executionLog.length})
          </button>
        </div>

        <div className="flex items-center gap-2">
          {history.length > 0 && (
            <button
              type="button"
              onClick={exportHistoryCsv}
              className="inline-flex items-center gap-1.5 border border-[#232C3B] bg-[#11161E] px-3 py-1.5 text-xs font-medium text-[#E6EDF5] hover:border-[#F59E0B] whitespace-nowrap"
            >
              <Download className="h-3.5 w-3.5" />
              Exporter CSV
            </button>
          )}
          <button
            type="button"
            onClick={onOpenNewOrder}
            className="border border-[#232C3B] bg-[#0A0D12] px-3 py-1.5 text-xs font-medium text-[#E6EDF5] hover:border-[#F59E0B] whitespace-nowrap"
          >
            Nouvel ordre
          </button>
        </div>
      </div>

      {/* Tab 1: Open Positions */}
      {subTab === 'POSITIONS' && (
        <div className="border border-[#232C3B] bg-[#11161E]">
          {positions.length === 0 ? (
            <div className="px-4 py-10 text-center text-xs text-[#8E9DB0]">
              Aucune position active. Validez une opportunité depuis le Radar ou ouvrez un ordre manuel.
            </div>
          ) : (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[880px] border-collapse text-left font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#232C3B] bg-[#0A0D12] font-sans text-[11px] font-medium text-[#8E9DB0]">
                    <th className="px-4 py-2">Paire / Sens</th>
                    <th className="px-3 py-2 text-right">Entrée</th>
                    <th className="px-3 py-2 text-right">Mark</th>
                    <th className="px-3 py-2 text-right">SL / TP</th>
                    <th className="px-3 py-2 text-right">Notionnel</th>
                    <th className="px-3 py-2 text-right">P&amp;L latent</th>
                    <th className="px-4 py-2 text-right">Gestion</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232C3B]/70">
                  {positions.map((pos) => (
                    <tr key={pos.id} className="hover:bg-[#171E28]/60">
                      <td className="px-4 py-2.5 font-sans">
                        <div className="text-xs font-semibold text-[#E6EDF5]">
                          {pos.symbol} ·{' '}
                          <span className={pos.side === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                            {pos.side}
                          </span>
                        </div>
                        <div className="text-[11px] text-[#64748B]">
                          {horizonLabel(pos.horizon)} · {pos.validationMode} · Score {pos.confluenceScore}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                        {formatPrice(pos.entryPrice, pos.entryPrice > 50 ? 2 : 4)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                        {formatPrice(pos.markPrice, pos.markPrice > 50 ? 2 : 4)}
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="text-[#EF4444]">
                          {formatPrice(pos.stopLoss, pos.stopLoss > 50 ? 2 : 4)}
                        </span>
                        <span className="text-[#64748B]"> / </span>
                        <span className="text-[#10B981]">
                          {formatPrice(pos.takeProfit, pos.takeProfit > 50 ? 2 : 4)}
                        </span>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#8E9DB0]">
                        {formatUsd(pos.notionalUsd, true)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-medium ${
                          pos.unrealizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatSignedUsd(pos.unrealizedPnlUsd)} ({pos.unrealizedPnlPct.toFixed(1)}%)
                      </td>
                      <td className="px-4 py-2.5 text-right font-sans">
                        <div className="inline-flex items-center gap-1.5">
                          {!pos.breakEvenMoved && (
                            <button
                              type="button"
                              onClick={() => void onMoveToBe(pos.id)}
                              className="border border-[#232C3B] px-2 py-1 text-[11px] text-[#F59E0B] hover:border-[#F59E0B]"
                            >
                              Break-Even
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => void onClosePosition(pos.id)}
                            className="border border-[#232C3B] px-2 py-1 text-[11px] text-[#E6EDF5] hover:border-[#EF4444] hover:text-[#EF4444]"
                          >
                            Clôturer
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Gain / Loss / Win Rate per Crypto or Forex Pair */}
      {subTab === 'BY_PAIR' && (
        <div className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center border border-[#232C3B] bg-[#11161E] p-0.5">
              {(['ALL', 'CRYPTO', 'FOREX'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => setPairFilter(m)}
                  className={`px-3 py-1 text-xs font-medium ${
                    pairFilter === m ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0]'
                  }`}
                >
                  {m === 'ALL' ? 'Tous marchés' : m === 'CRYPTO' ? 'Crypto Futures' : 'Forex & Métaux'}
                </button>
              ))}
            </div>
            <div className="text-[11px] text-[#64748B]">
              Calculé automatiquement à partir de chaque trade clôturé (frais inclus).
            </div>
          </div>

          <div className="overflow-x-auto border border-[#232C3B] bg-[#11161E]">
            {filteredPairStats.length === 0 ? (
              <div className="px-4 py-10 text-center text-xs text-[#8E9DB0]">
                Aucune statistique par paire disponible tant qu’aucun trade n’a été clôturé.
              </div>
            ) : (
              <table className="w-full min-w-[920px] border-collapse text-left font-mono text-xs tabular-nums">
                <thead>
                  <tr className="border-b border-[#232C3B] bg-[#0A0D12] font-sans text-[11px] font-medium text-[#8E9DB0]">
                    <th className="px-4 py-2.5">Paire</th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPairSort('totalTrades')}
                        className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                      >
                        Trades <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">G / P / BE</th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPairSort('winRatePct')}
                        className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                      >
                        Win Rate <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">Gains bruts</th>
                    <th className="px-3 py-2.5 text-right">Pertes brutes</th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPairSort('netPnlUsd')}
                        className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                      >
                        P&amp;L Net <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-3 py-2.5 text-right">
                      <button
                        type="button"
                        onClick={() => setPairSort('profitFactor')}
                        className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                      >
                        PF <ArrowUpDown className="h-3 w-3" />
                      </button>
                    </th>
                    <th className="px-4 py-2.5 text-right">Auto / Manuel</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#232C3B]/70">
                  {filteredPairStats.map((s) => (
                    <tr key={s.symbol} className="hover:bg-[#171E28]/60">
                      <td className="px-4 py-2.5 font-sans">
                        <div className="text-xs font-semibold text-[#E6EDF5]">{s.symbol}</div>
                        <div className="text-[11px] text-[#64748B]">
                          {s.assetClass} · R/R moy. 1:{s.avgRiskReward.toFixed(2)}
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#E6EDF5]">{s.totalTrades}</td>
                      <td className="px-3 py-2.5 text-right">
                        <span className="text-[#10B981]">{s.wins}</span>
                        <span className="text-[#64748B]"> / </span>
                        <span className="text-[#EF4444]">{s.losses}</span>
                        <span className="text-[#64748B]"> / {s.breakEvens}</span>
                      </td>
                      <td className="px-3 py-2.5 text-right">
                        <div className="inline-flex items-center gap-2">
                          <div className="h-1.5 w-14 bg-[#0A0D12]">
                            <div
                              className="h-full"
                              style={{
                                width: `${s.winRatePct}%`,
                                backgroundColor: s.winRatePct >= 50 ? '#10B981' : '#EF4444',
                              }}
                            />
                          </div>
                          <span className={s.winRatePct >= 50 ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                            {s.winRatePct.toFixed(1)}%
                          </span>
                        </div>
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#10B981]">
                        +{formatUsd(s.grossProfitUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#EF4444]">
                        -{formatUsd(s.grossLossUsd)}
                      </td>
                      <td
                        className={`px-3 py-2.5 text-right font-semibold ${
                          s.netPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                        }`}
                      >
                        {formatSignedUsd(s.netPnlUsd)}
                      </td>
                      <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                        {s.profitFactor.toFixed(2)}
                      </td>
                      <td className="px-4 py-2.5 text-right text-[#8E9DB0]">
                        {s.autoTrades} / {s.manualTrades}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      )}

      {/* Tab 3: Complete Execution & Closed Trades History */}
      {subTab === 'HISTORY' && (
        <div className="space-y-4">
          {/* Closed Trades with Snapshot Click */}
          <div className="border border-[#232C3B] bg-[#11161E]">
            <div className="flex items-center justify-between border-b border-[#232C3B] px-4 py-2.5">
              <h2 className="text-sm font-semibold text-[#E6EDF5]">
                Trades clôturés ({history.length}) — cliquez pour inspecter les scores d’entrée
              </h2>
            </div>
            {history.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#8E9DB0]">
                Aucun trade clôturé pour le moment.
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full min-w-[880px] border-collapse text-left font-mono text-xs tabular-nums">
                  <thead>
                    <tr className="border-b border-[#232C3B] bg-[#0A0D12] font-sans text-[11px] font-medium text-[#8E9DB0]">
                      <th className="px-4 py-2">Heure</th>
                      <th className="px-3 py-2">Paire / Sens</th>
                      <th className="px-3 py-2">Validation</th>
                      <th className="px-3 py-2 text-right">Entrée → Sortie</th>
                      <th className="px-3 py-2 text-right">Durée</th>
                      <th className="px-3 py-2">Motif</th>
                      <th className="px-4 py-2 text-right">P&amp;L Net</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#232C3B]/70">
                    {history.map((tr) => (
                      <tr
                        key={tr.id}
                        onClick={() => {
                          setSelectedTrade(tr);
                          setSelectedLog(null);
                        }}
                        className="cursor-pointer hover:bg-[#171E28]"
                      >
                        <td className="px-4 py-2 text-[#64748B]">{formatTime(tr.closedAt)}</td>
                        <td className="px-3 py-2 font-sans text-[#E6EDF5]">
                          {tr.symbol}{' '}
                          <span className={tr.side === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                            {tr.side}
                          </span>
                        </td>
                        <td className="px-3 py-2 text-[11px] text-[#8E9DB0]">
                          {tr.validationMode}
                        </td>
                        <td className="px-3 py-2 text-right text-[#8E9DB0]">
                          {formatPrice(tr.entryPrice, tr.entryPrice > 50 ? 2 : 4)} →{' '}
                          {formatPrice(tr.exitPrice, tr.exitPrice > 50 ? 2 : 4)}
                        </td>
                        <td className="px-3 py-2 text-right text-[#64748B]">
                          {formatDuration(tr.durationMs)}
                        </td>
                        <td className="px-3 py-2 font-sans text-[11px] text-[#8E9DB0]">
                          {tr.closeReason}
                        </td>
                        <td
                          className={`px-4 py-2 text-right font-medium ${
                            tr.realizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                          }`}
                        >
                          {formatSignedUsd(tr.realizedPnlUsd)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Full Event Execution Audit Log */}
          <div className="border border-[#232C3B] bg-[#11161E]">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[#232C3B] px-4 py-2.5">
              <h2 className="text-sm font-semibold text-[#E6EDF5]">
                Journal intégral de chaque prise de position ({filteredLogs.length})
              </h2>
              <button
                type="button"
                onClick={() => setShowRejections((v) => !v)}
                className={`border px-2.5 py-1 text-[11px] ${
                  showRejections
                    ? 'border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F59E0B]'
                    : 'border-[#232C3B] text-[#8E9DB0]'
                }`}
              >
                {showRejections ? 'Masquer rejets' : 'Afficher rejets'}
              </button>
            </div>
            {filteredLogs.length === 0 ? (
              <div className="px-4 py-8 text-center text-xs text-[#8E9DB0]">
                Aucun événement enregistré.
              </div>
            ) : (
              <div className="max-h-[340px] divide-y divide-[#232C3B]/70 overflow-y-auto">
                {filteredLogs.map((entry) => (
                  <div
                    key={entry.id}
                    onClick={() => {
                      setSelectedLog(entry);
                      setSelectedTrade(null);
                    }}
                    className="flex cursor-pointer flex-wrap items-center justify-between gap-3 px-4 py-2.5 text-xs hover:bg-[#171E28]"
                  >
                    <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                      <span className="text-[#64748B]">{formatTime(entry.timestamp)}</span>
                      <span
                        className={`text-[11px] font-medium ${
                          entry.eventType === 'OPENED'
                            ? 'text-[#38BDF8]'
                            : entry.eventType === 'CLOSED'
                              ? 'text-[#10B981]'
                              : entry.eventType === 'REJECTED'
                                ? 'text-[#EF4444]'
                                : 'text-[#F59E0B]'
                        }`}
                      >
                        {entry.eventType}
                      </span>
                      <span className="text-[#E6EDF5] font-semibold">{entry.symbol}</span>
                      <span className={entry.side === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                        {entry.side}
                      </span>
                      <span className="text-[#8E9DB0]">
                        {entry.validationMode} · Score {entry.confluenceScore}
                      </span>
                    </div>
                    <span className="font-sans text-[11px] text-[#8E9DB0] truncate max-w-md">
                      {entry.note}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Inspection Drawer for Closed Trade or Execution Event */}
      {(selectedTrade || selectedLog) && (
        <div
          className="fixed inset-0 z-50 flex justify-end bg-black/60"
          role="dialog"
          aria-modal="true"
        >
          <div className="h-full w-full max-w-md overflow-y-auto border-l border-[#232C3B] bg-[#11161E] p-5">
            <div className="flex items-center justify-between border-b border-[#232C3B] pb-3">
              <h3 className="text-sm font-semibold text-[#E6EDF5]">
                Détail de prise de position — {selectedTrade?.symbol ?? selectedLog?.symbol}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setSelectedTrade(null);
                  setSelectedLog(null);
                }}
                aria-label="Fermer"
                className="p-1 text-[#8E9DB0] hover:text-[#E6EDF5]"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {selectedTrade && (
              <div className="mt-4 space-y-4 text-xs">
                <div className="grid grid-cols-2 gap-2.5 font-mono tabular-nums border border-[#232C3B] bg-[#0A0D12] p-3">
                  <div>
                    <div className="text-[#64748B] text-[10px]">Résultat net</div>
                    <div
                      className={`text-sm font-semibold ${
                        selectedTrade.realizedPnlUsd >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                      }`}
                    >
                      {formatSignedUsd(selectedTrade.realizedPnlUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B] text-[10px]">Frais / Brut</div>
                    <div className="text-[#E6EDF5]">
                      {formatUsd(selectedTrade.feeUsd)} / {formatSignedUsd(selectedTrade.grossPnlUsd)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B] text-[10px]">Entrée → Sortie</div>
                    <div className="text-[#E6EDF5]">
                      {formatPrice(selectedTrade.entryPrice, 4)} → {formatPrice(selectedTrade.exitPrice, 4)}
                    </div>
                  </div>
                  <div>
                    <div className="text-[#64748B] text-[10px]">Durée / R/R</div>
                    <div className="text-[#E6EDF5]">
                      {formatDuration(selectedTrade.durationMs)} · 1:{selectedTrade.riskReward.toFixed(2)}
                    </div>
                  </div>
                </div>

                {selectedTrade.pillarSnapshot && (
                  <div className="space-y-1.5 border border-[#232C3B] bg-[#0A0D12] p-3 font-mono tabular-nums">
                    <div className="font-sans text-[11px] font-medium text-[#E6EDF5] pb-1">
                      Scores de confluence figés à l’entrée
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E9DB0]">IPDA / ICT</span>
                      <span className="text-[#E6EDF5]">{selectedTrade.pillarSnapshot.ipda}/100</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E9DB0]">Footprint</span>
                      <span className="text-[#E6EDF5]">{selectedTrade.pillarSnapshot.footprint}/100</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E9DB0]">CVD</span>
                      <span className="text-[#E6EDF5]">{selectedTrade.pillarSnapshot.cvd}/100</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E9DB0]">Carnet DOM</span>
                      <span className="text-[#E6EDF5]">{selectedTrade.pillarSnapshot.dom}/100</span>
                    </div>
                    <div className="flex justify-between">
                      <span className="text-[#8E9DB0]">Killzone &amp; Vol.</span>
                      <span className="text-[#E6EDF5]">{selectedTrade.pillarSnapshot.killzone}/100</span>
                    </div>
                  </div>
                )}

                <div className="text-[#8E9DB0] leading-relaxed">{selectedTrade.reason}</div>
                {selectedTrade.triggers && selectedTrade.triggers.length > 0 && (
                  <div className="text-[11px] text-[#F59E0B]">
                    Déclencheurs : {selectedTrade.triggers.join(' · ')}
                  </div>
                )}
              </div>
            )}

            {selectedLog && !selectedTrade && (
              <div className="mt-4 space-y-4 text-xs">
                <div className="border border-[#232C3B] bg-[#0A0D12] p-3 font-mono tabular-nums space-y-1.5">
                  <div>Événement : {selectedLog.eventType}</div>
                  <div>Mode : {selectedLog.validationMode}</div>
                  <div>Score : {selectedLog.confluenceScore}/100</div>
                  <div>Horizon : {horizonLabel(selectedLog.horizon)}</div>
                </div>
                {selectedLog.pillarSnapshot && (
                  <div className="border border-[#232C3B] bg-[#0A0D12] p-3 font-mono tabular-nums space-y-1">
                    <div className="font-sans text-[11px] text-[#E6EDF5]">Snapshot des 5 piliers</div>
                    <div>
                      IPDA {selectedLog.pillarSnapshot.ipda} · FP {selectedLog.pillarSnapshot.footprint} · CVD{' '}
                      {selectedLog.pillarSnapshot.cvd} · DOM {selectedLog.pillarSnapshot.dom} · KZ{' '}
                      {selectedLog.pillarSnapshot.killzone}
                    </div>
                  </div>
                )}
                <p className="text-[#8E9DB0]">{selectedLog.note}</p>
              </div>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
