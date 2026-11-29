import { C25K_PLAN, PLAN_WEEKS, WEEK_TAGLINES, type PlanSession } from '../../data/c25k';

interface Props {
  completed: ReadonlySet<string>;
  currentId: string | null;
  onSelect: (session: PlanSession) => void;
}

// Layout (SVG user units; scales to the screen width).
const W = 340;
const ROW = 124;
const TOP = 16;
const NODE_R = 24;
const XS = [70, 170, 270];
const FINISH_H = 120;

interface Node {
  session: PlanSession;
  x: number;
  y: number;
}

function layout(): Node[] {
  return C25K_PLAN.map((session) => {
    const w = session.week - 1;
    const col = w % 2 === 0 ? session.day - 1 : 3 - session.day; // snake: L→R, then R→L
    return { session, x: XS[col]!, y: TOP + w * ROW + 78 };
  });
}

/** Path between two consecutive nodes: straight on the same row, a U-turn between rows. */
function link(a: Node, b: Node): string {
  if (a.y === b.y) return `M${a.x},${a.y} L${b.x},${b.y}`;
  const out = a.x > W / 2 ? 52 : -52;
  return `M${a.x},${a.y} C${a.x + out},${a.y} ${b.x + out},${b.y} ${b.x},${b.y}`;
}

/** Snake-shaped trail of all 27 sessions, from the couch to the 5K flag. */
export function TrailMap({ completed, currentId, onSelect }: Props) {
  const nodes = layout();
  const last = nodes.at(-1)!;
  const height = TOP + PLAN_WEEKS * ROW + FINISH_H;
  const finishY = last.y + 92;
  const allDone = currentId === null;

  return (
    <svg viewBox={`0 0 ${W} ${height}`} className="w-full select-none" role="list" aria-label="Plano Couch to 5K">
      {/* Week titles */}
      {Array.from({ length: PLAN_WEEKS }, (_, w) => {
        const y = TOP + w * ROW + 26;
        const weekDone = [1, 2, 3].every((d) => completed.has(`w${w + 1}d${d}`));
        return (
          <g key={w}>
            <text x={20} y={y} className="fill-fg font-display text-[22px] font-extrabold uppercase">
              Semana {w + 1} {weekDone ? '✓' : ''}
            </text>
            <text x={20} y={y + 18} className="fill-muted text-[12px]">
              {WEEK_TAGLINES[w]}
            </text>
          </g>
        );
      })}

      {/* Trail */}
      {nodes.slice(1).map((b, i) => {
        const a = nodes[i]!;
        const done = completed.has(a.session.id) && completed.has(b.session.id);
        return (
          <path
            key={b.session.id}
            d={link(a, b)}
            fill="none"
            strokeLinecap="round"
            className={done ? 'stroke-accent' : 'stroke-line'}
            strokeWidth={done ? 6 : 4}
            strokeDasharray={done ? undefined : '2 10'}
          />
        );
      })}
      <path
        d={`M${last.x},${last.y} C${last.x + 52},${last.y} ${W / 2 + 60},${finishY} ${W / 2},${finishY}`}
        fill="none"
        strokeLinecap="round"
        className={allDone ? 'stroke-accent' : 'stroke-line'}
        strokeWidth={allDone ? 6 : 4}
        strokeDasharray={allDone ? undefined : '2 10'}
      />

      {/* Start: the couch */}
      <text x={nodes[0]!.x - 62} y={nodes[0]!.y + 9} className="text-[26px]" aria-hidden>
        🛋️
      </text>

      {/* Session nodes */}
      {nodes.map(({ session, x, y }) => {
        const done = completed.has(session.id);
        const current = session.id === currentId;
        const label = `${session.title}${done ? ', feita' : current ? ', próxima' : ''}`;
        return (
          <g
            key={session.id}
            role="listitem"
            aria-label={label}
            tabIndex={0}
            className="cursor-pointer outline-none"
            onClick={() => onSelect(session)}
            onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && onSelect(session)}
          >
            <circle cx={x} cy={y} r={NODE_R + 12} fill="transparent" />
            {current && (
              <circle
                cx={x}
                cy={y}
                r={NODE_R}
                className="fill-accent/40 animate-[pulse-ring_1.6s_ease-out_infinite]"
                style={{ transformOrigin: 'center', transformBox: 'fill-box' }}
              />
            )}
            <circle
              cx={x}
              cy={y}
              r={NODE_R}
              className={done ? 'fill-accent' : current ? 'fill-bg stroke-accent' : 'fill-surface stroke-line'}
              strokeWidth={current ? 4 : 2}
            />
            <text
              x={x}
              y={y + 7}
              textAnchor="middle"
              className={`font-display text-[20px] font-extrabold ${done ? 'fill-accent-ink' : current ? 'fill-accent' : 'fill-muted'}`}
            >
              {done ? '✓' : session.day}
            </text>
            {current && (
              <text
                x={x}
                y={y - NODE_R - 8}
                textAnchor="middle"
                className="animate-[bob_700ms_ease-in-out_infinite] text-[26px]"
                style={{ transformBox: 'fill-box' }}
                aria-hidden
              >
                🏃
              </text>
            )}
          </g>
        );
      })}

      {/* Finish */}
      <g aria-label="Meta: 30 minutos a correr">
        <circle cx={W / 2} cy={finishY} r={34} className={allDone ? 'fill-accent' : 'fill-surface stroke-line'} strokeWidth={2} />
        <text x={W / 2} y={finishY + 10} textAnchor="middle" className="text-[30px]">
          🏁
        </text>
        <text x={W / 2} y={finishY + 58} textAnchor="middle" className="fill-fg font-display text-[18px] font-extrabold uppercase">
          5K · 30 min a correr
        </text>
      </g>
    </svg>
  );
}
