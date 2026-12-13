import { render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import InstallHint from '../../src/ui/InstallHint';

const IPHONE = 'Mozilla/5.0 (iPhone; CPU iPhone OS 18_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Mobile/15E148 Safari/604.1';
function setEnv(ua: string, standalone: boolean) {
  Object.defineProperty(navigator, 'userAgent', { value: ua, configurable: true });
  Object.defineProperty(navigator, 'standalone', { value: standalone, configurable: true });
  window.matchMedia = vi.fn().mockReturnValue({ matches: standalone }) as never;
}
beforeEach(() => localStorage.clear());

test('shows on iOS Safari', () => {
  setEnv(IPHONE, false);
  render(<InstallHint />);
  expect(screen.getByText(/加入主畫面/)).toBeInTheDocument();
});
test('hidden when running standalone', () => {
  setEnv(IPHONE, true);
  render(<InstallHint />);
  expect(screen.queryByText(/加入主畫面/)).toBeNull();
});
test('hidden on desktop', () => {
  setEnv('Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15', false);
  render(<InstallHint />);
  expect(screen.queryByText(/加入主畫面/)).toBeNull();
});
test('remembers dismiss', async () => {
  setEnv(IPHONE, false);
  const { unmount } = render(<InstallHint />);
  await userEvent.setup().click(screen.getByRole('button', { name: '知道了' }));
  expect(screen.queryByText(/加入主畫面/)).toBeNull();
  unmount();
  render(<InstallHint />);
  expect(screen.queryByText(/加入主畫面/)).toBeNull();
});
