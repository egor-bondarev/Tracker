import { describe, expect, it } from 'vitest';
import { stringsFor } from './i18n';
import { DEFAULT_SETTINGS, type Lang } from './types';

describe('stringsFor', () => {
  it('is Russian by default and for an unknown value in settings.json', () => {
    expect(stringsFor(DEFAULT_SETTINGS.language).settings).toBe('Настройки');
    expect(stringsFor('de' as Lang).settings).toBe('Настройки');
    expect(stringsFor('en').settings).toBe('Settings');
  });

  it('counts records with the right word form', () => {
    expect([1, 3, 5, 11, 21].map((n) => stringsFor('ru').unsent(n))).toEqual([
      '1 запись не отправлено', '3 записи не отправлено', '5 записей не отправлено',
      '11 записей не отправлено', '21 запись не отправлено',
    ]);
    expect([1, 2].map((n) => stringsFor('en').unsent(n))).toEqual(['1 record not sent', '2 records not sent']);
  });
});
