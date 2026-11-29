// Period presets of the date picker. Dates are local calendar days.

export type PeriodKind =
  | 'today' | 'yesterday' | 'week' | 'lastweek' | '7d'
  | 'month' | 'lastmonth' | '30d' | 'custom';

export interface Period {
  kind: PeriodKind;
  /** Steps back (negative) or forward from the preset, made by the ‹ › arrows. */
  offset: number;
  /** For 'custom': first and last day, YYYY-MM-DD. */
  custom?: [string, string];
}

export interface Range {
  start: Date;
  end: Date;
}

export const PRESETS: { kind: PeriodKind; title: string; key?: string }[][] = [
  [{ kind: 'today', title: 'Сегодня', key: 'T' }, { kind: 'yesterday', title: 'Вчера', key: 'Y' }],
  [{ kind: 'week', title: 'Эта неделя', key: 'W' }, { kind: 'lastweek', title: 'Прошлая неделя' },
    { kind: '7d', title: 'Последние 7 дней', key: '7' }],
  [{ kind: 'month', title: 'Этот месяц', key: 'M' }, { kind: 'lastmonth', title: 'Прошлый месяц' },
    { kind: '30d', title: 'Последние 30 дней', key: '3' }],
];

const MONTHS = ['янв', 'фев', 'мар', 'апр', 'мая', 'июн', 'июл', 'авг', 'сен', 'окт', 'ноя', 'дек'];
const MONTH_NAMES = ['Январь', 'Февраль', 'Март', 'Апрель', 'Май', 'Июнь', 'Июль', 'Август',
  'Сентябрь', 'Октябрь', 'Ноябрь', 'Декабрь'];

export function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

function addDays(d: Date, days: number): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate() + days);
}

export function isoDate(d: Date): string {
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

export function parseIsoDate(s: string): Date {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d);
}

function daysBetween(a: Date, b: Date): number {
  // Round: a day across a DST change is 23 or 25 hours long.
  return Math.round((startOfDay(b).getTime() - startOfDay(a).getTime()) / 86_400_000);
}

export function periodRange(period: Period, today: Date): Range {
  const day = startOfDay(today);
  const o = period.offset;
  switch (period.kind) {
    case 'today':
    case 'yesterday': {
      const d = addDays(day, (period.kind === 'yesterday' ? -1 : 0) + o);
      return { start: d, end: d };
    }
    case 'week':
    case 'lastweek': {
      const monday = addDays(day, -((day.getDay() + 6) % 7) + (period.kind === 'lastweek' ? -7 : 0) + o * 7);
      return { start: monday, end: addDays(monday, 6) };
    }
    case 'month':
    case 'lastmonth': {
      const start = new Date(day.getFullYear(), day.getMonth() + (period.kind === 'lastmonth' ? -1 : 0) + o, 1);
      return { start, end: new Date(start.getFullYear(), start.getMonth() + 1, 0) };
    }
    case '7d':
    case '30d': {
      const n = period.kind === '7d' ? 7 : 30;
      const end = addDays(day, o * n);
      return { start: addDays(end, 1 - n), end };
    }
    case 'custom': {
      const [from, to] = period.custom ?? [isoDate(day), isoDate(day)];
      const start = parseIsoDate(from);
      const end = parseIsoDate(to);
      const length = daysBetween(start, end) + 1;
      return { start: addDays(start, o * length), end: addDays(end, o * length) };
    }
  }
}

/** The › arrow is disabled once the period reaches today. */
export function canGoForward(period: Period, today: Date): boolean {
  return periodRange(period, today).end < startOfDay(today);
}

export function formatDay(d: Date): string {
  return `${d.getDate()} ${MONTHS[d.getMonth()]}`;
}

export function periodLabel(period: Period, today: Date): string {
  const { start, end } = periodRange(period, today);
  const sameYear = start.getFullYear() === end.getFullYear() && end.getFullYear() === today.getFullYear();
  const day = (d: Date) => formatDay(d) + (sameYear ? '' : ` ${d.getFullYear()}`);
  if (start.getTime() === end.getTime()) {
    return (start.getTime() === startOfDay(today).getTime() ? 'Сегодня, ' : '') + day(start);
  }
  const wholeMonth = start.getDate() === 1 && end.getMonth() === start.getMonth() &&
    end.getFullYear() === start.getFullYear() && addDays(end, 1).getDate() === 1;
  if (wholeMonth) return `${MONTH_NAMES[start.getMonth()]} ${start.getFullYear()}`;
  return `${day(start)} – ${day(end)}`;
}
