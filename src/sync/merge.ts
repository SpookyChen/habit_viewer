import { entryKey, type Entry, type Stamp, type Task } from '../domain/types';
import { compareStamp } from './hlc';

const newer = (a: Stamp | undefined, b: Stamp | undefined) =>
  !b ? true : !a ? false : compareStamp(a, b) >= 0;

export function mergeTask(a?: Task, b?: Task): Task {
  if (!a) return b!;
  if (!b) return a;
  const aWins = compareStamp(a.updatedAt, b.updatedAt) >= 0;
  const [win, lose] = aWins ? [a, b] : [b, a];
  const out: Task = { ...win };
  if (a.deleted || b.deleted) out.deleted = true;
  const redirects = { ...lose.levelRedirects, ...win.levelRedirects };
  if (Object.keys(redirects).length) {
    out.levelRedirects = redirects;
    if (out.levels) out.levels = out.levels.filter((l) => !(l.id in redirects));
  }
  return out;
}

export function mergeEntry(a?: Entry, b?: Entry): Entry {
  if (!a) return b!;
  if (!b) return a;
  const v = compareStamp(a.valueAt, b.valueAt) >= 0 ? a : b;
  const n = newer(a.noteAt, b.noteAt) ? a : b;
  const out: Entry = { taskId: a.taskId, date: a.date, valueAt: v.valueAt };
  if (v.value !== undefined) out.value = v.value;
  if (v.levelId !== undefined) out.levelId = v.levelId;
  if (n.noteAt) {
    out.noteAt = n.noteAt;
    if (n.note !== undefined) out.note = n.note;
  }
  return out;
}

function mergeBy<T>(local: T[], remote: T[], key: (x: T) => string, merge: (a?: T, b?: T) => T): T[] {
  const m = new Map<string, T>();
  for (const x of local) m.set(key(x), x);
  for (const x of remote) m.set(key(x), merge(m.get(key(x)), x));
  return [...m.entries()].sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0)).map(([, v]) => v);
}

export const mergeTasks = (local: Task[], remote: Task[]) => mergeBy(local, remote, (t) => t.id, mergeTask);
export const mergeEntries = (local: Entry[], remote: Entry[]) =>
  mergeBy(local, remote, (e) => entryKey(e.taskId, e.date), mergeEntry);
