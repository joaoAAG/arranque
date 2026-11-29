import { Outlet } from 'react-router-dom';
import { BottomNav } from './BottomNav';

export function Layout() {
  return (
    <div className="mx-auto min-h-full max-w-xl pb-28">
      <Outlet />
      <BottomNav />
    </div>
  );
}
