import { levelCount } from './levels';
import type { Task } from './types';

export const NONE_COLOR = '#e5e7eb';

export const PRESET_COLORS = [
  '#22c55e', '#3b82f6', '#f97316', '#a855f7',
  '#ef4444', '#14b8a6', '#eab308', '#ec4899',
];

export const OVERVIEW_COLORS = [NONE_COLOR, '#c7d2e0', '#8fa3bf', '#5b7194', '#2f4366'];

const toRgb = (hex: string) => {
  const n = parseInt(hex.replace('#', ''), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const toHex = (rgb: number[]) =>
  '#' + rgb.map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');

/** n 個由淺到深的色階，最後一個等於 base（與白色線性混合，比例 0.75 → 0）。 */
export function shades(base: string, n: number): string[] {
  const rgb = toRgb(base);
  return Array.from({ length: n }, (_, i) => {
    const white = n === 1 ? 0 : 0.75 * (1 - i / (n - 1));
    return toHex(rgb.map((v) => v + (255 - v) * white));
  });
}

export function taskPalette(task: Task): string[] {
  return [NONE_COLOR, ...shades(task.color, levelCount(task) - 1)];
}
