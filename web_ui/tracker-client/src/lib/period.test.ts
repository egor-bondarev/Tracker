import { describe, expect, it } from 'vitest';
import { type Period, canGoForward, isoDate, periodLabel, periodRange } from './period';

// Saturday, 28 November 2026.
const TODAY = new Date(2026, 10, 28, 15, 30);

const range = (p: Period) => {
  const { start, end } = periodRange(p, TODAY);
  return [isoDate(start), isoDate(end)];
};

describe('periodRange', () => {
  it.each([
    ['today', 0, ['2026-11-28', '2026-11-28']],
    ['yesterday', 0, ['2026-11-27', '2026-11-27']],
    ['today', -3, ['2026-11-25', '2026-11-25']],
    ['week', 0, ['2026-11-23', '2026-11-29']],
    ['lastweek', 0, ['2026-11-16', '2026-11-22']],
    ['week', -1, ['2026-11-16', '2026-11-22']],
    ['7d', 0, ['2026-11-22', '2026-11-28']],
    ['30d', -1, ['2026-09-30', '2026-10-29']],
    ['month', 0, ['2026-11-01', '2026-11-30']],
    ['lastmonth', 0, ['2026-10-01', '2026-10-31']],
    ['month', -11, ['2025-12-01', '2025-12-31']],
  ] as const)('%s offset %i', (kind, offset, expected) => {
    expect(range({ kind, offset })).toEqual(expected);
  });

  it('a week starts on Monday even on Sunday', () => {
    const sunday = new Date(2026, 10, 29);
    const { start, end } = periodRange({ kind: 'week', offset: 0 }, sunday);
    expect([isoDate(start), isoDate(end)]).toEqual(['2026-11-23', '2026-11-29']);
  });

  it('custom periods shift by their own length', () => {
    const custom: [string, string] = ['2026-11-10', '2026-11-14'];
    expect(range({ kind: 'custom', offset: 0, custom })).toEqual(custom);
    expect(range({ kind: 'custom', offset: -1, custom })).toEqual(['2026-11-05', '2026-11-09']);
  });

  it('custom periods across a DST change keep their length', () => {
    const custom: [string, string] = ['2026-03-27', '2026-03-30'];
    expect(range({ kind: 'custom', offset: 1, custom })).toEqual(['2026-03-31', '2026-04-03']);
  });
});

describe('canGoForward', () => {
  it('stops at today', () => {
    expect(canGoForward({ kind: 'today', offset: 0 }, TODAY)).toBe(false);
    expect(canGoForward({ kind: 'month', offset: 0 }, TODAY)).toBe(false);
    expect(canGoForward({ kind: 'yesterday', offset: 0 }, TODAY)).toBe(true);
    expect(canGoForward({ kind: 'month', offset: -1 }, TODAY)).toBe(true);
  });
});

describe('periodLabel', () => {
  it.each([
    [{ kind: 'today', offset: 0 }, 'Сегодня, 28 ноя'],
    [{ kind: 'yesterday', offset: 0 }, '27 ноя'],
    [{ kind: 'month', offset: 0 }, 'Ноябрь 2026'],
    [{ kind: '30d', offset: 0 }, '30 окт – 28 ноя'],
    [{ kind: 'month', offset: -11 }, 'Декабрь 2025'],
    [{ kind: 'week', offset: -48 }, '22 дек 2025 – 28 дек 2025'],
    [{ kind: 'custom', offset: 0, custom: ['2026-11-01', '2026-11-30'] }, 'Ноябрь 2026'],
  ] as [Period, string][])('%o → %s', (period, label) => {
    expect(periodLabel(period, TODAY)).toBe(label);
  });
});
