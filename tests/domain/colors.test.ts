import { NONE_COLOR, OVERVIEW_COLORS, PRESET_COLORS, shades, taskPalette } from '../../src/domain/colors';
import { mkTask } from '../helpers/factories';

function luminance(hex: string) {
  const n = parseInt(hex.slice(1), 16);
  return ((n >> 16) & 255) * 0.299 + ((n >> 8) & 255) * 0.587 + (n & 255) * 0.114;
}
const run = mkTask({ kind: 'number', color: '#22c55e', bounds: [3, 5] });

test('shades go light to dark and end at base', () => {
  const sh = shades('#22c55e', 3);
  expect(sh).toHaveLength(3);
  expect(sh[2]).toBe('#22c55e');
  expect(luminance(sh[0])).toBeGreaterThan(luminance(sh[1]));
  expect(luminance(sh[1])).toBeGreaterThan(luminance('#22c55e'));
  for (const c of sh) expect(c).toMatch(/^#[0-9a-f]{6}$/);
});
test('single shade is the base color', () => {
  expect(shades('#22c55e', 1)).toEqual(['#22c55e']);
});
test('taskPalette starts with NONE_COLOR and has one color per level', () => {
  const p = taskPalette(run);
  expect(p).toHaveLength(4);
  expect(p[0]).toBe(NONE_COLOR);
  expect(p[3]).toBe('#22c55e');
});
test('constant palettes', () => {
  expect(PRESET_COLORS).toHaveLength(8);
  expect(OVERVIEW_COLORS).toHaveLength(5);
  expect(OVERVIEW_COLORS[0]).toBe(NONE_COLOR);
});
