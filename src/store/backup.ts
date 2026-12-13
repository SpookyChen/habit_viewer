import type { Entry, Stamp, Task } from '../domain/types';
import { isEntry, isTask } from '../sync/validate';
import { db } from './db';
import { TASKS_PATH, applyRemote, entriesPath, markDirtyPaths, observeStamps } from './repo';

export async function exportAll(): Promise<string> {
  // 同一個唯讀 transaction：任務與紀錄是同一時間點的快照
  const [tasks, rows] = await db.transaction('r', db.tasks, db.entries, () =>
    Promise.all([db.tasks.toArray(), db.entries.toArray()]),
  );
  tasks.sort((a, b) => (a.id < b.id ? -1 : 1));
  const entries = rows.map(({ key: _k, ...e }) => e);
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), tasks, entries }, null, 1);
}

export async function importAll(json: string): Promise<void> {
  const data = JSON.parse(json);
  if (data?.version !== 1 || !Array.isArray(data.tasks) || !Array.isArray(data.entries)
    || !data.tasks.every(isTask) || !data.entries.every(isEntry))
    throw new Error('不是有效的備份檔');
  const tasks = data.tasks as Task[];
  const entries = data.entries as Entry[];
  const stamps: Stamp[] = [
    ...tasks.map((t) => t.updatedAt),
    ...entries.flatMap((e) => (e.noteAt ? [e.valueAt, e.noteAt] : [e.valueAt])),
  ];
  await observeStamps(stamps);
  const byPath = new Map<string, Entry[]>();
  for (const e of entries) {
    const p = entriesPath(e.date);
    byPath.set(p, [...(byPath.get(p) ?? []), e]);
  }
  if (tasks.length) await applyRemote(TASKS_PATH, tasks);
  for (const [p, recs] of byPath) await applyRemote(p, recs);
  await markDirtyPaths([...(tasks.length ? [TASKS_PATH] : []), ...byPath.keys()]);
}
