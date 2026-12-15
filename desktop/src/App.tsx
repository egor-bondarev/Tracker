import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { invoke } from '@tauri-apps/api/core';
import { ask, message, open } from '@tauri-apps/plugin-dialog';
import { fetch as tauriFetch } from '@tauri-apps/plugin-http';
import { openUrl } from '@tauri-apps/plugin-opener';
import { AuthError, OfflineError, TrackerApi } from './lib/api';
import { stringsFor } from './lib/i18n';
import { legacyToTasks, parseLegacyDay } from './lib/legacy';
import {
  activeTask, addTasks, compact, pendingTasks, recordWithoutStart, startTask, stopTask,
} from './lib/queue';
import { loadSettings, loadState, readLegacyDir, saveSettings, saveState } from './lib/storage';
import { syncPending } from './lib/sync';
import { stampFromServer, toStamp } from './lib/time';
import {
  DEFAULT_SETTINGS, EMPTY_STATE, type Category, type Lang, type LocalState, type Settings,
} from './lib/types';
import {
  BackIcon, ChartIcon, CloudCheckIcon, ExternalIcon, ImportIcon, MenuIcon, PlayIcon, RefreshIcon,
  SettingsIcon, StopIcon,
} from './icons';

type View = 'main' | 'menu' | 'settings';
const NEW_CATEGORY = 'new';
/** Category names as long as the server accepts. */
const CATEGORY_NAME_LENGTH = 100;
/** Narrowest window per view, in logical pixels; settings and the menu need more room. */
const MIN_WIDTH: Record<View, number> = { main: 170, menu: 220, settings: 280 };

