import { db } from '../../src/store/db';
import { createTask, getDirty, setEntryLevel, setEntryNote } from '../../src/store/repo';
import { syncOnce } from '../../src/sync/engine';
import { AuthError, NetworkError } from '../../src/sync/github';
import { entryKey, type Task } from '../../src/domain/types';
import { FakeRemote } from '../helpers/fakeRemote';
import { e, mkTask, numInput, s } from '../helpers/factories';

let remote: FakeRemote;
beforeEach(async () => {
  await db.delete();
  await db.open();
  remote = new FakeRemote();
});

const taskA = mkTask({ id: 'A', kind: 'number', bounds: [3, 5], updatedAt: s(5, 0, 'other') });

test('new device pulls every year file', async () => {
  remote.seed('tasks.json', [taskA]);
  remote.seed('entries/2025.json', [e({ taskId: 'A', date: '2025-06-01', value: 1 })]);
  remote.seed('entries/2026.json', [e({ taskId: 'A', date: '2026-06-01', value: 2 })]);
  await syncOnce(remote);
  expect(await db.tasks.count()).toBe(1);
  expect(await db.entries.count()).toBe(2);
  expect(remote.calls.putFile).toBe(0);
});
test('local edits are pushed and dirty cleared', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-13', { value: 4.5 });
  const r = await syncOnce(remote);
  expect(r.pushed.sort()).toEqual(['entries/2026.json', 'tasks.json']);
  expect(remote.readEntries('entries/2026.json')[0]).toMatchObject({ value: 4.5 });
  expect(await getDirty()).toEqual({});
});
test('empty device with empty remote writes nothing', async () => {
  await syncOnce(remote);
  expect(remote.calls.putFile).toBe(0);
  expect(remote.files.size).toBe(0);
});
test('unchanged clean file is not fetched again', async () => {
  remote.seed('tasks.json', [taskA]);
  remote.seed('entries/2026.json', [e({ taskId: 'A', date: '2026-06-01', value: 2 })]);
  await syncOnce(remote);
  remote.calls.getFile = 0;
  await syncOnce(remote);
  expect(remote.calls.getFile).toBe(1); // 只有 tasks.json
});
test('409 mid-sync: retry keeps both devices data', async () => {
  remote.seed('tasks.json', [taskA]);
  await syncOnce(remote);
  await setEntryLevel('A', '2026-12-01', { value: 1 });
  remote.beforeNextPut(() => remote.writeEntries('entries/2026.json', [e({ taskId: 'A', date: '2026-12-02', value: 3, valueAt: s(9, 0, 'other') })]));
  await syncOnce(remote);
  expect(remote.readEntries('entries/2026.json').map((x) => x.date)).toEqual(['2026-12-01', '2026-12-02']);
  expect(await db.entries.count()).toBe(2);
  expect(await getDirty()).toEqual({});
});
test('edit during a conflicting PUT survives the retry', async () => {
  remote.seed('tasks.json', [taskA]);
  await syncOnce(remote);
  await setEntryLevel('A', '2026-12-01', { value: 1 });
  remote.beforeNextPut(async () => {
    await setEntryLevel('A', '2026-12-01', { value: 4 });
    await setEntryNote('A', '2026-12-01', '新備註');
    remote.writeEntries('entries/2026.json', [e({ taskId: 'A', date: '2026-12-01', value: 9, valueAt: s(1, 0, 'other') })]);
  });
  await syncOnce(remote);
  const local = (await db.entries.get(entryKey('A', '2026-12-01')))!;
  expect(local).toMatchObject({ value: 4, note: '新備註' });
  expect(remote.readEntries('entries/2026.json')[0]).toMatchObject({ value: 4, note: '新備註' });
});
test('edit during sync is not marked clean', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await syncOnce(remote); // tasks.json 先同步乾淨，下一次 PUT 就是 entries 檔
  await setEntryLevel(t.id, '2026-12-01', { value: 1 });
  remote.beforeNextPut(() => setEntryLevel(t.id, '2026-12-02', { value: 2 }));
  await syncOnce(remote);
  expect(Object.keys(await getDirty()).length).toBeGreaterThan(0);
  await syncOnce(remote);
  expect(await getDirty()).toEqual({});
  expect(remote.readEntries('entries/2026.json')).toHaveLength(2);
});
test('remotely deleted year file is rebuilt from local data', async () => {
  remote.seed('tasks.json', [taskA]);
  remote.seed('entries/2025.json', [e({ taskId: 'A', date: '2025-06-01', value: 1 })]);
  await syncOnce(remote);
  remote.delete('entries/2025.json');
  await syncOnce(remote);
  expect(remote.readEntries('entries/2025.json')).toHaveLength(1);
});
test('pulled future stamps are persisted to the clock', async () => {
  const future = Date.now() + 3_600_000;
  remote.seed('tasks.json', [taskA]);
  remote.seed('entries/2026.json', [e({ taskId: 'A', date: '2026-12-01', value: 7, valueAt: s(future, 0, 'fast') })]);
  await syncOnce(remote);
  await setEntryLevel('A', '2026-12-01', { value: 2 });
  await syncOnce(remote);
  expect(remote.readEntries('entries/2026.json')[0].value).toBe(2);
});
test('deleted task tombstone wins over stale remote edit', async () => {
  remote.seed('tasks.json', [taskA]);
  await syncOnce(remote);
  const del: Task = { ...(await db.tasks.get('A'))!, deleted: true, updatedAt: s(10, 0, 'me') };
  await db.tasks.put(del);
  remote.writeTasks([{ ...taskA, name: '舊裝置改名', updatedAt: s(20, 0, 'old') }]);
  await syncOnce(remote);
  expect((await db.tasks.get('A'))!.deleted).toBe(true);
});
test('auth error keeps local data and dirty flag', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-01', { value: 1 });
  remote.failWith(new AuthError('bad token'));
  await expect(syncOnce(remote)).rejects.toBeInstanceOf(AuthError);
  expect(await db.entries.count()).toBe(1);
  expect(await getDirty()).toHaveProperty('entries/2026.json');
});
test('network error propagates and keeps dirty', async () => {
  await createTask(numInput, '2026-12-13');
  remote.failWith(new NetworkError('offline'));
  await expect(syncOnce(remote)).rejects.toBeInstanceOf(NetworkError);
  expect(await getDirty()).toHaveProperty('tasks.json');
});
test('malformed remote file is not overwritten', async () => {
  await createTask(numInput, '2026-12-13');
  remote.files.set('tasks.json', { text: 'not json', sha: 'x' });
  await expect(syncOnce(remote)).rejects.toThrow();
  expect(remote.files.get('tasks.json')!.text).toBe('not json');
});
test('remote file with an invalid record is rejected and nothing is applied', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await syncOnce(remote);
  const bad = { ...(await db.tasks.get(t.id))!, name: '壞資料', updatedAt: { t: 'bad', c: 0, device: 'x' } };
  remote.files.set('tasks.json', { text: JSON.stringify({ version: 1, tasks: [bad] }), sha: 'zzz' });
  await expect(syncOnce(remote)).rejects.toThrow(/格式錯誤/);
  expect((await db.tasks.get(t.id))!.name).toBe('跑步');
});
test('entry with invalid date is rejected', async () => {
  remote.seed('tasks.json', [taskA]);
  remote.files.set('entries/2026.json', { text: JSON.stringify({ version: 1, entries: [{ taskId: 'A', date: '2026/12/01', valueAt: s(1) }] }), sha: 'q' });
  await expect(syncOnce(remote)).rejects.toThrow(/格式錯誤/);
  expect(await db.entries.count()).toBe(0);
});
