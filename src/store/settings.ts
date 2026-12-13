export type Settings = { token: string; owner: string; repo: string };

const KEY = 'habit.settings';

export function loadSettings(): Settings | null {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? 'null');
    return s && s.token && s.owner && s.repo ? (s as Settings) : null;
  } catch {
    return null;
  }
}

export const saveSettings = (s: Settings) => localStorage.setItem(KEY, JSON.stringify(s));
export const clearSettings = () => localStorage.removeItem(KEY);
