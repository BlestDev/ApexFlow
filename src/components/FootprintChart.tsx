import { useMemo, useState } from 'react';
import type {
  ConfluenceEvaluation,
  FootprintCandle,
  IpdaAnalysis,
  MarketInstrument,
} from '../shared/types.ts';
import { formatPrice, formatShortTime, formatVolume } from '../utils/format.ts';

interface FootprintChartProps {
  instrument: MarketInstrument;
  candles: FootprintCandle[];
  ipda: IpdaAnalysis;
  confluence: ConfluenceEvaluation;
}

export function FootprintChart({
  instrument,
  candles,
  ipda,
  confluence,
}: FootprintChartProps) {
  const [viewMode, setViewMode] = useState<'FOOTPRINT' | 'STRUCTURE'>('STRUCTURE');
  const [showZones, setShowZones] = useState(true);
  const [showOte, setShowOte] = useState(true);
  const [showPlan, setShowPlan] = useState(true);
  const [hoverIdx, setHoverIdx] = useState<number | null>(null);

  const visibleCandles = useMemo(() => {
    return viewMode === 'FOOTPRINT' ? candles.slice(-10) : candles.slice(-34);
  }, [candles, viewMode]);

  const width = 940;
  const priceHeight = 360;
  const cvdHeight = 128;
  const padTop = 18;
  const padRight = 76;
  const padLeft = 10;
  const plotW = width - padLeft - padRight;

  const { minPrice, maxPrice, minCvd, maxCvd, maxAbsDelta } = useMemo(() => {
    const prices: number[] = [];
    for (const c of visibleCandles) {
      prices.push(c.low, c.high);
    }
    if (showPlan && confluence.direction !== 'NEUTRAL') {
      prices.push(confluence.plan.stopLoss, confluence.plan.tp1);
    }
    if (showZones) {
      for (const z of ipda.zones) {
        if (z.type === 'BSL' || z.type === 'SSL') {
          prices.push(z.top, z.bottom);
        }
      }
    }
    const rawMin = prices.length ? Math.min(...prices) : instrument.price * 0.99;
    const rawMax = prices.length ? Math.max(...prices) : instrument.price * 1.01;
    const pad = Math.max((rawMax - rawMin) * 0.08, instrument.tickSize * 4);

    const cvds = visibleCandles.map((c) => c.cvd);
    const cMin = cvds.length ? Math.min(...cvds) : -100;
    const cMax = cvds.length ? Math.max(...cvds) : 100;
    const cPad = Math.max((cMax - cMin) * 0.14, 50);

    const absDelta = Math.max(1, ...visibleCandles.map((c) => Math.abs(c.delta)));

    return {
      minPrice: rawMin - pad,
      maxPrice: rawMax + pad,
      minCvd: cMin - cPad,
      maxCvd: cMax + cPad,
      maxAbsDelta: absDelta,
    };
  }, [visibleCandles, showPlan, showZones, ipda.zones, confluence, instrument.price, instrument.tickSize]);

  const yPrice = (p: number) => {
    const span = Math.max(maxPrice - minPrice, instrument.tickSize);
    return padTop + ((maxPrice - p) / span) * (priceHeight - padTop - 22);
  };

  const yCvd = (val: number) => {
    const span = Math.max(maxCvd - minCvd, 1);
    return 14 + ((maxCvd - val) / span) * (cvdHeight - 34);
  };

  const stepX = visibleCandles.length > 0 ? plotW / visibleCandles.length : plotW;
  const xCenter = (i: number) => padLeft + stepX * i + stepX / 2;

  const cvdPolyline = visibleCandles
    .map((c, i) => `${xCenter(i).toFixed(1)},${yCvd(c.cvd).toFixed(1)}`)
    .join(' ');

  const activeCandle =
    hoverIdx !== null && visibleCandles[hoverIdx]
      ? visibleCandles[hoverIdx]
      : visibleCandles[visibleCandles.length - 1];

  const priceTicks = useMemo(() => {
    const count = 6;
    const ticks: number[] = [];
    for (let i = 0; i <= count; i++) {
      ticks.push(minPrice + ((maxPrice - minPrice) * i) / count);
    }
    return ticks;
  }, [minPrice, maxPrice]);

  return (
    <section className="flex flex-col border border-[#232C3B] bg-[#11161E]">
      {/* Toolbar */}
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-[#232C3B] px-4 py-2.5">
        <div className="flex items-center gap-3">
          <div className="flex items-center bg-[#0A0D12] p-0.5 border border-[#232C3B]">
            <button
              type="button"
              onClick={() => setViewMode('STRUCTURE')}
              className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'STRUCTURE'
                  ? 'bg-[#171E28] text-[#E6EDF5]'
                  : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
              }`}
            >
              Structure IPDA
            </button>
            <button
              type="button"
              onClick={() => setViewMode('FOOTPRINT')}
              className={`px-2.5 py-1 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                viewMode === 'FOOTPRINT'
                  ? 'bg-[#171E28] text-[#E6EDF5]'
                  : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
              }`}
            >
              Footprint Bid × Ask
            </button>
          </div>

          <div className="hidden sm:flex items-center gap-2 text-xs text-[#8E9DB0] whitespace-nowrap">
            <span>{ipda.executionTf}</span>
            <span aria-hidden="true">·</span>
            <span>Biais {ipda.biasTf}</span>
            <span aria-hidden="true">·</span>
            <span className={ipda.priceZone === 'DISCOUNT' ? 'text-[#10B981]' : ipda.priceZone === 'PREMIUM' ? 'text-[#EF4444]' : 'text-[#F59E0B]'}>
              {ipda.priceZone}
            </span>
          </div>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => setShowZones((v) => !v)}
            className={`px-2 py-1 text-xs border transition-colors whitespace-nowrap shrink-0 ${
              showZones
                ? 'border-[#F59E0B]/50 bg-[#F59E0B]/10 text-[#F59E0B]'
                : 'border-[#232C3B] text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            FVG / OB / Liq
          </button>
          <button
            type="button"
            onClick={() => setShowOte((v) => !v)}
            className={`px-2 py-1 text-xs border transition-colors whitespace-nowrap shrink-0 ${
              showOte
                ? 'border-[#38BDF8]/50 bg-[#38BDF8]/10 text-[#38BDF8]'
                : 'border-[#232C3B] text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            OTE 50%
          </button>
          <button
            type="button"
            onClick={() => setShowPlan((v) => !v)}
            className={`px-2 py-1 text-xs border transition-colors whitespace-nowrap shrink-0 ${
              showPlan
                ? 'border-[#10B981]/50 bg-[#10B981]/10 text-[#10B981]'
                : 'border-[#232C3B] text-[#8E9DB0] hover:text-[#E6EDF5]'
            }`}
          >
            Plan SL/TP
          </button>
        </div>
      </div>

      {/* Active Candle Readout */}
      {activeCandle && (
        <div className="flex flex-wrap items-center gap-x-4 gap-y-1 border-b border-[#232C3B] bg-[#0A0D12]/60 px-4 py-1.5 font-mono text-[11px] tabular-nums text-[#8E9DB0]">
          <span className="text-[#E6EDF5]">{formatShortTime(activeCandle.time)}</span>
          <span>O {formatPrice(activeCandle.open, instrument.decimals)}</span>
          <span>H {formatPrice(activeCandle.high, instrument.decimals)}</span>
          <span>L {formatPrice(activeCandle.low, instrument.decimals)}</span>
          <span>C {formatPrice(activeCandle.close, instrument.decimals)}</span>
          <span>Vol {formatVolume(activeCandle.volume)}</span>
          <span className={activeCandle.delta >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'}>
            Delta {activeCandle.delta >= 0 ? '+' : ''}
            {activeCandle.delta}
          </span>
          <span className="text-[#38BDF8]">POC {formatPrice(activeCandle.pocPrice, instrument.decimals)}</span>
          {activeCandle.stackedImbalance !== 'NONE' && (
            <span className={activeCandle.stackedImbalance === 'BUY' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
              Stacked {activeCandle.stackedImbalance}
            </span>
          )}
          {activeCandle.absorption !== 'NONE' && (
            <span className="text-[#F59E0B]">
              Absorption {activeCandle.absorption === 'BULLISH' ? 'haussière' : 'baissière'}
            </span>
          )}
        </div>
      )}

      {/* Main Price + IPDA / Footprint SVG */}
      <div className="w-full overflow-x-auto bg-[#0A0D12]">
        <svg
          viewBox={`0 0 ${width} ${priceHeight}`}
          className="block w-full min-w-[680px] select-none"
          onMouseLeave={() => setHoverIdx(null)}
        >
          {/* Horizontal grid & right price axis */}
          {priceTicks.map((t, i) => {
            const y = yPrice(t);
            return (
              <g key={i}>
                <line
                  x1={padLeft}
                  y1={y}
                  x2={width - padRight}
                  y2={y}
                  stroke="#18202B"
                  strokeWidth={1}
                />
                <text
                  x={width - padRight + 8}
                  y={y + 3}
                  fill="#64748B"
                  fontSize={10}
                  fontFamily="IBM Plex Mono, monospace"
                >
                  {formatPrice(t, instrument.decimals)}
                </text>
              </g>
            );
          })}

          {/* OTE & Equilibrium 50% */}
          {showOte && (
            <g>
              <rect
                x={padLeft}
                y={Math.min(yPrice(ipda.oteTop), yPrice(ipda.oteBottom))}
                width={plotW}
                height={Math.max(4, Math.abs(yPrice(ipda.oteBottom) - yPrice(ipda.oteTop)))}
                fill="#38BDF8"
                fillOpacity={0.07}
              />
              <line
                x1={padLeft}
                y1={yPrice(ipda.equilibrium)}
                x2={width - padRight}
                y2={yPrice(ipda.equilibrium)}
                stroke="#38BDF8"
                strokeWidth={1}
                strokeDasharray="4 4"
                strokeOpacity={0.65}
              />
              <text
                x={padLeft + 6}
                y={yPrice(ipda.equilibrium) - 4}
                fill="#38BDF8"
                fontSize={9}
                fontFamily="IBM Plex Mono, monospace"
              >
                EQ 50% · {formatPrice(ipda.equilibrium, instrument.decimals)}
              </text>
            </g>
          )}

          {/* IPDA Zones (FVG, OB, BSL, SSL) */}
          {showZones &&
            ipda.zones.map((zone) => {
              const topY = yPrice(zone.top);
              const botY = yPrice(zone.bottom);
              const h = Math.max(2, Math.abs(botY - topY));
              const y = Math.min(topY, botY);
              const color =
                zone.type === 'BSL' || zone.type === 'SSL'
                  ? '#F59E0B'
                  : zone.side === 'BULLISH'
                    ? '#10B981'
                    : '#EF4444';

              if (zone.type === 'BSL' || zone.type === 'SSL') {
                const lineY = zone.type === 'BSL' ? topY : botY;
                return (
                  <g key={zone.id}>
                    <line
                      x1={padLeft}
                      y1={lineY}
                      x2={width - padRight}
                      y2={lineY}
                      stroke="#F59E0B"
                      strokeWidth={1}
                      strokeDasharray="6 3"
                      strokeOpacity={0.85}
                    />
                    <text
                      x={padLeft + 6}
                      y={zone.type === 'BSL' ? lineY - 4 : lineY + 11}
                      fill="#F59E0B"
                      fontSize={9}
                      fontFamily="IBM Plex Mono, monospace"
                    >
                      {zone.type} · {formatPrice(zone.type === 'BSL' ? zone.top : zone.bottom, instrument.decimals)}
                    </text>
                  </g>
                );
              }

              return (
                <g key={zone.id}>
                  <rect
                    x={padLeft + plotW * 0.25}
                    y={y}
                    width={plotW * 0.75}
                    height={h}
                    fill={color}
                    fillOpacity={zone.mitigated ? 0.05 : 0.13}
                    stroke={color}
                    strokeOpacity={zone.mitigated ? 0.2 : 0.45}
                    strokeWidth={0.75}
                  />
                  <text
                    x={width - padRight - 6}
                    y={y + Math.min(h - 2, 10)}
                    textAnchor="end"
                    fill={color}
                    fontSize={9}
                    fontFamily="IBM Plex Mono, monospace"
                    opacity={zone.mitigated ? 0.5 : 0.9}
                  >
                    {zone.label} {zone.mitigated ? '(Mit.)' : ''}
                  </text>
                </g>
              );
            })}

          {/* Trade Plan Overlay */}
          {showPlan && confluence.direction !== 'NEUTRAL' && (
            <g>
              <line
                x1={padLeft}
                y1={yPrice(confluence.plan.stopLoss)}
                x2={width - padRight}
                y2={yPrice(confluence.plan.stopLoss)}
                stroke="#EF4444"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={width - padRight + 8}
                y={yPrice(confluence.plan.stopLoss) + 3}
                fill="#EF4444"
                fontSize={9}
                fontFamily="IBM Plex Mono, monospace"
              >
                SL {formatPrice(confluence.plan.stopLoss, instrument.decimals)}
              </text>

              <line
                x1={padLeft}
                y1={yPrice(confluence.plan.tp1)}
                x2={width - padRight}
                y2={yPrice(confluence.plan.tp1)}
                stroke="#10B981"
                strokeWidth={1}
                strokeDasharray="3 3"
              />
              <text
                x={width - padRight + 8}
                y={yPrice(confluence.plan.tp1) + 3}
                fill="#10B981"
                fontSize={9}
                fontFamily="IBM Plex Mono, monospace"
              >
                TP1 {formatPrice(confluence.plan.tp1, instrument.decimals)}
              </text>
            </g>
          )}

          {/* Candles or Footprint Clusters */}
          {visibleCandles.map((candle, i) => {
            const cx = xCenter(i);
            const isBull = candle.close >= candle.open;
            const bodyColor = isBull ? '#10B981' : '#EF4444';
            const highY = yPrice(candle.high);
            const lowY = yPrice(candle.low);
            const openY = yPrice(candle.open);
            const closeY = yPrice(candle.close);
            const bodyTop = Math.min(openY, closeY);
            const bodyH = Math.max(2, Math.abs(closeY - openY));
            const candleW = viewMode === 'FOOTPRINT' ? Math.max(48, stepX * 0.84) : Math.max(5, stepX * 0.56);

            if (viewMode === 'FOOTPRINT') {
              const clusterCount = candle.clusters.length;
              const cellH = Math.max(14, Math.min(28, (priceHeight - padTop - 44) / Math.max(clusterCount, 1) * 0.45));
              return (
                <g
                  key={candle.time}
                  onMouseEnter={() => setHoverIdx(i)}
                  className="cursor-crosshair"
                >
                  {/* Hover column highlight */}
                  {hoverIdx === i && (
                    <rect
                      x={cx - stepX / 2}
                      y={padTop}
                      width={stepX}
                      height={priceHeight - padTop - 16}
                      fill="#171E28"
                      fillOpacity={0.5}
                    />
                  )}
                  {/* Thin wick guide */}
                  <line x1={cx} y1={highY} x2={cx} y2={lowY} stroke="#334155" strokeWidth={1.5} />
                  {/* Price cluster cells */}
                  {candle.clusters.map((cl, idx) => {
                    const cy = yPrice(cl.price);
                    const rowTop = cy - cellH / 2;
                    const bg =
                      cl.imbalance === 'BUY'
                        ? 'rgba(16, 185, 129, 0.28)'
                        : cl.imbalance === 'SELL'
                          ? 'rgba(239, 68, 68, 0.28)'
                          : cl.delta >= 0
                            ? 'rgba(16, 185, 129, 0.09)'
                            : 'rgba(239, 68, 68, 0.09)';

                    return (
                      <g key={`${candle.time}_${idx}`}>
                        <rect
                          x={cx - candleW / 2}
                          y={rowTop}
                          width={candleW}
                          height={cellH - 1}
                          fill={bg}
                          stroke={cl.isPoc ? '#F59E0B' : '#1E293B'}
                          strokeWidth={cl.isPoc ? 1.4 : 0.6}
                        />
                        <text
                          x={cx - 4}
                          y={cy + 3}
                          textAnchor="end"
                          fill={cl.imbalance === 'SELL' ? '#FCA5A5' : '#8E9DB0'}
                          fontSize={8.5}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {cl.bidVol}
                        </text>
                        <text
                          x={cx}
                          y={cy + 3}
                          textAnchor="middle"
                          fill="#475569"
                          fontSize={8}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          ×
                        </text>
                        <text
                          x={cx + 4}
                          y={cy + 3}
                          textAnchor="start"
                          fill={cl.imbalance === 'BUY' ? '#6EE7B7' : '#CBD5E1'}
                          fontSize={8.5}
                          fontFamily="IBM Plex Mono, monospace"
                        >
                          {cl.askVol}
                        </text>
                      </g>
                    );
                  })}
                  {/* Candle Delta Footer */}
                  <text
                    x={cx}
                    y={priceHeight - 6}
                    textAnchor="middle"
                    fill={candle.delta >= 0 ? '#10B981' : '#EF4444'}
                    fontSize={9}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    Δ {candle.delta >= 0 ? '+' : ''}
                    {candle.delta}
                  </text>
                </g>
              );
            }

            return (
              <g
                key={candle.time}
                onMouseEnter={() => setHoverIdx(i)}
                className="cursor-crosshair"
              >
                {hoverIdx === i && (
                  <line
                    x1={cx}
                    y1={padTop}
                    x2={cx}
                    y2={priceHeight - 20}
                    stroke="#334155"
                    strokeWidth={1}
                    strokeDasharray="2 2"
                  />
                )}
                <line x1={cx} y1={highY} x2={cx} y2={lowY} stroke={bodyColor} strokeWidth={1.2} />
                <rect
                  x={cx - candleW / 2}
                  y={bodyTop}
                  width={candleW}
                  height={bodyH}
                  fill={isBull ? '#10B981' : '#EF4444'}
                  fillOpacity={isBull ? 0.9 : 0.88}
                />
                {/* POC dot */}
                <line
                  x1={cx - candleW / 2 - 2}
                  y1={yPrice(candle.pocPrice)}
                  x2={cx + candleW / 2 + 2}
                  y2={yPrice(candle.pocPrice)}
                  stroke="#F59E0B"
                  strokeWidth={1.2}
                />
                {/* Absorption marker */}
                {candle.absorption !== 'NONE' && (
                  <text
                    x={cx}
                    y={candle.absorption === 'BULLISH' ? lowY + 11 : highY - 5}
                    textAnchor="middle"
                    fill="#F59E0B"
                    fontSize={8.5}
                    fontFamily="IBM Plex Mono, monospace"
                  >
                    ABS
                  </text>
                )}
              </g>
            );
          })}

          {/* Live current price line */}
          <line
            x1={padLeft}
            y1={yPrice(instrument.price)}
            x2={width - padRight}
            y2={yPrice(instrument.price)}
            stroke="#E6EDF5"
            strokeWidth={0.8}
            strokeDasharray="2 2"
            strokeOpacity={0.7}
          />
          <rect
            x={width - padRight + 2}
            y={yPrice(instrument.price) - 9}
            width={padRight - 6}
            height={18}
            fill="#E6EDF5"
          />
          <text
            x={width - padRight + 7}
            y={yPrice(instrument.price) + 3}
            fill="#0A0D12"
            fontSize={10}
            fontWeight={600}
            fontFamily="IBM Plex Mono, monospace"
          >
            {formatPrice(instrument.price, instrument.decimals)}
          </text>
        </svg>
      </div>

      {/* Synchronized CVD & Delta Sub-Panel */}
      <div className="border-t border-[#232C3B] bg-[#0A0D12]">
        <div className="flex items-center justify-between px-4 py-1 text-[11px] text-[#8E9DB0]">
          <div className="flex items-center gap-3">
            <span className="font-medium text-[#E6EDF5]">CVD (Cumulative Volume Delta)</span>
            <span className={instrument.cvdSlope === 'RISING' ? 'text-[#10B981]' : instrument.cvdSlope === 'FALLING' ? 'text-[#EF4444]' : 'text-[#8E9DB0]'}>
              Pente {instrument.cvdSlope === 'RISING' ? 'haussière' : instrument.cvdSlope === 'FALLING' ? 'baissière' : 'plate'}
            </span>
            {instrument.cvdDivergence !== 'NONE' && (
              <span className="text-[#F59E0B]">
                Divergence {instrument.cvdDivergence === 'BULLISH' ? 'haussière (absorption)' : 'baissière (épuisement)'}
              </span>
            )}
          </div>
          <span className="font-mono tabular-nums text-[#38BDF8]">
            {candles.length ? `${candles[candles.length - 1].cvd >= 0 ? '+' : ''}${candles[candles.length - 1].cvd}` : '—'}
          </span>
        </div>

        <svg viewBox={`0 0 ${width} ${cvdHeight}`} className="block w-full min-w-[680px]">
          {/* Delta bars */}
          {visibleCandles.map((candle, i) => {
            const cx = xCenter(i);
            const barW = Math.max(3, stepX * 0.44);
            const barH = (Math.abs(candle.delta) / maxAbsDelta) * 28;
            const baseLine = cvdHeight - 20;
            return (
              <rect
                key={`d_${candle.time}`}
                x={cx - barW / 2}
                y={candle.delta >= 0 ? baseLine - barH : baseLine}
                width={barW}
                height={Math.max(1.5, barH * 0.65)}
                fill={candle.delta >= 0 ? '#10B981' : '#EF4444'}
                fillOpacity={0.35}
              />
            );
          })}

          {/* CVD line */}
          {visibleCandles.length > 1 && (
            <polyline
              points={cvdPolyline}
              fill="none"
              stroke="#38BDF8"
              strokeWidth={1.6}
            />
          )}

          <text
            x={width - padRight + 8}
            y={22}
            fill="#64748B"
            fontSize={9.5}
            fontFamily="IBM Plex Mono, monospace"
          >
            {Math.round(maxCvd)}
          </text>
          <text
            x={width - padRight + 8}
            y={cvdHeight - 22}
            fill="#64748B"
            fontSize={9.5}
            fontFamily="IBM Plex Mono, monospace"
          >
            {Math.round(minCvd)}
          </text>
        </svg>
      </div>
    </section>
  );
}
