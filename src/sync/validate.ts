import type { Entry, Stamp, Task } from '../domain/types';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const isObj = (x: unknown): x is Record<string, unknown> => typeof x === 'object' && x !== null && !Array.isArray(x);
const isStr = (x: unknown): x is string => typeof x === 'string';
const isNum = (x: unknown): x is number => typeof x === 'number' && Number.isFinite(x);
const optStr = (x: unknown) => x === undefined || isStr(x);

export function isStamp(x: unknown): x is Stamp {
  return isObj(x) && isNum(x.t) && isNum(x.c) && x.c >= 0 && isStr(x.device);
}

const isLevel = (x: unknown) => isObj(x) && isStr(x.id) && isStr(x.label);

export function isTask(x: unknown): x is Task {
  if (!isObj(x)) return false;
  if (!isStr(x.id) || !x.id || !isStr(x.name) || !isStr(x.color)) return false;
  if (!['binary', 'number', 'choice'].includes(x.kind as string)) return false;
  if (!isStr(x.createdDate) || !DATE_RE.test(x.createdDate)) return false;
  if (x.archivedDate !== undefined && !(isStr(x.archivedDate) && DATE_RE.test(x.archivedDate))) return false;
  if (!isNum(x.order) || !isStamp(x.updatedAt)) return false;
  if (!optStr(x.unit)) return false;
  if (x.step !== undefined && !isNum(x.step)) return false;
  if (x.bounds !== undefined && !(Array.isArray(x.bounds) && x.bounds.every(isNum))) return false;
  if (x.levels !== undefined && !(Array.isArray(x.levels) && x.levels.every(isLevel))) return false;
  if (x.levelRedirects !== undefined && !(isObj(x.levelRedirects) && Object.values(x.levelRedirects).every(isStr))) return false;
  if (x.deleted !== undefined && typeof x.deleted !== 'boolean') return false;
  return true;
}

export function isEntry(x: unknown): x is Entry {
  if (!isObj(x)) return false;
  if (!isStr(x.taskId) || !x.taskId || !isStr(x.date) || !DATE_RE.test(x.date)) return false;
  if (!isStamp(x.valueAt)) return false;
  if (x.value !== undefined && !isNum(x.value)) return false;
  if (!optStr(x.levelId) || !optStr(x.note)) return false;
  if (x.noteAt !== undefined && !isStamp(x.noteAt)) return false;
  return true;
}
