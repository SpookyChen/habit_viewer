import { useSyncExternalStore } from 'react';
import { getDirty, onLocalChange } from '../store/repo';
import { loadSettings, type Settings } from '../store/settings';
import { syncOnce } from './engine';
import { AuthError, GitHubClient, NetworkError, type RemoteStore } from './github';

export type SyncState = {
  status: 'unconfigured' | 'idle' | 'syncing' | 'offline' | 'error';
  pending: number;
  lastError?: string;
  lastSyncedAt?: number;
};

export const DEFAULT_DEBOUNCE_MS = 2000;

let state: SyncState = { status: 'idle', pending: 0 };
const subs = new Set<() => void>();
function setState(patch: Partial<SyncState>) {
  state = { ...state, ...patch };
  subs.forEach((f) => f());
}
export const getSyncState = () => state;
export function useSyncState(): SyncState {
  return useSyncExternalStore((cb) => (subs.add(cb), () => subs.delete(cb)), getSyncState);
}

let trigger: () => void = () => {};
export const requestSync = () => trigger();

async function refreshPending() {
  setState({ pending: Object.keys(await getDirty()).length });
}

export function startSync(deps: { remoteFactory?: (s: Settings) => RemoteStore; debounceMs?: number } = {}): () => void {
  const remoteFactory = deps.remoteFactory ?? ((s) => new GitHubClient(s));
  const debounceMs = deps.debounceMs ?? DEFAULT_DEBOUNCE_MS;
  let running = false;
  let again = false;
  let stopped = false;
  let timer: ReturnType<typeof setTimeout> | undefined;

  async function run() {
    if (stopped) return;
    if (running) {
      again = true;
      return;
    }
    running = true;
    try {
      const settings = loadSettings();
      if (!settings) {
        setState({ status: 'unconfigured', lastError: undefined });
        return;
      }
      setState({ status: 'syncing' });
      try {
        await syncOnce(remoteFactory(settings));
        setState({ status: 'idle', lastError: undefined, lastSyncedAt: Date.now() });
      } catch (err) {
        if (err instanceof NetworkError || (typeof navigator !== 'undefined' && navigator.onLine === false))
          setState({ status: 'offline', lastError: undefined });
        else if (err instanceof AuthError) setState({ status: 'error', lastError: err.message || 'Token 無效或權限不足' });
        else setState({ status: 'error', lastError: err instanceof Error ? err.message : String(err) });
      }
    } finally {
      await refreshPending();
      running = false;
      if (again && !stopped) {
        again = false;
        void run();
      }
    }
  }

  const debounced = () => {
    void refreshPending();
    clearTimeout(timer);
    timer = setTimeout(() => void run(), debounceMs);
  };
  const onOnline = () => void run();
  const onVisible = () => {
    if (document.visibilityState === 'visible') void run();
  };

  const offLocal = onLocalChange(debounced);
  window.addEventListener('online', onOnline);
  document.addEventListener('visibilitychange', onVisible);
  trigger = () => void run();
  void run();

  return () => {
    stopped = true;
    clearTimeout(timer);
    offLocal();
    window.removeEventListener('online', onOnline);
    document.removeEventListener('visibilitychange', onVisible);
    trigger = () => {};
  };
}
