import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../src/store/db';
import { archiveTask, createTask, setEntryLevel, setEntryNote } from '../../src/store/repo';
import ViewPage from '../../src/ui/ViewPage';
import { renderAt } from './render';

beforeEach(async () => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date(2026, 11, 13, 9, 0));
  await db.delete();
  await db.open();
});
afterEach(() => vi.useRealTimers());
const routes = [{ path: '/view', element: <ViewPage /> }];
const run = { name: '跑步', color: '#22c55e', kind: 'number' as const, unit: '公里', step: 0.1, bounds: [3, 5] };

test('grid rows are oldest-first with month separators', async () => {
  await createTask(run, '2026-09-01');
  renderAt('/view?v=grid&r=3m', routes);
  const rows = await screen.findAllByTestId('grid-row');
  expect(rows[0].dataset.date).toBe('2026-10-01');
  expect(rows.at(-1)!.dataset.date).toBe('2026-12-13');
  expect(rows).toHaveLength(31 + 30 + 13);
  const seps = screen.getAllByTestId('month-sep').map((s) => s.textContent);
  expect(seps).toEqual(['2026 / 10', '2026 / 11', '2026 / 12']);
});
test('grid cell color follows level and shows note dot', async () => {
  const t = await createTask(run, '2026-12-01');
  await setEntryLevel(t.id, '2026-12-05', { value: 4 });
  await setEntryNote(t.id, '2026-12-05', '配速 6');
  renderAt('/view?v=grid&r=1m', routes);
  const cell = await screen.findByRole('button', { name: '跑步 2026-12-05' });
  await vi.waitFor(() => expect(cell.dataset.level).toBe('2'));
  expect(cell).toHaveAttribute('data-note', 'true');
  expect(screen.getByRole('button', { name: '跑步 2026-12-06' })).toHaveAttribute('data-note', 'false');
});
test('archived tasks hidden unless toggled', async () => {
  await createTask(run, '2026-12-01');
  const old = await createTask({ name: '舊習慣', color: '#000', kind: 'binary' }, '2026-11-01');
  await archiveTask(old.id, '2026-12-10');
  const u = userEvent.setup();
  renderAt('/view?v=grid&r=1m', routes);
  await screen.findByRole('columnheader', { name: '跑步' });
  expect(screen.queryByRole('columnheader', { name: '舊習慣' })).toBeNull();
  await u.click(screen.getByLabelText('顯示已封存'));
  expect(await screen.findByRole('columnheader', { name: '舊習慣' })).toBeInTheDocument();
});
test('calendar months stacked oldest-first, Monday first column', async () => {
  const t = await createTask(run, '2026-09-01');
  renderAt(`/view?v=${t.id}&r=3m`, routes);
  const heads = await screen.findAllByTestId('month-title');
  expect(heads.map((h) => h.textContent)).toEqual(['2026 / 10', '2026 / 11', '2026 / 12']);
  const firstMonth = screen.getAllByTestId('month')[0];
  expect(within(firstMonth).getAllByRole('columnheader').map((c) => c.textContent)).toEqual(['一', '二', '三', '四', '五', '六', '日']);
  // 2026-10-01 是週四：第一列前三格為空
  expect(within(firstMonth).getByRole('button', { name: '跑步 2026-10-01' }).closest('[data-col]')!.getAttribute('data-col')).toBe('3');
});
test('calendar does not render days after today as buttons', async () => {
  const t = await createTask(run, '2026-12-01');
  renderAt(`/view?v=${t.id}&r=1m`, routes);
  await screen.findByRole('button', { name: '跑步 2026-12-13' });
  expect(screen.queryByRole('button', { name: '跑步 2026-12-14' })).toBeNull();
});
test('clicking a cell opens DayDetail with note text', async () => {
  const t = await createTask(run, '2026-12-01');
  await setEntryLevel(t.id, '2026-12-05', { value: 4.2 });
  await setEntryNote(t.id, '2026-12-05', '配速 6');
  const u = userEvent.setup();
  renderAt('/view?v=grid&r=1m', routes);
  await u.click(await screen.findByRole('button', { name: '跑步 2026-12-05' }));
  const dlg = await screen.findByRole('dialog');
  expect(within(dlg).getByText('12/05 (六)')).toBeInTheDocument();
  expect(within(dlg).getByText('4.2 公里')).toBeInTheDocument();
  expect(within(dlg).getByText('3–5 公里')).toBeInTheDocument();
  expect(within(dlg).getByText('配速 6')).toBeInTheDocument();
  await u.click(within(dlg).getByRole('button', { name: '關閉' }));
  expect(screen.queryByRole('dialog')).toBeNull();
});
test('range buttons update the url state', async () => {
  await createTask(run, '2025-01-01');
  const u = userEvent.setup();
  renderAt('/view?v=grid&r=1m', routes);
  await screen.findAllByTestId('grid-row');
  await u.click(screen.getByRole('button', { name: '全部' }));
  const rows = await screen.findAllByTestId('grid-row');
  await vi.waitFor(() => expect(screen.getAllByTestId('grid-row')[0].dataset.date).toBe('2025-01-01'));
  expect(rows.length).toBeGreaterThan(0);
});
test('deleted task entries do not stretch the "all" range', async () => {
  const { deleteTask } = await import('../../src/store/repo');
  const old = await createTask(run, '2024-01-01');
  await setEntryLevel(old.id, '2024-03-01', { value: 1 });
  await deleteTask(old.id);
  await createTask(run, '2026-11-15');
  renderAt('/view?v=grid&r=all', routes);
  await vi.waitFor(() => expect(screen.getAllByTestId('grid-row')[0].dataset.date).toBe('2026-11-01'));
});
test('grid rows keep a fixed cell count; month separator is one full-width cell', async () => {
  await createTask(run, '2026-09-01');
  await createTask({ name: '閱讀', color: '#000', kind: 'binary' }, '2026-09-01');
  renderAt('/view?v=grid&r=3m', routes);
  await screen.findAllByTestId('grid-row');
  const table = screen.getByRole('table');
  // 每個直接子元素都是 display: contents 的列：裡面的元素才是真正的格子
  for (const row of Array.from(table.children) as HTMLElement[]) {
    expect(row.getAttribute('role')).toBe('row');
    const cells = Array.from(row.children);
    const isSep = row.querySelector('[data-testid="month-sep"]') !== null;
    expect(cells).toHaveLength(isSep ? 1 : 1 + 2);
    // 列本身不可以直接含文字（文字會變成多出來的一格）
    expect(Array.from(row.childNodes).every((n) => n.nodeType === Node.ELEMENT_NODE)).toBe(true);
  }
});
