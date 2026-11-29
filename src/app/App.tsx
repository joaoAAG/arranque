import { HashRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Layout } from './Layout';
import { HomePage } from '../features/home/HomePage';
import { GymPage } from '../features/gym/GymPage';
import { RunningPage } from '../features/running/RunningPage';
import { SettingsPage } from '../features/settings/SettingsPage';
import { GuidedRunPage } from '../features/running/GuidedRunPage';
import { FreeRunPage } from '../features/running/FreeRunPage';
import { HomePickerPage } from '../features/settings/HomePickerPage';

// HashRouter: GitHub Pages has no SPA fallback, hashes avoid 404s on reload.
export function App() {
  return (
    <HashRouter>
      <Routes>
        {/* Full-screen, no bottom nav */}
        <Route path="running/session/:sessionId" element={<GuidedRunPage />} />
        <Route path="running/free/:activity" element={<FreeRunPage />} />
        <Route path="settings/home" element={<HomePickerPage />} />
        <Route element={<Layout />}>
          <Route index element={<HomePage />} />
          <Route path="gym/*" element={<GymPage />} />
          <Route path="running/*" element={<RunningPage />} />
          <Route path="settings" element={<SettingsPage />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
    </HashRouter>
  );
}
