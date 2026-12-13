import {
  AuthError, ConflictError, GitHubClient, NetworkError, RemoteError, decodeUtf8Base64, encodeUtf8Base64,
} from '../../src/sync/github';

const cfg = { token: 'tok', owner: 'o', repo: 'r' };
const res = (status: number, body: unknown) =>
  new Response(body === undefined ? null : JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

test('round-trips Chinese text through base64', () => {
  expect(decodeUtf8Base64(encodeUtf8Base64('配速 6 分 🏃'))).toBe('配速 6 分 🏃');
});
test('getFile returns null on 404', async () => {
  const f = vi.fn().mockResolvedValue(res(404, { message: 'Not Found' }));
  expect(await new GitHubClient(cfg, f).getFile('tasks.json')).toBeNull();
});
test('getFile decodes content with newlines and sends auth, no-store', async () => {
  const b64 = encodeUtf8Base64('{"a":"中文"}');
  const f = vi.fn().mockResolvedValue(res(200, { sha: 'abc', content: b64.slice(0, 4) + '\n' + b64.slice(4) + '\n', encoding: 'base64' }));
  const r = await new GitHubClient(cfg, f).getFile('entries/2026.json');
  expect(r).toEqual({ text: '{"a":"中文"}', sha: 'abc' });
  const [url, init] = f.mock.calls[0];
  expect(url).toBe('https://api.github.com/repos/o/r/contents/entries/2026.json');
  expect(init.headers.Authorization).toBe('Bearer tok');
  expect(init.headers.Accept).toBe('application/vnd.github+json');
  expect(init.cache).toBe('no-store');
});
test('listDir returns path+sha of files, [] on 404', async () => {
  const f = vi.fn()
    .mockResolvedValueOnce(res(200, [{ type: 'file', path: 'entries/2026.json', sha: 's1' }, { type: 'dir', path: 'entries/x', sha: 's2' }]))
    .mockResolvedValueOnce(res(404, {}));
  const c = new GitHubClient(cfg, f);
  expect(await c.listDir('entries')).toEqual([{ path: 'entries/2026.json', sha: 's1' }]);
  expect(await c.listDir('entries')).toEqual([]);
});
test('putFile sends sha, message, base64 content and returns new sha', async () => {
  const f = vi.fn().mockResolvedValue(res(200, { content: { sha: 'new' } }));
  const r = await new GitHubClient(cfg, f).putFile('entries/2026.json', '中', 'old', 'sync');
  expect(r).toEqual({ sha: 'new' });
  const [url, init] = f.mock.calls[0];
  expect(url).toBe('https://api.github.com/repos/o/r/contents/entries/2026.json');
  expect(init.method).toBe('PUT');
  expect(JSON.parse(init.body)).toEqual({ message: 'sync', content: encodeUtf8Base64('中'), sha: 'old' });
});
test('putFile without sha omits it (new file)', async () => {
  const f = vi.fn().mockResolvedValue(res(201, { content: { sha: 'n' } }));
  await new GitHubClient(cfg, f).putFile('tasks.json', '[]', undefined, 'm');
  expect(JSON.parse(f.mock.calls[0][1].body)).not.toHaveProperty('sha');
});
test('error mapping', async () => {
  const mk = (r: Response | Error) => new GitHubClient(cfg, vi.fn(() => (r instanceof Error ? Promise.reject(r) : Promise.resolve(r))));
  await expect(mk(res(409, { message: 'conflict' })).putFile('a', 'b', 's', 'm')).rejects.toBeInstanceOf(ConflictError);
  await expect(mk(res(422, { message: 'Invalid request.\n\n"sha" wasn\'t supplied.' })).putFile('a', 'b', undefined, 'm')).rejects.toBeInstanceOf(ConflictError);
  await expect(mk(res(422, { message: 'other' })).putFile('a', 'b', 's', 'm')).rejects.toBeInstanceOf(RemoteError);
  await expect(mk(res(401, {})).getFile('a')).rejects.toBeInstanceOf(AuthError);
  await expect(mk(res(403, {})).getFile('a')).rejects.toBeInstanceOf(AuthError);
  await expect(mk(new TypeError('Failed to fetch')).getFile('a')).rejects.toBeInstanceOf(NetworkError);
  await expect(mk(res(500, {})).getFile('a')).rejects.toBeInstanceOf(RemoteError);
});
test('path segments are encoded', async () => {
  const f = vi.fn().mockResolvedValue(res(404, {}));
  await new GitHubClient({ token: 't', owner: 'o', repo: 'r' }, f).getFile('dir/a b.json');
  expect(f.mock.calls[0][0]).toBe('https://api.github.com/repos/o/r/contents/dir/a%20b.json');
});
test('getFile falls back to raw media type for files over 1 MB', async () => {
  const f = vi.fn()
    .mockResolvedValueOnce(res(200, { sha: 'big', content: '', encoding: 'none', size: 1_500_000 }))
    .mockResolvedValueOnce(new Response('{"version":1,"entries":[]}', { status: 200 }));
  const r = await new GitHubClient(cfg, f).getFile('entries/2026.json');
  expect(r).toEqual({ text: '{"version":1,"entries":[]}', sha: 'big' });
  expect(f.mock.calls[1][1].headers.Accept).toBe('application/vnd.github.raw+json');
});

test('auth errors carry a specific Chinese message', async () => {
  const mk = (r: Response) => new GitHubClient(cfg, vi.fn(() => Promise.resolve(r)));
  await expect(mk(res(401, { message: 'Bad credentials' })).getFile('a')).rejects.toThrow('Token 無效或已過期');
  await expect(mk(res(403, { message: 'Resource not accessible by personal access token' })).putFile('a', 'b', undefined, 'm'))
    .rejects.toThrow('Token 權限不足：需要 habit-data 的 Contents「Read and write」');
  await expect(mk(res(404, { message: 'Not Found' })).putFile('a', 'b', undefined, 'm'))
    .rejects.toThrow('找不到資料 repo');
});
