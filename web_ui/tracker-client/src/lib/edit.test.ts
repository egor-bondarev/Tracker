import { describe, expect, it } from 'vitest';
import { NO_CATEGORY, type Task } from './aggregate';
import { type TaskForm, changesOf, checkForm, formOf, isTime, overlapping } from './edit';

const at = (h: number, m = 0, s = 0) => new Date(2026, 11, 16, h, m, s);
const NOW = at(18);

function task(id: number, start: Date, finish: Date | null, categoryKey = '1'): Task {
  return { id, description: 'Отчёт', start, finish, categoryKey, categoryName: 'Работа' };
}

const DONE = task(1, at(10, 0, 40), at(11, 0, 20));
const edited = (changes: Partial<TaskForm>, base = DONE) => ({ ...formOf(base), ...changes });

describe('isTime', () => {
  it.each([
    ['2026-12-16T10:30', true], ['', false], ['10:30', false], ['16.12.2026 10:30', false],
    ['0026-12-16T10:30', false], ['12026-12-16T10:30', false],
  ])('%j → %s', (value, ok) => expect(isTime(value)).toBe(ok));
});

describe('checkForm', () => {
  it('accepts an untouched task, finished or running', () => {
    expect(checkForm(formOf(DONE), false)).toEqual({});
    expect(checkForm(formOf(task(1, at(10), null)), true)).toEqual({});
  });

  it('names the field that is wrong', () => {
    expect(checkForm(edited({ description: '  ' }), false)).toEqual({ description: 'noDescription' });
    expect(checkForm(edited({ start: '' }), false)).toEqual({ start: 'badTime' });
    expect(checkForm(edited({ finish: '' }), false)).toEqual({ finish: 'badTime' });
    expect(checkForm(edited({ finish: '2026-12-16T09:59' }), false)).toEqual({ finish: 'finishBeforeStart' });
  });

  it('allows a task that starts and finishes in the same minute', () => {
    expect(checkForm(edited({ finish: '2026-12-16T10:00' }), false)).toEqual({});
  });
});

describe('changesOf', () => {
  it('sends only what was edited', () => {
    expect(changesOf(DONE, formOf(DONE))).toEqual({});
    expect(changesOf(DONE, edited({ description: ' Созвон ' }))).toEqual({ description: 'Созвон' });
    expect(changesOf(DONE, edited({ categoryKey: '2' }))).toEqual({ category_id: 2 });
    expect(changesOf(DONE, edited({ categoryKey: NO_CATEGORY }))).toEqual({ category_id: null });
  });

  it('sends both times when one changes', () => {
    expect(changesOf(DONE, edited({ finish: '2026-12-16T10:00' })))
      .toEqual({ start_timestamp: '2026-12-16T10:00', finish_timestamp: '2026-12-16T10:00' });
  });

  it('keeps a running task running', () => {
    const running = task(1, at(10), null);
    expect(changesOf(running, edited({ start: '2026-12-16T09:00' }, running)))
      .toEqual({ start_timestamp: '2026-12-16T09:00' });
  });
});

describe('overlapping', () => {
  const ids = (others: Task[], form = formOf(DONE)) => overlapping(others, 1, form, NOW).map((t) => t.id);

  it('finds tasks that share time, not the edited one or its neighbours', () => {
    expect(ids([
      DONE, task(2, at(9), at(10, 0, 50)), task(3, at(11, 0, 5), at(12)),
      task(4, at(10, 30), at(12)), task(5, at(9), at(12)), task(6, at(10, 20), at(10, 20)),
    ])).toEqual([4, 5, 6]);
  });

  it('counts running tasks until now', () => {
    expect(ids([task(2, at(9), null)])).toEqual([2]);
    expect(ids([task(2, at(17), at(17, 30))], formOf(task(1, at(16), null)))).toEqual([2]);
  });
});
