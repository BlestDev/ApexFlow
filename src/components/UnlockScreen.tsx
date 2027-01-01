import { useState } from 'react';
import { Lock } from 'lucide-react';

interface UnlockScreenProps {
  error: string | null;
  onUnlock: (key: string) => Promise<void>;
}

export function UnlockScreen({ error, onUnlock }: UnlockScreenProps) {
  const [keyInput, setKeyInput] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!keyInput.trim()) return;
    setSubmitting(true);
    try {
      await onUnlock(keyInput.trim());
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#0A0D12] text-[#E6EDF5] flex items-center justify-center p-4">
      <div className="w-full max-w-sm border border-[#232C3B] bg-[#11161E] p-6 space-y-5">
        <div className="space-y-1.5 border-b border-[#232C3B] pb-4">
          <div className="flex items-center gap-2">
            <Lock className="h-4 w-4 text-[#F59E0B]" />
            <h1 className="text-base font-bold tracking-tight text-[#E6EDF5]">ApexFlow</h1>
          </div>
          <p className="text-xs text-[#8E9DB0]">
            Instance protégée. Saisissez votre clé d’accès serveur (`API_ACCESS_KEY`) pour ouvrir le terminal.
          </p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <label className="block">
            <span className="text-xs text-[#8E9DB0]">Clé d’accès serveur</span>
            <input
              type="password"
              autoComplete="off"
              value={keyInput}
              onChange={(e) => setKeyInput(e.target.value)}
              placeholder="Saisir API_ACCESS_KEY…"
              className="mt-1.5 w-full border border-[#232C3B] bg-[#0A0D12] px-3 py-2 font-mono text-sm text-[#E6EDF5] focus:border-[#F59E0B] focus:outline-none"
            />
          </label>

          {error && (
            <div className="border border-[#EF4444]/40 bg-[#EF4444]/10 px-3 py-2 text-xs text-[#FCA5A5]">
              {error}
            </div>
          )}

          <button
            type="submit"
            disabled={submitting || !keyInput.trim()}
            className="w-full bg-[#E6EDF5] py-2 text-xs font-semibold text-[#0A0D12] transition-opacity hover:opacity-90 disabled:opacity-40"
          >
            {submitting ? 'Vérification…' : 'Déverrouiller le terminal'}
          </button>
        </form>

        <p className="text-[11px] leading-relaxed text-[#64748B]">
          La clé est conservée uniquement en mémoire pendant cette session et n’est jamais enregistrée dans le stockage du navigateur.
        </p>
      </div>
    </div>
  );
}
