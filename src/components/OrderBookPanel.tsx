import { useState } from 'react';
import type { MarketInstrument, OrderBookState, TapePrint } from '../shared/types.ts';
import { formatPrice, formatTime, formatUsd } from '../utils/format.ts';

interface OrderBookPanelProps {
  instrument: MarketInstrument;
  orderBook: OrderBookState;
  tape: TapePrint[];
}

export function OrderBookPanel({ instrument, orderBook, tape }: OrderBookPanelProps) {
  const [tab, setTab] = useState<'DOM' | 'TAPE'>('DOM');
  const asksToDisplay = [...orderBook.asks].slice(0, 10).reverse();
  const bidsToDisplay = orderBook.bids.slice(0, 10);

  const bidShare = Math.min(100, Math.max(0, 50 + orderBook.imbalancePct / 2));

  return (
    <aside className="flex flex-col border border-[#232C3B] bg-[#11161E] h-full">
      <div className="flex items-center justify-between border-b border-[#232C3B] px-3 py-2">
        <div className="flex items-center bg-[#0A0D12] p-0.5 border border-[#232C3B]">
          <button
            type="button"
            onClick={() => setTab('DOM')}
            className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'DOM' ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Carnet DOM
          </button>
          <button
            type="button"
            onClick={() => setTab('TAPE')}
            className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
              tab === 'TAPE' ? 'bg-[#171E28] text-[#E6EDF5]' : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Time &amp; Sales
          </button>
        </div>

        <span className="font-mono text-[11px] tabular-nums text-[#8E9DB0]">
          Spread {orderBook.spreadBps.toFixed(1)} bps
        </span>
      </div>

      {tab === 'DOM' ? (
        <div className="flex flex-1 flex-col justify-between p-2.5">
          {/* Imbalance Bar */}
          <div className="mb-2.5">
            <div className="mb-1 flex items-center justify-between text-[11px] tabular-nums">
              <span className="text-[#10B981]">Bid {bidShare.toFixed(0)}%</span>
              <span className="font-mono text-[#8E9DB0]">
                Imb. {orderBook.imbalancePct >= 0 ? '+' : ''}
                {orderBook.imbalancePct.toFixed(1)}%
              </span>
              <span className="text-[#EF4444]">Ask {(100 - bidShare).toFixed(0)}%</span>
            </div>
            <div className="flex h-1.5 w-full overflow-hidden bg-[#0A0D12]">
              <div
                className="bg-[#10B981]/80 transition-all duration-150"
                style={{ width: `${bidShare}%` }}
              />
              <div
                className="bg-[#EF4444]/80 transition-all duration-150"
                style={{ width: `${100 - bidShare}%` }}
              />
            </div>
          </div>

          {/* Column Headers */}
          <div className="grid grid-cols-3 border-b border-[#232C3B] pb-1 font-mono text-[10px] text-[#64748B]">
            <span>Prix</span>
            <span className="text-right">Taille</span>
            <span className="text-right">Cumul</span>
          </div>

          {/* Asks */}
          <div className="my-1 flex flex-col gap-0.5 font-mono text-[11px] tabular-nums">
            {asksToDisplay.map((level, idx) => (
              <div
                key={`a_${idx}`}
                className="relative grid grid-cols-3 items-center px-1 py-0.5"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0"
                  style={{
                    width: `${Math.round(level.heatIntensity * 100)}%`,
                    backgroundColor: level.isWall
                      ? 'rgba(245, 158, 11, 0.22)'
                      : 'rgba(239, 68, 68, 0.14)',
                  }}
                />
                <span className={`relative ${level.isWall ? 'text-[#F59E0B] font-semibold' : 'text-[#EF4444]'}`}>
                  {formatPrice(level.price, instrument.decimals)}
                  {level.isWall ? ' M' : ''}
                </span>
                <span className="relative text-right text-[#E6EDF5]">
                  {level.size.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
                </span>
                <span className="relative text-right text-[#8E9DB0]">
                  {level.total.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}
                </span>
              </div>
            ))}
          </div>

          {/* Mid Price */}
          <div className="my-1 flex items-center justify-between border-y border-[#232C3B] bg-[#0A0D12] px-2 py-1.5 font-mono tabular-nums">
            <span className="text-sm font-semibold text-[#E6EDF5]">
              {formatPrice(orderBook.midPrice, instrument.decimals)}
            </span>
            <span className="text-[10px] text-[#8E9DB0]">
              {instrument.quoteAsset} · Mid
            </span>
          </div>

          {/* Bids */}
          <div className="my-1 flex flex-col gap-0.5 font-mono text-[11px] tabular-nums">
            {bidsToDisplay.map((level, idx) => (
              <div
                key={`b_${idx}`}
                className="relative grid grid-cols-3 items-center px-1 py-0.5"
              >
                <div
                  className="pointer-events-none absolute inset-y-0 right-0"
                  style={{
                    width: `${Math.round(level.heatIntensity * 100)}%`,
                    backgroundColor: level.isWall
                      ? 'rgba(245, 158, 11, 0.22)'
                      : 'rgba(16, 185, 129, 0.14)',
                  }}
                />
                <span className={`relative ${level.isWall ? 'text-[#F59E0B] font-semibold' : 'text-[#10B981]'}`}>
                  {formatPrice(level.price, instrument.decimals)}
                  {level.isWall ? ' M' : ''}
                </span>
                <span className="relative text-right text-[#E6EDF5]">
                  {level.size.toLocaleString('fr-FR', { maximumFractionDigits: 2 })}
                </span>
                <span className="relative text-right text-[#8E9DB0]">
                  {level.total.toLocaleString('fr-FR', { maximumFractionDigits: 1 })}
                </span>
              </div>
            ))}
          </div>

          {/* Liquidity Walls Summary */}
          <div className="mt-2 border-t border-[#232C3B] pt-2 text-[11px] text-[#8E9DB0]">
            <div className="flex items-center justify-between font-mono tabular-nums">
              <span>Mur Ask</span>
              <span className="text-[#F59E0B]">
                {orderBook.largestAskWall
                  ? `${formatPrice(orderBook.largestAskWall.price, instrument.decimals)} (${orderBook.largestAskWall.size})`
                  : 'Aucun'}
              </span>
            </div>
            <div className="mt-0.5 flex items-center justify-between font-mono tabular-nums">
              <span>Mur Bid</span>
              <span className="text-[#F59E0B]">
                {orderBook.largestBidWall
                  ? `${formatPrice(orderBook.largestBidWall.price, instrument.decimals)} (${orderBook.largestBidWall.size})`
                  : 'Aucun'}
              </span>
            </div>
          </div>
        </div>
      ) : (
        <div className="flex flex-1 flex-col overflow-hidden p-2.5">
          <div className="grid grid-cols-4 border-b border-[#232C3B] pb-1 font-mono text-[10px] text-[#64748B]">
            <span>Heure</span>
            <span className="text-right">Prix</span>
            <span className="text-right">Taille</span>
            <span className="text-right">Type</span>
          </div>
          <div className="mt-1 flex-1 overflow-y-auto font-mono text-[11px] tabular-nums">
            {tape.slice(0, 26).map((t) => (
              <div
                key={t.id}
                className={`grid grid-cols-4 items-center px-1 py-1 ${
                  t.isSweep
                    ? 'bg-[#F59E0B]/12 text-[#F59E0B]'
                    : t.isInstitutional
                      ? 'bg-[#171E28]'
                      : ''
                }`}
              >
                <span className="text-[#64748B]">{formatTime(t.time)}</span>
                <span className={`text-right ${t.side === 'BUY' ? 'text-[#10B981]' : 'text-[#EF4444]'}`}>
                  {formatPrice(t.price, instrument.decimals)}
                </span>
                <span className="text-right text-[#E6EDF5]">{t.size}</span>
                <span className="text-right text-[10px] text-[#8E9DB0]">
                  {t.isSweep ? 'SWEEP' : t.isInstitutional ? formatUsd(t.notionalUsd, true) : t.side}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}
    </aside>
  );
}
