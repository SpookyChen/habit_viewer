import { levelIndex } from '../../src/domain/levels';
import { mergeEntries, mergeEntry, mergeTask, mergeTasks } from '../../src/sync/merge';
import { ent, L, s, task } from '../helpers/factories';

test('value and note merge independently', () => {
  const phone = ent({ value: 5, valueAt: s(20), note: '', noteAt: s(1) });
  const pc = ent({ value: 3, valueAt: s(10), note: '配速 6', noteAt: s(30) });
  expect(mergeEntry(phone, pc)).toMatchObject({ value: 5, note: '配速 6' });
  expect(mergeEntry(pc, phone)).toEqual(mergeEntry(phone, pc));
});
test('entry without noteAt loses note to one with noteAt', () => {
  const a = ent({ value: 1, valueAt: s(5) });
  const b = ent({ value: 1, valueAt: s(1), note: 'x', noteAt: s(1) });
  expect(mergeEntry(a, b)).toMatchObject({ value: 1, note: 'x' });
});
test('levelId follows valueAt', () => {
  const a = ent({ levelId: 'h', valueAt: s(5) });
  const b = ent({ levelId: 'l', valueAt: s(9) });
  expect(mergeEntry(a, b).levelId).toBe('l');
});
test('merge with undefined returns the other', () => {
  const a = ent({ value: 2 });
  expect(mergeEntry(a, undefined)).toEqual(a);
  expect(mergeTask(undefined, task())).toEqual(task());
});
test('newer task wins', () => {
  expect(mergeTask(task({ name: 'old', updatedAt: s(1) }), task({ name: 'new', updatedAt: s(2) })).name).toBe('new');
});
test('deleted task stays deleted even if stale edit is newer', () => {
  const del = task({ deleted: true, updatedAt: s(10) });
  const stale = task({ name: '改名', updatedAt: s(20) });
  const r = mergeTask(del, stale);
  expect(r.deleted).toBe(true);
  expect(r.updatedAt).toEqual(s(20));
  expect(mergeTask(stale, del)).toEqual(r);
});
test('removed choice level is not resurrected by a newer stale task', () => {
  const a = task({ kind: 'choice', levels: [L('n', '無'), L('h', '高')], levelRedirects: { m: 'h' }, updatedAt: s(10) });
  const b = task({ kind: 'choice', name: '改名', levels: [L('n', '無'), L('m', '中'), L('h', '高')], updatedAt: s(20) });
  const r = mergeTask(a, b);
  expect(r.name).toBe('改名');
  expect(r.levels!.map((l) => l.id)).toEqual(['n', 'h']);
  expect(r.levelRedirects).toEqual({ m: 'h' });
  expect(mergeTask(b, a)).toEqual(r);
});
test('mergeEntries is a union keyed by taskId:date', () => {
  const r = mergeEntries([ent({ date: '2026-12-02' })], [ent({ date: '2026-12-01' })]);
  expect(r.map((x) => x.date)).toEqual(['2026-12-01', '2026-12-02']);
});
test('mergeTasks sorted by id', () => {
  expect(mergeTasks([task({ id: 'b' })], [task({ id: 'a' })]).map((t) => t.id)).toEqual(['a', 'b']);
});

test('concurrent level deletions that redirect to each other keep one level', () => {
  const base = [L('n', '無'), L('m', '中'), L('h', '高')];
  const a = task({ kind: 'choice', levels: [base[0], base[2]], levelRedirects: { m: 'h' }, updatedAt: s(10, 0, 'A') });
  const b = task({ kind: 'choice', levels: [base[0], base[1]], levelRedirects: { h: 'm' }, updatedAt: s(10, 0, 'B') });
  const r = mergeTask(a, b);
  expect(mergeTask(b, a)).toEqual(r);
  const surviving = r.levels!.map((l) => l.id);
  expect(surviving).toContain('n');
  expect(surviving.filter((id) => id === 'm' || id === 'h')).toHaveLength(1);
  // 兩個舊等級都解析到存活的那一個，而不是「無」
  const t = { ...r };
  expect(levelIndex(t, ent({ levelId: 'm' }))).toBe(1);
  expect(levelIndex(t, ent({ levelId: 'h' }))).toBe(1);
});
test('merge is commutative when stamps are identical', () => {
  const st = s(1, 0, 'd');
  expect(mergeTask(task({ name: 'A', updatedAt: st }), task({ name: 'B', updatedAt: st })))
    .toEqual(mergeTask(task({ name: 'B', updatedAt: st }), task({ name: 'A', updatedAt: st })));
  expect(mergeEntry(ent({ value: 1, valueAt: st }), ent({ value: 2, valueAt: st })))
    .toEqual(mergeEntry(ent({ value: 2, valueAt: st }), ent({ value: 1, valueAt: st })));
  expect(mergeEntry(ent({ note: 'x', noteAt: st }), ent({ note: 'y', noteAt: st })))
    .toEqual(mergeEntry(ent({ note: 'y', noteAt: st }), ent({ note: 'x', noteAt: st })));
});
