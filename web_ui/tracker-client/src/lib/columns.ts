/** Task table columns: which are shown, in what order and how wide. Kept in this browser. */

export type ColumnId = 'date' | 'description' | 'category' | 'time' | 'duration';

export interface Column {
  id: ColumnId;
  label: string;
  /** Width in pixels until the user drags it. */
  width: number;
}

export const COLUMNS: readonly Column[] = [
  { id: 'date', label: 'Дата', width: 170 },
  { id: 'description', label: 'Описание', width: 350 },
  { id: 'category', label: 'Категория', width: 200 },
  { id: 'time', label: 'Время', width: 150 },
  { id: 'duration', label: 'Длительность', width: 130 },
];

export const MIN_WIDTH = 60;
export const MAX_WIDTH = 1200;

export interface ColumnLayout {
  order: ColumnId[];
  hidden: ColumnId[];
  widths: Partial<Record<ColumnId, number>>;
}

export const DEFAULT_LAYOUT: ColumnLayout = { order: COLUMNS.map((c) => c.id), hidden: [], widths: {} };

const IDS = new Set<string>(COLUMNS.map((c) => c.id));
const isId = (value: unknown): value is ColumnId => typeof value === 'string' && IDS.has(value);
const clamp = (width: number) => Math.round(Math.min(MAX_WIDTH, Math.max(MIN_WIDTH, width)));

/** A layout from saved data: unknown columns are dropped, new ones are added at the end. */
export function normalize(raw: unknown): ColumnLayout {
  if (!raw || typeof raw !== 'object') return DEFAULT_LAYOUT;
  const data = raw as Record<string, unknown>;
  const saved = Array.isArray(data.order) ? data.order.filter(isId) : [];
  const order = [...new Set(saved)];
  for (const column of COLUMNS) if (!order.includes(column.id)) order.push(column.id);
  let hidden = Array.isArray(data.hidden) ? [...new Set(data.hidden.filter(isId))] : [];
  if (hidden.length >= order.length) hidden = [];
  const widths: ColumnLayout['widths'] = {};
  if (data.widths && typeof data.widths === 'object') {
    for (const [id, width] of Object.entries(data.widths as Record<string, unknown>)) {
      if (isId(id) && typeof width === 'number' && Number.isFinite(width)) widths[id] = clamp(width);
    }
  }
  return { order, hidden, widths };
}

export function widthOf(layout: ColumnLayout, id: ColumnId): number {
  return layout.widths[id] ?? COLUMNS.find((c) => c.id === id)!.width;
}

export function visibleColumns(layout: ColumnLayout): ColumnId[] {
  return layout.order.filter((id) => !layout.hidden.includes(id));
}

/** Shows or hides a column; the last shown one stays. */
export function toggleColumn(layout: ColumnLayout, id: ColumnId): ColumnLayout {
  if (layout.hidden.includes(id)) return { ...layout, hidden: layout.hidden.filter((h) => h !== id) };
  if (visibleColumns(layout).length <= 1) return layout;
  return { ...layout, hidden: [...layout.hidden, id] };
}

/** Puts `id` at the place of `target` (before it when moving left, after it when moving right). */
export function moveColumn(layout: ColumnLayout, id: ColumnId, target: ColumnId): ColumnLayout {
  const from = layout.order.indexOf(id);
  const to = layout.order.indexOf(target);
  if (from < 0 || to < 0 || from === to) return layout;
  const order = [...layout.order];
  order.splice(from, 1);
  order.splice(to, 0, id);
  return { ...layout, order };
}

/** Moves a column one place left (-1) or right (+1) among the shown ones. */
export function shiftColumn(layout: ColumnLayout, id: ColumnId, step: -1 | 1): ColumnLayout {
  const shown = visibleColumns(layout);
  const target = shown[shown.indexOf(id) + step];
  return target ? moveColumn(layout, id, target) : layout;
}

export function resizeColumn(layout: ColumnLayout, id: ColumnId, width: number): ColumnLayout {
  return { ...layout, widths: { ...layout.widths, [id]: clamp(width) } };
}

const KEY = 'tracker.columns';

export function loadLayout(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): ColumnLayout {
  try {
    const text = storage?.getItem(KEY);
    return text ? normalize(JSON.parse(text)) : DEFAULT_LAYOUT;
  } catch {
    // Blocked storage or a damaged value: start from the default columns.
    return DEFAULT_LAYOUT;
  }
}

export function saveLayout(layout: ColumnLayout, storage: Pick<Storage, 'setItem'> | undefined = globalThis.localStorage) {
  try {
    storage?.setItem(KEY, JSON.stringify(layout));
  } catch {
    // Not remembered; the page still uses the layout.
  }
}
