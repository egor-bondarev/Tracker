import { parseStamp } from './format';
import { t } from './i18n';

export interface RawTask {
  id: number;
  description: string;
  startTimestamp: string;
  finishTimestamp: string | null;
  categoryId: number | null;
  category: { id: number; name: string } | null;
}

export interface Task {
  id: number;
  description: string;
  start: Date;
  /** null while the task is running. */
  finish: Date | null;
  categoryKey: string;
  categoryName: string;
}

export const NO_CATEGORY = 'none';

export function categoryKey(id: number | null): string {
  return id == null ? NO_CATEGORY : String(id);
}

export function toTask(raw: RawTask): Task {
  return {
    id: raw.id,
    description: raw.description,
    start: parseStamp(raw.startTimestamp),
    finish: raw.finishTimestamp ? parseStamp(raw.finishTimestamp) : null,
    categoryKey: categoryKey(raw.category?.id ?? raw.categoryId),
    // A getter, so loaded tasks follow a language switch.
    get categoryName() { return raw.category?.name ?? t.noCategory; },
  };
}

/** A running task counts until now. */
export function durationSeconds(task: Task, now: Date): number {
  const end = task.finish ?? now;
  return Math.max(0, Math.floor((end.getTime() - task.start.getTime()) / 1000));
}

export interface CategoryTotal {
  key: string;
  name: string;
  seconds: number;
  /** Share of all time in the list, 0..1. */
  share: number;
}

export function byCategory(tasks: Task[], now: Date): CategoryTotal[] {
  const totals = new Map<string, CategoryTotal>();
  let all = 0;
  for (const task of tasks) {
    const seconds = durationSeconds(task, now);
    all += seconds;
    const entry = totals.get(task.categoryKey) ??
      { key: task.categoryKey, name: task.categoryName, seconds: 0, share: 0 };
    entry.seconds += seconds;
    totals.set(task.categoryKey, entry);
  }
  return [...totals.values()]
    .map((c) => ({ ...c, share: all ? c.seconds / all : 0 }))
    .sort((a, b) => b.seconds - a.seconds || a.name.localeCompare(b.name, 'ru'));
}

export function filterByCategories(tasks: Task[], selected: ReadonlySet<string>): Task[] {
  return selected.size ? tasks.filter((t) => selected.has(t.categoryKey)) : tasks;
}

export interface Summary {
  total: number;
  count: number;
  /** Time on Monday–Friday divided by the weekdays that have tasks. */
  perWorkday: number;
}

export function summarize(tasks: Task[], now: Date): Summary {
  let total = 0;
  let weekdayTotal = 0;
  const weekdays = new Set<string>();
  for (const task of tasks) {
    const seconds = durationSeconds(task, now);
    total += seconds;
    const wd = task.start.getDay();
    if (wd !== 0 && wd !== 6) {
      weekdayTotal += seconds;
      weekdays.add(task.start.toDateString());
    }
  }
  return { total, count: tasks.length, perWorkday: weekdays.size ? weekdayTotal / weekdays.size : 0 };
}

export type SortKey = 'date' | 'category' | 'duration';
export type SortDir = 1 | -1;

export function sortTasks(tasks: Task[], key: SortKey, dir: SortDir, now: Date): Task[] {
  const byDate = (a: Task, b: Task) => a.start.getTime() - b.start.getTime() || a.id - b.id;
  const compare = {
    date: byDate,
    category: (a: Task, b: Task) => a.categoryName.localeCompare(b.categoryName, 'ru') || byDate(a, b),
    duration: (a: Task, b: Task) => durationSeconds(a, now) - durationSeconds(b, now) || byDate(a, b),
  }[key];
  return [...tasks].sort((a, b) => compare(a, b) * dir);
}
