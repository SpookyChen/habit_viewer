import { levelCount, levelIndex } from './levels';
import { entryKey, type DateStr, type Entry, type Task } from './types';

export function isTaskActiveOn(task: Task, date: DateStr, hasEntry: boolean): boolean {
  if (task.deleted) return false;
  if (task.archivedDate && date >= task.archivedDate) return false;
  return date >= task.createdDate || hasEntry;
}

export function dayScore(tasks: Task[], entries: Map<string, Entry>, date: DateStr): number | null {
  let sum = 0;
  let n = 0;
  for (const t of tasks) {
    const entry = entries.get(entryKey(t.id, date));
    if (!isTaskActiveOn(t, date, entry !== undefined)) continue;
    const max = levelCount(t) - 1;
    sum += max > 0 ? levelIndex(t, entry) / max : 0;
    n++;
  }
  return n === 0 ? null : sum / n;
}

export function scoreBucket(s: number | null): number | null {
  if (s === null) return null;
  if (s <= 0) return 0;
  return Math.min(4, Math.ceil(s * 4));
}
