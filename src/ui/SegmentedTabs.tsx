import { NavLink } from 'react-router-dom';

interface Tab {
  to: string;
  label: string;
  end?: boolean;
}

export function SegmentedTabs({ tabs }: { tabs: Tab[] }) {
  return (
    <div className="mx-5 mb-4 flex rounded-2xl bg-surface p-1">
      {tabs.map((t) => (
        <NavLink
          key={t.to}
          to={t.to}
          end={t.end}
          replace
          className={({ isActive }) =>
            `flex h-12 flex-1 items-center justify-center rounded-xl text-sm font-semibold uppercase tracking-wider transition ${
              isActive ? 'bg-surface-2 text-fg' : 'text-muted'
            }`
          }
        >
          {t.label}
        </NavLink>
      ))}
    </div>
  );
}
