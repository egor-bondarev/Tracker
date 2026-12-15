import { type FormEvent, useEffect, useRef, useState } from 'react';
import { AuthError, type Category, type TasksFate, deleteCategory } from '../lib/api';
import { type CategoryColor, colorOf } from '../lib/colors';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

interface Props {
  token: string;
  categories: Category[];
  colors: Map<string, CategoryColor>;
  onClose: () => void;
  /** Called after a delete, with the deleted id, so the page reloads its data. */
  onDeleted: (id: number) => void;
  onAuthError: (error: AuthError) => void;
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
          onCancel={() => { setDeleting(null); setStatus(t.deleteCancelled); }}
          onDeleted={() => {
            setDeleting(null);
            setStatus(t.categoryDeleted(deleting.name));
            onDeleted(deleting.id);
          }}
          onAuthError={onAuthError} />
      ) : (
        <>
          <div className="dialog-head">
            <h2 id="manage-title">{t.categories}</h2>
            <button className="btn icon-btn" aria-label={t.close} onClick={() => dialog.current?.close()}>
              <Icon name="close" />
            </button>
          </div>
          {categories.length === 0 && <p className="muted dialog-body">{t.noCategories}</p>}
          <ul className="manage-list">
            {categories.map((c) => (
              <li key={c.id} className="manage-row">
                <span className="dot" style={{ background: colorOf(colors, String(c.id)).main }} />
                <span className="name">{c.name}</span>
                {c.archived && <span className="hint">{t.archived}</span>}
                <span className="hint num-col">{t.countTasks(c.taskCount)}</span>
                <button className="btn icon-btn" aria-label={t.deleteCategoryNamed(c.name)}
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
  onAuthError: (error: AuthError) => void;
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
        setError(t.pickTargetCategory);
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
      if (err instanceof AuthError) onAuthError(err);
      else setError(t.deleteFailed((err as Error).message));
      setBusy(false);
    }
  };

  return (
    <form onSubmit={submit} noValidate>
      <div className="dialog-head">
        <h2 id="manage-title">{t.deleteCategoryQuestion(category.name)}</h2>
      </div>
      <div className="dialog-body">
        {count > 0 ? (
          <fieldset className="fate">
            <legend>{t.tasksFate(count)}</legend>
            {canMove && (
              <label className="choice">
                <input type="radio" name="fate" checked={fateMode === 'move'}
                  onChange={() => setMode('move')} />
                {t.moveTasks}
              </label>
            )}
            {canMove && (
              <label className="choice-select">
                <span className="sr-only">{t.targetCategory}</span>
                <select value={target} disabled={fateMode !== 'move'} aria-invalid={Boolean(error) && !target}
                  onChange={(e) => { setTarget(e.target.value); setError(''); }}>
                  <option value="">{t.pickCategory}</option>
                  {targets.map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}
                </select>
              </label>
            )}
            <label className="choice">
              <input type="radio" name="fate" checked={fateMode === 'detach'}
                onChange={() => { setMode('detach'); setError(''); }} />
              {t.detachTasks}
            </label>
          </fieldset>
        ) : (
          <p className="muted">{t.categoryIsEmpty}</p>
        )}
        <p className="hint">{t.deleteIsFinal}</p>
        <p className="err" role="alert">{error}</p>
      </div>
      <div className="dialog-foot">
        <button type="button" className="btn" onClick={onCancel} disabled={busy}>{t.cancel}</button>
        <button type="submit" className="btn danger" disabled={busy}>
          {busy ? t.deleting : t.deleteCategory}
        </button>
      </div>
    </form>
  );
}
