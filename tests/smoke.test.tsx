import { render, screen } from '@testing-library/react';
import App from '../src/App';

test('renders bottom tabs', () => {
  render(<App />);
  for (const label of ['今天', '檢視', '任務', '設定'])
    expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
});
