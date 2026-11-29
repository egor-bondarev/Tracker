import { describe, expect, it } from 'vitest';
import {
  NO_CATEGORY, type RawTask, byCategory, durationSeconds, filterByCategories, sortTasks, summarize, toTask,
} from './aggregate';

const NOW = new Date(2026, 10, 27, 12, 0);
let nextId = 1;

function task(start: string, minutes: number | null, category?: [number, string], description = 'x') {
  const [d, t] = start.split(' ');
  const begin = new Date(`${d}T${t}:00`);
  const finish = minutes == null ? null : new Date(begin.getTime() + minutes * 60_000);
  const stamp = (x: Date) =>
    `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')} ` +
    `${String(x.getHours()).padStart(2, '0')}:${String(x.getMinutes()).padStart(2, '0')}:00`;
  const raw: RawTask = {
    id: nextId++, description, startTimestamp: stamp(begin), finishTimestamp: finish && stamp(finish),
    categoryId: category?.[0] ?? null, category: category ? { id: category[0], name: category[1] } : null,
  };
  return toTask(raw);
}

const WORK: [number, string] = [1, 'Работа'];
const HOME: [number, string] = [2, 'Дом'];

describe('toTask', () => {
  it('maps missing categories to one key', () => {
    const t = task('2026-11-27 09:00', 30);
    expect([t.categoryKey, t.categoryName]).toEqual([NO_CATEGORY, 'Без категории']);
    expect(task('2026-11-27 09:00', 30, WORK).categoryKey).toBe('1');
  });
});

describe('durationSeconds', () => {
  it('counts a running task until now', () => {
    expect(durationSeconds(task('2026-11-27 11:15', null), NOW)).toBe(45 * 60);
    expect(durationSeconds(task('2026-11-27 09:00', 90), NOW)).toBe(90 * 60);
  });
});

describe('byCategory', () => {
  it('sums, sorts by time and gives shares', () => {
    const totals = byCategory([
      task('2026-11-26 09:00', 90, HOME), task('2026-11-26 10:00', 120, WORK),
      task('2026-11-27 09:00', 90, WORK), task('2026-11-27 10:00', 60),
    ], NOW);
    expect(totals.map((c) => [c.name, c.seconds / 60, Math.round(c.share * 100) / 100])).toEqual([
      ['Работа', 210, 0.58], ['Дом', 90, 0.25], ['Без категории', 60, 0.17],
    ]);
  });

  it('is empty without tasks', () => {
    expect(byCategory([], NOW)).toEqual([]);
  });
});

describe('filterByCategories', () => {
  const tasks = [task('2026-11-27 09:00', 5, WORK), task('2026-11-27 10:00', 5, HOME), task('2026-11-27 11:00', 5)];

  it('keeps everything without a selection', () => {
    expect(filterByCategories(tasks, new Set())).toHaveLength(3);
  });

  it('keeps any of the selected categories, including no category', () => {
    expect(filterByCategories(tasks, new Set(['1', NO_CATEGORY])).map((t) => t.categoryName))
      .toEqual(['Работа', 'Без категории']);
  });
});

describe('summarize', () => {
  it('averages over weekdays that have tasks only', () => {
    // Thursday 26th: 3 h, Friday 27th: 1 h, Saturday 28th: 2 h.
    const s = summarize([
      task('2026-11-26 09:00', 120), task('2026-11-26 13:00', 60),
      task('2026-11-27 09:00', 60), task('2026-11-28 09:00', 120),
    ], NOW);
    expect(s).toEqual({ total: 6 * 3600, count: 4, perWorkday: 2 * 3600 });
  });

  it('is zero without weekday tasks', () => {
    expect(summarize([task('2026-11-28 09:00', 60)], NOW).perWorkday).toBe(0);
  });
});

describe('sortTasks', () => {
  const a = task('2026-11-25 09:00', 30, WORK, 'a');
  const b = task('2026-11-26 09:00', 10, HOME, 'b');
  const c = task('2026-11-27 09:00', 60, WORK, 'c');
  const order = (key: 'date' | 'category' | 'duration', dir: 1 | -1) =>
    sortTasks([b, c, a], key, dir, NOW).map((t) => t.description).join('');

  it('sorts by date, category and duration in both directions', () => {
    expect(order('date', -1)).toBe('cba');
    expect(order('date', 1)).toBe('abc');
    expect(order('category', 1)).toBe('bac');
    expect(order('duration', -1)).toBe('cab');
  });
});
