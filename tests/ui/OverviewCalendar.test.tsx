import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../src/store/db';
import { createTask, setEntryLevel } from '../../src/store/repo';
import { OVERVIEW_COLORS } from '../../src/domain/colors';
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

test('day color reflects average score bucket', async () => {
  const a = await createTask({ name: 'A', color: '#000', kind: 'binary' }, '2026-12-01');
  await createTask({ name: 'B', color: '#000', kind: 'binary' }, '2026-12-01');
  await setEntryLevel(a.id, '2026-12-05', { levelId: 'done' });
  renderAt('/view?v=overview&r=1m', routes);
  const cell = await screen.findByRole('button', { name: '總覽 2026-12-05' });
  await vi.waitFor(() => expect(cell.dataset.bucket).toBe('2')); // (1 + 0) / 2 = 0.5 → 2
  expect(screen.getByRole('button', { name: '總覽 2026-12-06' }).dataset.bucket).toBe('0');
});
test('days with no active task are blank', async () => {
  await createTask({ name: 'A', color: '#000', kind: 'binary' }, '2026-12-10');
  renderAt('/view?v=overview&r=1m', routes);
  const cell = await screen.findByRole('button', { name: '總覽 2026-12-05' });
  expect(cell.dataset.bucket).toBe('none');
});
test('legend explains each color with its range', async () => {
  await createTask({ name: 'A', color: '#000', kind: 'binary' }, '2026-12-10');
  renderAt('/view?v=overview&r=1m', routes);
  const legend = await screen.findByTestId('overview-legend');
  expect(within(legend).getAllByTestId('legend-step')).toHaveLength(OVERVIEW_COLORS.length);
  expect(within(legend).getAllByTestId('legend-step').map((x) => x.textContent))
    .toEqual(['0%', '1–25%', '26–50%', '51–75%', '76–100%']);
  expect(within(legend).getByText('有做到的任務佔幾成')).toBeInTheDocument();
});
test('a numeric task at a low level counts as fully done', async () => {
  const run = await createTask({ name: '跑步', color: '#000', kind: 'number', bounds: [3, 5] }, '2026-12-01');
  await setEntryLevel(run.id, '2026-12-05', { value: 1 });
  renderAt('/view?v=overview&r=1m', routes);
  const cell = await screen.findByRole('button', { name: '總覽 2026-12-05' });
  await vi.waitFor(() => expect(cell.dataset.bucket).toBe('4'));
});
test('click opens DayDetail', async () => {
  await createTask({ name: 'A', color: '#000', kind: 'binary' }, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/view?v=overview&r=1m', routes);
  await u.click(await screen.findByRole('button', { name: '總覽 2026-12-05' }));
  expect(await screen.findByRole('dialog')).toBeInTheDocument();
});
test('archived task still counts on days before it was archived', async () => {
  const { archiveTask } = await import('../../src/store/repo');
  const a = await createTask({ name: 'A', color: '#000', kind: 'binary' }, '2026-12-01');
  await setEntryLevel(a.id, '2026-12-05', { levelId: 'done' });
  await archiveTask(a.id, '2026-12-10');
  renderAt('/view?v=overview&r=1m', routes);
  const cell = await screen.findByRole('button', { name: '總覽 2026-12-05' });
  await vi.waitFor(() => expect(cell.dataset.bucket).toBe('4'));
  expect(screen.getByRole('button', { name: '總覽 2026-12-11' }).dataset.bucket).toBe('none');
});
test('overview shows note dot when any task has a note', async () => {
  const { setEntryNote } = await import('../../src/store/repo');
  const a = await createTask({ name: 'A', color: '#000', kind: 'binary' }, '2026-12-01');
  await setEntryNote(a.id, '2026-12-05', '備註');
  renderAt('/view?v=overview&r=1m', routes);
  const cell = await screen.findByRole('button', { name: '總覽 2026-12-05' });
  await vi.waitFor(() => expect(cell.querySelector('.note-dot')).not.toBeNull());
  expect(screen.getByRole('button', { name: '總覽 2026-12-06' }).querySelector('.note-dot')).toBeNull();
});
