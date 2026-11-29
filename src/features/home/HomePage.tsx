import { Link } from 'react-router-dom';
import { PageHeader } from '../../ui/PageHeader';
import { Card } from '../../ui/Card';
import { BigButton } from '../../ui/BigButton';
import { SettingsIcon } from '../../ui/icons';

export function HomePage() {
  return (
    <>
      <PageHeader
        subtitle="Esta semana"
        title="Arranque"
        action={
          <Link to="/settings" aria-label="Definições" className="flex size-12 items-center justify-center rounded-full text-muted active:bg-surface">
            <SettingsIcon />
          </Link>
        }
      />
      <main className="space-y-4 px-5">
        <Card>
          <p className="text-sm font-semibold uppercase tracking-widest text-muted">Meta semanal</p>
          <p className="mt-1 font-display text-7xl font-extrabold leading-none">
            0<span className="text-muted">/4</span>
          </p>
          <p className="mt-2 text-muted">treinos. Qualquer dia serve.</p>
        </Card>
        <BigButton disabled>Registar treino</BigButton>
        <p className="text-center text-sm text-muted">Em construção: o painel do hábito chega num próximo passo.</p>
      </main>
    </>
  );
}
