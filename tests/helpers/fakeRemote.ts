import { mergeEntries, mergeTasks } from '../../src/sync/merge';
import { canonicalJson } from '../../src/sync/canonical';
import { ConflictError, type RemoteStore } from '../../src/sync/github';
import type { Entry, Task } from '../../src/domain/types';

function hash(s: string) {
  let h = 5381;
  for (let i = 0; i < s.length; i++) h = ((h * 33) ^ s.charCodeAt(i)) >>> 0;
  return h.toString(16);
}
const isTasks = (p: string) => p === 'tasks.json';
const serialize = (p: string, recs: unknown[]) =>
  canonicalJson(isTasks(p) ? { version: 1, tasks: recs } : { version: 1, entries: recs }, 1) + '\n';

/** 記憶體內的 GitHub repo；sha 為內容雜湊，PUT 帶過期 sha 會丟 ConflictError（與 GitHub 相同）。 */
export class FakeRemote implements RemoteStore {
  files = new Map<string, { text: string; sha: string }>();
  calls = { getFile: 0, listDir: 0, putFile: 0 };
  private fail: Error | null = null;
  private hook: { fn: () => unknown; conflict: boolean } | null = null;

  private set(path: string, text: string) {
    this.files.set(path, { text, sha: hash(path + text) });
  }
  seed(path: string, records: (Task | Entry)[]) {
    this.set(path, serialize(path, records));
  }
  readRecords<T>(path: string): T[] {
    const f = this.files.get(path);
    if (!f) return [];
    const j = JSON.parse(f.text);
    return isTasks(path) ? j.tasks : j.entries;
  }
  readEntries(path: string) {
    return this.readRecords<Entry>(path);
  }
  /** 模擬另一台裝置正確同步後寫入（與既有內容合併）。 */
  writeEntries(path: string, records: Entry[]) {
    this.seed(path, mergeEntries(this.readEntries(path), records));
  }
  writeTasks(records: Task[]) {
    this.seed('tasks.json', mergeTasks(this.readRecords<Task>('tasks.json'), records));
  }
  delete(path: string) {
    this.files.delete(path);
  }
  failWith(err: Error) {
    this.fail = err;
  }
  beforeNextPut(fn: () => unknown, opts: { conflict?: boolean } = {}) {
    this.hook = { fn, conflict: !!opts.conflict };
  }
  private checkFail() {
    if (this.fail) {
      const e = this.fail;
      this.fail = null;
      throw e;
    }
  }

  async getFile(path: string) {
    this.calls.getFile++;
    this.checkFail();
    const f = this.files.get(path);
    return f ? { ...f } : null;
  }
  async listDir(dir: string) {
    this.calls.listDir++;
    this.checkFail();
    return [...this.files.entries()]
      .filter(([p]) => p.startsWith(dir + '/'))
      .map(([path, f]) => ({ path, sha: f.sha }));
  }
  async putFile(path: string, text: string, sha: string | undefined) {
    this.calls.putFile++;
    this.checkFail();
    if (this.hook) {
      const h = this.hook;
      this.hook = null;
      await h.fn();
      if (h.conflict) throw new ConflictError('simulated');
    }
    const cur = this.files.get(path);
    if ((cur && cur.sha !== sha) || (!cur && sha)) throw new ConflictError('sha mismatch');
    this.set(path, text);
    return { sha: this.files.get(path)!.sha };
  }
}
