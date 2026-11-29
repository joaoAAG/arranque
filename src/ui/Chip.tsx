interface Props {
  active: boolean;
  onClick: () => void;
  children: string;
}

export function Chip({ active, onClick, children }: Props) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`h-10 shrink-0 rounded-full px-4 text-sm font-semibold transition ${
        active ? 'bg-accent text-accent-ink' : 'bg-surface text-muted active:bg-surface-2'
      }`}
    >
      {children}
    </button>
  );
}
