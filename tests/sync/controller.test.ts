import { db } from '../../src/store/db';
import { createTask, setEntryLevel } from '../../src/store/repo';
import { saveSettings, clearSettings } from '../../src/store/settings';
import { DEFAULT_DEBOUNCE_MS, getSyncState, startSync } from '../../src/sync/controller';
import { AuthError, NetworkError } from '../../src/sync/github';
import { FakeRemote } from '../helpers/fakeRemote';
import { numInput } from '../helpers/factories';

let remote: FakeRemote;
let stop: () => void = () => {};
beforeEach(async () => {
  stop();
  await db.delete();
  await db.open();
  localStorage.clear();
  remote = new FakeRemote();
});
afterEach(() => stop());
const start = (debounceMs = 30) => {
  stop = startSync({ remoteFactory: () => remote, debounceMs });
};
const settle = () => vi.waitFor(() => expect(['idle', 'offline', 'error', 'unconfigured']).toContain(getSyncState().status));

test('default debounce is 2 seconds', () => expect(DEFAULT_DEBOUNCE_MS).toBe(2000));
test('no settings → unconfigured and never calls remote', async () => {
  start();
  await settle();
  expect(getSyncState().status).toBe('unconfigured');
  expect(remote.calls.listDir).toBe(0);
});
test('local changes trigger one debounced sync', async () => {
  saveSettings({ token: 't', owner: 'o', repo: 'r' });
  start();
  await vi.waitFor(() => expect(getSyncState().status).toBe('idle'));
  const runs = remote.calls.listDir;
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-01', { value: 1 });
  await setEntryLevel(t.id, '2026-12-02', { value: 2 });
  await vi.waitFor(() => expect(remote.calls.listDir).toBe(runs + 1));
  await vi.waitFor(() => expect(getSyncState().pending).toBe(0));
  await new Promise((r) => setTimeout(r, 80));
  expect(remote.calls.listDir).toBe(runs + 1);
  expect(remote.readEntries('entries/2026.json')).toHaveLength(2);
});
test('network error → offline with pending count', async () => {
  saveSettings({ token: 't', owner: 'o', repo: 'r' });
  await createTask(numInput, '2026-12-13');
  remote.failWith(new NetworkError('x'));
  start();
  await vi.waitFor(() => expect(getSyncState().status).toBe('offline'));
  expect(getSyncState().pending).toBe(1);
});
test('auth error → error with message', async () => {
  saveSettings({ token: 't', owner: 'o', repo: 'r' });
  remote.failWith(new AuthError('Token 無效或已過期'));
  start();
  await vi.waitFor(() => expect(getSyncState().status).toBe('error'));
  expect(getSyncState().lastError).toBe('Token 無效或已過期');
});
test('online event triggers sync', async () => {
  saveSettings({ token: 't', owner: 'o', repo: 'r' });
  start();
  await vi.waitFor(() => expect(getSyncState().status).toBe('idle'));
  const runs = remote.calls.listDir;
  window.dispatchEvent(new Event('online'));
  await vi.waitFor(() => expect(remote.calls.listDir).toBe(runs + 1));
});
test('clearing settings → unconfigured on next run', async () => {
  saveSettings({ token: 't', owner: 'o', repo: 'r' });
  start();
  await vi.waitFor(() => expect(getSyncState().status).toBe('idle'));
  clearSettings();
  window.dispatchEvent(new Event('online'));
  await vi.waitFor(() => expect(getSyncState().status).toBe('unconfigured'));
});
