import { ArrowUpRight, Send } from 'lucide-react';
import type { ConfluenceEvaluation, MarketInstrument } from '../shared/types.ts';
import { formatPrice, formatUsd } from '../utils/format.ts';

interface ConfluenceMatrixProps {
  instrument: MarketInstrument;
  confluence: ConfluenceEvaluation;
  onExecutePlan: () => void;
  onSendTelegram: () => void;
  sendingTelegram: boolean;
}

export function ConfluenceMatrix({
  instrument,
  confluence,
  onExecutePlan,
  onSendTelegram,
  sendingTelegram,
}: ConfluenceMatrixProps) {
  const dirColor =
    confluence.direction === 'LONG'
      ? 'text-[#10B981]'
      : confluence.direction === 'SHORT'
        ? 'text-[#EF4444]'
        : 'text-[#8E9DB0]';

  return (
    <section className="grid grid-cols-1 lg:grid-cols-12 border border-[#232C3B] bg-[#11161E]">
      {/* Left: 5-pillar weighted confluence matrix */}
      <div className="lg:col-span-7 border-b lg:border-b-0 lg:border-r border-[#232C3B] p-4">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-3 border-b border-[#232C3B]">
          <div>
            <h2 className="text-sm font-semibold text-[#E6EDF5]">
              Matrice de confluence multi-outils
            </h2>
            <p className="mt-0.5 text-xs text-[#8E9DB0]">
              Alignement pondéré IPDA / ICT · Footprint · CVD · Carnet DOM · Killzone
            </p>
          </div>
          <div className="flex items-baseline gap-3 font-mono tabular-nums">
            <span className={`text-sm font-semibold ${dirColor}`}>
              {confluence.direction === 'NEUTRAL' ? 'ATTENTE' : confluence.direction}
            </span>
            <span className="text-[#8E9DB0] text-xs">Grade {confluence.grade}</span>
            <span className="text-xl font-semibold text-[#E6EDF5]">
              {confluence.totalScore}
              <span className="text-xs font-normal text-[#64748B]">/100</span>
            </span>
          </div>
        </div>

        <div className="mt-3 space-y-2.5">
          {confluence.pillars.map((pillar) => {
            const barColor =
              pillar.bias === 'LONG'
                ? '#10B981'
                : pillar.bias === 'SHORT'
                  ? '#EF4444'
                  : '#64748B';
            return (
              <div key={pillar.key} className="grid grid-cols-12 items-center gap-3">
                <div className="col-span-4 sm:col-span-3">
                  <div className="text-xs font-medium text-[#E6EDF5]">{pillar.label}</div>
                  <div className="font-mono text-[10px] tabular-nums text-[#64748B]">
                    Poids {pillar.weight}%
                  </div>
                </div>
                <div className="col-span-5 sm:col-span-5">
                  <div className="h-1.5 w-full bg-[#0A0D12]">
                    <div
                      className="h-full transition-all duration-200"
                      style={{ width: `${pillar.score}%`, backgroundColor: barColor }}
                    />
                  </div>
                  <div className="mt-1 truncate text-[11px] text-[#8E9DB0]">{pillar.summary}</div>
                </div>
                <div className="col-span-3 sm:col-span-4 text-right font-mono text-xs tabular-nums">
                  <span className="text-[#E6EDF5] font-medium">{pillar.score}</span>
                  <span className="text-[#64748B]"> · </span>
                  <span
                    className={
                      pillar.bias === 'LONG'
                        ? 'text-[#10B981]'
                        : pillar.bias === 'SHORT'
                          ? 'text-[#EF4444]'
                          : 'text-[#8E9DB0]'
                    }
                  >
                    {pillar.bias === 'NEUTRAL' ? 'NEUTRE' : pillar.bias}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        <p className="mt-4 border-t border-[#232C3B] pt-3 text-xs leading-relaxed text-[#8E9DB0]">
          {confluence.narrative}
        </p>
        {confluence.triggers.length > 0 && (
          <div className="mt-2 text-[11px] text-[#F59E0B]">
            Déclencheurs : {confluence.triggers.join(' · ')}
          </div>
        )}
      </div>

      {/* Right: Executable Trade Plan */}
      <div className="lg:col-span-5 flex flex-col justify-between p-4">
        <div>
          <div className="flex items-center justify-between pb-3 border-b border-[#232C3B]">
            <h2 className="text-sm font-semibold text-[#E6EDF5]">Plan d’exécution calculé</h2>
            <span className="font-mono text-xs tabular-nums text-[#8E9DB0]">
              R/R 1:{confluence.plan.riskReward.toFixed(2)}
            </span>
          </div>

          <div className="mt-3 grid grid-cols-2 gap-x-6 gap-y-2.5 font-mono text-xs tabular-nums">
            <div className="flex justify-between border-b border-[#232C3B]/70 pb-1.5">
              <span className="text-[#8E9DB0]">Entrée</span>
              <span className="text-[#E6EDF5] font-medium">
                {formatPrice(confluence.plan.entry, instrument.decimals)}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#232C3B]/70 pb-1.5">
              <span className="text-[#8E9DB0]">Stop Loss</span>
              <span className="text-[#EF4444] font-medium">
                {formatPrice(confluence.plan.stopLoss, instrument.decimals)}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#232C3B]/70 pb-1.5">
              <span className="text-[#8E9DB0]">Take Profit 1</span>
              <span className="text-[#10B981]">
                {formatPrice(confluence.plan.tp1, instrument.decimals)}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#232C3B]/70 pb-1.5">
              <span className="text-[#8E9DB0]">Take Profit 2</span>
              <span className="text-[#10B981] font-medium">
                {formatPrice(confluence.plan.tp2, instrument.decimals)}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#232C3B]/70 pb-1.5">
              <span className="text-[#8E9DB0]">Take Profit 3</span>
              <span className="text-[#10B981]">
                {formatPrice(confluence.plan.tp3, instrument.decimals)}
              </span>
            </div>
            <div className="flex justify-between border-b border-[#232C3B]/70 pb-1.5">
              <span className="text-[#8E9DB0]">Risque</span>
              <span className="text-[#F59E0B]">{confluence.plan.riskPct.toFixed(2)}%</span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E9DB0]">Taille suggérée</span>
              <span className="text-[#E6EDF5]">
                {confluence.plan.suggestedPositionSize} {instrument.baseAsset}
              </span>
            </div>
            <div className="flex justify-between">
              <span className="text-[#8E9DB0]">Notionnel</span>
              <span className="text-[#E6EDF5]">
                {formatUsd(confluence.plan.suggestedNotionalUsd, true)}
              </span>
            </div>
          </div>

          <p className="mt-3 text-[11px] text-[#64748B]">
            Invalidation : {confluence.plan.invalidationReason}
          </p>
        </div>

        <div className="mt-4 flex flex-wrap items-center gap-2 pt-3 border-t border-[#232C3B]">
          <button
            type="button"
            onClick={onExecutePlan}
            className="flex flex-1 items-center justify-center gap-1.5 bg-[#E6EDF5] px-4 py-2 text-xs font-semibold text-[#0A0D12] transition-opacity hover:opacity-90 whitespace-nowrap shrink-0"
          >
            <ArrowUpRight className="h-3.5 w-3.5" />
            Ouvrir ordre Paper
          </button>
          <button
            type="button"
            onClick={onSendTelegram}
            disabled={sendingTelegram}
            className="flex items-center justify-center gap-1.5 border border-[#232C3B] bg-[#0A0D12] px-3.5 py-2 text-xs font-medium text-[#E6EDF5] transition-colors hover:bg-[#171E28] disabled:opacity-50 whitespace-nowrap shrink-0"
          >
            <Send className="h-3.5 w-3.5 text-[#F59E0B]" />
            {sendingTelegram ? 'Envoi…' : 'Alerter Telegram'}
          </button>
        </div>
      </div>
    </section>
  );
}
