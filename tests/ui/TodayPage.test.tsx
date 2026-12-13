import { screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../src/store/db';
import { archiveTask, createTask, setEntryLevel } from '../../src/store/repo';
import TodayPage from '../../src/ui/TodayPage';
import { entryKey } from '../../src/domain/types';
import { L } from '../helpers/factories';
import { renderAt } from './render';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 13, 9, 0));
  await db.delete();
  await db.open();
});
afterEach(() => vi.useRealTimers());

const routes = [{ path: '/', element: <TodayPage /> }, { path: '/tasks/new', element: <h1>新增</h1> }];
const water = { name: '喝水', color: '#3b82f6', kind: 'number' as const, unit: '杯', step: 0.5, bounds: [3] };
const val = async (id: string, date = '2026-12-13') => (await db.entries.get(entryKey(id, date)))?.value;

test('title shows today with weekday', async () => {
  renderAt('/', routes);
  expect(await screen.findByRole('heading', { name: '今天 12/13 (日)' })).toBeInTheDocument();
});
test('empty state links to new task', async () => {
  renderAt('/', routes);
  expect(await screen.findByRole('link', { name: '新增任務' })).toBeInTheDocument();
});
test('+ increments by step and updates swatch level', async () => {
  const t = await createTask(water, '2026-12-01');
  await setEntryLevel(t.id, '2026-12-13', { value: 2.5 });
  const u = userEvent.setup();
  renderAt('/', routes);
  expect(await screen.findByDisplayValue('2.5')).toBeInTheDocument();
  expect(screen.getByTestId('swatch-喝水').dataset.level).toBe('1');
  await u.click(screen.getByRole('button', { name: '喝水 加' }));
  await vi.waitFor(async () => expect(await val(t.id)).toBe(3));
  await vi.waitFor(() => expect(screen.getByTestId('swatch-喝水').dataset.level).toBe('2'));
  await vi.waitFor(() => expect(screen.getByLabelText('喝水 數值')).toHaveValue('3'));
});
test('− never goes below 0', async () => {
  const t = await createTask(water, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/', routes);
  await u.click(await screen.findByRole('button', { name: '喝水 減' }));
  await vi.waitFor(async () => expect(await val(t.id)).toBe(0));
});
test('typing 4.5 stores 4.5', async () => {
  const t = await createTask(water, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/', routes);
  const input = await screen.findByLabelText('喝水 數值');
  await u.clear(input);
  await u.type(input, '4.5');
  await u.tab();
  await vi.waitFor(async () => expect(await val(t.id)).toBe(4.5));
});
test('typing 2.96 with step 0.1 stores 2.96; blank or "abc" is rejected', async () => {
  const t = await createTask({ ...water, step: 0.1 }, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/', routes);
  const input = await screen.findByLabelText('喝水 數值');
  await u.clear(input);
  await u.type(input, '2.96');
  await u.tab();
  await vi.waitFor(async () => expect(await val(t.id)).toBe(2.96));
  await u.clear(input);
  await u.tab();
  expect(input).toHaveValue('2.96');
  await u.clear(input);
  await u.type(input, 'abc');
  await u.tab();
  expect(input).toHaveValue('2.96');
  expect(await val(t.id)).toBe(2.96);
});
test('choice buttons store levelId', async () => {
  const t = await createTask({ name: '冥想', color: '#000', kind: 'choice', levels: [L('n', '無'), L('l', '低'), L('h', '高')] }, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/', routes);
  await u.click(await screen.findByRole('button', { name: '冥想 高' }));
  await vi.waitFor(async () => expect((await db.entries.get(entryKey(t.id, '2026-12-13')))?.levelId).toBe('h'));
  await vi.waitFor(() => expect(screen.getByRole('button', { name: '冥想 高' })).toHaveAttribute('aria-pressed', 'true'));
});
test('note saved on blur and shown as filled icon', async () => {
  const t = await createTask({ name: '跑步', color: '#000', kind: 'binary' }, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/', routes);
  const btn = await screen.findByRole('button', { name: '跑步 備註' });
  expect(btn).toHaveAttribute('data-has-note', 'false');
  await u.click(btn);
  await u.type(screen.getByLabelText('跑步 備註內容'), '4km 配速 6');
  await u.tab();
  await vi.waitFor(async () => expect((await db.entries.get(entryKey(t.id, '2026-12-13')))?.note).toBe('4km 配速 6'));
  await vi.waitFor(() => expect(screen.getByRole('button', { name: '跑步 備註' })).toHaveAttribute('data-has-note', 'true'));
});
test('cannot navigate past today; previous day works', async () => {
  const u = userEvent.setup();
  renderAt('/', routes);
  expect(await screen.findByRole('button', { name: '後一天' })).toBeDisabled();
  await u.click(screen.getByRole('button', { name: '前一天' }));
  expect(await screen.findByRole('heading', { name: '12/12 (六)' })).toBeInTheDocument();
});
test('date query #/?date=2026-12-01 opens that day, title shows (二)', async () => {
  renderAt('/?date=2026-12-01', routes);
  expect(await screen.findByRole('heading', { name: '12/01 (二)' })).toBeInTheDocument();
});
test('future or malformed date falls back to today', async () => {
  renderAt('/?date=2027-01-01', routes);
  expect(await screen.findByRole('heading', { name: '今天 12/13 (日)' })).toBeInTheDocument();
});
test('archived task not listed', async () => {
  const a = await createTask({ name: '舊習慣', color: '#000', kind: 'binary' }, '2026-12-01');
  await archiveTask(a.id, '2026-12-10');
  await createTask({ name: '新習慣', color: '#000', kind: 'binary' }, '2026-12-12');
  renderAt('/', routes);
  expect(await screen.findByText('新習慣')).toBeInTheDocument();
  expect(screen.queryByText('舊習慣')).toBeNull();
});
test('task can be backfilled on a day before it was created', async () => {
  const t = await createTask({ name: '新習慣', color: '#000', kind: 'binary' }, '2026-12-12');
  const u = userEvent.setup();
  renderAt('/?date=2026-11-01', routes);
  await u.click(await screen.findByRole('button', { name: '新習慣 有' }));
  await vi.waitFor(async () => expect((await db.entries.get(entryKey(t.id, '2026-11-01')))?.levelId).toBeDefined());
});
test('focusing the number input selects it so typing replaces the value', async () => {
  const t = await createTask(water, '2026-12-01');
  await setEntryLevel(t.id, '2026-12-13', { value: 2.5 });
  const u = userEvent.setup();
  renderAt('/', routes);
  const input = await screen.findByDisplayValue('2.5');
  await u.click(input);
  await u.keyboard('7');
  await u.tab();
  await vi.waitFor(async () => expect(await val(t.id)).toBe(7));
});
test('typing then tapping + adds to the typed value', async () => {
  const t = await createTask(water, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/', routes);
  const input = await screen.findByLabelText('喝水 數值');
  await u.clear(input);
  await u.type(input, '2');
  await u.click(screen.getByRole('button', { name: '喝水 加' }));
  await vi.waitFor(async () => expect(await val(t.id)).toBe(2.5));
});
test('rapid + taps all count', async () => {
  const t = await createTask(water, '2026-12-01');
  renderAt('/', routes);
  const plus = await screen.findByRole('button', { name: '喝水 加' });
  plus.click(); plus.click(); plus.click();
  await vi.waitFor(async () => expect(await val(t.id)).toBe(1.5));
});
