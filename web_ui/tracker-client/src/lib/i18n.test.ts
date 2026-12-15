import { afterEach, describe, expect, it } from 'vitest';
import { toTask } from './aggregate';
import { loadLang, setLang, t } from './i18n';
import { periodLabel } from './period';

afterEach(() => setLang('ru', undefined));

describe('language', () => {
  it('is Russian until another one is chosen, and is remembered', () => {
    const items = new Map<string, string>();
    const storage = {
      getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v),
    };
    expect(loadLang(storage)).toBe('ru');
    setLang('en', storage);
    expect(loadLang(storage)).toBe('en');
    items.set('tracker.lang', 'de');
    expect(loadLang(storage)).toBe('ru');
  });

  it('switches even when the browser blocks storage', () => {
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadLang(blocked)).toBe('ru');
    setLang('en', blocked);
    expect(t.signIn).toBe('Sign in');
  });

  it('changes period labels and the name of already loaded tasks without a category', () => {
    const today = new Date(2026, 10, 28);
    const task = toTask({
      id: 1, description: 'x', startTimestamp: '2026-11-28 09:00:00', finishTimestamp: null,
      categoryId: null, category: null,
    });
    expect(task.categoryName).toBe('Без категории');
    setLang('en', undefined);
    expect(task.categoryName).toBe('No category');
    expect(periodLabel({ kind: 'today', offset: 0 }, today)).toBe('Today, 28 Nov');
    expect(periodLabel({ kind: 'month', offset: 0 }, today)).toBe('November 2026');
  });

  it('counts tasks with the right word form', () => {
    expect([1, 2, 5, 11, 21, 112].map((n) => t.countTasks(n)))
      .toEqual(['1 задача', '2 задачи', '5 задач', '11 задач', '21 задача', '112 задач']);
    setLang('en', undefined);
    expect([1, 2].map((n) => t.countTasks(n))).toEqual(['1 task', '2 tasks']);
  });
});
