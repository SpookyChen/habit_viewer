export interface RemoteStore {
  getFile(path: string): Promise<{ text: string; sha: string } | null>;
  listDir(path: string): Promise<{ path: string; sha: string }[]>;
  putFile(path: string, text: string, sha: string | undefined, message: string): Promise<{ sha: string }>;
}

export class ConflictError extends Error {}
export class AuthError extends Error {}
export class NetworkError extends Error {}
export class RemoteError extends Error {}

export function encodeUtf8Base64(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = '';
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
}

export function decodeUtf8Base64(b64: string): string {
  const bin = atob(b64.replace(/\s/g, ''));
  const bytes = Uint8Array.from(bin, (c) => c.charCodeAt(0));
  return new TextDecoder().decode(bytes);
}

type Cfg = { token: string; owner: string; repo: string };

export class GitHubClient implements RemoteStore {
  private readonly cfg: Cfg;
  private readonly fetchFn: typeof fetch;
  constructor(cfg: Cfg, fetchFn: typeof fetch = (...a) => fetch(...a)) {
    this.cfg = cfg;
    this.fetchFn = fetchFn;
  }

  private url(path: string) {
    const p = path.split('/').map(encodeURIComponent).join('/');
    const { owner, repo } = this.cfg;
    return `https://api.github.com/repos/${encodeURIComponent(owner)}/${encodeURIComponent(repo)}/contents/${p}`;
  }

  private async call(path: string, init: { method?: string; body?: string; accept?: string } = {}): Promise<Response | null> {
    let r: Response;
    try {
      r = await this.fetchFn(this.url(path), {
        method: init.method,
        body: init.body,
        cache: 'no-store',
        headers: {
          Authorization: `Bearer ${this.cfg.token}`,
          Accept: init.accept ?? 'application/vnd.github+json',
          'X-GitHub-Api-Version': '2022-11-28',
          ...(init.body ? { 'Content-Type': 'application/json' } : {}),
        },
      });
    } catch (e) {
      throw new NetworkError(e instanceof Error ? e.message : String(e));
    }
    if (r.ok) return r;
    if (r.status === 404) return null;
    const msg = await r.text().then((t) => {
      try { return String(JSON.parse(t).message ?? t); } catch { return t; }
    });
    if (r.status === 401) throw new AuthError(`Token 無效或已過期（${msg}）`);
    if (r.status === 403) throw new AuthError(`Token 權限不足：需要 habit-data 的 Contents「Read and write」（${msg}）`);
    if (r.status === 409 || (r.status === 422 && msg.includes('sha'))) throw new ConflictError(msg);
    throw new RemoteError(`${r.status} ${msg}`);
  }

  async getFile(path: string) {
    const r = await this.call(path);
    if (!r) return null;
    const j = await r.json();
    if (j.encoding === 'none' || (!j.content && j.size > 0)) {
      // 超過 1 MB 的檔案不會內嵌內容：改用 raw 格式取內容，sha 沿用上面的中繼資料。
      // 若兩次請求之間檔案被改，之後帶舊 sha 的 PUT 會衝突並重試，不會遺失資料。
      const raw = await this.call(path, { accept: 'application/vnd.github.raw+json' });
      if (!raw) return null;
      return { text: await raw.text(), sha: String(j.sha) };
    }
    return { text: decodeUtf8Base64(j.content ?? ''), sha: String(j.sha) };
  }

  async listDir(path: string) {
    const r = await this.call(path);
    if (!r) return [];
    const j = await r.json();
    if (!Array.isArray(j)) return [];
    return j.filter((x) => x.type === 'file').map((x) => ({ path: String(x.path), sha: String(x.sha) }));
  }

  async putFile(path: string, text: string, sha: string | undefined, message: string) {
    const body: Record<string, string> = { message, content: encodeUtf8Base64(text) };
    if (sha) body.sha = sha;
    const r = await this.call(path, { method: 'PUT', body: JSON.stringify(body) });
    if (!r) throw new AuthError('找不到資料 repo：請確認帳號與 repo 名稱，以及 token 的 Repository access 有選到這個 repo');
    const j = await r.json();
    return { sha: String(j.content.sha) };
  }
}
