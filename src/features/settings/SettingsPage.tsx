import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../ui/PageHeader';
import { Card } from '../../ui/Card';
import { BigButton } from '../../ui/BigButton';
import { deleteSetting, setSetting, useSetting } from '../../db/settings';
import { BackupCard } from './BackupCard';
import { RemindersCard } from './RemindersCard';
import { AudioModePicker } from '../../ui/AudioModePicker';
import { db } from '../../db/db';
import { resetActivity } from '../../db/reset';

export function SettingsPage() {
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;
  const home = useSetting('home');
  const orsKey = useSetting('orsKey');
  const [key, setKey] = useState('');
  const [show, setShow] = useState(false);
  const [saved, setSaved] = useState(false);
  const [resetDone, setResetDone] = useState(false);

  useEffect(() => {
    if (typeof orsKey === 'string') setKey(orsKey);
  }, [orsKey]);

  const saveKey = async () => {
    const k = key.trim();
    if (k) await setSetting('orsKey', k);
    else await deleteSetting('orsKey');
    setSaved(true);
    setTimeout(() => setSaved(false), 2000);
  };

  return (
    <>
      <PageHeader back title="Definições" />
      <main className="space-y-4 px-5">
        <RemindersCard />

        <AudioModePicker />

        <BackupCard />

        <Card>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted">Casa</p>
          <p className="mt-2 text-lg">{home ? '🏠 Definida' : 'Ainda não definiste a tua casa.'}</p>
          <p className="mt-1 text-sm text-muted">Usada para sugerir percursos. Fica só neste iPhone.</p>
          <div className="mt-4 space-y-2">
            <Link
              to="/settings/home"
              className="flex min-h-14 items-center justify-center rounded-2xl bg-surface-2 font-display text-xl font-extrabold uppercase active:bg-line"
            >
              {home ? 'Alterar no mapa' : 'Pôr alfinete no mapa'}
            </Link>
            {home && (
              <button
                type="button"
                onClick={() => window.confirm('Apagar a localização da casa?') && void deleteSetting('home')}
                className="w-full py-2 text-sm font-semibold text-danger/80"
              >
                Apagar casa
              </button>
            )}
          </div>
        </Card>

        <Card>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted">Percursos · OpenRouteService</p>
          <p className="mt-2 text-sm text-muted">
            Chave gratuita de openrouteservice.org, usada para desenhar circuitos. Fica só neste iPhone.
          </p>
          <div className="mt-3 flex gap-2">
            <input
              type={show ? 'text' : 'password'}
              value={key}
              onChange={(e) => setKey(e.target.value)}
              placeholder="Cola aqui a chave"
              autoComplete="off"
              autoCapitalize="off"
              spellCheck={false}
              className="h-14 min-w-0 flex-1 rounded-2xl bg-bg px-4 font-mono text-sm text-fg placeholder:font-sans placeholder:text-muted focus:outline-2 focus:outline-accent"
            />
            <button type="button" onClick={() => setShow(!show)} className="h-14 rounded-2xl bg-surface-2 px-4 text-sm font-bold">
              {show ? 'Ocultar' : 'Ver'}
            </button>
          </div>
          <BigButton variant="secondary" onClick={saveKey} className="mt-3">
            {saved ? 'Guardado ✓' : 'Guardar chave'}
          </BigButton>
        </Card>

        <Card>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted">Instalação</p>
          <p className="mt-2 text-lg">
            {standalone ? '✅ A app está instalada no ecrã principal.' : '⚠️ Estás a usar a app no Safari.'}
          </p>
          {!standalone && (
            <p className="mt-2 text-muted">
              Toca em Partilhar → “Adicionar ao ecrã principal”. Usa sempre a app instalada: no iOS os dados do Safari e
              da app instalada são guardados em separado.
            </p>
          )}
        </Card>
        <Card className="border border-danger/30">
          <p className="text-sm font-semibold uppercase tracking-widest text-danger">Zona de perigo</p>
          <p className="mt-2 text-base">
            Apaga todos os treinos, corridas, percursos GPS, “como me senti”, conquistas e XP. A contagem do hábito recomeça
            hoje.
          </p>
          <p className="mt-1 text-sm text-muted">
            Mantém: casa, chave do OpenRouteService, mapa do bairro, planos de treino e percursos favoritos.
          </p>
          <BigButton
            variant="danger"
            className="mt-4"
            onClick={async () => {
              if (!window.confirm('Apagar todos os dados de treino? Não dá para desfazer (a não ser que tenhas uma cópia).')) return;
              if (!window.confirm('Tens a certeza? Última confirmação.')) return;
              await resetActivity(db);
              setResetDone(true);
            }}
          >
            Apagar dados de treino
          </BigButton>
          {resetDone && (
            <p className="mt-3 rounded-2xl bg-accent/15 p-3 text-sm font-semibold text-accent" role="status">
              ✓ Dados de treino apagados. Começas hoje do zero. 💪
            </p>
          )}
        </Card>

        <p className="text-center text-xs text-muted">Arranque v{__APP_VERSION__}</p>
      </main>
    </>
  );
}
