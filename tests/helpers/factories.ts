import type { Entry, Level, Stamp, Task, TaskInput } from '../../src/domain/types';

export const s = (t: number, c = 0, device = 'd'): Stamp => ({ t, c, device });
export const L = (id: string, label: string): Level => ({ id, label });

export function mkTask(p: Partial<Task> = {}): Task {
  return {
    id: 't1', name: '任務', color: '#22c55e', kind: 'binary',
    createdDate: '2026-01-01', order: 0, updatedAt: s(1), ...p,
  };
}
export const task = mkTask;

export function e(p: Partial<Entry> = {}): Entry {
  return { taskId: 't1', date: '2026-12-01', valueAt: s(1), ...p };
}
export const ent = e;

export const numInput: TaskInput = {
  name: '跑步', color: '#22c55e', kind: 'number', unit: '公里', step: 0.1, bounds: [3, 5],
};
