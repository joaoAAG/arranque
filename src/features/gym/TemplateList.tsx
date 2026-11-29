import { Link } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { lastDoneByTemplate } from '../../db/gym';
import { formatDayLabel } from '../../domain/date';
import { PlusIcon } from '../../ui/icons';

export function TemplateList() {
  const templates = useLiveQuery(() => db.templates.filter((t) => !t.archived).sortBy('createdAt'), []);
  const lastDone = useLiveQuery(() => lastDoneByTemplate(db), []);

  return (
    <main className="space-y-4 px-5">
      {templates?.length === 0 && (
        <p className="rounded-3xl bg-surface p-5 text-muted">
          Ainda não tens treinos. Cria o primeiro escolhendo exercícios da biblioteca.
        </p>
      )}

      {templates?.map((t) => {
        const last = lastDone?.get(t.id);
        return (
          <article key={t.id} className="overflow-hidden rounded-3xl bg-surface">
            <Link to={`/gym/templates/${t.id}`} className="block p-5 pb-3 active:opacity-70">
              <div className="flex items-baseline justify-between gap-3">
                <h2 className="truncate font-display text-4xl font-extrabold uppercase">{t.name}</h2>
                <span className="shrink-0 text-sm font-semibold text-muted">Editar</span>
              </div>
              <p className="mt-1 text-muted">
                {t.items.length} exercícios · {last ? `Último: ${formatDayLabel(last).toLowerCase()}` : 'Ainda não feito'}
              </p>
            </Link>
            <div className="px-5 pb-5">
              <Link
                to={`/gym/session/${t.id}`}
                className="flex min-h-16 items-center justify-center rounded-2xl bg-gym font-display text-2xl font-extrabold uppercase tracking-wide text-accent-ink active:scale-[0.98]"
              >
                Começar
              </Link>
            </div>
          </article>
        );
      })}

      <Link
        to="/gym/templates/new"
        className="flex min-h-16 items-center justify-center gap-2 rounded-2xl border border-dashed border-line font-display text-2xl font-extrabold uppercase tracking-wide text-muted active:bg-surface"
      >
        <PlusIcon /> Novo treino
      </Link>

      <Link
        to="/gym/session/free"
        className="block py-2 text-center text-sm font-semibold text-muted underline underline-offset-4"
      >
        Registar um treino sem plano
      </Link>
    </main>
  );
}
