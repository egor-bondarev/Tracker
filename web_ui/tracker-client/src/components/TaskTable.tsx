import { useCallback, useRef, useState } from 'react';
import { type SortDir, type SortKey, type Task, durationSeconds } from '../lib/aggregate';
import { type CategoryColor, colorOf } from '../lib/colors';
import {
  type ColumnId, type ColumnLayout, loadLayout, moveColumn, resizeColumn,
  saveLayout, shiftColumn, toggleColumn, visibleColumns, widthOf,
} from '../lib/columns';
import { formatDuration, formatTime, splitMatch } from '../lib/format';
import { t } from '../lib/i18n';
import { formatDay } from '../lib/period';
import { Icon } from './Icon';
import { useDismiss } from './useDismiss';

interface Props {
  tasks: Task[];
  total: number;
  shown: number;
  now: Date;
  colors: Map<string, CategoryColor>;
  sort: { key: SortKey; dir: SortDir };
  onSort: (key: SortKey) => void;
  search: string;
  /** The text the shown rows were found with, used for highlighting. */
  highlight: string;
  searching: boolean;
  onSearch: (text: string) => void;
  onEdit: (task: Task) => void;
  onMore: () => void;
}

type Sort = { key: SortKey; dir: SortDir };

/** Room for the edit button at the right edge. */
const ACTION_WIDTH = 44;
/** Columns whose values line up on the right. */
const NUMERIC = new Set<ColumnId>(['time', 'duration']);
const SORT_KEYS: Partial<Record<ColumnId, SortKey>> = { date: 'date', category: 'category', duration: 'duration' };
const CLASSES: Record<ColumnId, string> = {
  date: '', description: 'desc-col', category: 'cat-col', time: 'm time-col', duration: 'm',
};

