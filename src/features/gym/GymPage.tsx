import type { ReactNode } from 'react';
import { Route, Routes } from 'react-router-dom';
import { PageHeader } from '../../ui/PageHeader';
import { SegmentedTabs } from '../../ui/SegmentedTabs';
import { ExerciseLibrary } from './ExerciseLibrary';
import { ExerciseDetail } from './ExerciseDetail';
import { TemplateList } from './TemplateList';
import { TemplateEditor } from './TemplateEditor';
import { GymSessionPage } from './GymSessionPage';
import { GymHistory } from './GymHistory';
import { GymHistoryDetail } from './GymHistoryDetail';

function GymShell({ children }: { children: ReactNode }) {
  return (
    <>
      <PageHeader subtitle="Máquinas e básicos" title="Gym" />
      <SegmentedTabs
        tabs={[
          { to: '/gym', label: 'Treinos', end: true },
          { to: '/gym/history', label: 'Histórico', end: true },
          { to: '/gym/exercises', label: 'Exercícios', end: true },
        ]}
      />
      {children}
    </>
  );
}

export function GymPage() {
  return (
    <Routes>
      <Route index element={<GymShell><TemplateList /></GymShell>} />
      <Route path="history" element={<GymShell><GymHistory /></GymShell>} />
      <Route path="exercises" element={<GymShell><ExerciseLibrary /></GymShell>} />
      <Route path="exercises/:id" element={<ExerciseDetail />} />
      <Route path="history/:workoutId" element={<GymHistoryDetail />} />
      <Route path="templates/new" element={<TemplateEditor />} />
      <Route path="templates/:id" element={<TemplateEditor />} />
      <Route path="session/:templateId" element={<GymSessionPage />} />
    </Routes>
  );
}
