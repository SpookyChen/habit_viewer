import { BINARY_LEVELS, levelCount, levelIndex, levelLabels, roundToStep, validateTaskInput } from '../../src/domain/levels';
import { e, L, mkTask, numInput } from '../helpers/factories';

const run = mkTask({ kind: 'number', unit: '公里', step: 0.1, bounds: [3, 5] });
test('number levels use half-open ranges', () => {
  expect(levelIndex(run, undefined)).toBe(0);
  expect(levelIndex(run, e({ value: 0 }))).toBe(0);
  expect(levelIndex(run, e({ value: 0.1 }))).toBe(1);
  expect(levelIndex(run, e({ value: 3 }))).toBe(2);
  expect(levelIndex(run, e({ value: 4.99 }))).toBe(2);
  expect(levelIndex(run, e({ value: 5 }))).toBe(3);
  expect(levelCount(run)).toBe(4);
});
test('float drift is rounded to step', () => {
  let v = 0; for (let i = 0; i < 30; i++) v = roundToStep(v + 0.1, 0.1);
  expect(v).toBe(3);
  expect(levelIndex(run, e({ value: v }))).toBe(2);
});
test('direct input is compared raw, not snapped to step', () => {
  expect(levelIndex(run, e({ value: 2.96 }))).toBe(1);
  expect(levelIndex(run, e({ value: 3 - 1e-12 }))).toBe(2);
});
test('empty bounds: any positive is level 1', () => {
  expect(levelIndex(mkTask({ kind: 'number', bounds: [] }), e({ value: 2 }))).toBe(1);
});
test('choice level by id, unknown id falls back to 0', () => {
  const t = mkTask({ kind: 'choice', levels: [L('a', '無'), L('b', '低'), L('c', '高')] });
  expect(levelIndex(t, e({ levelId: 'c' }))).toBe(2);
  expect(levelIndex(t, e({ levelId: 'zzz' }))).toBe(0);
});
test('binary level by id', () => {
  const t = mkTask({ kind: 'binary', levels: BINARY_LEVELS });
  expect(levelIndex(t, e({ levelId: 'done' }))).toBe(1);
  expect(levelIndex(t, undefined)).toBe(0);
});
test('missing bounds/levels never throw', () => {
  expect(levelCount(mkTask({ kind: 'number', bounds: undefined }))).toBe(2);
  expect(levelIndex(mkTask({ kind: 'number', bounds: undefined }), e({ value: 1 }))).toBe(1);
  expect(levelCount(mkTask({ kind: 'choice', levels: undefined }))).toBe(2);
});
test('removed choice level follows redirects', () => {
  const t = mkTask({ kind: 'choice', levels: [L('a', '無'), L('c', '高')], levelRedirects: { b: 'x', x: 'c' } });
  expect(levelIndex(t, e({ levelId: 'b' }))).toBe(1);
});
test('redirect cycle does not hang', () => {
  const t = mkTask({ kind: 'choice', levels: [L('a', '無'), L('c', '高')], levelRedirects: { b: 'x', x: 'b' } });
  expect(levelIndex(t, e({ levelId: 'b' }))).toBe(0);
});
test('validateTaskInput', () => {
  expect(validateTaskInput({ ...numInput, step: 0 })).not.toBeNull();
  expect(validateTaskInput({ ...numInput, step: NaN })).not.toBeNull();
  expect(validateTaskInput({ ...numInput, bounds: [5, 3] })).toBe('分界必須由小到大');
  expect(validateTaskInput({ ...numInput, bounds: [0, 3] })).not.toBeNull();
  expect(validateTaskInput({ ...numInput, name: '  ' })).not.toBeNull();
  expect(validateTaskInput(numInput)).toBeNull();
  expect(validateTaskInput({ name: 'x', color: '#000', kind: 'choice', levels: [L('a', '無')] })).not.toBeNull();
  expect(validateTaskInput({ name: 'x', color: '#000', kind: 'choice', levels: [L('a', '無'), L('a', '有')] })).not.toBeNull();
});
test('labels', () => {
  expect(levelLabels(run)).toEqual(['無', '0–3 公里', '3–5 公里', '5 公里以上']);
  expect(levelLabels(mkTask({ kind: 'binary', levels: BINARY_LEVELS }))).toEqual(['無', '有']);
  expect(levelLabels(mkTask({ kind: 'number', bounds: [4, 7] }))).toEqual(['無', '0–4', '4–7', '7 以上']);
});
test('roundToStep handles scientific-notation steps', () => {
  expect(roundToStep(1.25e-7, 1.25e-7)).toBe(1.25e-7);
  expect(roundToStep(2.5e-7, 1.25e-7)).toBe(2.5e-7);
  expect(roundToStep(0.30000000000000004, 0.1)).toBe(0.3);
});