export function TaskTable(props: Props) {
  const { tasks, total, shown, now, colors, sort, onSort, highlight } = props;
  const [layout, setLayoutState] = useState<ColumnLayout>(loadLayout);
  const setLayout = useCallback((next: ColumnLayout) => {
    setLayoutState(next);
    saveLayout(next);
  }, []);
  const columns = visibleColumns(layout);
  const tableWidth = columns.reduce((sum, id) => sum + widthOf(layout, id), ACTION_WIDTH);

  // Drag a header onto another one to move the column there.
  const [dragging, setDragging] = useState<ColumnId | null>(null);
  const [dropTarget, setDropTarget] = useState<ColumnId | null>(null);
  const endDrag = () => { setDragging(null); setDropTarget(null); };

  const cell = (id: ColumnId, t: Task) => {
    switch (id) {
      case 'date': return formatDay(t.start);
      case 'description': {
        const match = splitMatch(t.description, highlight);
        return match ? <>{match[0]}<mark>{match[1]}</mark>{match[2]}</> : t.description;
      }
      case 'category': return (
        <><span className="dot" style={{ background: colorOf(colors, t.categoryKey).main }} />{t.categoryName}</>
      );
      case 'time': return <>{formatTime(t.start)}–{t.finish ? formatTime(t.finish) : '…'}</>;
      case 'duration': return formatDuration(durationSeconds(t, now));
    }
  };
  const cellTitle = (id: ColumnId, t: Task) =>
    id === 'description' ? t.description : id === 'category' ? t.categoryName : undefined;

  const header = (id: ColumnId) => {
    // The columns menu uses the full name.
    const label = id === 'duration' ? t.durationHeader : t.columnNames[id];
    if (id === 'description') return <SearchHeader label={label} search={props.search} onSearch={props.onSearch} />;
    const key = SORT_KEYS[id];
    if (!key) return label;
    return (
      <button className="th-btn" onClick={() => onSort(key)}>
        {label}{sort.key === key ? (sort.dir > 0 ? ' ↑' : ' ↓') : ''}
      </button>
    );
  };
  const ariaSort = (id: ColumnId, current: Sort) => {
    const key = SORT_KEYS[id];
    if (!key) return undefined;
    return current.key === key ? (current.dir > 0 ? 'ascending' : 'descending') : 'none';
  };
  const dropSide = (id: ColumnId) => {
    if (!dragging || dropTarget !== id || dragging === id) return '';
    return columns.indexOf(dragging) < columns.indexOf(id) ? ' drop-after' : ' drop-before';
  };

  // The total goes under "Длительность"; "Итого" takes the first other column.
  const labelColumn = columns.find((id) => id !== 'duration');
  const footer = (id: ColumnId) => {
    if (id === 'duration') return formatDuration(total);
    if (id !== labelColumn) return null;
    return columns.includes('duration') ? t.total : `${t.total}: ${formatDuration(total)}`;
  };

  return (
    <section className="panel">
      <div className="ph">
        <h2>{t.tasks}</h2>
        <span className="hint">{props.searching ? t.searching : t.shownOf(Math.min(shown, tasks.length), tasks.length)}</span>
        <ColumnsMenu layout={layout} onChange={setLayout} />
      </div>
      <div className="table-scroll">
        <table className="task-table" style={{ minWidth: tableWidth }}>
          <colgroup>
            {columns.map((id) => <col key={id} style={{ width: widthOf(layout, id) }} />)}
            {/* Takes the room the columns leave, so resizing one never stretches the others. */}
            <col className="filler" />
          </colgroup>
          <thead>
            <tr>
              {columns.map((id) => (
                <th key={id} draggable
                  className={`${NUMERIC.has(id) ? 'm ' : ''}${CLASSES[id].includes('time-col') ? 'time-col ' : ''}` +
                    `${id === 'description' && props.search.trim() ? 'active ' : ''}` +
                    `${dragging === id ? 'dragging' : ''}${dropSide(id)}`}
                  aria-sort={ariaSort(id, sort)}
                  onDragStart={(e) => {
                    // The search popover and the resize grip live in the header too.
                    if ((e.target as HTMLElement).closest('.pop, .col-grip')) {
                      e.preventDefault();
                      return;
                    }
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', id);
                    setDragging(id);
                  }}
                  onDragOver={(e) => {
                    if (!dragging) return;
                    e.preventDefault();
                    e.dataTransfer.dropEffect = 'move';
                    if (dropTarget !== id) setDropTarget(id);
                  }}
                  onDrop={(e) => {
                    e.preventDefault();
                    if (dragging) setLayout(moveColumn(layout, dragging, id));
                    endDrag();
                  }}
                  onDragEnd={endDrag}>
                  {header(id)}
                  <ResizeGrip width={widthOf(layout, id)} label={t.columnNames[id]}
                    onResize={(width) => setLayoutState((l) => resizeColumn(l, id, width))}
                    onDone={() => setLayoutState((l) => { saveLayout(l); return l; })}
                    onReset={() => {
                      const { [id]: _, ...widths } = layout.widths;
                      setLayout({ ...layout, widths });
                    }} />
                </th>
              ))}
              <th className="filler"><span className="sr-only">{t.actions}</span></th>
            </tr>
          </thead>
          <tbody>
            {tasks.slice(0, shown).map((task) => (
              <tr key={task.id} className="task-row">
                {columns.map((id) => (
                  <td key={id} className={CLASSES[id] || undefined} title={cellTitle(id, task)}>{cell(id, task)}</td>
                ))}
                <td className="filler">
                  <button className="btn icon-btn edit-btn" title={t.editTask}
                    aria-label={t.editTaskNamed(task.description)} onClick={() => props.onEdit(task)}>
                    <Icon name="pencil" />
                  </button>
                </td>
              </tr>
            ))}
            {tasks.length === 0 && <tr><td colSpan={columns.length + 1} className="empty">{t.noTasks}</td></tr>}
          </tbody>
          {tasks.length > 0 && (
            <tfoot>
              <tr>
                {columns.map((id) => <td key={id} className={CLASSES[id] || undefined}>{footer(id)}</td>)}
                <td className="filler" />
              </tr>
            </tfoot>
          )}
        </table>
      </div>
      {tasks.length > shown && (
        <div className="more"><button className="btn" onClick={props.onMore}>{t.showMore}</button></div>
      )}
    </section>
  );
}

