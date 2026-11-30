/** Reminder schedule: which reminders are due now, in the user's time zone. Pure. */

export interface Reminder {
  /** 0 = Monday … 6 = Sunday. */
  days: number[];
  /** "HH:MM", 24 h. */
  time: string;
}

export interface LocalTime {
  date: string; // YYYY-MM-DD
  weekday: number; // 0 = Monday
  minutes: number; // since midnight
}

const WEEKDAYS = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

export function localTime(now: Date, timeZone: string): LocalTime {
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', {
      timeZone,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      weekday: 'short',
      hour: '2-digit',
      minute: '2-digit',
      hourCycle: 'h23',
    })
      .formatToParts(now)
      .map((p) => [p.type, p.value]),
  );
  return {
    date: `${parts.year}-${parts.month}-${parts.day}`,
    weekday: WEEKDAYS.indexOf(parts.weekday!),
    minutes: Number(parts.hour) * 60 + Number(parts.minute),
  };
}

export function parseTime(t: string): number | null {
  const m = /^([01]\d|2[0-3]):([0-5]\d)$/.exec(t);
  return m ? Number(m[1]) * 60 + Number(m[2]) : null;
}

/**
 * Reminders due now: same weekday, time reached within the last `windowMin` minutes
 * (cron runs every 5 min), and not already sent today. Returns the slot keys to mark as sent.
 */
export function dueReminders(reminders: Reminder[], timeZone: string, now: Date, sent: Record<string, string>, windowMin = 15): string[] {
  const t = localTime(now, timeZone);
  const due: string[] = [];
  for (const r of reminders) {
    const at = parseTime(r.time);
    if (at === null || !r.days.includes(t.weekday)) continue;
    const key = `${r.time}`;
    if (sent[key] === t.date) continue;
    if (t.minutes >= at && t.minutes < at + windowMin) due.push(key);
  }
  return due;
}

export function validReminders(x: unknown): x is Reminder[] {
  return (
    Array.isArray(x) &&
    x.length <= 7 &&
    x.every(
      (r) =>
        r &&
        typeof r === 'object' &&
        parseTime((r as Reminder).time) !== null &&
        Array.isArray((r as Reminder).days) &&
        (r as Reminder).days.every((d) => Number.isInteger(d) && d >= 0 && d <= 6),
    )
  );
}

const MESSAGES = [
  ['Hora de treinar 💪', 'Aparece e já ganhaste. O resto vem com o tempo.'],
  ['Bora? 🏃', 'Só tens de começar. Os primeiros 5 minutos são os mais difíceis.'],
  ['O teu hábito está à espera ⚡', 'Um treino de cada vez. Hoje conta.'],
  ['Vamos a isso! 🔥', 'Devagar também é treino. Mexe-te um bocadinho.'],
  ['Pausa do sofá 🛋️➡️👟', 'Até uma caminhada de 10 minutos conta para a semana.'],
  ['Lembrete amigo 🙂', 'Não precisa de ser perfeito, só precisa de acontecer.'],
  ['Arranque! 🚀', 'Calça as sapatilhas. O teu eu de amanhã agradece.'],
] as const;

/** Rotates through friendly messages (no workout data is known here). */
export function pickMessage(date: string): { title: string; body: string } {
  const [y, m, d] = date.split('-').map(Number);
  const n = Math.floor(Date.UTC(y!, m! - 1, d!) / 86_400_000); // consecutive days → consecutive messages
  const [title, body] = MESSAGES[n % MESSAGES.length]!;
  return { title, body };
}
