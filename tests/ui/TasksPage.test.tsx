import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../src/store/db';
import { createTask, deleteTask } from '../../src/store/repo';
import TasksPage from '../../src/ui/TasksPage';
import { numInput } from '../helpers/factories';
import { renderAt } from './render';

beforeEach(async () => {
  await db.delete();
  await db.open();
});
const routes = [{ path: '/tasks', element: <TasksPage /> }];

test('lists active tasks in order, hides deleted', async () => {
  await createTask({ ...numInput, name: 'A' }, '2026-12-01');
  await createTask({ ...numInput, name: 'B' }, '2026-12-01');
  const c = await createTask({ ...numInput, name: 'C' }, '2026-12-01');
  await deleteTask(c.id);
  renderAt('/tasks', routes);
  const list = await screen.findByTestId('active-tasks');
  await vi.waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.name)).toEqual(['A', 'B']));
});
test('move down reorders', async () => {
  await createTask({ ...numInput, name: 'A' }, '2026-12-01');
  await createTask({ ...numInput, name: 'B' }, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/tasks', routes);
  await u.click(await screen.findByRole('button', { name: '下移 A' }));
  const list = screen.getByTestId('active-tasks');
  await vi.waitFor(() => expect(within(list).getAllByRole('listitem').map((li) => li.dataset.name)).toEqual(['B', 'A']));
});
test('archive moves task to archived section and back', async () => {
  await createTask({ ...numInput, name: 'A' }, '2026-12-01');
  const u = userEvent.setup();
  renderAt('/tasks', routes);
  await u.click(await screen.findByRole('button', { name: '封存 A' }));
  const archived = await screen.findByTestId('archived-tasks');
  expect(await within(archived).findByText('A')).toBeInTheDocument();
  await u.click(within(archived).getByRole('button', { name: '取消封存 A' }));
  await vi.waitFor(() => expect(within(screen.getByTestId('active-tasks')).getByText('A')).toBeInTheDocument());
});
test('empty state links to new task', async () => {
  renderAt('/tasks', routes);
  expect(await screen.findByRole('link', { name: '新增任務' })).toHaveAttribute('href', '/tasks/new');
});
