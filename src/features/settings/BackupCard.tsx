import { useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { exportBackup, importBackup } from '../../db/backup';
import { setSetting, useSetting } from '../../db/settings';
import { backupFileName, validateBackup, type BackupFile, type BackupSummary } from '../../domain/backup';
import { saveFile } from '../../services/share';
import { Card } from '../../ui/Card';
import { BigButton } from '../../ui/BigButton';
import { Sheet } from '../../ui/Sheet';

const dateFmt = new Intl.DateTimeFormat('pt-PT', { day: 'numeric', month: 'long', year: 'numeric', hour: '2-digit', minute: '2-digit' });

export function BackupCard() {
  const last = useSetting('lastBackupAt');
  const count = useLiveQuery(() => db.workouts.count(), []);
  const fileInput = useRef<HTMLInputElement>(null);
  const [status, setStatus] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pending, setPending] = useState<{ backup: BackupFile; summary: BackupSummary } | null>(null);
  const [busy, setBusy] = useState(false);

  const doExport = async () => {
    setBusy(true);
    setStatus(null);
    try {
      const now = new Date();
      const backup = await exportBackup(db, __APP_VERSION__, now);
      const result = await saveFile(backupFileName(now), JSON.stringify(backup));
      if (result !== 'cancelled') {
        await setSetting('lastBackupAt', now.getTime());
        setStatus({ kind: 'ok', text: result === 'shared' ? '✓ Cópia criada. Escolheste onde a guardar.' : '✓ Cópia descarregada.' });
      }
    } catch {
      setStatus({ kind: 'error', text: 'Não consegui criar a cópia. Tenta outra vez.' });
    } finally {
      setBusy(false);
    }
  };

  const onFile = async (file: File | undefined) => {
    if (!file) return;
    setStatus(null);
    try {
      const v = validateBackup(JSON.parse(await file.text()));
      if (!v.ok) setStatus({ kind: 'error', text: v.error });
      else setPending({ backup: v.backup, summary: v.summary });
    } catch {
      setStatus({ kind: 'error', text: 'Não consegui ler o ficheiro. Escolhe um ficheiro .json do Arranque.' });
    } finally {
      if (fileInput.current) fileInput.current.value = '';
    }
  };

  const doImport = async () => {
    if (!pending) return;
    setBusy(true);
    try {
      await importBackup(db, pending.backup);
      setStatus({ kind: 'ok', text: `✓ Dados restaurados: ${pending.summary.workouts} treinos.` });
      setPending(null);
    } catch {
      setStatus({ kind: 'error', text: 'A importação falhou. Os teus dados não foram alterados.' });
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card>
      <p className="text-sm font-semibold uppercase tracking-widest text-muted">Cópia de segurança</p>
      <p className="mt-2 text-base">
        Os dados ficam só neste iPhone. Guarda uma cópia no iCloud Drive de vez em quando (e antes de mudar de telemóvel).
      </p>
      <p className="mt-1 text-sm text-muted">
        {last ? `Última cópia: ${dateFmt.format(new Date(last))}` : 'Ainda não fizeste nenhuma cópia.'}
        {count !== undefined && ` · ${count} treinos`}
      </p>

      <div className="mt-4 space-y-2">
        <BigButton onClick={doExport} disabled={busy}>
          ⬆︎ Exportar cópia
        </BigButton>
        <BigButton variant="secondary" onClick={() => fileInput.current?.click()} disabled={busy}>
          ⬇︎ Importar cópia
        </BigButton>
        <input
          ref={fileInput}
          type="file"
          accept="application/json,.json"
          className="hidden"
          onChange={(e) => void onFile(e.target.files?.[0])}
        />
      </div>
      <p className="mt-3 text-xs text-muted">
        No iPhone: Exportar → “Guardar em Ficheiros” → iCloud Drive. A chave do OpenRouteService e os mapas descarregados não
        vão na cópia.
      </p>
      {status && (
        <p className={`mt-3 rounded-2xl p-3 text-sm font-semibold ${status.kind === 'ok' ? 'bg-accent/15 text-accent' : 'bg-danger/15 text-danger'}`} role="status">
          {status.text}
        </p>
      )}

      {pending && (
        <Sheet label="Importar cópia" onClose={() => setPending(null)}>
          <h2 className="font-display text-4xl font-extrabold uppercase">Importar cópia?</h2>
          <p className="mt-2 text-muted">
            Feita em {pending.summary.exportedAt.getTime() ? dateFmt.format(pending.summary.exportedAt) : 'data desconhecida'}
          </p>
          <ul className="mt-4 grid grid-cols-2 gap-2">
            <Stat n={pending.summary.workouts} label="treinos" />
            <Stat n={pending.summary.gym} label="no ginásio" />
            <Stat n={pending.summary.runs} label="corridas e caminhadas" />
            <Stat n={pending.summary.gpsPoints} label="pontos GPS" />
            <Stat n={pending.summary.templates} label="planos de treino" />
            <Stat n={pending.summary.favourites} label="percursos favoritos" />
          </ul>
          <p className="mt-4 rounded-2xl bg-danger/15 p-4 text-sm font-semibold text-danger">
            ⚠️ Isto substitui TODOS os dados atuais deste iPhone ({count ?? 0} treinos). Se tiveres dúvidas, exporta primeiro
            uma cópia dos dados atuais.
          </p>
          <div className="mt-4 space-y-2">
            <BigButton variant="danger" onClick={doImport} disabled={busy}>
              Substituir e importar
            </BigButton>
            <BigButton variant="ghost" onClick={() => setPending(null)}>
              Cancelar
            </BigButton>
          </div>
        </Sheet>
      )}
    </Card>
  );
}

function Stat({ n, label }: { n: number; label: string }) {
  return (
    <li className="rounded-2xl bg-bg p-3">
      <p className="font-display text-3xl font-extrabold">{n.toLocaleString('pt-PT')}</p>
      <p className="text-xs font-semibold uppercase tracking-wider text-muted">{label}</p>
    </li>
  );
}
