import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { db } from '../../src/store/db';
import { createTask } from '../../src/store/repo';
import { loadSettings, saveSettings } from '../../src/store/settings';
import { numInput } from '../helpers/factories';

const requestSync = vi.fn();
vi.mock('../../src/sync/controller', async (orig) => ({
  ...(await orig<typeof import('../../src/sync/controller')>()),
  requestSync: () => requestSync(),
}));
const { default: SettingsPage } = await import('../../src/ui/SettingsPage');

beforeEach(async () => {
  await db.delete();
  await db.open();
  localStorage.clear();
  requestSync.mockClear();
});
const renderPage = () => render(<MemoryRouter><SettingsPage /></MemoryRouter>);

test('saving settings stores them and triggers sync', async () => {
  renderPage();
  const u = userEvent.setup();
  await u.type(screen.getByLabelText('Token'), 'github_pat_x');
  await u.type(screen.getByLabelText('帳號（Owner）'), 'me');
  expect(screen.getByLabelText('資料 Repo')).toHaveValue('habit-data');
  await u.click(screen.getByRole('button', { name: '儲存並同步' }));
  expect(loadSettings()).toEqual({ token: 'github_pat_x', owner: 'me', repo: 'habit-data' });
  expect(requestSync).toHaveBeenCalled();
});
test('clear removes token', async () => {
  saveSettings({ token: 't', owner: 'o', repo: 'r' });
  renderPage();
  await userEvent.setup().click(screen.getByRole('button', { name: '清除 token' }));
  expect(loadSettings()).toBeNull();
});
test('shows unsynced changes notice', async () => {
  await createTask(numInput, '2026-12-13');
  renderPage();
  expect(await screen.findByText(/有尚未上傳的變更/)).toBeInTheDocument();
});
test('explains token permission', () => {
  renderPage();
  expect(screen.getByText(/Contents: Read and write/)).toBeInTheDocument();
});
