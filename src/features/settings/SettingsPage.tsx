import { PageHeader } from '../../ui/PageHeader';
import { Card } from '../../ui/Card';

export function SettingsPage() {
  const standalone =
    window.matchMedia('(display-mode: standalone)').matches ||
    (navigator as Navigator & { standalone?: boolean }).standalone === true;

  return (
    <>
      <PageHeader back title="Definições" />
      <main className="space-y-4 px-5">
        <Card>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted">Instalação</p>
          <p className="mt-2 text-lg">
            {standalone ? '✅ A app está instalada no ecrã principal.' : '⚠️ Estás a usar a app no Safari.'}
          </p>
          {!standalone && (
            <p className="mt-2 text-muted">
              Toca em Partilhar → “Adicionar ao ecrã principal”. Usa sempre a app instalada: no iOS os dados do
              Safari e da app instalada são guardados em separado.
            </p>
          )}
        </Card>
        <p className="text-center text-xs text-muted">Arranque v{__APP_VERSION__}</p>
      </main>
    </>
  );
}
