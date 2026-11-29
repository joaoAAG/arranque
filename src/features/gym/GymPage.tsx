import { Route, Routes } from 'react-router-dom';
import { PageHeader } from '../../ui/PageHeader';
import { SegmentedTabs } from '../../ui/SegmentedTabs';
import { ExerciseLibrary } from './ExerciseLibrary';
import { ExerciseDetail } from './ExerciseDetail';
import { TemplatesPlaceholder } from './TemplatesPlaceholder';

function GymShell({ children }: { children: React.ReactNode }) {
  return (
    <>
      <PageHeader subtitle="Máquinas e básicos" title="Gym" />
      <SegmentedTabs
        tabs={[
          { to: '/gym', label: 'Treinos', end: true },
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
      <Route index element={<GymShell><TemplatesPlaceholder /></GymShell>} />
      <Route path="exercises" element={<GymShell><ExerciseLibrary /></GymShell>} />
      <Route path="exercises/:id" element={<ExerciseDetail />} />
    </Routes>
  );
}
