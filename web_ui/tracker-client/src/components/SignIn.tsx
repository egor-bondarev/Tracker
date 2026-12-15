import { type FormEvent, useState } from 'react';
import { AuthError, type User, fetchMe } from '../lib/api';
import { t } from '../lib/i18n';
import { Icon, Logo } from './Icon';
import { LangSwitch } from './LangSwitch';

/** Token sign-in: the token is checked by the server before the page opens. */
export function SignIn({ notice, onSignedIn }: {
  notice: Error | null; onSignedIn: (token: string, user: User) => void;
}) {
  const [token, setToken] = useState('');
  const [show, setShow] = useState(false);
  const [busy, setBusy] = useState(false);
  // The cause, not its text, so the message follows a language switch.
  const [error, setError] = useState<Error | 'empty' | null>(null);

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    const value = token.trim();
    if (!value) {
      setError('empty');
      return;
    }
    setBusy(true);
    setError(null);
    try {
      onSignedIn(value, await fetchMe(value));
    } catch (err) {
      setError(err as Error);
      setBusy(false);
    }
  }

  return (
    <div className="signin-page">
      <form className="panel signin" onSubmit={onSubmit}>
        <div className="signin-head">
          <div className="brand"><Logo /><span>Tracker</span></div>
          <LangSwitch />
        </div>
        <p className="hint">{t.signInHint}</p>
        {notice && (
          <p className="err" role="status">
            {notice instanceof AuthError ? t.tokenExpired : t.serverUnreachable(notice.message)}
          </p>
        )}
        <label className="field">
          <span>{t.token}</span>
          <span className="token-input">
            <input type={show ? 'text' : 'password'} value={token} autoFocus autoComplete="current-password"
              spellCheck={false} onChange={(e) => setToken(e.target.value)} aria-invalid={Boolean(error)} />
            <button type="button" className="btn icon-btn" aria-pressed={show}
              title={show ? t.hideToken : t.showToken} aria-label={show ? t.hideToken : t.showToken}
              onClick={() => setShow(!show)}>
              <Icon name="eye" />
            </button>
          </span>
        </label>
        {error && (
          <p className="err" role="alert">
            {error === 'empty' ? t.pasteToken
              : error instanceof AuthError ? t.wrongToken : t.tokenCheckFailed(error.message)}
          </p>
        )}
        <button type="submit" className="btn primary" disabled={busy}>{busy ? t.checking : t.signIn}</button>
      </form>
    </div>
  );
}
