// @vitest-environment node
import { build } from 'vite';
import { readFileSync, existsSync } from 'node:fs';
import { mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

test('built app has CSP, manifest and no external scripts', async () => {
  const outDir = mkdtempSync(join(tmpdir(), 'habit-build-'));
  await build({ logLevel: 'silent', build: { outDir, emptyOutDir: true } });
  const html = readFileSync(join(outDir, 'index.html'), 'utf8').replaceAll('&#39;', "'");
  expect(html).toContain('http-equiv="Content-Security-Policy"');
  expect(html).toContain("connect-src 'self' https://api.github.com");
  expect(html).toContain("script-src 'self'");
  expect(html).not.toMatch(/<script[^>]+src="https?:/);
  expect(html).toContain('apple-touch-icon');
  expect(existsSync(join(outDir, 'manifest.webmanifest'))).toBe(true);
  const manifest = JSON.parse(readFileSync(join(outDir, 'manifest.webmanifest'), 'utf8'));
  expect(manifest).toMatchObject({ name: '習慣追蹤', start_url: '/habit_viewer/', scope: '/habit_viewer/', display: 'standalone', lang: 'zh-Hant' });
  expect(existsSync(join(outDir, 'sw.js'))).toBe(true);
}, 60_000);
