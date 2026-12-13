import { levelIndex } from './levels';
import { entryKey, type DateStr, type Entry, type Task } from './types';

export function isTaskActiveOn(task: Task, date: DateStr, hasEntry: boolean): boolean {
  if (task.deleted) return false;
  if (task.archivedDate && date >= task.archivedDate) return false;
  return date >= task.createdDate || hasEntry;
}

/** 當天有做到（等級高於「無」）的有效任務佔幾成；不論程度高低。沒有有效任務時為 null。 */
export function dayScore(tasks: Task[], entries: Map<string, Entry>, date: DateStr): number | null {
  let done = 0;
  let n = 0;
  for (const t of tasks) {
    const entry = entries.get(entryKey(t.id, date));
    if (!isTaskActiveOn(t, date, entry !== undefined)) continue;
    if (levelIndex(t, entry) > 0) done++;
    n++;
  }
  return n === 0 ? null : done / n;
}

/** 總覽色階的說明文字，與 scoreBucket 的分段一致。 */
export const OVERVIEW_LEGEND = ['0%', '1–25%', '26–50%', '51–75%', '76–100%'];

export function scoreBucket(s: number | null): number | null {
  if (s === null) return null;
  if (s <= 0) return 0;
  return Math.min(4, Math.ceil(s * 4));
}
