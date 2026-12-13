import { addDays, daysInRange, monthGrid, monthsInRange, rangeFor, toDateStr, weekdayLabel, yearOf } from '../../src/domain/dates';

test('toDateStr uses local time', () => {
  expect(toDateStr(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  expect(toDateStr(new Date(2026, 0, 5, 0, 1))).toBe('2026-01-05');
});
test('addDays crosses months and years', () => {
  expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
  expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
  expect(addDays('2026-03-01', -1)).toBe('2026-02-28');
});
test('yearOf', () => expect(yearOf('2026-12-13')).toBe('2026'));
test('rangeFor presets start on first of month', () => {
  expect(rangeFor('1m', '2026-12-13', '2025-01-01')).toEqual({ start: '2026-12-01', end: '2026-12-13' });
  expect(rangeFor('3m', '2026-12-13', '2025-01-01')).toEqual({ start: '2026-10-01', end: '2026-12-13' });
  expect(rangeFor('6m', '2026-03-13', '2025-01-01').start).toBe('2025-10-01');
  expect(rangeFor('1y', '2026-12-13', '2025-01-01').start).toBe('2026-01-01');
  expect(rangeFor('all', '2026-12-13', '2025-03-20').start).toBe('2025-03-01');
});
test('all range never starts after current month', () => {
  expect(rangeFor('all', '2026-12-13', '2027-01-01').start).toBe('2026-12-01');
});
test('monthsInRange and daysInRange are oldest-first', () => {
  const r = { start: '2026-11-01', end: '2026-12-02' };
  expect(monthsInRange(r)).toEqual([{ year: 2026, month: 11 }, { year: 2026, month: 12 }]);
  const days = daysInRange(r);
  expect(days[0]).toBe('2026-11-01');
  expect(days.at(-1)).toBe('2026-12-02');
  expect(days).toHaveLength(32);
});
test('monthGrid is Monday-first', () => {
  // 2026-12-01 是週二
  expect(monthGrid(2026, 12)[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
  expect(monthGrid(2026, 12).at(-1)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
});
test('weekdayLabel', () => {
  expect(weekdayLabel('2026-12-13')).toBe('日');
  expect(weekdayLabel('2026-12-01')).toBe('二');
});
