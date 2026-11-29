import { PageHeader } from '../../ui/PageHeader';
import { Card } from '../../ui/Card';

export function RunningPage() {
  return (
    <>
      <PageHeader subtitle="Couch to 5K" title="Running" />
      <main className="space-y-4 px-5">
        <Card className="border-l-4 border-run">
          <p className="font-display text-3xl font-extrabold uppercase">Semana 1 · Sessão 1</p>
          <p className="mt-1 text-muted">Em construção: plano guiado com voz e GPS.</p>
        </Card>
      </main>
    </>
  );
}
