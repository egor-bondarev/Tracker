import { useCallback, useEffect, useMemo, useState } from 'react';
import { CategoryList } from './components/CategoryList';
import { CategoryManager } from './components/CategoryManager';
import { FilterTags } from './components/FilterTags';
import { Icon, Logo } from './components/Icon';
import { PeriodPicker } from './components/PeriodPicker';
import { SignIn } from './components/SignIn';
import { TaskTable } from './components/TaskTable';
import { UserMenu } from './components/UserMenu';
import {
  NO_CATEGORY, NO_CATEGORY_NAME, type SortDir, type SortKey, type Task,
  byCategory, filterByCategories, sortTasks, summarize,
} from './lib/aggregate';
import { AuthError, type Category, type User, fetchCategories, fetchMe, fetchTasks } from './lib/api';
import { categoryColors } from './lib/colors';
import { formatDuration } from './lib/format';
import { type Period, isoDate, periodRange } from './lib/period';
import { loadToken, saveToken } from './lib/session';

const PAGE = 50;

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

type Load<T> = { data: T; loading: boolean; error: Error | null };

/** Runs load whenever deps change; a newer request cancels the older one. */
function useLoad<T>(initial: T, load: (signal: AbortSignal) => Promise<T> | null, deps: unknown[]): Load<T> {
  const [state, setState] = useState<Load<T>>({ data: initial, loading: true, error: null });
  useEffect(() => {
    const controller = new AbortController();
    const request = load(controller.signal);
    if (!request) {
      setState({ data: initial, loading: false, error: null });
      return;
    }
    setState((s) => ({ ...s, loading: true, error: null }));
    request.then(
      (data) => setState({ data, loading: false, error: null }),
      (e: Error) => {
        if (!controller.signal.aborted) setState((s) => ({ ...s, loading: false, error: e }));
      },
    );
    return () => controller.abort();
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  return state;
}

type Session = { token: string; user: User | null; notice: string };

/** Signs in with a token kept in this browser, then shows that user's analytics. */
export default function App() {
  const [session, setSession] = useState<Session>(() => ({ token: loadToken(), user: null, notice: '' }));

  const signOut = useCallback((notice = '') => {
    saveToken('');
    setSession({ token: '', user: null, notice });
  }, []);

  // A remembered token is checked once on load; the server may have replaced it since.
  const { token, user } = session;
  useEffect(() => {
    if (!token || user) return;
    const controller = new AbortController();
    fetchMe(token, controller.signal).then(
      (me) => setSession((s) => (s.token === token ? { ...s, user: me } : s)),
      (e: Error) => {
        if (controller.signal.aborted) return;
        if (e instanceof AuthError) signOut('Токен больше не действует. Войдите заново.');
        else setSession((s) => ({ ...s, notice: `Не удалось связаться с сервером: ${e.message}` }));
      },
    );
    return () => controller.abort();
  }, [token, user, signOut]);

  if (!token || (!user && session.notice)) {
    return (
      <SignIn notice={session.notice} onSignedIn={(value, me) => {
        saveToken(value);
        setSession({ token: value, user: me, notice: '' });
      }} />
    );
  }
  if (!user) return <div className="signin-page muted" aria-busy="true">Загрузка…</div>;
  return <Analytics token={token} user={user} onSignOut={signOut} />;
}

function Analytics({ token, user, onSignOut }: { token: string; user: User; onSignOut: (notice?: string) => void }) {
  const now = useNow();
  const today = isoDate(now);
  const [period, setPeriod] = useState<Period>({ kind: 'month', offset: 0 });
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set());
  const [search, setSearch] = useState('');
  const [sort, setSort] = useState<{ key: SortKey; dir: SortDir }>({ key: 'date', dir: -1 });
  const [shown, setShown] = useState(PAGE);
  // Bumped by the refresh button to fetch the same period again.
  const [reload, setReload] = useState(0);
  const [managing, setManaging] = useState(false);

  const range = periodRange(period, now);
  const first = isoDate(range.start);
  const last = isoDate(range.end);
  const query = useDebounced(search.trim(), 300);

  const categories = useLoad<Category[]>([], (signal) => fetchCategories(token, signal), [token, reload]);
  const periodTasks = useLoad<Task[]>([], (signal) => fetchTasks(token, first, last, { signal }),
    [token, first, last, today, reload]);
  // The search runs on the server; the category block keeps showing the whole period.
  const found = useLoad<Task[] | null>(null,
    (signal) => (query ? fetchTasks(token, first, last, { search: query, signal }) : null),
    [token, first, last, query, today, reload]);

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
  // The token was replaced or removed on the server while the page was open.
  useEffect(() => {
    if (error instanceof AuthError) onSignOut('Токен больше не действует. Войдите заново.');
  }, [error, onSignOut]);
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
        <UserMenu user={user} onManageCategories={() => setManaging(true)} onSignOut={() => onSignOut()} />
      </header>

      {managing && (
        <CategoryManager token={token} categories={categories.data} colors={colors}
          onClose={() => setManaging(false)}
          onDeleted={(id) => {
            setSelected((prev) => { const next = new Set(prev); next.delete(String(id)); return next; });
            setReload((n) => n + 1);
          }}
          onAuthError={() => onSignOut('Токен больше не действует. Войдите заново.')} />
      )}

      {error && <div className="panel error" role="alert">Не удалось загрузить данные: {error.message}</div>}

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
