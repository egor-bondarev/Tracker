import { useCallback, useEffect, useRef, useState } from 'react';
import { t } from '../lib/i18n';
import {
  PRESETS, type Period, type PeriodKind, canGoForward, isoDate, periodLabel, periodRange,
} from '../lib/period';
import { Icon } from './Icon';
import { useDismiss } from './useDismiss';

const HOTKEYS: Record<string, PeriodKind> = Object.fromEntries(
  PRESETS.flat().filter((p) => p.key).map((p) => [p.key!.toLowerCase(), p.kind]),
);

interface Props {
  period: Period;
  today: Date;
  onChange: (period: Period) => void;
}

export function PeriodPicker({ period, today, onChange }: Props) {
  const [open, setOpen] = useState(false);
  const [customOpen, setCustomOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => { setOpen(false); setCustomOpen(false); }, []);
  useDismiss(box, open, close);

  const choose = useCallback((kind: PeriodKind) => {
    onChange({ kind, offset: 0 });
    close();
  }, [onChange, close]);

  // Single-key shortcuts as in the menu, ignored while typing in a field.
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement;
      if (e.ctrlKey || e.metaKey || e.altKey || target.closest('input, textarea, select')) return;
      const key = e.key.toLowerCase();
      if (HOTKEYS[key]) choose(HOTKEYS[key]);
      else if (key === 'c') { setOpen(true); setCustomOpen(true); }
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [choose]);

  const shift = (step: number) => onChange({ ...period, offset: period.offset + step });

  return (
    <div className="period" ref={box}>
      <button className="btn icon-btn" aria-label={t.previousPeriod} onClick={() => shift(-1)}>
        <Icon name="left" />
      </button>
      <button className="btn period-btn" aria-haspopup="menu" aria-expanded={open} onClick={() => setOpen(!open)}>
        <Icon name="calendar" />
        <span className="period-label" title={periodLabel(period, today)}>{periodLabel(period, today)}</span>
        <Icon name="down" />
      </button>
      <button className="btn icon-btn" aria-label={t.nextPeriod} disabled={!canGoForward(period, today)}
        onClick={() => shift(1)}>
        <Icon name="right" />
      </button>
      {open && (
        <div className="pop menu" role="menu">
          {PRESETS.map((group, i) => (
            <div key={i}>
              {i > 0 && <div className="sep" />}
              {group.map((p) => (
                <button key={p.kind} role="menuitem"
                  className={`item${period.kind === p.kind && period.offset === 0 ? ' on' : ''}`}
                  onClick={() => choose(p.kind)}>
                  <span>{t.periods[p.kind]}</span><span className="kbd">{p.key}</span>
                </button>
              ))}
            </div>
          ))}
          <div className="sep" />
          <button role="menuitem" className={`item${period.kind === 'custom' ? ' on' : ''}`}
            onClick={() => setCustomOpen(!customOpen)}>
            <span>{t.periods.custom}</span><span className="kbd">C</span>
          </button>
          {customOpen && (
            <CustomRange period={period} today={today}
              onApply={(from, to) => { onChange({ kind: 'custom', offset: 0, custom: [from, to] }); close(); }} />
          )}
        </div>
      )}
    </div>
  );
}

function CustomRange({ period, today, onApply }: {
  period: Period; today: Date; onApply: (from: string, to: string) => void;
}) {
  const range = periodRange(period, today);
  const [from, setFrom] = useState(isoDate(range.start));
  const [to, setTo] = useState(isoDate(range.end < today ? range.end : today));
  const [error, setError] = useState('');
  const max = isoDate(today);

  const apply = () => {
    if (!from || !to || from > to) setError(t.badRange);
    else onApply(from, to);
  };

  return (
    <form className="custom" onSubmit={(e) => { e.preventDefault(); apply(); }}>
      <label>{t.from}<input type="date" value={from} max={max} onChange={(e) => { setFrom(e.target.value); setError(''); }} /></label>
      <label>{t.to}<input type="date" value={to} max={max} onChange={(e) => { setTo(e.target.value); setError(''); }} /></label>
      {error && <p className="err">{error}</p>}
      <button className="btn primary" type="submit">{t.apply}</button>
    </form>
  );
}
