import { describe, expect, it } from 'vitest';
import { formatDuration, formatTime, parseStamp, splitMatch } from './format';

describe('parseStamp', () => {
  it('reads both separators as local time', () => {
    for (const s of ['2026-11-28 09:05:07', '2026-11-28T09:05:07.123456']) {
      const d = parseStamp(s);
      expect([d.getFullYear(), d.getMonth(), d.getDate(), d.getHours(), d.getMinutes(), d.getSeconds()])
        .toEqual([2026, 10, 28, 9, 5, 7]);
    }
  });

  it('rejects anything else', () => {
    expect(() => parseStamp('28.11.2026')).toThrow();
  });
});

describe('formatDuration', () => {
  it.each([[0, '0:00'], [59, '0:00'], [60, '0:01'], [5400, '1:30'], [36000 + 61, '10:01'], [-5, '0:00']])(
    '%i s → %s', (seconds, text) => expect(formatDuration(seconds)).toBe(text));
});

it('formatTime pads', () => {
  expect(formatTime(new Date(2026, 0, 1, 7, 3))).toBe('07:03');
});

describe('splitMatch', () => {
  it('finds Cyrillic ignoring case and keeps the original text', () => {
    expect(splitMatch('Отчёт для клиента', '  ОТЧЁТ ')).toEqual(['', 'Отчёт', ' для клиента']);
  });

  it('returns null without a query or a match', () => {
    expect(splitMatch('Уборка', '')).toBeNull();
    expect(splitMatch('Уборка', 'йога')).toBeNull();
  });
});
