import { useEffect, useState } from 'react';
import { Lock } from 'lucide-react';
import type { EngineStatusPayload } from '../shared/types.ts';

interface MicroservicesViewProps {
  engine: EngineStatusPayload;
  selectedSymbol: string;
  fetchContract: (symbol: string) => Promise<unknown>;
  onLock?: () => void;
}

export function MicroservicesView({
  engine,
  selectedSymbol,
  fetchContract,
  onLock,
}: MicroservicesViewProps) {
  const [contractJson, setContractJson] = useState<string>('');

  useEffect(() => {
    fetchContract(selectedSymbol)
      .then((data) => {
        if (data) setContractJson(JSON.stringify(data, null, 2));
      })
      .catch(() => {
        setContractJson('// Impossible de charger le contrat JSON');
      });
  }, [selectedSymbol, fetchContract]);

  const statusLabel = (s: EngineStatusPayload['services'][number]['status']) => {
    if (s === 'ACTIVE') return { label: 'ACTIF', color: 'text-[#10B981]' };
    if (s === 'FALLBACK') return { label: 'RELAIS LOCAL', color: 'text-[#F59E0B]' };
    if (s === 'STANDBY') return { label: 'PRÊT', color: 'text-[#38BDF8]' };
    return { label: 'NON CONFIGURÉ', color: 'text-[#F59E0B]' };
  };

  return (
    <section className="space-y-4">
      <div className="border border-[#232C3B] bg-[#11161E] p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h1 className="text-base font-semibold text-[#E6EDF5]">
              Architecture de déploiement — Vercel · Render · Prisma / Supabase
            </h1>
            <p className="mt-1 text-xs text-[#8E9DB0]">
              Frontend React/Vite hébergé sur Vercel, backend tout-en-un Node.js / Express + WebSocket sur Render (protégé par `API_ACCESS_KEY`), et persistance relationnelle PostgreSQL sur Supabase via Prisma ORM.
            </p>
          </div>
          {engine.authEnforced && onLock && (
            <button
              type="button"
              onClick={onLock}
              className="inline-flex items-center gap-1.5 border border-[#232C3B] bg-[#0A0D12] px-3 py-1.5 text-xs font-medium text-[#F59E0B] hover:border-[#F59E0B] whitespace-nowrap"
            >
              <Lock className="h-3.5 w-3.5" />
              Verrouiller la session
            </button>
          )}
        </div>

        <pre className="mt-4 overflow-x-auto border border-[#232C3B] bg-[#0A0D12] p-4 font-mono text-[11px] leading-relaxed text-[#CBD5E1]">
{`┌───────────────────────┐     HTTPS (Bearer Key)     ┌─────────────────────────────────┐
│ Vercel.app (Frontend) │───────────────────────────▶│ Render.com (Backend tout-en-un) │
│ React + Vite SPA      │◀───────────────────────────│ Node.js / Express + WS (/ws)    │
│ VITE_API_URL / WS_URL │     WSS Temps Réel         │ CORS strict + API_ACCESS_KEY    │
└───────────────────────┘                            └──────────────┬───────────┬──────┘
                                                                    │           │
                                      Prisma (DATABASE_URL pooler)  ▼           ▼ (Optionnel)
                                                     ┌──────────────────┐ ┌──────────────┐
                                                     │ Supabase         │ │ Python Quant │
                                                     │ PostgreSQL       │ │ FastAPI      │
                                                     └──────────────────┘ └──────────────┘`}
        </pre>
      </div>

      {/* Services Table */}
      <div className="overflow-x-auto border border-[#232C3B] bg-[#11161E]">
        <table className="w-full min-w-[780px] border-collapse text-left text-xs">
          <thead>
            <tr className="border-b border-[#232C3B] bg-[#0A0D12] text-[11px] font-medium text-[#8E9DB0]">
              <th className="px-4 py-2.5">Composant</th>
              <th className="px-3 py-2.5">Responsabilité</th>
              <th className="px-3 py-2.5">Runtime</th>
              <th className="px-3 py-2.5">État</th>
              <th className="px-4 py-2.5 text-right">Cadence / Mode</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#232C3B]/70">
            {engine.services.map((svc) => {
              const st = statusLabel(svc.status);
              return (
                <tr key={svc.name}>
                  <td className="px-4 py-3 font-medium text-[#E6EDF5]">
                    {svc.name}
                    <div className="mt-0.5 text-[11px] font-normal text-[#64748B]">
                      {svc.detail}
                    </div>
                  </td>
                  <td className="px-3 py-3 text-[#8E9DB0]">{svc.role}</td>
                  <td className="px-3 py-3 font-mono text-[11px] text-[#38BDF8]">{svc.runtime}</td>
                  <td className={`px-3 py-3 font-mono text-[11px] font-medium ${st.color}`}>
                    {st.label}
                  </td>
                  <td className="px-4 py-3 text-right font-mono text-[11px] tabular-nums text-[#E6EDF5]">
                    {svc.rateLabel}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Live Contract & Production Deploy Steps */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div className="border border-[#232C3B] bg-[#11161E] p-4">
          <div className="flex items-center justify-between border-b border-[#232C3B] pb-2.5">
            <h2 className="text-sm font-semibold text-[#E6EDF5]">
              Contrat REST optionnel Python (`/api/python/contract`)
            </h2>
            <span className="font-mono text-[11px] text-[#8E9DB0]">{selectedSymbol}</span>
          </div>
          <pre className="mt-3 max-h-[260px] overflow-auto border border-[#232C3B] bg-[#0A0D12] p-3 font-mono text-[11px] text-[#8E9DB0]">
            {contractJson || 'Chargement…'}
          </pre>
        </div>

        <div className="border border-[#232C3B] bg-[#11161E] p-4">
          <h2 className="border-b border-[#232C3B] pb-2.5 text-sm font-semibold text-[#E6EDF5]">
            Commandes Prisma &amp; déploiement
          </h2>
          <p className="mt-3 text-xs leading-relaxed text-[#8E9DB0]">
            Consultez `DEPLOY.md` pour la configuration complète de `vercel.json`, `render.yaml` et des URLs Supabase (`DATABASE_URL` pooler port 6543 + `DIRECT_URL` port 5432).
          </p>
          <pre className="mt-3 border border-[#232C3B] bg-[#0A0D12] p-3 font-mono text-[11px] leading-relaxed text-[#E6EDF5]">
{`# Pousser le schéma vers Supabase PostgreSQL
npm run prisma:generate
npm run prisma:push

# Build backend tout-en-un Render
npm run build:render && npm run start:render`}
          </pre>
          <p className="mt-3 text-[11px] text-[#64748B]">
            Persistance active : {engine.persistence.note}
          </p>
        </div>
      </div>
    </section>
  );
}
