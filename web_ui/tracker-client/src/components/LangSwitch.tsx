import { type Lang, setLang, t, useLang } from '../lib/i18n';

const LANGS: { id: Lang; name: string }[] = [{ id: 'en', name: 'English' }, { id: 'ru', name: 'Русский' }];

export function LangSwitch() {
  const current = useLang();
  return (
    <div className="lang" role="group" aria-label={t.language}>
      {LANGS.map(({ id, name }) => (
        <button key={id} type="button" title={name} aria-pressed={id === current} onClick={() => setLang(id)}>
          {id.toUpperCase()}
        </button>
      ))}
    </div>
  );
}
