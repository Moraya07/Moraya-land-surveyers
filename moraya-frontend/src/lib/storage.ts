const ALLOWED_KEYS = new Set([
  'moraya.theme',
  'moraya.lang',
  'moraya.rt',
  'moraya.me',
]);

function isAllowedKey(key: string): boolean {
  return ALLOWED_KEYS.has(key);
}

export const storage = {
  getItem(key: string): string | null {
    if (!isAllowedKey(key)) return null;

    try {
      return window.localStorage.getItem(key);
    } catch {
      return null;
    }
  },

  setItem(key: string, value: string): boolean {
    if (!isAllowedKey(key)) return false;

    try {
      window.localStorage.setItem(key, value);
      return true;
    } catch {
      return false;
    }
  },

  removeItem(key: string): boolean {
    if (!isAllowedKey(key)) return false;

    try {
      window.localStorage.removeItem(key);
      return true;
    } catch {
      return false;
    }
  },
};
