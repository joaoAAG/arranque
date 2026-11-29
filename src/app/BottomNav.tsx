import { NavLink } from 'react-router-dom';
import { GymIcon, HomeIcon, RunIcon } from '../ui/icons';

const tabs = [
  { to: '/', label: 'Início', Icon: HomeIcon, end: true },
  { to: '/gym', label: 'Gym', Icon: GymIcon, end: false },
  { to: '/running', label: 'Running', Icon: RunIcon, end: false },
] as const;

export function BottomNav() {
  return (
    <nav className="pb-safe fixed inset-x-0 bottom-0 z-20 border-t border-line bg-bg/95 backdrop-blur">
      <ul className="mx-auto flex max-w-xl">
        {tabs.map(({ to, label, Icon, end }) => (
          <li key={to} className="flex-1">
            <NavLink
              to={to}
              end={end}
              className={({ isActive }) =>
                `flex h-16 flex-col items-center justify-center gap-0.5 text-xs font-semibold uppercase tracking-wider ${
                  isActive ? 'text-accent' : 'text-muted'
                }`
              }
            >
              <Icon />
              {label}
            </NavLink>
          </li>
        ))}
      </ul>
    </nav>
  );
}
