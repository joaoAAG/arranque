import type { ReactNode } from 'react';
import { useNavigate } from 'react-router-dom';
import { BackIcon } from './icons';

interface Props {
  title: string;
  subtitle?: string;
  back?: boolean;
  action?: ReactNode;
}

export function PageHeader({ title, subtitle, back, action }: Props) {
  const navigate = useNavigate();
  return (
    <header className="pt-safe flex items-end justify-between gap-3 px-5 pb-4">
      <div className="flex min-w-0 items-center gap-2">
        {back && (
          <button
            type="button"
            aria-label="Voltar"
            onClick={() => navigate(-1)}
            className="-ml-2 flex size-12 items-center justify-center rounded-full active:bg-surface"
          >
            <BackIcon />
          </button>
        )}
        <div className="min-w-0">
          {subtitle && <p className="text-sm font-semibold uppercase tracking-widest text-muted">{subtitle}</p>}
          <h1
            className={`font-display font-extrabold uppercase leading-none text-balance [overflow-wrap:anywhere] ${
              title.length > 14 ? 'text-4xl' : 'text-5xl'
            }`}
          >
            {title}
          </h1>
        </div>
      </div>
      {action}
    </header>
  );
}