export default function App() {
  const [loaded, setLoaded] = useState(false);
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const t = stringsFor(settings.language);
  const [state, setStateValue] = useState<LocalState>(EMPTY_STATE);
  const stateRef = useRef<LocalState>(EMPTY_STATE);
  const saveChain = useRef<Promise<unknown>>(Promise.resolve());
  const [view, setView] = useState<View>('main');
  const [description, setDescription] = useState('');
  const [categoryId, setCategoryId] = useState<number | null>(null);
  const [newCategory, setNewCategory] = useState<string | null>(null);
  const [categoryError, setCategoryError] = useState<'checkToken' | 'offline' | 'createFailed' | null>(null);
  // The server refused the token (or there is none): sending waits until it is fixed.
  const [authFailed, setAuthFailedValue] = useState(false);
  const authFailedRef = useRef(false);
  const setAuthFailed = useCallback((value: boolean) => {
    authFailedRef.current = value;
    setAuthFailedValue(value);
  }, []);

  // The window height follows the content; the user only changes the width. The main
  // view's width is kept while a wider view (settings, menu) is open.
  const appRef = useRef<HTMLDivElement>(null);
  const mainWidth = useRef<number | null>(null);
  // Window height the page does not get (the macOS title bar), measured once before any fit.
  const chrome = useRef<Promise<number> | null>(null);
  useEffect(() => {
    const node = appRef.current;
    if (!node) return;
    chrome.current ??= invoke<number>('inner_height')
      .then((inner) => Math.max(0, Math.round(inner - window.innerHeight)))
      .catch(() => 0);
    const minWidth = MIN_WIDTH[view];
    let width: number | null = null;
    if (view === 'main') {
      width = mainWidth.current;
      mainWidth.current = null;
    } else if (mainWidth.current === null) {
      mainWidth.current = window.innerWidth;
    }
    // Only a new content height is sent, so the window's own resize never triggers another.
    let sent: number | null = null;
    const fit = () => {
      const height = Math.ceil(node.getBoundingClientRect().height);
      if (height === sent) return;
      sent = height;
      const request = width;
      width = null;
      void chrome.current!.then((extra) => invoke('fit_window',
        { height: height + extra, minWidth, width: request })).catch(console.error);
    };
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [loaded, view]);

  useEffect(() => {
    document.documentElement.lang = settings.language;
  }, [settings.language]);

  useEffect(() => {
    if (!loaded) return;
    invoke('set_always_on_top', { on: settings.alwaysOnTop }).catch(console.error);
  }, [loaded, settings.alwaysOnTop]);

  const api = useMemo(
    () => new TrackerApi(settings.serverUrl, tauriFetch, settings.token),
    [settings.serverUrl, settings.token]);
  // A sync already in flight picks up a changed address or token on its next round.
  const apiRef = useRef(api);
  apiRef.current = api;

  // Every change is written to disk in order before anything is sent to the server.
  const setState = useCallback((next: LocalState) => {
    stateRef.current = next;
    setStateValue(next);
    saveChain.current = saveChain.current.then(() => saveState(next)).catch(console.error);
  }, []);

  const syncing = useRef(false);
  const syncAgain = useRef(false);
  const runSync = useCallback(async (retryRejected = false) => {
    if (syncing.current) {
      syncAgain.current = true;
      return;
    }
    syncing.current = true;
    try {
      do {
        syncAgain.current = false;
        const current = apiRef.current;
        const result = await syncPending(current, () => stateRef.current, setState, retryRejected);
        if (result.unauthorized) {
          setAuthFailed(true);
          continue;
        }
        if (result.offline) continue;
        let categories: Category[] | null = null;
        try {
          categories = await current.categories();
        } catch (error) {
          if (error instanceof AuthError) {
            setAuthFailed(true);
            continue;
          }
        }
        setAuthFailed(false);
        setState(compact({
          ...stateRef.current,
          lastSyncAt: toStamp(new Date()),
          categories: categories ?? stateRef.current.categories,
        }));
      } while (syncAgain.current);
    } finally {
      syncing.current = false;
    }
  }, [setState, setAuthFailed]);

  useEffect(() => {
    void (async () => {
      const [savedSettings, savedState] = await Promise.all([loadSettings(), loadState()]);
      stateRef.current = savedState;
      setStateValue(savedState);
      setSettings(savedSettings);
      const running = activeTask(savedState);
      if (running) {
        setDescription(running.description);
        setCategoryId(running.categoryId);
      }
      if (!savedSettings.serverUrl || !savedSettings.token) setView('settings');
      setLoaded(true);
    })();
  }, []);

  // On start and whenever the server address changes: pick up a task started on another
  // computer, then send what is queued.
  useEffect(() => {
    if (!loaded || !settings.serverUrl) return;
    void (async () => {
      if (!activeTask(stateRef.current)) {
        const remote = await api.activeTask().catch(() => null);
        if (remote?.client_id && remote.start_timestamp && !activeTask(stateRef.current)) {
          setState(addTasks(stateRef.current, [{
            clientId: remote.client_id, description: remote.description,
            categoryId: remote.category_id, start: stampFromServer(remote.start_timestamp),
            finish: null,
            synced: true,
          }]));
          setDescription(remote.description);
          setCategoryId(remote.category_id);
        }
      }
      await runSync();
    })();
  }, [loaded, settings.serverUrl, api, runSync, setState]);

  useEffect(() => {
    if (!loaded || settings.syncIntervalMinutes <= 0) return;
    const timer = setInterval(() => void runSync(), settings.syncIntervalMinutes * 60_000);
    return () => clearInterval(timer);
  }, [loaded, settings.syncIntervalMinutes, runSync]);

  const running = activeTask(state);

  const pending = pendingTasks(state).length;
  const needsToken = authFailed || !settings.token;
  const unsent = pending > 0 ? t.unsent(pending) : '';
  const problem = needsToken ? [unsent, t.checkToken].filter(Boolean).join('. ') : unsent;
  const input = { description: description.trim(), categoryId };
  const categories = state.categories.filter((c) => !c.archived || c.id === categoryId);
  // A category deleted on the server is not in the list, so it counts as not picked.
  const isListed = (id: number | null) => categories.some((c) => c.id === id);
  const hasCategory = isListed(categoryId);
  const canStart = !running && hasCategory && input.description.length > 0;

  function onStart() {
    if (!canStart) return;
    setState(startTask(stateRef.current, input, toStamp(new Date()), crypto.randomUUID()));
    void runSync();
  }

  function onStop() {
    if (!hasCategory) return;
    setState(stopTask(stateRef.current, toStamp(new Date()), categoryId));
    setDescription('');
    setCategoryId(null);
    void runSync();
  }

  function onRecordWithoutStart() {
    if (!canStart) return;
    setState(recordWithoutStart(
      stateRef.current, input, toStamp(new Date()), crypto.randomUUID()));
    setDescription('');
    setCategoryId(null);
    void runSync();
  }

  async function onCreateCategory() {
    const name = (newCategory ?? '').trim();
    if (!name) return;
    try {
      const created = await api.createCategory(name);
      setState({ ...stateRef.current, categories: [...stateRef.current.categories, created] });
      setCategoryId(created.id);
      setNewCategory(null);
      setCategoryError(null);
    } catch (error) {
      if (error instanceof AuthError) setAuthFailed(true);
      setCategoryError(error instanceof AuthError ? 'checkToken'
        : error instanceof OfflineError ? 'offline' : 'createFailed');
    }
  }

  // The opener scope allows http(s) URLs only (opener:allow-default-urls); say why if it fails.
  async function onOpenAnalytics() {
    try {
      await openUrl(api.analyticsUrl);
    } catch (e) {
      await message(t.openFailed(api.analyticsUrl, String(e)), { title: t.analytics, kind: 'error' });
    }
  }

  async function onImportLegacy() {
    setView('main');
    const folder = await open({ directory: true, title: t.importFolder });
    if (typeof folder !== 'string') return;
    const files = await readLegacyDir(folder);
    const records = files.flatMap(([name, text]) => parseLegacyDay(name, text));
    if (records.length === 0) {
      await message(t.importEmpty, { title: t.import });
      return;
    }
    const days = records.map((record) => record.date).sort();
    const confirmed = await ask(
      t.importConfirm(records.length, days[0], days[days.length - 1]),
      { title: t.import, okLabel: t.send, cancelLabel: t.cancel });
    if (!confirmed) return;
    try {
      const categories = await api.categories();
      const ids = new Map(categories.map((c) => [c.name.toLowerCase(), c.id]));
      for (const name of new Set(records.map((r) => r.category).filter(Boolean))) {
        if (!ids.has(name.toLowerCase())) {
          const created = await api.createCategory(name.slice(0, CATEGORY_NAME_LENGTH));
          ids.set(name.toLowerCase(), created.id);
        }
      }
      setState(addTasks(stateRef.current, await legacyToTasks(records, ids)));
      await runSync(true);
      const left = pendingTasks(stateRef.current).length;
      await message(left
        ? t.importPartial(left) + (authFailedRef.current ? ` ${t.checkToken}.` : '')
        : t.importDone, { title: t.import });
    } catch (error) {
      if (error instanceof AuthError) setAuthFailed(true);
      await message(error instanceof AuthError ? `${t.importFailed}. ${t.checkToken}.`
        : error instanceof OfflineError ? t.importOffline
          : `${t.importFailed}: ${String(error)}`,
      { title: t.import, kind: 'error' });
    }
  }

  if (!loaded) return null;

  if (view === 'settings') {
    return (
      <div className="app" ref={appRef}>
        <SettingsView settings={settings} lastSyncAt={state.lastSyncAt}
          onBack={settings.serverUrl ? () => setView('main') : undefined}
          onChange={async (next) => {
            await saveSettings(next);
            if (next.serverUrl !== settings.serverUrl || next.token !== settings.token) {
              setAuthFailed(false);
            }
            setSettings(next);
          }} />
      </div>
    );
  }

  return (
    <div className="app" ref={appRef}>
      <div className="body">
        <div className="row">
          <input value={description} placeholder={t.descriptionPlaceholder} maxLength={50}
            disabled={!!running} autoFocus
            onChange={(e) => setDescription(e.target.value)}
            onKeyDown={(e) => { if (e.key === 'Enter') onStart(); }} />
          <button className="icon-button ghost menu-button" aria-label={problem ? `${t.menu}. ${problem}` : t.menu}
            title={problem || undefined} aria-expanded={view === 'menu'}
            onClick={() => setView(view === 'menu' ? 'main' : 'menu')}>
            <MenuIcon />
            {problem && <span className="badge" />}
          </button>
        </div>

        {newCategory === null
          ? (
            <div className="row">
              <select aria-label={t.category} value={hasCategory ? categoryId! : ''}
                disabled={!!running && isListed(running.categoryId)}
                onChange={(e) => {
                  if (e.target.value === NEW_CATEGORY) setNewCategory('');
                  else setCategoryId(Number(e.target.value));
                }}>
                {!hasCategory && <option value="" disabled hidden />}
                {categories.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                <option value={NEW_CATEGORY}>{t.newCategory}</option>
              </select>
              {running
                ? <button className="icon-button" title={hasCategory ? t.stop : t.pickCategory}
                    aria-label={t.stop} disabled={!hasCategory} onClick={onStop}>
                    <StopIcon />
                  </button>
                : (
                  <>
                    <button className="icon-button" title={hasCategory ? t.start : t.pickCategory}
                      aria-label={t.start}
                      disabled={!canStart} onClick={onStart}><PlayIcon /></button>
                    <button className="icon-button" aria-label={t.stopWithoutStart}
                      title={hasCategory ? t.stopWithoutStartHint : t.pickCategory}
                      disabled={!canStart} onClick={onRecordWithoutStart}><StopIcon /></button>
                  </>
                )}
            </div>
          )
          : (
            <>
              <div className="row">
                <input value={newCategory} placeholder={t.newCategoryPlaceholder} maxLength={CATEGORY_NAME_LENGTH}
                  autoFocus onChange={(e) => { setNewCategory(e.target.value); setCategoryError(null); }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') void onCreateCategory();
                    if (e.key === 'Escape') { setNewCategory(null); setCategoryError(null); }
                  }} />
                <button onClick={() => void onCreateCategory()}>OK</button>
              </div>
              {categoryError && <p className="hint error">{t[categoryError]}</p>}
            </>
          )}

        {view === 'menu' && (
          <div className="menu" role="menu">
            <button role="menuitem" onClick={() => { setView('main'); void runSync(true); }}>
              <RefreshIcon /><span className="grow">{t.sync}</span>
              {problem
                ? <span className="status" title={problem}>
                    {pending > 0 && <span className="count">{pending}</span>}
                    <span className="dot" aria-label={problem} />
                  </span>
                : <span className="ok-icon" title={t.allSent} aria-label={t.allSent}>
                    <CloudCheckIcon />
                  </span>}
            </button>
            <button role="menuitem" onClick={() => void onImportLegacy()}>
              <ImportIcon />{t.importLegacy}
            </button>
            <button role="menuitem" disabled={!settings.serverUrl}
              onClick={() => { setView('main'); void onOpenAnalytics(); }}>
              <ChartIcon /><span className="grow">{t.openAnalytics}</span><ExternalIcon />
            </button>
            <button role="menuitem" onClick={() => setView('settings')}>
              <SettingsIcon /><span className="grow">{t.settings}</span>
              {needsToken && <span className="count">{t.checkTokenShort}</span>}
            </button>
          </div>
        )}
      </div>
    </div>
  );
}

/** Pause after typing before an address or token is applied, so a sync does not start
 * on every keystroke. Switches and lists apply at once. */
const TYPING_PAUSE_MS = 600;

function SettingsView({ settings, lastSyncAt, onChange, onBack }: {
  settings: Settings;
  lastSyncAt: string | null;
  /** Every setting applies as soon as it changes; there is no save button. */
  onChange: (settings: Settings) => Promise<void>;
  onBack?: () => void;
}) {
  const t = stringsFor(settings.language);
  const [serverUrl, setServerUrl] = useState(settings.serverUrl);
  const [token, setToken] = useState(settings.token);
  const [showToken, setShowToken] = useState(false);
  const [interval, setIntervalMinutes] = useState(settings.syncIntervalMinutes);
  const [alwaysOnTop, setAlwaysOnTop] = useState(settings.alwaysOnTop);
  const [language, setLanguage] = useState(settings.language);
  const [check, setCheck] = useState<'idle' | 'ok' | 'fail' | 'auth' | 'checking'>('idle');
  // Why the server check failed, shown under the message so a cause can be acted on.
  const [checkDetail, setCheckDetail] = useState('');
  const valid = /^https?:\/\/\S+$/.test(serverUrl.trim());

  // What the form says now; an invalid address keeps the last good one.
  const edited: Settings = {
    serverUrl: valid ? serverUrl.trim() : settings.serverUrl, token: token.trim(),
    syncIntervalMinutes: interval, alwaysOnTop, language,
  };
  const changed = (Object.keys(edited) as (keyof Settings)[]).some((k) => edited[k] !== settings[k]);
  const typing = edited.serverUrl !== settings.serverUrl || edited.token !== settings.token;
  const apply = () => { if (changed) void onChange(edited); };
  useEffect(() => {
    if (!changed) return;
    const timer = setTimeout(apply, typing ? TYPING_PAUSE_MS : 0);
    return () => clearTimeout(timer);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  // Reachability first (no token needed), then an authenticated call to check the token.
  async function onCheck() {
    if (!valid) return;
    setCheck('checking');
    setCheckDetail('');
    const api = new TrackerApi(serverUrl, tauriFetch, token);
    try {
      if (!await api.ready()) throw new Error('Unexpected /api/ready answer');
    } catch (error) {
      setCheckDetail(error instanceof Error ? error.message : String(error));
      setCheck('fail');
      return;
    }
    try {
      await api.activeTask();
      setCheck('ok');
    } catch (error) {
      if (!(error instanceof AuthError)) {
        setCheckDetail(error instanceof Error ? error.message : String(error));
      }
      setCheck(error instanceof AuthError ? 'auth' : 'fail');
    }
  }

  return (
    <>
      <div className="bar">
        {onBack
          ? <button className="icon-button ghost" title={t.back} aria-label={t.back}
              onClick={() => { apply(); onBack(); }}>
              <BackIcon />
            </button>
          : null}
        <span className="grow" />
        <button disabled={!valid} onClick={() => void onCheck()}>{t.check}</button>
      </div>
      <div className="body">
        <p className="label">{t.serverUrl}</p>
        <input value={serverUrl} placeholder={t.serverUrlPlaceholder} autoFocus
          onChange={(e) => { setServerUrl(e.target.value); setCheck('idle'); }} />
        {serverUrl && !valid && <p className="hint error">{t.badUrl}</p>}
        <p className="label">{t.token}</p>
        <div className="row">
          <input type={showToken ? 'text' : 'password'} value={token} autoComplete="off"
            spellCheck={false} placeholder={t.tokenPlaceholder}
            onChange={(e) => { setToken(e.target.value); setCheck('idle'); }} />
          <button onClick={() => setShowToken(!showToken)}>
            {showToken ? t.hide : t.show}
          </button>
        </div>
        {check === 'ok' && <p className="hint ok">{t.serverOk}</p>}
        {check === 'fail' && <p className="hint error">{t.serverFailed}</p>}
        {check === 'fail' && checkDetail && <p className="hint detail">{checkDetail}</p>}
        {check === 'auth' && (
          <p className="hint error">{token.trim() ? t.wrongToken : t.noToken}</p>
        )}
        {check === 'checking' && <p className="hint">{t.checking}</p>}
        <p className="label">{t.retry}</p>
        <select value={interval} onChange={(e) => setIntervalMinutes(Number(e.target.value))}>
          <option value={15}>{t.every15Minutes}</option>
          <option value={60}>{t.everyHour}</option>
          <option value={0}>{t.manually}</option>
        </select>
        <p className="hint">{t.syncHint(lastSyncAt)}</p>
        <label className="label" htmlFor="language">{t.language}</label>
        <select id="language" value={language} onChange={(e) => setLanguage(e.target.value as Lang)}>
          <option value="en">English</option>
          <option value="ru">Русский</option>
        </select>
        <label className="check">
          <input type="checkbox" checked={alwaysOnTop} onChange={(e) => setAlwaysOnTop(e.target.checked)} />
          {t.alwaysOnTop}
        </label>
      </div>
    </>
  );
}
