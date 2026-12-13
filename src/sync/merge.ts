import { entryKey, type Entry, type Level, type Stamp, type Task } from '../domain/types';
import { canonicalJson } from './canonical';
import { compareStamp } from './hlc';

const cmpStr = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

/** 依時戳比較；時戳完全相同時以內容的穩定序列化決勝，確保 merge(a,b) === merge(b,a)。 */
function cmp(sa: Stamp | undefined, sb: Stamp | undefined, ca: unknown, cb: unknown): number {
  if (!sa && !sb) return cmpStr(canonicalJson(ca), canonicalJson(cb));
  if (!sb) return 1;
  if (!sa) return -1;
  return compareStamp(sa, sb) || cmpStr(canonicalJson(ca), canonicalJson(cb));
}

/** 合併等級轉址：取聯集、打破循環（保留循環中 id 最小的等級），並把轉址終點救回等級清單。 */
function mergeLevels(win: Task, lose: Task): Pick<Task, 'levels' | 'levelRedirects'> {
  const redirects: Record<string, string> = { ...lose.levelRedirects, ...win.levelRedirects };
  for (const start of Object.keys(redirects).sort()) {
    const path: string[] = [];
    let cur = start;
    while (cur in redirects && !path.includes(cur)) {
      path.push(cur);
      cur = redirects[cur];
    }
    if (path.includes(cur)) delete redirects[path.slice(path.indexOf(cur)).sort()[0]];
  }
  const levels: Level[] = (win.levels ?? []).filter((l) => !(l.id in redirects));
  const sources = [win.levels ?? [], lose.levels ?? []];
  for (const start of Object.keys(redirects).sort()) {
    let end = start;
    while (end in redirects) end = redirects[end];
    if (levels.some((l) => l.id === end)) continue;
    for (const src of sources) {
      const i = src.findIndex((l) => l.id === end);
      if (i >= 0) {
        levels.splice(Math.min(i, levels.length), 0, src[i]);
        break;
      }
    }
  }
  return { levels, levelRedirects: redirects };
}

export function mergeTask(a?: Task, b?: Task): Task {
  if (!a) return b!;
  if (!b) return a;
  const [win, lose] = cmp(a.updatedAt, b.updatedAt, a, b) >= 0 ? [a, b] : [b, a];
  const out: Task = { ...win };
  if (a.deleted || b.deleted) out.deleted = true;
  if (Object.keys({ ...a.levelRedirects, ...b.levelRedirects }).length) {
    const { levels, levelRedirects } = mergeLevels(win, lose);
    out.levelRedirects = levelRedirects;
    if (win.levels) out.levels = levels;
  }
  return out;
}

export function mergeEntry(a?: Entry, b?: Entry): Entry {
  if (!a) return b!;
  if (!b) return a;
  const val = (e: Entry) => [e.value ?? null, e.levelId ?? null];
  const v = cmp(a.valueAt, b.valueAt, val(a), val(b)) >= 0 ? a : b;
  const n = cmp(a.noteAt, b.noteAt, a.note ?? null, b.note ?? null) >= 0 ? a : b;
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
  return [...m.entries()].sort(([a], [b]) => cmpStr(a, b)).map(([, v]) => v);
}

export const mergeTasks = (local: Task[], remote: Task[]) => mergeBy(local, remote, (t) => t.id, mergeTask);
export const mergeEntries = (local: Entry[], remote: Entry[]) =>
  mergeBy(local, remote, (e) => entryKey(e.taskId, e.date), mergeEntry);
