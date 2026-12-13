import { BINARY_LEVELS, DEFAULT_CHOICE_LEVELS, roundToStep, validateTaskInput } from '../domain/levels';
import { yearOf } from '../domain/dates';
import { entryKey, type DateStr, type Entry, type Stamp, type Task, type TaskInput } from '../domain/types';
import { Clock, type ClockState } from '../sync/hlc';
import { mergeEntry, mergeTask } from '../sync/merge';
import { canonicalJson } from '../sync/canonical';
import { db, type StoredEntry } from './db';

export type { TaskInput };

export const TASKS_PATH = 'tasks.json';
export const entriesPath = (date: DateStr) => `entries/${yearOf(date)}.json`;
const ZERO_STAMP: Stamp = { t: 0, c: 0, device: '' };

export class InvalidTaskError extends Error {}

// ---- 本機變更通知（同步控制器用） ----
const listeners = new Set<() => void>();
export function onLocalChange(cb: () => void): () => void {
  listeners.add(cb);
  return () => listeners.delete(cb);
}
const notify = () => listeners.forEach((cb) => cb());

// ---- meta ----
async function getMeta<T>(k: string, fallback: T): Promise<T> {
  const row = await db.meta.get(k);
  return row === undefined ? fallback : (row.v as T);
}
const setMeta = (k: string, v: unknown) => db.meta.put({ k, v });

async function deviceId(): Promise<string> {
  let id = await getMeta<string | null>('deviceId', null);
  if (!id) {
    id = crypto.randomUUID();
    await setMeta('deviceId', id);
  }
  return id;
}

export async function getClock(): Promise<Clock> {
  return new Clock(await deviceId(), await getMeta<ClockState | undefined>('clock', undefined));
}
export const saveClock = (c: Clock) => setMeta('clock', c.state);

async function markDirty(path: string) {
  const dirty = await getMeta<Record<string, number>>('dirty', {});
  dirty[path] = (dirty[path] ?? 0) + 1;
  await setMeta('dirty', dirty);
}

/** 本機寫入：同一個 transaction 內取時戳、寫資料、存時鐘、標記 dirty；完成後通知。 */
async function localWrite<T>(paths: (r: T) => string[], fn: (now: () => Stamp) => Promise<T>): Promise<T> {
  const result = await db.transaction('rw', db.tasks, db.entries, db.meta, async () => {
    const clock = await getClock();
    const r = await fn(() => clock.now());
    await saveClock(clock);
    for (const p of paths(r)) await markDirty(p);
    return r;
  });
  notify();
  return result;
}

// ---- 任務 ----
function normalize(input: TaskInput): TaskInput {
  const out: TaskInput = { ...input, name: input.name.trim() };
  if (out.kind === 'number') {
    out.step = out.step ?? 1;
    out.bounds = out.bounds ?? [];
    delete out.levels;
  } else {
    out.levels = out.kind === 'binary' ? BINARY_LEVELS : out.levels?.length ? out.levels : DEFAULT_CHOICE_LEVELS();
    delete out.step;
    delete out.bounds;
    delete out.unit;
  }
  return out;
}

async function requireTask(id: string): Promise<Task> {
  const t = await db.tasks.get(id);
  if (!t) throw new Error(`找不到任務 ${id}`);
  return t;
}

export async function createTask(input: TaskInput, today: DateStr): Promise<Task> {
  const norm = normalize(input);
  const err = validateTaskInput(norm);
  if (err) throw new InvalidTaskError(err);
  return localWrite(
    () => [TASKS_PATH],
    async (now) => {
      const all = await db.tasks.toArray();
      const order = all.reduce((m, t) => Math.max(m, t.order), -1) + 1;
      const task: Task = { ...norm, id: crypto.randomUUID(), createdDate: today, order, updatedAt: now() };
      await db.tasks.put(task);
      return task;
    },
  );
}

async function patchTask(id: string, fn: (t: Task) => Task) {
  await localWrite(
    () => [TASKS_PATH],
    async (now) => {
      const t = fn(await requireTask(id));
      await db.tasks.put({ ...t, updatedAt: now() });
    },
  );
}

export async function updateTask(id: string, patch: Partial<Omit<TaskInput, 'kind'>>): Promise<void> {
  if ('kind' in patch) throw new Error('任務類型建立後不可修改');
  const t = await requireTask(id);
  const next = { ...t, ...patch };
  const err = validateTaskInput(next);
  if (err) throw new InvalidTaskError(err);
  await patchTask(id, (cur) => ({ ...cur, ...patch }));
}

export const archiveTask = (id: string, today: DateStr) => patchTask(id, (t) => ({ ...t, archivedDate: today }));
export const unarchiveTask = (id: string) =>
  patchTask(id, (t) => {
    const { archivedDate: _drop, ...rest } = t;
    return rest;
  });
export const deleteTask = (id: string) => patchTask(id, (t) => ({ ...t, deleted: true }));

export async function moveTask(id: string, dir: -1 | 1): Promise<void> {
  // 在寫入的 transaction 內讀取最新資料，只改 order，避免用舊快照蓋掉其他欄位
  await localWrite(
    () => [TASKS_PATH],
    async (now) => {
      const list = (await db.tasks.toArray())
        .filter((t) => !t.deleted && !t.archivedDate)
        .sort((a, b) => a.order - b.order);
      const i = list.findIndex((t) => t.id === id);
      const j = i + dir;
      if (i < 0 || j < 0 || j >= list.length) return;
      const [a, b] = [list[i], list[j]];
      await db.tasks.put({ ...a, order: b.order, updatedAt: now() });
      await db.tasks.put({ ...b, order: a.order, updatedAt: now() });
    },
  );
}

