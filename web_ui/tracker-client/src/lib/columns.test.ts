import { describe, expect, it } from 'vitest';
import {
  DEFAULT_LAYOUT, MAX_WIDTH, MIN_WIDTH, loadLayout, moveColumn, normalize, resizeColumn, saveLayout,
  shiftColumn, toggleColumn, visibleColumns, widthOf,
} from './columns';

describe('column layout', () => {
  it('reads saved data defensively', () => {
    expect(normalize(null)).toEqual(DEFAULT_LAYOUT);
    const layout = normalize({
      order: ['duration', 'gone', 'date', 'date'], hidden: ['time', 'nope'],
      widths: { date: 10, category: 99999, description: 'wide', gone: 300 },
    });
    // Unknown and repeated ids are dropped; columns missing from the save come back at the end.
    expect(layout.order).toEqual(['duration', 'date', 'description', 'category', 'time']);
    expect(layout.hidden).toEqual(['time']);
    expect(layout.widths).toEqual({ date: MIN_WIDTH, category: MAX_WIDTH });
    expect(normalize({ hidden: ['date', 'description', 'category', 'time', 'duration'] }).hidden).toEqual([]);
  });

  it('keeps at least one column shown', () => {
    let layout = DEFAULT_LAYOUT;
    for (const id of ['date', 'description', 'category', 'time', 'duration'] as const) {
      layout = toggleColumn(layout, id);
    }
    expect(visibleColumns(layout)).toEqual(['duration']);
    expect(visibleColumns(toggleColumn(layout, 'date'))).toEqual(['date', 'duration']);
  });

  it('moves columns by drag target and by step among the shown ones', () => {
    expect(moveColumn(DEFAULT_LAYOUT, 'duration', 'date').order)
      .toEqual(['duration', 'date', 'description', 'category', 'time']);
    expect(moveColumn(DEFAULT_LAYOUT, 'date', 'category').order)
      .toEqual(['description', 'category', 'date', 'time', 'duration']);
    const hidden = toggleColumn(DEFAULT_LAYOUT, 'description');
    // Stepping right from "date" skips the hidden description.
    expect(shiftColumn(hidden, 'date', 1).order).toEqual(['description', 'category', 'date', 'time', 'duration']);
    expect(shiftColumn(DEFAULT_LAYOUT, 'date', -1)).toBe(DEFAULT_LAYOUT);
  });

  it('clamps widths', () => {
    expect(widthOf(DEFAULT_LAYOUT, 'date')).toBe(170);
    expect(widthOf(resizeColumn(DEFAULT_LAYOUT, 'date', 20), 'date')).toBe(MIN_WIDTH);
    expect(widthOf(resizeColumn(DEFAULT_LAYOUT, 'date', 240.6), 'date')).toBe(241);
  });

  it('survives storage that is empty, damaged or blocked', () => {
    const items = new Map<string, string>();
    const storage = { getItem: (k: string) => items.get(k) ?? null, setItem: (k: string, v: string) => void items.set(k, v) };
    expect(loadLayout(storage)).toEqual(DEFAULT_LAYOUT);
    const changed = toggleColumn(DEFAULT_LAYOUT, 'time');
    saveLayout(changed, storage);
    expect(loadLayout(storage)).toEqual(changed);
    items.set('tracker.columns', '{broken');
    expect(loadLayout(storage)).toEqual(DEFAULT_LAYOUT);
    const blocked = { getItem: () => { throw new Error('blocked'); }, setItem: () => { throw new Error('blocked'); } };
    expect(loadLayout(blocked)).toEqual(DEFAULT_LAYOUT);
    expect(() => saveLayout(changed, blocked)).not.toThrow();
  });
});
