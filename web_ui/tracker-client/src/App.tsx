import { useCallback, useEffect, useMemo, useState } from 'react';
import { CategoryList } from './components/CategoryList';
import { FilterTags } from './components/FilterTags';
import { Icon, Logo } from './components/Icon';
import { PeriodPicker } from './components/PeriodPicker';
import { TaskTable } from './components/TaskTable';
import {
  NO_CATEGORY, NO_CATEGORY_NAME, type SortDir, type SortKey, type Task,
  byCategory, filterByCategories, sortTasks, summarize,
} from './lib/aggregate';
import { type Category, fetchCategories, fetchTasks } from './lib/api';
import { categoryColors } from './lib/colors';
import { formatDuration } from './lib/format';
import { type Period, isoDate, periodRange } from './lib/period';

const PAGE = 50;

/** Until sign-in arrives, ?user=<id> narrows the page to one user. */
function userFromUrl(): number | undefined {
  const value = Number(new URLSearchParams(window.location.search).get('user'));
  return Number.isInteger(value) && value > 0 ? value : undefined;
}

function useDebounced<T>(value: T, ms: number): T {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), ms);
    return () => clearTimeout(timer);
  }, [value, ms]);
  return debounced;
}

/** The clock for running tasks and for "today", updated every minute. */
function useNow(): Date {
  const [now, setNow] = useState(() => new Date());
  useEffect(() => {
    const timer = setInterval(() => setNow(new Date()), 60_000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

type Load<T> = { data: T; loading: boolean; error: string };

/** Runs load whenever deps change; a newer request cancels the older one. */
function useLoad<T>(initial: T, load: (signal: AbortSignal) => Promise<T> | null, deps: unknown[]): Load<T> {
  const [state, setState] = useState<Load<T>>({ data: initial, loading: true, error: '' });
  useEffect(() => {
    const controller = new AbortController();
    const request = load(controller.signal);
    if (!request) {
      setState({ data: initial, loading: false, error: '' });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: '' }));
    request.then(
      (data) => setState({ data, loading: false, error: '' }),
      (e: Error) => {
        if (!controller.signal.aborted) setState((s) => ({ ...s, loading: false, error: e.message }));
      },
    );
    return () => controller.abort();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

export default function App() {
  const userId = useMemo(userFromUrl, []);
  const now = useNow();
  const today = isoDate(now);
  const [period, setPeriod] = useState<Period>({ kind: 'month', offset: 0 });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'date', dir: -1 });
  const [shown, setShown] = useState(PAGE);
  // Bumped by the refresh button to fetch the same period again.
  const [reload, setReload] = useState(0);

  const range = periodRange(period, now);
  const first = isoDate(range.start);
  const last = isoDate(range.end);
  const query = useDebounced(search.trim(), 300);

  const categories = useLoad<Category[]>([], (signal) => fetchCategories(userId, signal), [userId, reload]);
  const periodTasks = useLoad<Task[]>([], (signal) => fetchTasks(first, last, { userId, signal }),
    [first, last, userId, today, reload]);
  // The search runs on the server; the category block keeps showing the whole period.
  const found = useLoad<Task[] | null>(null,
    (signal) => (query ? fetchTasks(first, last, { userId, search: query, signal }) : null),
    [first, last, userId, query, today, reload]);

  useEffect(() => setShown(PAGE), [first, last, selected, query, sort]);

  const colors = useMemo(() => categoryColors(categories.data.map((c) => c.id)), [categories.data]);
  const names = useMemo(() => new Map([[NO_CATEGORY, NO_CATEGORY_NAME],
    ...categories.data.map((c) => [String(c.id), c.name] as [string, string])]), [categories.data]);

  const totals = useMemo(() => byCategory(periodTasks.data, now), [periodTasks.data, now]);
  const searched = query ? found.data ?? [] : periodTasks.data;
  const visible = useMemo(() => filterByCategories(searched, selected), [searched, selected]);
  const summary = summarize(visible, now);
  const rows = useMemo(() => sortTasks(visible, sort.key, sort.dir, now), [visible, sort, now]);

  const toggle = useCallback((key: string) => setSelected((prev) => {
    const next = new Set(prev);
    if (!next.delete(key)) next.add(key);
    return next;
  }), []);
  const onSort = (key: SortKey) => setSort((s) => ({
    key, dir: s.key === key ? (-s.dir as SortDir) : key === 'category' ? 1 : -1,
  }));

  const error = periodTasks.error || found.error || categories.error;
  const loading = periodTasks.loading || (Boolean(query) && found.loading);

  return (
    <div className="page">
      <header className="top">
        <div className="brand"><Logo /><span>Tracker</span></div>
        <PeriodPicker period={period} today={now} onChange={setPeriod} />
        <button className="btn icon-btn" title="Обновить" aria-label="Обновить" disabled={loading}
          onClick={() => setReload((n) => n + 1)}>
          <span className={loading ? 'spin' : undefined}><Icon name="refresh" /></span>
        </button>
      </header>

      {error && <div className="panel error" role="alert">Не удалось загрузить данные: {error}</div>}

      <section className="panel cards" aria-busy={periodTasks.loading}>
        <Card label="Всего за период" value={formatDuration(summary.total)} />
        <Card label="Задач" value={String(summary.count)} />
        <Card label="В среднем за рабочий день" value={formatDuration(summary.perWorkday)} />
      </section>

      <CategoryList totals={totals} colors={colors} selected={selected} onToggle={toggle} />

      <FilterTags
        selected={[...selected].map((key) => ({ key, name: names.get(key) ?? key }))}
        search={search.trim()} colors={colors}
        onRemove={toggle} onClearSearch={() => setSearch('')}
        onClearAll={() => { setSelected(new Set()); setSearch(''); }} />

      <TaskTable tasks={rows} total={summary.total} shown={shown} now={now} colors={colors}
        sort={sort} onSort={onSort} search={search} highlight={query}
        searching={Boolean(query) && found.loading} onSearch={setSearch}
        onMore={() => setShown((n) => n + PAGE)} />
    </div>
  );
}

function Card({ label, value }: { label: string; value: string }) {
  return (
    <div className="card">
      <p className="lbl">{label}</p>
      <p className="val">{value}</p>
    </div>
  );
}
