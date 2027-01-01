import { useMemo, useState } from 'react';
import { ArrowUpDown, Search } from 'lucide-react';
import type { AssetClass, MarketInstrument } from '../shared/types.ts';
import { formatPrice, formatSignedPct, formatUsd } from '../utils/format.ts';

interface ScannerViewProps {
  instruments: MarketInstrument[];
  selectedSymbol: string;
  onSelectSymbol: (symbol: string) => void;
}

type SortKey = 'atrPct' | 'confluenceScore' | 'volume24hUsd' | 'change24hPct' | 'domImbalancePct';

export function ScannerView({
  instruments,
  selectedSymbol,
  onSelectSymbol,
}: ScannerViewProps) {
  const [marketFilter, setMarketFilter] = useState<'ALL' | AssetClass>('ALL');
  const [search, setSearch] = useState('');
  const [sortBy, setSortBy] = useState<SortKey>('atrPct');
  const [sortAsc, setSortAsc] = useState(false);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    return instruments
      .filter((item) => {
        if (marketFilter !== 'ALL' && item.assetClass !== marketFilter) return false;
        if (q && !item.symbol.toLowerCase().includes(q) && !item.label.toLowerCase().includes(q)) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const diff =
          sortBy === 'change24hPct'
            ? Math.abs(a[sortBy]) - Math.abs(b[sortBy])
            : a[sortBy] - b[sortBy];
        return sortAsc ? diff : -diff;
      });
  }, [instruments, marketFilter, search, sortBy, sortAsc]);

  const toggleSort = (key: SortKey) => {
    if (sortBy === key) {
      setSortAsc((v) => !v);
    } else {
      setSortBy(key);
      setSortAsc(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-4 border border-[#232C3B] bg-[#11161E] px-5 py-4">
        <div>
          <h1 className="text-base font-semibold text-[#E6EDF5]">
            Scanner de volatilité Crypto Futures &amp; Forex
          </h1>
          <p className="mt-0.5 text-xs text-[#8E9DB0]">
            Classement temps réel par ATR relatif, volume 24h, déséquilibre DOM et score de confluence IPDA / Order Flow.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center bg-[#0A0D12] p-0.5 border border-[#232C3B]">
            {(['ALL', 'CRYPTO', 'FOREX'] as const).map((tab) => (
              <button
                key={tab}
                type="button"
                onClick={() => setMarketFilter(tab)}
                className={`px-3 py-1.5 text-xs font-medium whitespace-nowrap shrink-0 transition-colors ${
                  marketFilter === tab
                    ? 'bg-[#171E28] text-[#E6EDF5]'
                    : 'text-[#8E9DB0] hover:text-[#E6EDF5]'
                }`}
              >
                {tab === 'ALL' ? 'Tous marchés' : tab === 'CRYPTO' ? 'Crypto Futures' : 'Forex & Or'}
              </button>
            ))}
          </div>

          <div className="relative">
            <Search className="pointer-events-none absolute left-2.5 top-2.5 h-3.5 w-3.5 text-[#64748B]" />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Rechercher une paire…"
              className="border border-[#232C3B] bg-[#0A0D12] py-1.5 pl-8 pr-3 text-xs text-[#E6EDF5] placeholder:text-[#64748B] focus:border-[#F59E0B] focus:outline-none"
            />
          </div>
        </div>
      </div>

      <div className="overflow-x-auto border border-[#232C3B] bg-[#11161E]">
        <table className="w-full min-w-[920px] border-collapse text-left">
          <thead>
            <tr className="border-b border-[#232C3B] bg-[#0A0D12] text-[11px] font-medium text-[#8E9DB0]">
              <th className="px-4 py-2.5">Instrument</th>
              <th className="px-3 py-2.5 text-right">Prix</th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('change24hPct')}
                  className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                >
                  Var. 24h
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('atrPct')}
                  className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                >
                  Volatilité ATR
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('volume24hUsd')}
                  className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                >
                  Volume 24h
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('domImbalancePct')}
                  className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                >
                  DOM Imb.
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-3 py-2.5">CVD</th>
              <th className="px-3 py-2.5 text-right">
                <button
                  type="button"
                  onClick={() => toggleSort('confluenceScore')}
                  className="inline-flex items-center gap-1 hover:text-[#E6EDF5]"
                >
                  Confluence
                  <ArrowUpDown className="h-3 w-3" />
                </button>
              </th>
              <th className="px-4 py-2.5 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#232C3B]/70 font-mono text-xs tabular-nums">
            {filtered.map((item) => {
              const isSelected = item.symbol === selectedSymbol;
              return (
                <tr
                  key={item.symbol}
                  onClick={() => onSelectSymbol(item.symbol)}
                  className={`cursor-pointer transition-colors hover:bg-[#171E28] ${
                    isSelected ? 'bg-[#171E28]/80' : ''
                  }`}
                >
                  <td className="px-4 py-2.5 font-sans">
                    <div className="text-xs font-semibold text-[#E6EDF5]">{item.symbol}</div>
                    <div className="text-[11px] text-[#64748B]">
                      {item.assetClass === 'CRYPTO' ? 'Crypto Perp' : 'Forex'} ·{' '}
                      {item.feedSource === 'BINANCE_LIVE'
                        ? 'Live Binance'
                        : item.assetClass === 'FOREX'
                          ? 'Session FX'
                          : 'Synthétique'}
                    </div>
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#E6EDF5]">
                    {formatPrice(item.price, item.decimals)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right ${
                      item.change24hPct >= 0 ? 'text-[#10B981]' : 'text-[#EF4444]'
                    }`}
                  >
                    {formatSignedPct(item.change24hPct)}
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#F59E0B] font-medium">
                    {item.atrPct.toFixed(2)}%
                  </td>
                  <td className="px-3 py-2.5 text-right text-[#8E9DB0]">
                    {formatUsd(item.volume24hUsd, true)}
                  </td>
                  <td
                    className={`px-3 py-2.5 text-right ${
                      item.domImbalancePct > 5
                        ? 'text-[#10B981]'
                        : item.domImbalancePct < -5
                          ? 'text-[#EF4444]'
                          : 'text-[#8E9DB0]'
                    }`}
                  >
                    {item.domImbalancePct >= 0 ? '+' : ''}
                    {item.domImbalancePct.toFixed(1)}%
                  </td>
                  <td className="px-3 py-2.5 font-sans text-[11px]">
                    <span
                      className={
                        item.cvdDivergence !== 'NONE'
                          ? 'text-[#F59E0B]'
                          : item.cvdSlope === 'RISING'
                            ? 'text-[#10B981]'
                            : item.cvdSlope === 'FALLING'
                              ? 'text-[#EF4444]'
                              : 'text-[#8E9DB0]'
                      }
                    >
                      {item.cvdDivergence !== 'NONE'
                        ? `Div. ${item.cvdDivergence === 'BULLISH' ? 'haussière' : 'baissière'}`
                        : item.cvdSlope === 'RISING'
                          ? 'Haussier'
                          : item.cvdSlope === 'FALLING'
                            ? 'Baissier'
                            : 'Plat'}
                    </span>
                  </td>
                  <td className="px-3 py-2.5 text-right">
                    <span
                      className={
                        item.signalDirection === 'LONG'
                          ? 'text-[#10B981]'
                          : item.signalDirection === 'SHORT'
                            ? 'text-[#EF4444]'
                            : 'text-[#8E9DB0]'
                      }
                    >
                      {item.confluenceScore} · {item.signalGrade}
                    </span>
                  </td>
                  <td className="px-4 py-2.5 text-right font-sans">
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        onSelectSymbol(item.symbol);
                      }}
                      className="border border-[#232C3B] px-2.5 py-1 text-[11px] font-medium text-[#E6EDF5] hover:border-[#F59E0B] hover:text-[#F59E0B] whitespace-nowrap"
                    >
                      Ouvrir
                    </button>
                  </td>
                </tr>
              );
            })}
            {filtered.length === 0 && (
              <tr>
                <td colSpan={9} className="px-4 py-8 text-center font-sans text-xs text-[#8E9DB0]">
                  Aucune paire ne correspond à votre recherche.
                </td>
              </tr>
            )}
          </tbody>
        </table>
      </div>
    </section>
  );
}
