import { useMemo, useState } from 'react';
import { X } from 'lucide-react';
import type {
  ConfluenceEvaluation,
  MarketInstrument,
  OrchestratorSettings,
  PaperAccountStats,
} from '../shared/types.ts';
import { formatPrice, formatUsd } from '../utils/format.ts';

interface OrderTicketModalProps {
  instrument: MarketInstrument;
  confluence: ConfluenceEvaluation;
  settings: OrchestratorSettings;
  stats: PaperAccountStats;
  onClose: () => void;
  onSubmit: (payload: {
    symbol: string;
    side: 'LONG' | 'SHORT';
    stopLoss: number;
    takeProfit: number;
    tp1?: number;
    leverage: number;
    riskPct: number;
    reason?: string;
  }) => Promise<unknown>;
}

export function OrderTicketModal({
  instrument,
  confluence,
  settings,
  stats,
  onClose,
  onSubmit,
}: OrderTicketModalProps) {
  const initialSide: 'LONG' | 'SHORT' = confluence.direction === 'SHORT' ? 'SHORT' : 'LONG';
  const [side, setSide] = useState<'LONG' | 'SHORT'>(initialSide);
  const [stopLoss, setStopLoss] = useState<string>(String(confluence.plan.stopLoss));
  const [takeProfit, setTakeProfit] = useState<string>(String(confluence.plan.tp2));
  const [riskPct, setRiskPct] = useState<number>(settings.defaultRiskPct);
  const [leverage, setLeverage] = useState<number>(settings.defaultLeverage);
  const [reason, setReason] = useState<string>(confluence.narrative);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSideSwitch = (nextSide: 'LONG' | 'SHORT') => {
    setSide(nextSide);
    const dist = Math.max(instrument.tickSize * 6, instrument.price * (instrument.atrPct / 100) * 0.14);
    const newSl = nextSide === 'LONG' ? instrument.price - dist : instrument.price + dist;
    const newTp = nextSide === 'LONG' ? instrument.price + dist * 2.8 : instrument.price - dist * 2.8;
    setStopLoss(newSl.toFixed(instrument.decimals));
    setTakeProfit(newTp.toFixed(instrument.decimals));
  };

  const calc = useMemo(() => {
    const sl = Number(stopLoss);
    const tp = Number(takeProfit);
    const entry = instrument.price;
    if (!Number.isFinite(sl) || !Number.isFinite(tp) || sl <= 0 || tp <= 0) {
      return null;
    }
    const stopDist = Math.abs(entry - sl);
    const rewardDist = Math.abs(tp - entry);
    const rr = stopDist > 0 ? rewardDist / stopDist : 0;
    const riskUsd = stats.equityUsd * (riskPct / 100);
    const qty = stopDist > 0 ? riskUsd / stopDist : 0;
    const notionalUsd = qty * entry;
    const marginUsd = notionalUsd / leverage;
    const potentialUsd = qty * rewardDist;
    return { rr, riskUsd, qty, notionalUsd, marginUsd, potentialUsd };
  }, [stopLoss, takeProfit, instrument.price, stats.equityUsd, riskPct, leverage]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    const sl = Number(stopLoss);
    const tp = Number(takeProfit);
    if (!Number.isFinite(sl) || !Number.isFinite(tp)) {
      setError('Veuillez saisir des niveaux SL et TP valides.');
      return;
    }
    setSubmitting(true);
    try {
      await onSubmit({
        symbol: instrument.symbol,
        side,
        stopLoss: sl,
        takeProfit: tp,
        tp1: confluence.plan.tp1,
        leverage,
        riskPct,
        reason,
      });
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Erreur lors de l’ouverture de l’ordre.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="order-ticket-title"
    >
      <div className="w-full max-w-lg border border-[#232C3B] bg-[#11161E]">
        <div className="flex items-center justify-between border-b border-[#232C3B] px-5 py-3.5">
          <div>
            <h2 id="order-ticket-title" className="text-sm font-semibold text-[#E6EDF5]">
              Nouvel ordre Paper — {instrument.symbol}
            </h2>
            <p className="mt-0.5 font-mono text-[11px] tabular-nums text-[#8E9DB0]">
              Prix mark {formatPrice(instrument.price, instrument.decimals)} · Score {confluence.totalScore}/100 ({confluence.grade})
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Fermer"
            className="p-1.5 text-[#8E9DB0] hover:text-[#E6EDF5]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4 p-5">
          {/* Direction */}
          <div className="grid grid-cols-2 gap-1 bg-[#0A0D12] p-1 border border-[#232C3B]">
            <button
              type="button"
              onClick={() => handleSideSwitch('LONG')}
              className={`py-2 text-xs font-semibold transition-colors ${
                side === 'LONG'
                  ? 'bg-[#10B981] text-[#0A0D12]'
                  : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
              }`}
            >
              Achat / LONG
            </button>
            <button
              type="button"
              onClick={() => handleSideSwitch('SHORT')}
              className={`py-2 text-xs font-semibold transition-colors ${
                side === 'SHORT'
                  ? 'bg-[#EF4444] text-[#E6EDF5]'
                  : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
              }`}
            >
              Vente / SHORT
            </button>
          </div>

          {/* SL / TP */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[#8E9DB0]">Stop Loss</span>
              <input
                type="number"
                step="any"
                value={stopLoss}
                onChange={(e) => setStopLoss(e.target.value)}
                className="mt-1 w-full border border-[#232C3B] bg-[#0A0D12] px-3 py-2 font-mono text-sm tabular-nums text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#8E9DB0]">Take Profit</span>
              <input
                type="number"
                step="any"
                value={takeProfit}
                onChange={(e) => setTakeProfit(e.target.value)}
                className="mt-1 w-full border border-[#232C3B] bg-[#0A0D12] px-3 py-2 font-mono text-sm tabular-nums text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              />
            </label>
          </div>

          {/* Risk & Leverage */}
          <div className="grid grid-cols-2 gap-3">
            <label className="block">
              <span className="text-xs text-[#8E9DB0]">Risque du compte (%)</span>
              <input
                type="number"
                min={0.1}
                max={5}
                step={0.1}
                value={riskPct}
                onChange={(e) => setRiskPct(Number(e.target.value))}
                className="mt-1 w-full border border-[#232C3B] bg-[#0A0D12] px-3 py-2 font-mono text-sm tabular-nums text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              />
            </label>
            <label className="block">
              <span className="text-xs text-[#8E9DB0]">Levier (x)</span>
              <input
                type="number"
                min={1}
                max={50}
                step={1}
                value={leverage}
                onChange={(e) => setLeverage(Number(e.target.value))}
                className="mt-1 w-full border border-[#232C3B] bg-[#0A0D12] px-3 py-2 font-mono text-sm tabular-nums text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              />
            </label>
          </div>

          {/* Live Sizing Summary */}
          {calc && (
            <div className="grid grid-cols-2 gap-x-6 gap-y-1.5 border border-[#232C3B] bg-[#0A0D12] p-3 font-mono text-xs tabular-nums">
              <div className="flex justify-between">
                <span className="text-[#8E9DB0]">Ratio R/R</span>
                <span className="text-[#E6EDF5]">1:{calc.rr.toFixed(2)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E9DB0]">Marge req.</span>
                <span className="text-[#E6EDF5]">{formatUsd(calc.marginUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E9DB0]">Risque max</span>
                <span className="text-[#EF4444]">-{formatUsd(calc.riskUsd)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-[#8E9DB0]">Gain cible</span>
                <span className="text-[#10B981]">+{formatUsd(calc.potentialUsd)}</span>
              </div>
              <div className="flex justify-between col-span-2 pt-1 border-t border-[#232C3B]">
                <span className="text-[#8E9DB0]">Taille estimée</span>
                <span className="text-[#F59E0B]">
                  {calc.qty.toFixed(instrument.price > 500 ? 3 : 2)} {instrument.baseAsset} ({formatUsd(calc.notionalUsd, true)})
                </span>
              </div>
            </div>
          )}

          <label className="block">
            <span className="text-xs text-[#8E9DB0]">Thèse institutionnelle (journal)</span>
            <input
              type="text"
              value={reason}
              onChange={(e) => setReason(e.target.value)}
              className="mt-1 w-full border border-[#232C3B] bg-[#0A0D12] px-3 py-2 text-xs text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
            />
          </label>

          {error && (
            <div className="border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={onClose}
              className="border border-[#232C3B] px-4 py-2 text-xs font-medium text-[#8E9DB0] hover:text-[#E6EDF5]"
            >
              Annuler
            </button>
            <button
              type="submit"
              disabled={submitting}
              className={`px-5 py-2 text-xs font-semibold transition-opacity disabled:opacity-50 ${
                side === 'LONG' ? 'bg-[#10B981] text-[#0A0D12]' : 'bg-[#EF4444] text-[#E6EDF5]'
              }`}
            >
              {submitting ? 'Validation…' : `Confirmer ${side}`}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