/** Drag the right edge of a header to change the column width; double-click resets it. */
function ResizeGrip({ width, label, onResize, onDone, onReset }: {
  width: number; label: string;
  onResize: (width: number) => void; onDone: () => void; onReset: () => void;
}) {
  return (
    <span className="col-grip" role="separator" aria-orientation="vertical" aria-label={t.columnWidth(label)}
      title={t.resizeHint}
      onDoubleClick={onReset}
      onPointerDown={(e) => {
        e.preventDefault();
        e.stopPropagation();
        const grip = e.currentTarget;
        grip.setPointerCapture(e.pointerId);
        const startX = e.clientX;
        const startWidth = width;
        document.body.classList.add('col-resizing');
        const move = (ev: PointerEvent) => onResize(startWidth + ev.clientX - startX);
        const up = () => {
          grip.removeEventListener('pointermove', move);
          grip.removeEventListener('pointerup', up);
          grip.removeEventListener('pointercancel', up);
          document.body.classList.remove('col-resizing');
          onDone();
        };
        grip.addEventListener('pointermove', move);
        grip.addEventListener('pointerup', up);
        grip.addEventListener('pointercancel', up);
      }} />
  );
}

/** Which columns are shown and in what order; also drag headers to move them. */
function ColumnsMenu({ layout, onChange }: { layout: ColumnLayout; onChange: (layout: ColumnLayout) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  const shown = visibleColumns(layout);

  return (
    <div className="columns" ref={box}>
      <button className="btn icon-btn" title={t.columns} aria-label={t.columns} aria-haspopup="true"
        aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="columns" />
      </button>
      {open && (
        <div className="pop columns-menu" role="dialog" aria-label={t.columns}>
          <p className="columns-title">{t.columns}</p>
          <ul>
            {layout.order.map((id) => {
              const visible = shown.includes(id);
              const index = shown.indexOf(id);
              return (
                <li key={id} className={visible ? undefined : 'off'}>
                  <label>
                    <input type="checkbox" checked={visible} disabled={visible && shown.length === 1}
                      onChange={() => onChange(toggleColumn(layout, id))} />
                    {t.columnNames[id]}
                  </label>
                  <button className="move" title={t.moveLeft} aria-label={t.moveColumnLeft(t.columnNames[id])}
                    disabled={!visible || index === 0} onClick={() => onChange(shiftColumn(layout, id, -1))}>
                    <Icon name="up" size={12} />
                  </button>
                  <button className="move" title={t.moveRight} aria-label={t.moveColumnRight(t.columnNames[id])}
                    disabled={!visible || index === shown.length - 1}
                    onClick={() => onChange(shiftColumn(layout, id, 1))}>
                    <Icon name="down" size={12} />
                  </button>
                </li>
              );
            })}
          </ul>
        </div>
      )}
    </div>
  );
}

function SearchHeader({ label, search, onSearch }: {
  label: string; search: string; onSearch: (text: string) => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLSpanElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);
  return (
    <span ref={box}>
      <button className="th-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        {label}<Icon name="search" size={13} />
      </button>
      {open && (
        <div className="pop search-pop">
          <input autoFocus placeholder={t.searchPlaceholder} value={search}
            onChange={(e) => onSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') setOpen(false); }} />
          <div className="acts">
            <span className="hint">{t.searchHint}</span>
            <button className="btn" onClick={() => { onSearch(''); setOpen(false); }}>{t.reset}</button>
          </div>
        </div>
      )}
    </span>
  );
}
