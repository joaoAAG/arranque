import { describe, expect, it } from 'vitest';
import { dueReminders, localTime, parseTime, pickMessage, validReminders } from './schedule';

const LX = 'Europe/Lisbon';

describe('schedule', () => {
  it('local time in Lisbon, winter and summer', () => {
    expect(localTime(new Date('2026-12-01T18:30:00Z'), LX)).toEqual({ date: '2026-12-01', weekday: 1, minutes: 18 * 60 + 30 });
    expect(localTime(new Date('2026-07-01T18:30:00Z'), LX)).toMatchObject({ minutes: 19 * 60 + 30 }); // WEST = UTC+1
    expect(localTime(new Date('2026-11-29T23:30:00Z'), LX)).toMatchObject({ date: '2026-11-29', weekday: 6 });
  });

  it('due within the window on chosen weekdays, once per day', () => {
    const r = [{ days: [0, 2, 4], time: '18:30' }]; // Mon, Wed, Fri
    const mon1832 = new Date('2026-11-30T18:32:00Z');
    expect(dueReminders(r, LX, mon1832, {})).toEqual(['18:30']);
    expect(dueReminders(r, LX, mon1832, { '18:30': '2026-11-30' })).toEqual([]); // already sent today
    expect(dueReminders(r, LX, new Date('2026-11-30T18:25:00Z'), {})).toEqual([]); // too early
    expect(dueReminders(r, LX, new Date('2026-11-30T18:50:00Z'), {})).toEqual([]); // window passed
    expect(dueReminders(r, LX, new Date('2026-12-01T18:32:00Z'), {})).toEqual([]); // Tuesday
  });

  it('validation', () => {
    expect(parseTime('07:05')).toBe(425);
    expect(parseTime('24:00')).toBeNull();
    expect(validReminders([{ days: [0, 6], time: '07:00' }])).toBe(true);
    expect(validReminders([{ days: [7], time: '07:00' }])).toBe(false);
    expect(validReminders([{ days: [1], time: '7:00' }])).toBe(false);
    expect(validReminders('x')).toBe(false);
  });

  it('messages rotate and are pt-PT', () => {
    const a = pickMessage('2026-11-30');
    const b = pickMessage('2026-12-01');
    expect(a.title).not.toBe(b.title);
    expect(a.body.length).toBeGreaterThan(10);
  });
});
