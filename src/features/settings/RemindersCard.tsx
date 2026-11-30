import { useEffect, useState } from 'react';
import { setSetting, useSetting } from '../../db/settings';
import { Card } from '../../ui/Card';
import { BigButton } from '../../ui/BigButton';
import {
  PushFail,
  disableReminders,
  enableReminders,
  pushErrorMessage,
  pushSupport,
  sendTestReminder,
} from '../../services/push';

const DAYS = ['S', 'T', 'Q', 'Q', 'S', 'S', 'D'];
const DAY_NAMES = ['seg', 'ter', 'qua', 'qui', 'sex', 'sáb', 'dom'];

export function RemindersCard() {
  const url = useSetting('pushUrl');
  const token = useSetting('pushToken');
  const reminders = useSetting('pushReminders');
  const enabled = useSetting('pushEnabled');

  const [u, setU] = useState('');
  const [t, setT] = useState('');
  const [days, setDays] = useState<number[]>([0, 2, 4]);
  const [time, setTime] = useState('18:30');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const support = pushSupport();

  useEffect(() => {
    if (typeof url === 'string') setU(url);
    if (typeof token === 'string') setT(token);
    if (reminders?.[0]) {
      setDays(reminders[0].days);
      setTime(reminders[0].time);
    }
  }, [url, token, reminders]);

  const run = async (fn: () => Promise<void>, ok: string) => {
    setBusy(true);
    setMsg(null);
    try {
      await fn();
      setMsg({ ok: true, text: ok });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof PushFail ? pushErrorMessage(e.code) : 'Algo correu mal. Tenta outra vez.' });
    } finally {
      setBusy(false);
    }
  };

  const activate = () => {
    if (days.length === 0) return setMsg({ ok: false, text: 'Escolhe pelo menos um dia.' });
    return run(async () => {
      const list = [{ days: [...days].sort(), time }];
      await enableReminders(u, t, list);
      await setSetting('pushUrl', u.trim());
      await setSetting('pushToken', t.trim());
      await setSetting('pushReminders', list);
      await setSetting('pushEnabled', true);
    }, '✓ Lembretes ativos. Toca em “Enviar teste” para confirmar.');
  };

  const summary = reminders?.[0]
    ? `${reminders[0].days.map((d) => DAY_NAMES[d]).join(', ')} às ${reminders[0].time}`
    : '';

  return (
    <Card>
      <p className="text-sm font-semibold uppercase tracking-widest text-muted">🔔 Lembretes</p>
      {support === 'not-installed' && (
        <p className="mt-2 rounded-2xl bg-walk/10 p-3 text-sm text-walk">
          No iPhone, os lembretes só funcionam com a app instalada no ecrã principal (iOS 16.4+). Abre o Arranque pelo ícone.
        </p>
      )}
      {support === 'unsupported' && <p className="mt-2 text-sm text-muted">Este dispositivo não suporta notificações.</p>}

      {enabled ? (
        <p className="mt-2 text-lg">✅ Ativos: {summary}</p>
      ) : (
        <p className="mt-2 text-base">Um aviso nos dias e à hora que escolheres. Precisa do teu serviço na Cloudflare (ver guia).</p>
      )}

      <div className="mt-4">
        <p className="text-xs font-semibold uppercase tracking-widest text-muted">Dias</p>
        <div className="mt-2 grid grid-cols-7 gap-1.5">
          {DAYS.map((d, i) => {
            const on = days.includes(i);
            return (
              <button
                key={i}
                type="button"
                aria-pressed={on}
                aria-label={DAY_NAMES[i]}
                onClick={() => setDays(on ? days.filter((x) => x !== i) : [...days, i])}
                className={`h-12 rounded-xl font-bold ${on ? 'bg-accent text-accent-ink' : 'bg-bg text-muted'}`}
              >
                {d}
              </button>
            );
          })}
        </div>
      </div>
      <label className="mt-3 block">
        <span className="text-xs font-semibold uppercase tracking-widest text-muted">Hora</span>
        <input
          type="time"
          value={time}
          onChange={(e) => setTime(e.target.value)}
          className="mt-2 h-14 w-full rounded-2xl bg-bg px-4 text-xl text-fg"
        />
      </label>

      <details className="mt-3" open={!url}>
        <summary className="cursor-pointer text-sm font-semibold text-muted">Ligação ao serviço</summary>
        <input
          type="url"
          value={u}
          onChange={(e) => setU(e.target.value)}
          placeholder="https://arranque-push.<conta>.workers.dev"
          autoCapitalize="off"
          spellCheck={false}
          className="mt-2 h-14 w-full rounded-2xl bg-bg px-4 text-sm text-fg placeholder:text-muted"
        />
        <input
          type="password"
          value={t}
          onChange={(e) => setT(e.target.value)}
          placeholder="APP_TOKEN"
          autoCapitalize="off"
          autoComplete="off"
          spellCheck={false}
          className="mt-2 h-14 w-full rounded-2xl bg-bg px-4 font-mono text-sm text-fg placeholder:font-sans placeholder:text-muted"
        />
      </details>

      <div className="mt-4 space-y-2">
        <BigButton onClick={activate} disabled={busy || support !== 'ok' || !u || !t}>
          {enabled ? 'Guardar alterações' : 'Ativar lembretes'}
        </BigButton>
        {enabled && (
          <>
            <BigButton variant="secondary" disabled={busy} onClick={() => run(() => sendTestReminder(u, t), '✓ Teste enviado. Deve chegar em segundos.')}>
              Enviar teste
            </BigButton>
            <BigButton
              variant="ghost"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  await disableReminders(u, t);
                  await setSetting('pushEnabled', false);
                }, 'Lembretes desligados.')
              }
            >
              Desativar
            </BigButton>
          </>
        )}
      </div>
      {msg && (
        <p className={`mt-3 rounded-2xl p-3 text-sm font-semibold ${msg.ok ? 'bg-accent/15 text-accent' : 'bg-danger/15 text-danger'}`} role="status">
          {msg.text}
        </p>
      )}
      <p className="mt-3 text-xs text-muted">
        O serviço guarda só o endereço de notificações deste iPhone e o horário. Os teus treinos nunca saem do telemóvel.
      </p>
    </Card>
  );
}
