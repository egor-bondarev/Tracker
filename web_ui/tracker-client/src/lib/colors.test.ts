import { expect, it } from 'vitest';
import { NO_CATEGORY } from './aggregate';
import { NO_CATEGORY_COLOR, categoryColors, colorOf } from './colors';

it('colors follow the category id order, not the list order', () => {
  const a = categoryColors([7, 3, 5]);
  const b = categoryColors([5, 7, 3]);
  expect(a.get('3')).toEqual(b.get('3'));
  expect(new Set([a.get('3'), a.get('5'), a.get('7')]).size).toBe(3);
  expect(colorOf(a, NO_CATEGORY)).toBe(NO_CATEGORY_COLOR);
  expect(colorOf(a, '99')).toBe(NO_CATEGORY_COLOR);
});
