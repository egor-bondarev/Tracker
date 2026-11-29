import { useRef, useState } from 'react';
import { type SortDir, type SortKey, type Task, durationSeconds } from '../lib/aggregate';
import { type CategoryColor, colorOf } from '../lib/colors';
import { formatDuration, formatTime, splitMatch } from '../lib/format';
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
  onMore: () => void;
}

export function TaskTable(props: Props) {
  const { tasks, total, shown, now, colors, sort, onSort, highlight } = props;
  const arrow = (key: SortKey) => (sort.key === key ? (sort.dir > 0 ? ' ↑' : ' ↓') : '');
  const sortable = (key: SortKey, title: string, className = '') => (
    <th className={`sortable ${className}`} aria-sort={sort.key === key ? (sort.dir > 0 ? 'ascending' : 'descending') : 'none'}>
      <button className="th-btn" onClick={() => onSort(key)}>{title}{arrow(key)}</button>
    </th>
  );

  return (
    <section className="panel">
      <div className="ph">
        <h2>Задачи</h2>
        <span className="hint">{props.searching ? 'Ищу…' : `${Math.min(shown, tasks.length)} из ${tasks.length}`}</span>
      </div>
      <table>
        <colgroup>
          <col style={{ width: '17%' }} /><col style={{ width: '35%' }} /><col style={{ width: '20%' }} />
          <col style={{ width: '15%' }} /><col style={{ width: '13%' }} />
        </colgroup>
        <thead>
          <tr>
            {sortable('date', 'Дата')}
            <SearchHeader search={props.search} onSearch={props.onSearch} />
            {sortable('category', 'Категория')}
            <th className="m time-col">Время</th>
            {sortable('duration', 'Длит.', 'm')}
          </tr>
        </thead>
        <tbody>
          {tasks.slice(0, shown).map((t) => {
            const match = splitMatch(t.description, highlight);
            return (
              <tr key={t.id}>
                <td>{formatDay(t.start)}</td>
                <td title={t.description}>
                  {match ? <>{match[0]}<mark>{match[1]}</mark>{match[2]}</> : t.description}
                </td>
                <td title={t.categoryName}>
                  <span className="dot" style={{ background: colorOf(colors, t.categoryKey).main }} />
                  {t.categoryName}
                </td>
                <td className="m time-col">{formatTime(t.start)}–{t.finish ? formatTime(t.finish) : '…'}</td>
                <td className="m">{formatDuration(durationSeconds(t, now))}</td>
              </tr>
            );
          })}
          {tasks.length === 0 && <tr><td colSpan={5} className="empty">Нет задач</td></tr>}
        </tbody>
        {tasks.length > 0 && (
          <tfoot><tr><td colSpan={3}>Итого</td><td className="time-col" /><td className="m">{formatDuration(total)}</td></tr></tfoot>
        )}
      </table>
      {tasks.length > shown && (
        <div className="more"><button className="btn" onClick={props.onMore}>Показать ещё</button></div>
      )}
    </section>
  );
}

function SearchHeader({ search, onSearch }: { search: string; onSearch: (text: string) => void }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLTableCellElement>(null);
  useDismiss(box, open, () => setOpen(false));
  return (
    <th className={`sortable${search.trim() ? ' active' : ''}`} ref={box}>
      <button className="th-btn" aria-expanded={open} onClick={() => setOpen(!open)}>
        Описание<Icon name="search" size={13} />
      </button>
      {open && (
        <div className="pop search-pop">
          <input autoFocus placeholder="Поиск по описанию" value={search}
            onChange={(e) => onSearch(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') setOpen(false); }} />
          <div className="acts">
            <span className="hint">Ищет без учёта регистра</span>
            <button className="btn" onClick={() => { onSearch(''); setOpen(false); }}>Сбросить</button>
          </div>
        </div>
      )}
    </th>
  );
}
