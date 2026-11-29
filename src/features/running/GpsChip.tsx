import type { GpsStatus } from './useGpsTracker';

const LABEL: Record<GpsStatus, string> = {
  off: 'GPS desligado',
  searching: 'A procurar GPS…',
  good: 'GPS',
  weak: 'GPS fraco',
  denied: 'Sem acesso ao GPS',
  unsupported: 'Sem GPS',
};

export function GpsChip({ status, accuracy, dark }: { status: GpsStatus; accuracy: number | null; dark?: boolean }) {
  const dot =
    status === 'good' ? 'bg-accent' : status === 'searching' ? 'animate-pulse bg-walk' : status === 'off' ? 'bg-muted' : 'bg-danger';
  return (
    <span className={`inline-flex h-8 items-center gap-2 rounded-full px-3 text-xs font-bold ${dark ? 'bg-black/25' : 'bg-surface'}`}>
      <span className={`size-2.5 rounded-full ${dot}`} />
      {LABEL[status]}
      {status === 'good' && accuracy !== null && <span className="opacity-60">±{Math.round(accuracy)} m</span>}
    </span>
  );
}

export function GpsDeniedHelp() {
  return (
    <p className="rounded-2xl bg-danger/15 p-3 text-sm font-semibold text-danger">
      Sem acesso à localização. No iPhone: Definições → Privacidade e segurança → Serviços de localização → Sites do Safari
      → “Ao usar a app”. Depois fecha e reabre a app.
    </p>
  );
}
