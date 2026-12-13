import { db } from '../../src/store/db';
import {
  applyRemote, archiveTask, clearDirty, createTask, deleteTask, getDirty, getFileShas, localRecords,
  moveTask, observeStamps, onLocalChange, removeChoiceLevel, setEntryLevel, setEntryNote, setFileSha,
  unarchiveTask, updateTask, InvalidTaskError,
} from '../../src/store/repo';
import { levelIndex } from '../../src/domain/levels';
import { entryKey, type Task } from '../../src/domain/types';
import { L, numInput, s } from '../helpers/factories';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('createTask normalizes, orders and marks tasks.json dirty', async () => {
  const a = await createTask(numInput, '2026-12-13');
  const b = await createTask({ name: '閱讀', color: '#000', kind: 'binary' }, '2026-12-13');
  expect(a.createdDate).toBe('2026-12-13');
  expect(b.order).toBe(a.order + 1);
  expect(b.levels!.map((l) => l.label)).toEqual(['無', '有']);
  expect(await getDirty()).toHaveProperty('tasks.json');
});
test('createTask choice without levels gets defaults', async () => {
  const t = await createTask({ name: '品質', color: '#000', kind: 'choice' }, '2026-12-13');
  expect(t.levels!.map((l) => l.label)).toEqual(['無', '低', '中', '高']);
});
test('createTask number without step/bounds gets defaults', async () => {
  const t = await createTask({ name: '喝水', color: '#000', kind: 'number' }, '2026-12-13');
  expect(t.step).toBe(1);
  expect(t.bounds).toEqual([]);
});
test('createTask rejects invalid input', async () => {
  await expect(createTask({ ...numInput, step: 0 }, '2026-12-13')).rejects.toBeInstanceOf(InvalidTaskError);
});
test('setEntryLevel stamps and marks year file dirty', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-13', { value: 4.5 });
  const e = await db.entries.get(entryKey(t.id, '2026-12-13'));
  expect(e?.value).toBe(4.5);
  expect(e?.valueAt.t).toBeGreaterThan(0);
  expect(await getDirty()).toMatchObject({ 'tasks.json': expect.any(Number), 'entries/2026.json': expect.any(Number) });
});
test('note does not touch valueAt', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-13', { value: 1 });
  const before = (await db.entries.get(entryKey(t.id, '2026-12-13')))!.valueAt;
  await setEntryNote(t.id, '2026-12-13', '配速 6');
  const after = (await db.entries.get(entryKey(t.id, '2026-12-13')))!;
  expect(after.valueAt).toEqual(before);
  expect(after.note).toBe('配速 6');
  expect(after.noteAt).toBeDefined();
});
test('note on a day without value creates entry with zero valueAt', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryNote(t.id, '2026-12-10', 'x');
  const e = (await db.entries.get(entryKey(t.id, '2026-12-10')))!;
  expect(e.value).toBeUndefined();
  expect(e.valueAt).toEqual({ t: 0, c: 0, device: '' });
});
test('clearDirty ignores stale generation', async () => {
  const { id } = await createTask(numInput, '2026-12-13');
  await setEntryLevel(id, '2026-01-01', { value: 1 });
  const gen = (await getDirty())['entries/2026.json'];
  await setEntryLevel(id, '2026-01-02', { value: 2 });
  await clearDirty('entries/2026.json', gen);
  expect((await getDirty())['entries/2026.json']).toBeDefined();
  await clearDirty('entries/2026.json', (await getDirty())['entries/2026.json']);
  expect((await getDirty())['entries/2026.json']).toBeUndefined();
});
test('removeChoiceLevel redirects instead of rewriting entries', async () => {
  const t = await createTask({ name: 'q', color: '#000', kind: 'choice', levels: [L('n', '無'), L('mid', '中'), L('high', '高')] }, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-01', { levelId: 'mid' });
  await removeChoiceLevel(t.id, 'mid', 'high');
  const nt = (await db.tasks.get(t.id))!;
  expect(nt.levels!.map((l) => l.id)).toEqual(['n', 'high']);
  expect(nt.levelRedirects).toEqual({ mid: 'high' });
  const e = (await db.entries.get(entryKey(t.id, '2026-12-01')))!;
  expect(e.levelId).toBe('mid');
  expect(levelIndex(nt, e)).toBe(1);
});
test('removeChoiceLevel repoints older redirects and refuses lowest level', async () => {
  const t = await createTask({ name: 'q', color: '#000', kind: 'choice', levels: [L('n', '無'), L('a', 'A'), L('b', 'B'), L('c', 'C')] }, '2026-12-13');
  await removeChoiceLevel(t.id, 'a', 'b');
  await removeChoiceLevel(t.id, 'b', 'c');
  expect((await db.tasks.get(t.id))!.levelRedirects).toEqual({ a: 'c', b: 'c' });
  await expect(removeChoiceLevel(t.id, 'n', 'c')).rejects.toThrow();
});
test('updateTask rejects kind change and invalid input', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await expect(updateTask(t.id, { kind: 'binary' } as never)).rejects.toThrow();
  await expect(updateTask(t.id, { step: 0 })).rejects.toBeInstanceOf(InvalidTaskError);
  await updateTask(t.id, { name: '慢跑' });
  const nt = (await db.tasks.get(t.id))!;
  expect(nt.name).toBe('慢跑');
  expect(nt.updatedAt.t).toBeGreaterThanOrEqual(t.updatedAt.t);
});
test('archive / unarchive set and clear archivedDate', async () => {
  const t = await createTask(numInput, '2026-12-01');
  await archiveTask(t.id, '2026-12-13');
  expect((await db.tasks.get(t.id))!.archivedDate).toBe('2026-12-13');
  await unarchiveTask(t.id);
  expect((await db.tasks.get(t.id))!.archivedDate).toBeUndefined();
});
test('deleteTask sets tombstone', async () => {
  const t = await createTask(numInput, '2026-12-01');
  await deleteTask(t.id);
  expect((await db.tasks.get(t.id))!.deleted).toBe(true);
});
test('moveTask swaps order with neighbour', async () => {
  const a = await createTask({ ...numInput, name: 'a' }, '2026-12-01');
  const b = await createTask({ ...numInput, name: 'b' }, '2026-12-01');
  await moveTask(b.id, -1);
  const tasks = (await db.tasks.toArray()).sort((x, y) => x.order - y.order);
  expect(tasks.map((t) => t.name)).toEqual(['b', 'a']);
  await moveTask(tasks[0].id, -1); // 已在最上面：不動
  expect((await db.tasks.get(b.id))!.order).toBeLessThan((await db.tasks.get(a.id))!.order);
});
test('local write after observing a future remote stamp wins', async () => {
  const t = await createTask(numInput, '2026-12-13');
  const future = Date.now() + 3_600_000;
  await observeStamps([{ t: future, c: 0, device: 'other' }]);
  await setEntryLevel(t.id, '2026-12-01', { value: 2 });
  const e = (await db.entries.get(entryKey(t.id, '2026-12-01')))!;
  expect(e.valueAt.t).toBeGreaterThanOrEqual(future);
});
test('applyRemote merges with current local data and does not mark dirty', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-01', { value: 1 });
  const dirtyBefore = await getDirty();
  await applyRemote('entries/2026.json', [
    { taskId: t.id, date: '2026-12-01', value: 9, valueAt: s(1, 0, 'old'), note: '遠端', noteAt: s(Date.now() + 10_000, 0, 'z') },
    { taskId: t.id, date: '2026-12-02', value: 3, valueAt: s(5, 0, 'z') },
  ]);
  const recs = await localRecords('entries/2026.json');
  expect(recs).toHaveLength(2);
  expect(recs[0]).toMatchObject({ date: '2026-12-01', value: 1, note: '遠端' });
  expect(recs[0]).not.toHaveProperty('key');
  expect(await getDirty()).toEqual(dirtyBefore);
});
test('applyRemote on tasks.json merges tasks', async () => {
  const t = await createTask(numInput, '2026-12-13');
  const remote: Task = { ...t, name: '遠端改名', updatedAt: s(Date.now() + 10_000, 0, 'z') };
  await applyRemote('tasks.json', [remote]);
  expect((await localRecords('tasks.json'))[0]).toMatchObject({ name: '遠端改名' });
});
test('file shas round trip', async () => {
  await setFileSha('entries/2026.json', 'abc');
  expect(await getFileShas()).toEqual({ 'entries/2026.json': 'abc' });
});
test('onLocalChange fires on writes but not on applyRemote', async () => {
  const cb = vi.fn();
  const off = onLocalChange(cb);
  const t = await createTask(numInput, '2026-12-13');
  expect(cb).toHaveBeenCalledTimes(1);
  await applyRemote('tasks.json', [t]);
  expect(cb).toHaveBeenCalledTimes(1);
  off();
});

test('moveTask does not overwrite a concurrent rename', async () => {
  const a = await createTask({ ...numInput, name: 'a' }, '2026-12-01');
  const b = await createTask({ ...numInput, name: 'b' }, '2026-12-01');
  const move = moveTask(b.id, -1);
  await updateTask(a.id, { name: 'a 改名' });
  await move;
  expect((await db.tasks.get(a.id))!.name).toBe('a 改名');
  expect((await db.tasks.get(b.id))!.order).toBeLessThan((await db.tasks.get(a.id))!.order);
});
