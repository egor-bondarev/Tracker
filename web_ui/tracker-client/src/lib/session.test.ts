import { describe, expect, it } from 'vitest';
import { loadToken, saveToken } from './session';

function memory() {
  const items = new Map<string, string>();
  return {
    getItem: (key: string) => items.get(key) ?? null,
    setItem: (key: string, value: string) => void items.set(key, value),
    removeItem: (key: string) => void items.delete(key),
  };
}

describe('token storage', () => {
  it('keeps the token until it is cleared', () => {
    const storage = memory();
    expect(loadToken(storage)).toBe('');
    saveToken('abc', storage);
    expect(loadToken(storage)).toBe('abc');
    saveToken('', storage);
    expect(loadToken(storage)).toBe('');
  });

  it('works without storage when the browser blocks it', () => {
    const blocked = {
      getItem: () => { throw new Error('blocked'); },
      setItem: () => { throw new Error('blocked'); },
      removeItem: () => { throw new Error('blocked'); },
    };
    expect(() => saveToken('abc', blocked)).not.toThrow();
    expect(loadToken(blocked)).toBe('');
    expect(loadToken(undefined)).toBe('');
  });
});
