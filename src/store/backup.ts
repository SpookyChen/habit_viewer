import type { Entry, Stamp, Task } from '../domain/types';
import { db } from './db';
import { TASKS_PATH, applyRemote, entriesPath, localRecords, markDirtyPaths, observeStamps } from './repo';

export async function exportAll(): Promise<string> {
  const tasks = (await localRecords(TASKS_PATH)) as Task[];
  const entries = (await db.entries.toArray()).map(({ key: _k, ...e }) => e);
  return JSON.stringify({ version: 1, exportedAt: new Date().toISOString(), tasks, entries }, null, 1);
}

export async function importAll(json: string): Promise<void> {
  const data = JSON.parse(json);
  if (data?.version !== 1 || !Array.isArray(data.tasks) || !Array.isArray(data.entries))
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
