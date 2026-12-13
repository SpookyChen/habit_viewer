import { screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { db } from '../../src/store/db';
import { createTask, setEntryLevel } from '../../src/store/repo';
import TaskEditor from '../../src/ui/TaskEditor';
import { L, numInput } from '../helpers/factories';
import { renderAt } from './render';

beforeEach(async () => {
  await db.delete();
  await db.open();
});
const routes = [
  { path: '/tasks/new', element: <TaskEditor /> },
  { path: '/tasks/:id', element: <TaskEditor /> },
  { path: '/tasks', element: <h1>任務列表</h1> },
];

test('creates a binary task and returns to list', async () => {
  const u = userEvent.setup();
  renderAt('/tasks/new', routes);
  await u.type(screen.getByLabelText('名稱'), '閱讀');
  await u.click(screen.getByRole('button', { name: '儲存' }));
  expect(await screen.findByRole('heading', { name: '任務列表' })).toBeInTheDocument();
  const [t] = await db.tasks.toArray();
  expect(t).toMatchObject({ name: '閱讀', kind: 'binary' });
});
test('number task: rejects non-increasing bounds', async () => {
  const u = userEvent.setup();
  renderAt('/tasks/new', routes);
  await u.type(screen.getByLabelText('名稱'), '跑步');
  await u.click(screen.getByLabelText('數值'));
  await u.click(screen.getByRole('button', { name: '新增分界' }));
  await u.click(screen.getByRole('button', { name: '新增分界' }));
  const inputs = screen.getAllByLabelText(/^分界 \d$/);
  await u.type(inputs[0], '5');
  await u.type(inputs[1], '3');
  expect(screen.getByText('分界必須由小到大')).toBeInTheDocument();
  expect(screen.getByRole('button', { name: '儲存' })).toBeDisabled();
});
test('number task: preview shows labels with unit', async () => {
  const u = userEvent.setup();
  renderAt('/tasks/new', routes);
  await u.type(screen.getByLabelText('名稱'), '跑步');
  await u.click(screen.getByLabelText('數值'));
  await u.type(screen.getByLabelText('單位'), '公里');
  await u.click(screen.getByRole('button', { name: '新增分界' }));
  await u.click(screen.getByRole('button', { name: '新增分界' }));
  const inputs = screen.getAllByLabelText(/^分界 \d$/);
  await u.type(inputs[0], '3');
  await u.type(inputs[1], '5');
  const preview = screen.getByTestId('level-preview');
  expect(within(preview).getByText('3–5 公里')).toBeInTheDocument();
  expect(within(preview).getByText('5 公里以上')).toBeInTheDocument();
  await u.click(screen.getByRole('button', { name: '儲存' }));
  await screen.findByRole('heading', { name: '任務列表' });
  expect((await db.tasks.toArray())[0]).toMatchObject({ kind: 'number', unit: '公里', bounds: [3, 5], step: 1 });
});
test('choice task: default levels, first level has no delete button', async () => {
  const u = userEvent.setup();
  renderAt('/tasks/new', routes);
  await u.click(screen.getByLabelText('程度'));
  expect(screen.getAllByLabelText(/^等級名稱/).map((i) => (i as HTMLInputElement).value)).toEqual(['無', '低', '中', '高']);
  expect(screen.queryByRole('button', { name: '刪除等級 無' })).toBeNull();
  expect(screen.getByRole('button', { name: '刪除等級 中' })).toBeInTheDocument();
});
test('choice task: deleting a used level asks for replacement', async () => {
  const t = await createTask({ name: '品質', color: '#000', kind: 'choice', levels: [L('n', '無'), L('m', '中'), L('h', '高')] }, '2026-12-01');
  await setEntryLevel(t.id, '2026-12-01', { levelId: 'm' });
  const u = userEvent.setup();
  renderAt(`/tasks/${t.id}`, routes);
  await u.click(await screen.findByRole('button', { name: '刪除等級 中' }));
  await u.selectOptions(screen.getByLabelText('舊紀錄改為'), 'h');
  await u.click(screen.getByRole('button', { name: '確定刪除等級' }));
  await vi.waitFor(async () => expect((await db.tasks.get(t.id))!.levelRedirects).toEqual({ m: 'h' }));
  await vi.waitFor(() => expect(screen.queryByDisplayValue('中')).toBeNull());
});
test('kind selector is disabled when editing an existing task', async () => {
  const t = await createTask(numInput, '2026-12-01');
  renderAt(`/tasks/${t.id}`, routes);
  expect(await screen.findByLabelText('數值')).toBeDisabled();
  expect(screen.getByLabelText('有/無')).toBeDisabled();
});
test('editing name saves via updateTask', async () => {
  const t = await createTask(numInput, '2026-12-01');
  const u = userEvent.setup();
  renderAt(`/tasks/${t.id}`, routes);
  const name = await screen.findByDisplayValue('跑步');
  await u.clear(name);
  await u.type(name, '慢跑');
  await u.click(screen.getByRole('button', { name: '儲存' }));
  await screen.findByRole('heading', { name: '任務列表' });
  expect((await db.tasks.get(t.id))!.name).toBe('慢跑');
});
test('delete task needs inline confirmation', async () => {
  const t = await createTask(numInput, '2026-12-01');
  const u = userEvent.setup();
  renderAt(`/tasks/${t.id}`, routes);
  await u.click(await screen.findByRole('button', { name: '刪除任務' }));
  expect((await db.tasks.get(t.id))!.deleted).toBeFalsy();
  await u.click(screen.getByRole('button', { name: '確定刪除' }));
  await screen.findByRole('heading', { name: '任務列表' });
  expect((await db.tasks.get(t.id))!.deleted).toBe(true);
});
test('saving only sends locally changed fields (keeps newer synced fields)', async () => {
  const t = await createTask(numInput, '2026-12-01');
  const u = userEvent.setup();
  renderAt(`/tasks/${t.id}`, routes);
  const name = await screen.findByDisplayValue('跑步');
  // 編輯頁開著時，另一台裝置改了顏色並同步進來
  await db.tasks.update(t.id, { color: '#ef4444' });
  await u.clear(name);
  await u.type(name, '慢跑');
  await u.click(screen.getByRole('button', { name: '儲存' }));
  await screen.findByRole('heading', { name: '任務列表' });
  expect(await db.tasks.get(t.id)).toMatchObject({ name: '慢跑', color: '#ef4444' });
});
test('deleting an existing choice level always asks for a replacement', async () => {
  const t = await createTask({ name: '品質', color: '#000', kind: 'choice', levels: [L('n', '無'), L('m', '中'), L('h', '高')] }, '2026-12-01');
  const u = userEvent.setup();
  renderAt(`/tasks/${t.id}`, routes);
  await u.click(await screen.findByRole('button', { name: '刪除等級 中' }));
  await u.click(screen.getByRole('button', { name: '確定刪除等級' }));
  await vi.waitFor(async () => expect((await db.tasks.get(t.id))!.levelRedirects).toEqual({ m: 'n' }));
});
test('a level added in this edit session can be removed directly', async () => {
  const u = userEvent.setup();
  renderAt('/tasks/new', routes);
  await u.click(screen.getByLabelText('程度'));
  await u.click(screen.getByRole('button', { name: '刪除等級 中' }));
  expect(screen.queryByRole('button', { name: '確定刪除等級' })).toBeNull();
  expect(screen.getAllByLabelText(/^等級名稱/)).toHaveLength(3);
});
