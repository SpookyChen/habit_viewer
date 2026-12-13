export type DateStr = string; // 'YYYY-MM-DD'
export type Stamp = { t: number; c: number; device: string };
export type Level = { id: string; label: string };
export type TaskKind = 'binary' | 'number' | 'choice';

export interface Task {
  id: string;
  name: string;
  color: string;
  kind: TaskKind;
  unit?: string;
  step?: number;
  bounds?: number[];
  levels?: Level[];
  levelRedirects?: Record<string, string>;
  createdDate: DateStr;
  archivedDate?: DateStr;
  order: number;
  updatedAt: Stamp;
  deleted?: boolean;
}

export interface Entry {
  taskId: string;
  date: DateStr;
  value?: number;
  levelId?: string;
  valueAt: Stamp;
  note?: string;
  noteAt?: Stamp;
}

export type TaskInput = Pick<Task, 'name' | 'color' | 'kind' | 'unit' | 'step' | 'bounds' | 'levels'>;

export const entryKey = (taskId: string, date: DateStr) => `${taskId}:${date}`;
