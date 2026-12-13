import type { Entry, Level, Task, TaskInput } from './types';

export const BINARY_LEVELS: Level[] = [
  { id: 'none', label: '無' },
  { id: 'done', label: '有' },
];

export const DEFAULT_CHOICE_LEVELS = (): Level[] =>
  ['無', '低', '中', '高'].map((label) => ({ id: crypto.randomUUID(), label }));

export const LEVEL_EPSILON = 1e-9;
const MAX_REDIRECT_HOPS = 10;

function choiceLevels(task: Task): Level[] {
  return task.levels?.length ? task.levels : BINARY_LEVELS;
}

export function levelCount(task: Task): number {
  if (task.kind === 'number') return (task.bounds ?? []).length + 2;
  return choiceLevels(task).length;
}

function resolveLevelId(task: Task, id: string): string | undefined {
  const levels = choiceLevels(task);
  let cur = id;
  for (let hop = 0; hop <= MAX_REDIRECT_HOPS; hop++) {
    if (levels.some((l) => l.id === cur)) return cur;
    const next = task.levelRedirects?.[cur];
    if (next === undefined) return undefined;
    cur = next;
  }
  return undefined;
}

export function levelIndex(task: Task, entry?: Entry): number {
  if (!entry) return 0;
  if (task.kind === 'number') {
    const v = entry.value;
    if (v === undefined || !Number.isFinite(v) || v <= 0) return 0;
    const bounds = task.bounds ?? [];
    let level = 1;
    for (const b of bounds) if (v >= b - LEVEL_EPSILON) level++;
    return level;
  }
  if (entry.levelId === undefined) return 0;
  const id = resolveLevelId(task, entry.levelId);
  if (id === undefined) return 0;
  return choiceLevels(task).findIndex((l) => l.id === id);
}

function decimals(step: number): number {
  const [mantissa, exp] = String(step).split('e');
  const frac = mantissa.includes('.') ? mantissa.split('.')[1].length : 0;
  return Math.max(0, frac - Number(exp ?? 0));
}

export function roundToStep(value: number, step: number): number {
  const f = 10 ** decimals(step);
  return Math.round(value * f) / f;
}

const fmt = (n: number, unit?: string) => (unit ? `${n} ${unit}` : `${n}`);

export function levelLabels(task: Task): string[] {
  if (task.kind !== 'number') return choiceLevels(task).map((l) => l.label);
  const bounds = task.bounds ?? [];
  if (bounds.length === 0) return ['無', '有'];
  const unit = task.unit?.trim() || undefined;
  const labels = ['無'];
  let lo = 0;
  for (const b of bounds) {
    labels.push(`${lo}–${fmt(b, unit)}`);
    lo = b;
  }
  labels.push(unit ? `${lo} ${unit}以上` : `${lo} 以上`);
  return labels;
}

export function validateTaskInput(input: TaskInput): string | null {
  if (!input.name.trim()) return '名稱不可空白';
  if (input.kind === 'number') {
    const step = input.step ?? 1;
    if (!Number.isFinite(step) || step <= 0) return '步進必須是大於 0 的數字';
    const bounds = input.bounds ?? [];
    if (bounds.some((b) => !Number.isFinite(b) || b <= 0)) return '分界必須大於 0';
    for (let i = 1; i < bounds.length; i++) if (bounds[i] <= bounds[i - 1]) return '分界必須由小到大';
  }
  if (input.kind === 'choice') {
    const levels = input.levels ?? [];
    if (levels.length < 2) return '至少需要 2 個等級';
    if (new Set(levels.map((l) => l.id)).size !== levels.length) return '等級 id 重複';
    if (levels.some((l) => !l.label.trim())) return '等級名稱不可空白';
  }
  return null;
}
