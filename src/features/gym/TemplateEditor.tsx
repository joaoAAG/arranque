import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { useLiveQuery } from 'dexie-react-hooks';
import { db } from '../../db/db';
import { deleteTemplate, saveTemplate } from '../../db/gym';
import type { TemplateItem } from '../../db/schema';
import { PageHeader } from '../../ui/PageHeader';
import { BigButton } from '../../ui/BigButton';
import { PlusIcon } from '../../ui/icons';
import { ExercisePicker } from './ExercisePicker';

export function TemplateEditor() {
  const { id } = useParams();
  const isNew = id === undefined;
  const navigate = useNavigate();

  const template = useLiveQuery(() => (id ? db.templates.get(id) : undefined), [id]);
  const exercises = useLiveQuery(() => db.exercises.toArray(), []);
  const byId = new Map((exercises ?? []).map((e) => [e.id, e]));

  const [name, setName] = useState('');
  const [items, setItems] = useState<TemplateItem[]>([]);
  const [loaded, setLoaded] = useState(isNew);
  const [picking, setPicking] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!loaded && template) {
      setName(template.name);
      setItems(template.items);
      setLoaded(true);
    }
  }, [template, loaded]);

  const toggle = (exerciseId: string) =>
    setItems((prev) =>
      prev.some((i) => i.exerciseId === exerciseId)
        ? prev.filter((i) => i.exerciseId !== exerciseId)
        : [...prev, { exerciseId }],
    );

  const move = (index: number, delta: -1 | 1) =>
    setItems((prev) => {
      const next = [...prev];
      const target = index + delta;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target]!, next[index]!];
      return next;
    });

  const save = async () => {
    if (!name.trim()) return setError('Dá um nome ao treino.');
    if (items.length === 0) return setError('Adiciona pelo menos um exercício.');
    await saveTemplate(db, { id, name, items });
    navigate('/gym', { replace: true });
  };

  const remove = async () => {
    if (!id || !window.confirm(`Apagar "${name}"? O histórico de sessões mantém-se.`)) return;
    await deleteTemplate(db, id);
    navigate('/gym', { replace: true });
  };

  return (
    <>
      <PageHeader back subtitle={isNew ? 'Novo treino' : 'Editar treino'} title={name.trim() || 'Sem nome'} />
      <main className="space-y-5 px-5">
        <label className="block">
          <span className="text-sm font-semibold uppercase tracking-widest text-muted">Nome</span>
          <input
            value={name}
            onChange={(e) => {
              setName(e.target.value);
              setError(null);
            }}
            placeholder="Ex.: Treino A"
            maxLength={40}
            className="mt-2 h-14 w-full rounded-2xl bg-surface px-4 text-lg text-fg placeholder:text-muted focus:outline-2 focus:outline-accent"
          />
        </label>

        <section>
          <h2 className="text-sm font-semibold uppercase tracking-widest text-muted">Exercícios ({items.length})</h2>
          <ol className="mt-2 space-y-2">
            {items.map((item, i) => (
              <li key={item.exerciseId} className="flex items-center gap-2 rounded-2xl bg-surface py-2 pr-2 pl-4">
                <span className="w-6 shrink-0 font-display text-xl font-extrabold text-muted">{i + 1}</span>
                <span className="min-w-0 flex-1 truncate text-base font-semibold">
                  {byId.get(item.exerciseId)?.name ?? item.exerciseId}
                </span>
                <IconBtn label="Subir" disabled={i === 0} onClick={() => move(i, -1)}>↑</IconBtn>
                <IconBtn label="Descer" disabled={i === items.length - 1} onClick={() => move(i, 1)}>↓</IconBtn>
                <IconBtn label="Remover" onClick={() => toggle(item.exerciseId)}>✕</IconBtn>
              </li>
            ))}
          </ol>
          <button
            type="button"
            onClick={() => {
              setPicking(true);
              setError(null);
            }}
            className="mt-2 flex min-h-14 w-full items-center justify-center gap-2 rounded-2xl border border-dashed border-line font-semibold text-muted active:bg-surface"
          >
            <PlusIcon /> Adicionar exercícios
          </button>
        </section>

        {error && <p className="font-semibold text-danger">{error}</p>}

        <BigButton onClick={save}>Guardar</BigButton>
        {!isNew && (
          <BigButton variant="ghost" onClick={remove} className="text-danger">
            Apagar treino
          </BigButton>
        )}
      </main>

      {picking && (
        <ExercisePicker selected={items.map((i) => i.exerciseId)} onToggle={toggle} onClose={() => setPicking(false)} />
      )}
    </>
  );
}

function IconBtn({
  label,
  onClick,
  disabled,
  children,
}: {
  label: string;
  onClick: () => void;
  disabled?: boolean;
  children: string;
}) {
  return (
    <button
      type="button"
      aria-label={label}
      onClick={onClick}
      disabled={disabled}
      className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-surface-2 text-lg font-bold active:bg-line disabled:opacity-25"
    >
      {children}
    </button>
  );
}
