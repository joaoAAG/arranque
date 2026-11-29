import { PageHeader } from '../../ui/PageHeader';
import { Card } from '../../ui/Card';

export function GymPage() {
  return (
    <>
      <PageHeader subtitle="Máquinas e básicos" title="Gym" />
      <main className="space-y-4 px-5">
        <Card className="border-l-4 border-gym">
          <p className="font-display text-3xl font-extrabold uppercase">Os teus treinos</p>
          <p className="mt-1 text-muted">Em construção: biblioteca de exercícios e treinos no próximo passo.</p>
        </Card>
      </main>
    </>
  );
}
