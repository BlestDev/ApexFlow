import { useMemo, useState } from 'react';
import { Send } from 'lucide-react';
import type {
  AssetClass,
  ConfluenceEvaluation,
  HorizonMode,
  MarketInstrument,
  OrchestratorSettings,
  PendingOpportunity,
  SignalStrength,
  TelegramCoupling,
  TelegramLogEntry,
  TelegramStatus,
} from '../shared/types.ts';
import { formatPrice, formatTime, horizonLabel } from '../utils/format.ts';

interface TelegramViewProps {
  settings: OrchestratorSettings;
  status: TelegramStatus;
  logs: TelegramLogEntry[];
  opportunities: PendingOpportunity[];
  instrument: MarketInstrument;
  confluence: ConfluenceEvaluation;
  onUpdateSettings: (patch: Partial<OrchestratorSettings>) => Promise<unknown>;
  onSendTest: () => Promise<void>;
  onSendOpportunityTelegram: (id: string) => Promise<void>;
  onDismissOpportunityTelegram: (id: string) => Promise<void>;
}

export function TelegramView({
  settings,
  status,
  logs,
  opportunities,
  instrument,
  confluence,
  onUpdateSettings,
  onSendTest,
  onSendOpportunityTelegram,
  onDismissOpportunityTelegram,
}: TelegramViewProps) {
  const [sending, setSending] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const pendingAlerts = useMemo(
    () => opportunities.filter((o) => o.telegramStatus === 'PENDING'),
    [opportunities],
  );

  const previewText = useMemo(() => {
    const d = instrument.decimals;
    return [
      `[SIGNAL INSTITUTIONNEL] ${instrument.symbol} (${instrument.assetClass})`,
      `Direction: ${confluence.direction} | Grade: ${confluence.grade} | Score: ${confluence.totalScore}/100`,
      `Horizon: ${horizonLabel(confluence.horizon)}`,
      `---`,
      `Entree: ${formatPrice(confluence.plan.entry, d)}`,
      `Stop Loss: ${formatPrice(confluence.plan.stopLoss, d)}`,
      `TP1: ${formatPrice(confluence.plan.tp1, d)} | TP2: ${formatPrice(confluence.plan.tp2, d)} | TP3: ${formatPrice(confluence.plan.tp3, d)}`,
      `Ratio R/R: 1:${confluence.plan.riskReward.toFixed(2)} | Risque: ${confluence.plan.riskPct.toFixed(2)}%`,
      `---`,
      `Confluence: ${confluence.pillars.map((p) => `${p.label} ${p.score}`).join(' | ')}`,
      `Triggers: ${confluence.triggers.slice(0, 4).join(' · ') || 'Alignement standard'}`,
    ].join('\n');
  }, [instrument, confluence]);

  const toggleMarket = (market: AssetClass) => {
    const exists = settings.telegramMarkets.includes(market);
    if (exists && settings.telegramMarkets.length === 1) return;
    const next = exists
      ? settings.telegramMarkets.filter((m) => m !== market)
      : [...settings.telegramMarkets, market];
    void onUpdateSettings({ telegramMarkets: next });
  };

  const toggleHorizon = (h: HorizonMode) => {
    const exists = settings.telegramHorizons.includes(h);
    if (exists && settings.telegramHorizons.length === 1) return;
    const next = exists
      ? settings.telegramHorizons.filter((item) => item !== h)
      : [...settings.telegramHorizons, h];
    void onUpdateSettings({ telegramHorizons: next });
  };

  const handleTest = async () => {
    setSending(true);
    setFeedback(null);
    try {
      await onSendTest();
      setFeedback(
        status.configured
          ? 'Alerte test transmise au Bot Telegram configuré côté serveur.'
          : 'Aperçu enregistré dans le journal (configurez TELEGRAM_BOT_TOKEN et TELEGRAM_CHAT_ID dans les secrets serveur pour l’envoi réel).',
      );
    } catch (err) {
      setFeedback(err instanceof Error ? err.message : 'Erreur lors du test Telegram.');
    } finally {
      setSending(false);
    }
  };

  return (
    <section className="space-y-4">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
        {/* Configuration Rules */}
        <div className="lg:col-span-7 border border-[#232C3B] bg-[#11161E] p-5 space-y-5">
          <div className="flex flex-wrap items-start justify-between gap-3 border-b border-[#232C3B] pb-4">
            <div>
              <h1 className="text-base font-semibold text-[#E6EDF5]">
                Alertes Telegram — Envoi automatique ou manuel
              </h1>
              <p className="mt-0.5 text-xs text-[#8E9DB0]">
                Les identifiants du Bot restent confinés côté serveur (`TELEGRAM_BOT_TOKEN` &amp; `TELEGRAM_CHAT_ID`).
              </p>
            </div>
            <div className="text-right font-mono text-[11px] tabular-nums">
              <div className={status.configured ? 'text-[#10B981]' : 'text-[#F59E0B]'}>
                {status.configured ? 'Bot serveur connecté' : 'Mode aperçu local'}
              </div>
              <div className="text-[#64748B]">
                {status.totalSent} envoyés · {pendingAlerts.length} en file
              </div>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2 border border-[#232C3B] bg-[#0A0D12] px-3.5 py-3">
              <div className="flex items-center justify-between">
                <div className="text-xs font-medium text-[#E6EDF5]">Mode d’envoi</div>
                <div className="flex border border-[#232C3B] bg-[#11161E] p-0.5">
                  {(['AUTO', 'MANUAL'] as const).map((m) => (
                    <button
                      key={m}
                      type="button"
                      onClick={() => void onUpdateSettings({ telegramDispatchMode: m })}
                      className={`px-2.5 py-0.5 text-[11px] font-medium ${
                        settings.telegramDispatchMode === m
                          ? m === 'AUTO'
                            ? 'bg-[#10B981]/20 text-[#10B981]'
                            : 'bg-[#38BDF8]/20 text-[#38BDF8]'
                          : 'text-[#8E9DB0]'
                      }`}
                    >
                      {m === 'AUTO' ? 'Automatique' : 'Manuel'}
                    </button>
                  ))}
                </div>
              </div>
              <div className="text-[11px] text-[#64748B]">
                {settings.telegramDispatchMode === 'AUTO'
                  ? 'Envoi immédiat dès qu’un setup valide est détecté.'
                  : 'Chaque alerte attend votre validation dans la file.'}
              </div>
            </div>

            <div className="space-y-2 border border-[#232C3B] bg-[#0A0D12] px-3.5 py-3">
              <div className="text-xs font-medium text-[#E6EDF5]">Couplage avec les ordres</div>
              <select
                value={settings.telegramCoupling}
                onChange={(e) =>
                  void onUpdateSettings({ telegramCoupling: e.target.value as TelegramCoupling })
                }
                className="w-full border border-[#232C3B] bg-[#11161E] px-2.5 py-1.5 text-xs text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              >
                <option value="INDEPENDENT">File Telegram indépendante</option>
                <option value="ON_ORDER_APPROVAL">Envoyer dès l’approbation d’ordre</option>
                <option value="MANUAL_BUTTON">Bouton manuel uniquement</option>
              </select>
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="flex items-center justify-between border border-[#232C3B] bg-[#0A0D12] px-3.5 py-2.5">
              <div>
                <div className="text-xs font-medium text-[#E6EDF5]">Cooldown par paire</div>
                <div className="text-[11px] text-[#64748B]">Évite les doublons</div>
              </div>
              <select
                value={settings.telegramCooldownMinutes}
                onChange={(e) =>
                  void onUpdateSettings({ telegramCooldownMinutes: Number(e.target.value) })
                }
                className="border border-[#232C3B] bg-[#11161E] px-2 py-1 font-mono text-xs text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
              >
                {[1, 3, 5, 10, 15, 30].map((m) => (
                  <option key={m} value={m}>
                    {m} min
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1 border border-[#232C3B] bg-[#0A0D12] px-3.5 py-2.5">
              <div className="flex items-center justify-between text-xs">
                <span className="text-[#E6EDF5] font-medium">Seuil confluence min.</span>
                <span className="font-mono tabular-nums text-[#F59E0B]">
                  {settings.minConfluenceScore}/100
                </span>
              </div>
              <input
                type="range"
                min={50}
                max={92}
                step={1}
                value={settings.minConfluenceScore}
                onChange={(e) =>
                  void onUpdateSettings({ minConfluenceScore: Number(e.target.value) })
                }
                className="w-full accent-[#F59E0B]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#E6EDF5]">Grade minimal</div>
              <div className="flex gap-1">
                {(['A+', 'A', 'B'] as SignalStrength[]).map((grade) => (
                  <button
                    key={grade}
                    type="button"
                    onClick={() => void onUpdateSettings({ minSignalGrade: grade })}
                    className={`px-2.5 py-1 font-mono text-xs border ${
                      settings.minSignalGrade === grade
                        ? 'border-[#F59E0B] bg-[#F59E0B]/15 text-[#F59E0B]'
                        : 'border-[#232C3B] bg-[#0A0D12] text-[#8E9DB0]'
                    }`}
                  >
                    {grade}+
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#E6EDF5]">Marchés</div>
              <div className="flex gap-1.5">
                {(['CRYPTO', 'FOREX'] as AssetClass[]).map((m) => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => toggleMarket(m)}
                    className={`px-2.5 py-1 text-xs border ${
                      settings.telegramMarkets.includes(m)
                        ? 'border-[#10B981]/60 bg-[#10B981]/10 text-[#10B981]'
                        : 'border-[#232C3B] bg-[#0A0D12] text-[#8E9DB0]'
                    }`}
                  >
                    {m === 'CRYPTO' ? 'Crypto' : 'Forex'}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="text-xs font-medium text-[#E6EDF5]">Horizons</div>
              <div className="flex flex-wrap gap-1">
                {(['SCALP_M1_M5', 'INTRADAY_M15_H1', 'MTF_H4_M5'] as HorizonMode[]).map((h) => (
                  <button
                    key={h}
                    type="button"
                    onClick={() => toggleHorizon(h)}
                    className={`px-2 py-1 text-[10px] border ${
                      settings.telegramHorizons.includes(h)
                        ? 'border-[#38BDF8]/60 bg-[#38BDF8]/10 text-[#38BDF8]'
                        : 'border-[#232C3B] bg-[#0A0D12] text-[#8E9DB0]'
                    }`}
                  >
                    {h === 'SCALP_M1_M5' ? 'M1/5' : h === 'INTRADAY_M15_H1' ? 'M15' : 'H4'}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {!status.configured && (
            <div className="border border-[#F59E0B]/35 bg-[#F59E0B]/10 p-3 text-xs leading-relaxed text-[#E6EDF5]">
              Ajoutez <span className="font-mono text-[#F59E0B]">TELEGRAM_BOT_TOKEN</span> et{' '}
              <span className="font-mono text-[#F59E0B]">TELEGRAM_CHAT_ID</span> dans la
              configuration des secrets serveur pour activer l’envoi réel. En attendant, les alertes restent journalisées ici.
            </div>
          )}
        </div>

        {/* Live Message Preview */}
        <div className="lg:col-span-5 flex flex-col justify-between border border-[#232C3B] bg-[#11161E] p-5">
          <div>
            <div className="flex items-center justify-between border-b border-[#232C3B] pb-3">
              <h2 className="text-sm font-semibold text-[#E6EDF5]">Aperçu du message formaté</h2>
              <span className="font-mono text-[11px] text-[#8E9DB0]">{instrument.symbol}</span>
            </div>
            <pre className="mt-3 whitespace-pre-wrap border border-[#232C3B] bg-[#0A0D12] p-3.5 font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
              {previewText}
            </pre>
            {feedback && <p className="mt-3 text-xs text-[#F59E0B]">{feedback}</p>}
          </div>

          <button
            type="button"
            onClick={() => void handleTest()}
            disabled={sending}
            className="mt-4 flex w-full items-center justify-center gap-2 bg-[#E6EDF5] px-4 py-2.5 text-xs font-semibold text-[#0A0D12] hover:opacity-90 disabled:opacity-50"
          >
            <Send className="h-3.5 w-3.5" />
            {sending ? 'Envoi en cours…' : `Envoyer une alerte test (${instrument.symbol})`}
          </button>
        </div>
      </div>

      {/* Pending Manual Telegram Queue */}
      {pendingAlerts.length > 0 && (
        <div className="border border-[#38BDF8]/40 bg-[#11161E]">
          <div className="border-b border-[#232C3B] px-4 py-3">
            <h2 className="text-sm font-semibold text-[#E6EDF5]">
              File Telegram en attente d’envoi manuel ({pendingAlerts.length})
            </h2>
          </div>
          <div className="divide-y divide-[#232C3B]/70 max-h-[260px] overflow-y-auto">
            {pendingAlerts.map((opp) => (
              <div
                key={opp.id}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="font-mono tabular-nums">
                  <span className="font-semibold text-[#E6EDF5]">{opp.symbol}</span>{' '}
                  <span className={opp.direction === 'LONG' ? 'text-[#10B981]' : 'text-[#EF4444]'}>
                    {opp.direction}
                  </span>{' '}
                  <span className="text-[#F59E0B]">
                    {opp.score}/100 ({opp.grade})
                  </span>{' '}
                  <span className="text-[#8E9DB0]">
                    · Entrée {formatPrice(opp.entryPrice, opp.decimals)} · R/R 1:{opp.riskReward.toFixed(2)}
                  </span>
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => void onSendOpportunityTelegram(opp.id)}
                    className="inline-flex items-center gap-1 bg-[#38BDF8] px-3 py-1 text-[11px] font-semibold text-[#0A0D12] hover:opacity-90"
                  >
                    <Send className="h-3 w-3" />
                    Envoyer
                  </button>
                  <button
                    type="button"
                    onClick={() => void onDismissOpportunityTelegram(opp.id)}
                    className="border border-[#232C3B] px-2.5 py-1 text-[11px] text-[#8E9DB0] hover:text-[#E6EDF5]"
                  >
                    Ignorer
                  </button>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Dispatch Log */}
      <div className="border border-[#232C3B] bg-[#11161E]">
        <div className="border-b border-[#232C3B] px-4 py-3">
          <h2 className="text-sm font-semibold text-[#E6EDF5]">
            Journal des alertes ({logs.length})
          </h2>
        </div>

        {logs.length === 0 ? (
          <div className="px-4 py-8 text-center text-xs text-[#8E9DB0]">
            Aucune alerte émise pour le moment.
          </div>
        ) : (
          <div className="divide-y divide-[#232C3B]/70 max-h-[340px] overflow-y-auto">
            {logs.map((entry) => (
              <div
                key={entry.id}
                className="flex flex-wrap items-start justify-between gap-3 px-4 py-3 text-xs"
              >
                <div className="space-y-1">
                  <div className="flex flex-wrap items-center gap-2 font-mono tabular-nums">
                    <span className="text-[#64748B]">{formatTime(entry.timestamp)}</span>
                    <span className="text-[#E6EDF5] font-semibold">{entry.symbol}</span>
                    <span
                      className={
                        entry.direction === 'LONG'
                          ? 'text-[#10B981]'
                          : entry.direction === 'SHORT'
                            ? 'text-[#EF4444]'
                            : 'text-[#8E9DB0]'
                      }
                    >
                      {entry.direction}
                    </span>
                    <span className="text-[#8E9DB0]">
                      Score {entry.score} · Grade {entry.grade}
                    </span>
                    <span className="text-[#64748B]">· {entry.triggerType}</span>
                  </div>
                  <p className="font-sans text-[11px] text-[#8E9DB0]">
                    {entry.message.split('\n').slice(0, 4).join(' · ')}
                  </p>
                  {entry.errorDetail && (
                    <p className="text-[11px] text-[#EF4444]">{entry.errorDetail}</p>
                  )}
                </div>

                <span
                  className={`font-mono text-[11px] font-medium shrink-0 ${
                    entry.status === 'SENT'
                      ? 'text-[#10B981]'
                      : entry.status === 'PREVIEW'
                        ? 'text-[#F59E0B]'
                        : 'text-[#EF4444]'
                  }`}
                >
                  {entry.status === 'SENT'
                    ? 'ENVOYÉ'
                    : entry.status === 'PREVIEW'
                      ? 'APERÇU'
                      : 'ERREUR'}
                </span>
              </div>
            ))}
          </div>
        )}
      </div>
    </section>
  );
}
