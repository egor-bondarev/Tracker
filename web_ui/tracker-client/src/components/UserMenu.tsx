import { useCallback, useRef, useState } from 'react';
import type { User } from '../lib/api';
import { t } from '../lib/i18n';
import { Icon } from './Icon';
import { useDismiss } from './useDismiss';

export function UserMenu({ user, onManageCategories, onSignOut }: {
  user: User; onManageCategories: () => void; onSignOut: () => void;
}) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const close = useCallback(() => setOpen(false), []);
  useDismiss(box, open, close);

  return (
    <div className="user" ref={box}>
      <button className="btn user-btn" aria-haspopup="menu" aria-expanded={open} title={user.name}
        onClick={() => setOpen(!open)}>
        <Icon name="user" />
        <span className="user-name">{user.name}</span>
      </button>
      {open && (
        <div className="pop menu user-menu" role="menu">
          <button className="item" role="menuitem" onClick={() => { setOpen(false); onManageCategories(); }}>
            {t.categories}
          </button>
          <button className="item" role="menuitem" onClick={onSignOut}>
            {t.signOut} <Icon name="logout" />
          </button>
        </div>
      )}
    </div>
  );
}
