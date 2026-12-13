import { dayScore, isTaskActiveOn, scoreBucket } from '../../src/domain/score';
import { BINARY_LEVELS } from '../../src/domain/levels';
import { entryKey, type Entry } from '../../src/domain/types';
import { e, mkTask } from '../helpers/factories';

const A = mkTask({ id: 'A', kind: 'number', bounds: [3, 5], createdDate: '2026-12-10' });
const B = mkTask({ id: 'B', kind: 'binary', levels: BINARY_LEVELS, createdDate: '2026-12-01', archivedDate: '2026-12-12' });
const entries = new Map<string, Entry>([
  [entryKey('A', '2026-12-11'), e({ taskId: 'A', date: '2026-12-11', value: 1 })],
  [entryKey('B', '2026-12-11'), e({ taskId: 'B', date: '2026-12-11', levelId: 'done' })],
]);

test('isTaskActiveOn', () => {
  expect(isTaskActiveOn(A, '2026-12-09', false)).toBe(false);
  expect(isTaskActiveOn(A, '2026-12-09', true)).toBe(true);
  expect(isTaskActiveOn(A, '2026-12-10', false)).toBe(true);
  expect(isTaskActiveOn(B, '2026-12-11', false)).toBe(true);
  expect(isTaskActiveOn(B, '2026-12-12', false)).toBe(false);
  expect(isTaskActiveOn(mkTask({ deleted: true }), '2026-12-11', true)).toBe(false);
});
test('dayScore is the share of active tasks done (level above 無), regardless of degree', () => {
  expect(dayScore([A, B], entries, '2026-12-11')).toBe(1); // A 等級 1、B 有 → 2/2
  const zero = new Map(entries);
  zero.set(entryKey('A', '2026-12-11'), e({ taskId: 'A', date: '2026-12-11', value: 0 }));
  expect(dayScore([A, B], zero, '2026-12-11')).toBe(0.5); // 記了 0 不算做到
  expect(dayScore([A, B], entries, '2026-12-05')).toBe(0); // 只有 B 有效且沒紀錄
  expect(dayScore([], new Map(), '2026-12-11')).toBeNull();
  expect(dayScore([mkTask({ deleted: true })], new Map(), '2026-12-11')).toBeNull();
});
test('scoreBucket', () => {
  expect([0, 0.1, 0.25, 0.26, 1].map(scoreBucket)).toEqual([0, 1, 1, 2, 4]);
  expect(scoreBucket(null)).toBeNull();
});
