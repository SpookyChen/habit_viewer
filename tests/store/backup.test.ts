import { db } from '../../src/store/db';
import { createTask, getDirty, setEntryLevel, setEntryNote } from '../../src/store/repo';
import { exportAll, importAll } from '../../src/store/backup';
import { entryKey } from '../../src/domain/types';
import { numInput, s } from '../helpers/factories';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

test('export → import on empty db restores everything and marks dirty', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2025-12-31', { value: 2 });
  await setEntryNote(t.id, '2026-01-01', '新年');
  const json = await exportAll();
  expect(JSON.parse(json)).toMatchObject({ version: 1 });
  await db.delete();
  await db.open();
  await importAll(json);
  expect(await db.tasks.count()).toBe(1);
  expect(await db.entries.count()).toBe(2);
  expect(Object.keys(await getDirty()).sort()).toEqual(['entries/2025.json', 'entries/2026.json', 'tasks.json']);
});
test('import merges rather than overwrites newer local data', async () => {
  const t = await createTask(numInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-01', { value: 5 });
  const old = JSON.stringify({
    version: 1, tasks: [], entries: [{ taskId: t.id, date: '2026-12-01', value: 1, valueAt: s(1, 0, 'old') }],
  });
  await importAll(old);
  expect((await db.entries.get(entryKey(t.id, '2026-12-01')))!.value).toBe(5);
});
test('import rejects invalid json', async () => {
  await expect(importAll('{"version":2}')).rejects.toThrow();
});
test('import with an invalid record is rejected and nothing is applied', async () => {
  const bad = JSON.stringify({ version: 1, tasks: [], entries: [{ taskId: 'A', date: '2026-12-01', value: 1, valueAt: { t: NaN, c: 0, device: 'x' } }] });
  await expect(importAll(bad.replace('null', '"x"'))).rejects.toThrow();
  expect(await db.entries.count()).toBe(0);
});
