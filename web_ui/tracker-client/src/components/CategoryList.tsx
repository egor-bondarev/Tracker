import type { CategoryTotal } from '../lib/aggregate';
import { type CategoryColor, colorOf } from '../lib/colors';
import { formatDuration } from '../lib/format';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

interface Props {
  totals: CategoryTotal[];
  colors: Map<string, CategoryColor>;
  selected: ReadonlySet<string>;
  onToggle: (key: string) => void;
}

export function CategoryList({ totals, colors, selected, onToggle }: Props) {
  const max = totals[0]?.seconds || 1;
  return (
    <section className="panel categories">
      <div className="ph">
        <h2>{t.categories}</h2>
        <span className="hint num-col">{t.time}</span>
        <span className="hint pct-col">{t.share}</span>
      </div>
      {totals.length === 0 && <div className="empty">{t.noTasksInPeriod}</div>}
      {totals.map((c) => {
        const color = colorOf(colors, c.key);
        const on = selected.has(c.key);
        return (
          <button key={c.key} className={`cat-row${on ? ' sel' : ''}`} role="checkbox" aria-checked={on}
            onClick={() => onToggle(c.key)}>
            <span className="bar" style={{ background: color.main, width: `calc(${(c.seconds / max) * 100}% - 24px)` }} />
            <span className="cb" style={on ? { background: color.main, borderColor: color.main } : undefined}>
              {on && <Icon name="check" size={11} />}
            </span>
            <span className="dot" style={{ background: color.main }} />
            <span className="name">{c.name}</span>
            <span className="num-col mono">{formatDuration(c.seconds)}</span>
            <span className="pct-col muted">{Math.round(c.share * 100)}%</span>
          </button>
        );
      })}
    </section>
  );
}
