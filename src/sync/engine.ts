import type { Entry, Stamp, Task } from '../domain/types';
import {
  TASKS_PATH, applyRemote, clearDirty, getDirty, getFileShas, localRecords, observeStamps, setFileSha,
} from '../store/repo';
import { canonicalJson } from './canonical';
import { ConflictError, RemoteError, type RemoteStore } from './github';
import { isEntry, isTask } from './validate';

const MAX_ATTEMPTS = 3;
const ENTRIES_DIR = 'entries';

export function serializeFile(path: string, records: Task[] | Entry[]): string {
  const body = path === TASKS_PATH ? { version: 1, tasks: records } : { version: 1, entries: records };
  return canonicalJson(body, 1) + '\n';
}

export function parseFile(path: string, text: string): Task[] | Entry[] {
  let j: unknown;
  try {
    j = JSON.parse(text);
  } catch {
    throw new RemoteError(`資料檔 ${path} 格式錯誤，已停止同步以免覆蓋`);
  }
  const key = path === TASKS_PATH ? 'tasks' : 'entries';
  const recs = (j as Record<string, unknown>)?.[key];
  const valid = path === TASKS_PATH ? isTask : isEntry;
  if ((j as { version?: unknown })?.version !== 1 || !Array.isArray(recs) || !recs.every(valid))
    throw new RemoteError(`資料檔 ${path} 格式錯誤，已停止同步以免覆蓋`);
  return recs as Task[] | Entry[];
}

function stampsOf(path: string, recs: Task[] | Entry[]): Stamp[] {
  if (path === TASKS_PATH) return (recs as Task[]).map((t) => t.updatedAt);
  return (recs as Entry[]).flatMap((e) => (e.noteAt ? [e.valueAt, e.noteAt] : [e.valueAt]));
}

type FileResult = 'skipped' | { pulled: boolean; pushed: boolean };

async function syncFile(remote: RemoteStore, path: string, knownSha: string | undefined): Promise<FileResult> {
  for (let attempt = 0; attempt < MAX_ATTEMPTS; attempt++) {
    const gen = (await getDirty())[path];
    const file = await remote.getFile(path);
    if (file && file.sha === knownSha && gen === undefined) return 'skipped';

    const remoteRecs = file ? parseFile(path, file.text) : [];
    await observeStamps(stampsOf(path, remoteRecs));
    if (remoteRecs.length) await applyRemote(path, remoteRecs);

    const local = await localRecords(path);
    const pulled = !!file && file.sha !== knownSha;
    if (!file && local.length === 0) {
      if (gen !== undefined) await clearDirty(path, gen);
      return { pulled: false, pushed: false };
    }
    const text = serializeFile(path, local);
    let sha: string;
    let pushed = false;
    if (!file || text !== file.text) {
      try {
        sha = (await remote.putFile(path, text, file?.sha, `sync ${path}`)).sha;
      } catch (err) {
        if (err instanceof ConflictError) continue;
        throw err;
      }
      pushed = true;
    } else {
      sha = file.sha;
    }
    await setFileSha(path, sha);
    if (gen !== undefined) await clearDirty(path, gen);
    return { pulled, pushed };
  }
  throw new ConflictError(`${path} 多次同步衝突，稍後再試`);
}

/** 讀取 → 逐筆合併 → 寫回。失敗時拋出 github.ts 的錯誤類別；本機資料與 dirty 標記不會遺失。 */
export async function syncOnce(remote: RemoteStore): Promise<{ pushed: string[]; pulled: string[] }> {
  const shas = await getFileShas();
  const listing = await remote.listDir(ENTRIES_DIR);
  const listed = new Map(listing.map((f) => [f.path, f.sha]));
  const dirty = await getDirty();

  const entryPaths = new Set<string>();
  for (const [p, sha] of listed) if (sha !== shas[p]) entryPaths.add(p);
  for (const p of Object.keys(shas)) if (p.startsWith(ENTRIES_DIR + '/') && !listed.has(p)) entryPaths.add(p);
  for (const p of Object.keys(dirty)) if (p !== TASKS_PATH) entryPaths.add(p);
  const paths = [TASKS_PATH, ...[...entryPaths].sort()];

  const pushed: string[] = [];
  const pulled: string[] = [];
  for (const p of paths) {
    const r = await syncFile(remote, p, shas[p]);
    if (r === 'skipped') continue;
    if (r.pushed) pushed.push(p);
    if (r.pulled) pulled.push(p);
  }
  return { pushed, pulled };
}
