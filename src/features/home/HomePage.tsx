import { useState } from 'react';
import { Link } from 'react-router-dom';
import { PageHeader } from '../../ui/PageHeader';
import { BigButton } from '../../ui/BigButton';
import { SettingsIcon } from '../../ui/icons';
import { useToast } from '../../ui/Toast';
import { useProgress } from './useProgress';
import { WeekGoalCard } from './WeekGoalCard';
import { StatsRow } from './StatsRow';
import { Heatmap } from './Heatmap';
import { WeeklyCharts } from './WeeklyCharts';
import { FeelingsCard } from './FeelingsCard';
import { AchievementsGrid } from './AchievementsGrid';
import { QuickLogSheet } from './QuickLogSheet';
import { Celebration } from './Celebration';

const GREETINGS = ['Bora lá', 'Olá, campeão', 'Hoje conta', 'Um passo de cada vez', 'Aparece e já ganhaste'];

export function HomePage() {
  const progress = useProgress();
  const [logging, setLogging] = useState(false);
  const toast = useToast();
  const greeting = GREETINGS[new Date().getDate() % GREETINGS.length]!;

  return (
    <>
      <PageHeader
        subtitle={greeting}
        title="Arranque"
        action={
          <Link to="/settings" aria-label="Definições" className="flex size-12 items-center justify-center rounded-full text-muted active:bg-surface">
            <SettingsIcon />
          </Link>
        }
      />
      <main className="space-y-4 px-5">
        {progress ? (
          <>
            <WeekGoalCard week={progress.currentWeek} workouts={progress.workouts} />
            <BigButton onClick={() => setLogging(true)}>+ Registar treino</BigButton>
            <StatsRow streak={progress.streak} best={progress.stats.bestStreak} level={progress.level} xp={progress.xp.total} />
            <Heatmap workouts={progress.workouts} />
            <WeeklyCharts weeks={progress.stats.weeks} workouts={progress.workouts} />
            <FeelingsCard weeks={progress.stats.weeks} workouts={progress.workouts} />
            <AchievementsGrid unlocked={progress.unlocked} />
            <p className="pb-2 text-center text-xs text-muted">
              O XP premeia a consistência: cada dia de treino, cada semana cumprida e cada regresso contam o mesmo, seja 20 min
              ou 1 hora.
            </p>
          </>
        ) : (
          <div className="h-64 animate-pulse rounded-[2rem] bg-surface" />
        )}
      </main>
      {logging && <QuickLogSheet onClose={() => setLogging(false)} onLogged={() => toast.show('✓ Treino registado. Boa! 💪')} />}
      <Celebration trigger={progress?.xp.total} />
      {toast.node}
    </>
  );
}
