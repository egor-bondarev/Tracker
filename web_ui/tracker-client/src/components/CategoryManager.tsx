import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AuthError, type Category, type TasksFate, deleteCategory } from '../lib/api';
import { type CategoryColor, colorOf } from '../lib/colors';
import { Icon } from './Icon';

interface Props {
  token: string;
  categories: Category[];
  colors: Map<string, CategoryColor>;
  onClose: () => void;
  /** Called after a delete, with the deleted id, so the page reloads its data. */
  onDeleted: (id: number) => void;
  onAuthError: () => void;
}

function tasksWord(n: number): string {
  const tens = n % 100;
  const last = n % 10;
  if (tens >= 11 && tens <= 14) return 'задач';
  if (last === 1) return 'задача';
  if (last >= 2 && last <= 4) return 'задачи';
  return 'задач';
}

/** Lists every category with its task count and deletes one, moving or detaching its tasks. */
export function CategoryManager({ token, categories, colors, onClose, onDeleted, onAuthError }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [deleting, setDeleting] = useState<Category | null>(null);
  const [status, setStatus] = useState('');

  useEffect(() => {
    dialog.current?.showModal();
  }, []);

  return (
    // Escape and the close button both end in onClose through the dialog's close event.
    <dialog ref={dialog} className="dialog" aria-labelledby="manage-title" onClose={onClose}>
      {deleting ? (
        <DeleteForm token={token} category={deleting} categories={categories}
          onCancel={() => { setDeleting(null); setStatus('Удаление отменено, ничего не изменилось'); }}
          onDeleted={() => {
            setDeleting(null);
            setStatus(`Категория «${deleting.name}» удалена`);
            onDeleted(deleting.id);
          }}
          onAuthError={onAuthError} />
      ) : (
        <>
          <div className="dialog-head">
            <h2 id="manage-title">Категории</h2>
            <button className="btn icon-btn" aria-label="Закрыть" onClick={() => dialog.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          {categories.length === 0 && <p className="muted dialog-body">Категорий пока нет</p>}
          <ul className="manage-list">
            {categories.map((c) => (
              <li key={c.id} className="manage-row">
                <span className="dot" style={{ background: colorOf(colors, String(c.id)).main }} />
                <span className="name">{c.name}</span>
                {c.archived && <span className="hint">в архиве</span>}
                <span className="hint num-col">{c.taskCount} {tasksWord(c.taskCount)}</span>
                <button className="btn icon-btn" aria-label={`Удалить категорию ${c.name}`}
                  onClick={() => { setStatus(''); setDeleting(c); }}>
                  <Icon name="trash" />
                </button>
              </li>
            ))}
          </ul>
        </>
      )}
      <p className="dialog-status hint" aria-live="polite">{deleting ? '' : status}</p>
    </dialog>
  );
}

interface DeleteProps {
  token: string;
  category: Category;
  categories: Category[];
  onCancel: () => void;
  onDeleted: () => void;
  onAuthError: () => void;
}

function DeleteForm({ token, category, categories, onCancel, onDeleted, onAuthError }: DeleteProps) {
  const [mode, setMode] = useState<'move' | 'detach'>('move');
  const [target, setTarget] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const targets = categories.filter((c) => c.id !== category.id && !c.archived);
  const count = category.taskCount;
  // Without other active categories the tasks can only stay without a category.
  const canMove = targets.length > 0;
  const fateMode = canMove ? mode : 'detach';

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    let fate: TasksFate | undefined;
    if (count > 0) {
      if (fateMode === 'move' && !target) {
        setError('Выберите категорию для задач');
        return;
      }
      fate = fateMode === 'move' ? { moveTo: Number(target) } : 'detach';
    }
    setBusy(true);
    setError('');
    try {
      await deleteCategory(token, category.id, fate);
      onDeleted();
    } catch (err) {
      if (err instanceof AuthError) onAuthError();
      else setError(`Не удалось удалить категорию: ${(err as Error).message}`);
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="dialog-head">
        <h2 id="manage-title">Удалить категорию «{category.name}»?</h2>
      </div>
      <div className="dialog-body">
        {count > 0 ? (
          <fieldset className="fate">
            <legend>В этой категории {count} {tasksWord(count)}. Что с ними сделать?</legend>
            {canMove && (
              <label className="choice">
                <input type="radio" name="fate" checked={fateMode === 'move'}
                  onChange={() => setMode('move')} />
                Перенести в категорию
              </label>
            )}
            {canMove && (
              <label className="choice-select">
                <span className="sr-only">Категория для задач</span>
                <select value={target} disabled={fateMode !== 'move'} aria-invalid={Boolean(error) && !target}
                  onChange={(e) => { setTarget(e.target.value); setError(''); }}>
                  <option value="">Выберите категорию</option>
                  {targets.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <label className="choice">
              <input type="radio" name="fate" checked={fateMode === 'detach'}
                onChange={() => { setMode('detach'); setError(''); }} />
              Оставить без категории
            </label>
          </fieldset>
        ) : (
          <p className="muted">Задач в этой категории нет.</p>
        )}
        <p className="hint">Удаление нельзя отменить.</p>
        <p className="err" role="alert">{error}</p>
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>Отмена</button>
        <button type="submit" className="btn danger" disabled={busy}>
          {busy ? 'Удаляем…' : 'Удалить категорию'}
        </button>
      </div>
    </form>
  );
}