export async function removeChoiceLevel(taskId: string, levelId: string, replaceWith: string): Promise<void> {
  const t = await requireTask(taskId);
  const levels = t.levels ?? [];
  if (t.kind !== 'choice') throw new Error('只有程度型可以刪除等級');
  if (levels[0]?.id === levelId) throw new Error('最低等級不可刪除');
  if (!levels.some((l) => l.id === replaceWith) || replaceWith === levelId) throw new Error('替代等級無效');
  if (levels.length <= 2) throw new Error('至少需要 2 個等級');
  await patchTask(taskId, (cur) => {
    const redirects: Record<string, string> = {};
    for (const [k, v] of Object.entries(cur.levelRedirects ?? {})) redirects[k] = v === levelId ? replaceWith : v;
    redirects[levelId] = replaceWith;
    return { ...cur, levels: (cur.levels ?? []).filter((l) => l.id !== levelId), levelRedirects: redirects };
  });
}

// ---- 每日紀錄 ----
const strip = ({ key: _k, ...e }: StoredEntry): Entry => e;

export async function setEntryLevel(taskId: string, date: DateStr, v: { value?: number; levelId?: string }): Promise<void> {
  await localWrite(
    () => [entriesPath(date)],
    async (now) => {
      const key = entryKey(taskId, date);
      const cur = await db.entries.get(key);
      const next: StoredEntry = { ...(cur ?? { key, taskId, date }), valueAt: now() };
      delete next.value;
      delete next.levelId;
      if (v.value !== undefined) next.value = v.value;
      if (v.levelId !== undefined) next.levelId = v.levelId;
      await db.entries.put(next);
    },
  );
}

/** +/− 用：在 transaction 內讀取當下的值再加減，連續點擊或剛輸入完的值都不會被舊值覆蓋。 */
export async function bumpEntryValue(taskId: string, date: DateStr, delta: number, step: number): Promise<void> {
  await localWrite(
    () => [entriesPath(date)],
    async (now) => {
      const key = entryKey(taskId, date);
      const cur = await db.entries.get(key);
      const value = Math.max(0, roundToStep((cur?.value ?? 0) + delta, step));
      await db.entries.put({ ...(cur ?? { key, taskId, date }), value, valueAt: now() });
    },
  );
}

export async function setEntryNote(taskId: string, date: DateStr, note: string): Promise<void> {
  await localWrite(
    () => [entriesPath(date)],
    async (now) => {
      const key = entryKey(taskId, date);
      const cur = await db.entries.get(key);
      await db.entries.put({ ...(cur ?? { key, taskId, date, valueAt: ZERO_STAMP }), note, noteAt: now() });
    },
  );
}

// ---- 同步用 ----
export async function observeStamps(stamps: Stamp[]): Promise<void> {
  if (!stamps.length) return;
  await db.transaction('rw', db.meta, async () => {
    const clock = await getClock();
    for (const st of stamps) clock.receive(st);
    await saveClock(clock);
  });
}

export const getDirty = () => getMeta<Record<string, number>>('dirty', {});

/** 匯入等非逐筆操作後，標記檔案待上傳並通知同步。 */
export async function markDirtyPaths(paths: string[]): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    for (const p of paths) await markDirty(p);
  });
  notify();
}

export async function clearDirty(path: string, gen: number): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const dirty = await getDirty();
    if (dirty[path] !== gen) return;
    delete dirty[path];
    await setMeta('dirty', dirty);
  });
}

export const getFileShas = () => getMeta<Record<string, string>>('fileSha', {});

export async function setFileSha(path: string, sha: string): Promise<void> {
  await db.transaction('rw', db.meta, async () => {
    const shas = await getFileShas();
    shas[path] = sha;
    await setMeta('fileSha', shas);
  });
}

const yearRange = (path: string) => {
  const y = path.match(/^entries\/(\d{4})\.json$/)?.[1];
  if (!y) throw new Error(`未知的資料檔 ${path}`);
  return [`${y}-01-01`, `${y}-12-31`] as const;
};

export async function localRecords(path: string): Promise<Task[] | Entry[]> {
  if (path === TASKS_PATH) return (await db.tasks.toArray()).sort((a, b) => (a.id < b.id ? -1 : 1));
  const [from, to] = yearRange(path);
  const rows = await db.entries.where('date').between(from, to, true, true).toArray();
  return rows.map(strip).sort((a, b) => {
    const ka = entryKey(a.taskId, a.date);
    const kb = entryKey(b.taskId, b.date);
    return ka < kb ? -1 : ka > kb ? 1 : 0;
  });
}

export async function applyRemote(path: string, records: Task[] | Entry[]): Promise<void> {
  await db.transaction('rw', db.tasks, db.entries, async () => {
    if (path === TASKS_PATH) {
      for (const r of records as Task[]) {
        const cur = await db.tasks.get(r.id);
        const merged = mergeTask(cur, r);
        if (!cur || canonicalJson(cur) !== canonicalJson(merged)) await db.tasks.put(merged);
      }
      return;
    }
    yearRange(path);
    for (const r of records as Entry[]) {
      const key = entryKey(r.taskId, r.date);
      const row = await db.entries.get(key);
      const cur = row ? strip(row) : undefined;
      const merged = mergeEntry(cur, r);
      if (!cur || canonicalJson(cur) !== canonicalJson(merged)) await db.entries.put({ ...merged, key });
    }
  });
}
