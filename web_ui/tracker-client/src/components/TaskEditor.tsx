import { type FormEvent, type ReactNode, useEffect, useId, useRef, useState } from 'react';
import { NO_CATEGORY, type Task } from '../lib/aggregate';
import { AuthError, type Category, fetchTasks, updateTask } from '../lib/api';
import {
  MAX_TIME, MIN_TIME, type FormError, type TaskForm, changesOf, checkForm, formOf, isTime, overlapping,
} from '../lib/edit';
import { formatTime, parseStamp } from '../lib/format';
import { t } from '../lib/i18n';
import { formatDay, isoDate } from '../lib/period';
import { useLoad } from './useLoad';

interface Props {
  token: string;
  task: Task;
  categories: Category[];
  now: Date;
  onClose: () => void;
  /** Called after a save, so the page reloads its data. */
  onSaved: () => void;
  onAuthError: (error: AuthError) => void;
}

const OVERLAPS_SHOWN = 3;

/** The calendar day next to the one in a form time. */
function dayBeside(time: string, step: -1 | 1): string {
  const day = parseStamp(time);
  day.setDate(day.getDate() + step);
  return isoDate(day);
}

/** Edits one task. Overlaps with other tasks are shown but never stop a save. */
export function TaskEditor({ token, task, categories, now, onClose, onSaved, onAuthError }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  const [form, setForm] = useState<TaskForm>(() => formOf(task));
  // A half-typed time reads as empty; the browser reports it only through validity.
  const [partialFinish, setPartialFinish] = useState(false);
  const [failure, setFailure] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  const running = !task.finish;
  const errors = checkForm(form, running);
  if (partialFinish) errors.finish = 'badTime';
  const timesOk = !errors.start && !errors.finish;

  // The page may show another period or a search, so the tasks around the form times are loaded here.
  // shortcut: misses a task that began more than a day before this one, needs an overlap query on the server.
  const first = timesOk ? dayBeside(form.start, -1) : '';
  const last = timesOk ? dayBeside(isTime(form.finish) ? form.finish : `${isoDate(now)}T00:00`, 1) : '';
  const nearby = useLoad<Task[]>([], (signal) => (first ? fetchTasks(token, first, last, { signal }) : null),
    [token, first, last]);
  const overlaps = timesOk ? overlapping(nearby.data, task.id, form, now) : [];

  const set = (changes: Partial<TaskForm>) => {
    setForm((f) => ({ ...f, ...changes }));
    setFailure('');
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const finishInput = formRef.current!.elements.namedItem('finish') as HTMLInputElement;
    const partial = finishInput.validity.badInput;
    setPartialFinish(partial);
    // Not `errors`: it may still hold a partial finish that has been cleared since.
    const found = checkForm(form, running);
    if (partial) found.finish = 'badTime';
    const wrong = (['description', 'start', 'finish'] as const).find((name) => found[name]);
    if (wrong) {
      (formRef.current!.elements.namedItem(wrong) as HTMLInputElement).focus();
      return;
    }
    const changes = changesOf(task, form);
    if (Object.keys(changes).length === 0) {
      dialog.current?.close();
      return;
    }
    setBusy(true);
    setFailure('');
    try {
      await updateTask(token, task.id, changes);
      onSaved();
      dialog.current?.close();
    } catch (err) {
      if (err instanceof AuthError) onAuthError(err);
      else setFailure(t.saveFailed((err as Error).message));
      setBusy(false);
    }
  };

  return (
    // Escape and the buttons all end in onClose through the dialog's close event.
    <dialog ref={dialog} className="dialog" aria-labelledby="edit-title" onClose={onClose}>
      <form ref={formRef} onSubmit={submit} noValidate>
        <div className="dialog-head"><h2 id="edit-title">{t.editTask}</h2></div>
        <div className="dialog-body edit-fields">
          <Field label={t.columnNames.description} error={errors.description} wide>
            {(props) => (
              <input {...props} name="description" maxLength={50} autoComplete="off" value={form.description}
                onChange={(e) => set({ description: e.target.value })} />
            )}
          </Field>
          <Field label={t.columnNames.category} wide>
            {(props) => (
              <select {...props} value={form.categoryKey} onChange={(e) => set({ categoryKey: e.target.value })}>
                <option value={NO_CATEGORY}>{t.noCategory}</option>
                {categories.filter((c) => !c.archived || String(c.id) === task.categoryKey)
                  .map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
              </select>
            )}
          </Field>
          <Field label={t.start} error={errors.start}>
            {(props) => (
              <input {...props} name="start" type="datetime-local" min={MIN_TIME} max={MAX_TIME} value={form.start}
                onChange={(e) => set({ start: e.target.value })} />
            )}
          </Field>
          <Field label={t.finish} error={errors.finish}>
            {(props) => (
              <input {...props} name="finish" type="datetime-local" min={MIN_TIME} max={MAX_TIME} value={form.finish}
                onChange={(e) => {
                  setPartialFinish(e.target.validity.badInput);
                  set({ finish: e.target.value });
                }} />
            )}
          </Field>
          {running && <p className="hint wide">{t.taskIsRunning}</p>}
          <div className="overlaps wide" role="status">
            {overlaps.length > 0 && (
              <>
                <p>{t.overlaps}</p>
                <ul>
                  {overlaps.slice(0, OVERLAPS_SHOWN).map((o) => (
                    <li key={o.id}>
                      {o.description}, {formatDay(o.start)}, {formatTime(o.start)}–{o.finish ? formatTime(o.finish) : '…'}
                    </li>
                  ))}
                  {overlaps.length > OVERLAPS_SHOWN && <li>{t.andMore(overlaps.length - OVERLAPS_SHOWN)}</li>}
                </ul>
              </>
            )}
            {timesOk && nearby.error && <p>{t.overlapsUnknown}</p>}
          </div>
          <p className="err wide" role="alert">{failure}</p>
        </div>
        <div className="dialog-foot">
          <button type="button" className="btn" disabled={busy} onClick={() => dialog.current?.close()}>{t.cancel}</button>
          <button type="submit" className="btn primary" disabled={busy}>{busy ? t.saving : t.save}</button>
        </div>
      </form>
    </dialog>
  );
}

interface ControlProps {
  id: string;
  'aria-invalid': boolean;
  'aria-describedby': string | undefined;
}

function Field({ label, error, wide, children }: {
  label: string; error?: FormError; wide?: boolean; children: (props: ControlProps) => ReactNode;
}) {
  const id = useId();
  return (
    <div className={wide ? 'field wide' : 'field'}>
      <label htmlFor={id}>{label}</label>
      {children({ id, 'aria-invalid': Boolean(error), 'aria-describedby': error && `${id}-error` })}
      {error && <span className="err" id={`${id}-error`}>{t.formErrors[error]}</span>}
    </div>
  );
}
