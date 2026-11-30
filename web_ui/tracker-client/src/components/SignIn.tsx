import { type FormEvent, useState } from 'react';
import { AuthError, type User, fetchMe } from '../lib/api';
import { Icon, Logo } from './Icon';

/** Token sign-in: the token is checked by the server before the page opens. */
export function SignIn({ notice, onSignedIn }: { notice: string; onSignedIn: (token: string, user: User) => void }) {
  const [token, setToken] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = token.trim();
    if (!value) {
      setError('Вставьте токен');
      return;
    }
    setBusy(true);
    setError('');
    try {
      onSignedIn(value, await fetchMe(value));
    } catch (err) {
      setError(err instanceof AuthError ? 'Неверный токен' : `Не удалось проверить токен: ${(err as Error).message}`);
      setBusy(false);
    }
  }

  return (
    <div className="signin-page">
      <form className="panel signin" onSubmit={onSubmit}>
        <div className="brand"><Logo /><span>Tracker</span></div>
        <p className="hint">Войдите токеном, который выдал администратор. Тот же токен указан в настройках окна Tracker.</p>
        {notice && <p className="err" role="status">{notice}</p>}
        <label className="field">
          <span>Токен</span>
          <span className="token-input">
            <input type={show ? 'text' : 'password'} value={token} autoFocus autoComplete="current-password"
              spellCheck={false} onChange={(e) => setToken(e.target.value)} aria-invalid={Boolean(error)} />
            <button type="button" className="btn icon-btn" aria-pressed={show}
              title={show ? 'Скрыть токен' : 'Показать токен'} aria-label={show ? 'Скрыть токен' : 'Показать токен'}
              onClick={() => setShow(!show)}>
              <Icon name="eye" />
            </button>
          </span>
        </label>
        {error && <p className="err" role="alert">{error}</p>}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? 'Проверяем…' : 'Войти'}</button>
      </form>
    </div>
  );
}
