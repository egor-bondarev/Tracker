/** The signed-in token, kept in this browser until the user signs out. */

const KEY = 'tracker.token';

export function loadToken(storage: Pick<Storage, 'getItem'> | undefined = globalThis.localStorage): string {
  try {
    return storage?.getItem(KEY) ?? '';
  } catch {
    // Storage can be blocked (private mode, site data off): then the user signs in every visit.
    return '';
  }
}

export function saveToken(token: string, storage: Pick<Storage, 'setItem' | 'removeItem'> | undefined = globalThis.localStorage) {
  try {
    if (token) storage?.setItem(KEY, token);
    else storage?.removeItem(KEY);
  } catch {
    // Not remembered; the current page still works.
  }
}
