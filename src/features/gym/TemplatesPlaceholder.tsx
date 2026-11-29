import { Link } from 'react-router-dom';
import { Card } from '../../ui/Card';

export function TemplatesPlaceholder() {
  return (
    <main className="space-y-4 px-5">
      <Card className="border-l-4 border-gym">
        <p className="font-display text-3xl font-extrabold uppercase">Os teus treinos</p>
        <p className="mt-1 text-muted">
          Em construção: no próximo passo vais montar o Treino A e o Treino B. Por agora explora a{' '}
          <Link to="/gym/exercises" replace className="font-semibold text-accent underline">
            biblioteca de exercícios
          </Link>
          .
        </p>
      </Card>
    </main>
  );
}
