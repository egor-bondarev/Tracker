import { type CategoryColor, colorOf } from '../lib/colors';
import { t } from '../lib/i18n';
import { Icon } from './Icon';

interface Props {
  selected: { key: string; name: string }[];
  search: string;
  colors: Map<string, CategoryColor>;
  onRemove: (key: string) => void;
  onClearSearch: () => void;
  onClearAll: () => void;
}

export function FilterTags({ selected, search, colors, onRemove, onClearSearch, onClearAll }: Props) {
  if (!selected.length && !search) return null;
  return (
    <div className="tags">
      {selected.map(({ key, name }) => {
        const color = colorOf(colors, key);
        return (
          <span key={key} className="tag"
            style={{ '--tag-bg': color.soft, '--tag-fg': color.text, '--tag-main': color.main } as React.CSSProperties}>
            {name}
            <button className="x" aria-label={t.removeFilter(name)} onClick={() => onRemove(key)}>×</button>
          </span>
        );
      })}
      {search && (
        <span className="tag q">
          <Icon name="search" size={12} />{t.quoted(search)}
          <button className="x" aria-label={t.clearSearch} onClick={onClearSearch}>×</button>
        </span>
      )}
      <button className="link" onClick={onClearAll}>{t.clearAll}</button>
    </div>
  );
}
