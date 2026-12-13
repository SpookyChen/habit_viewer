import Dexie, { type Table } from 'dexie';
import type { Entry, Task } from '../domain/types';

export type StoredEntry = Entry & { key: string };
export type MetaRow = { k: string; v: unknown };

class HabitDB extends Dexie {
  tasks!: Table<Task, string>;
  entries!: Table<StoredEntry, string>;
  meta!: Table<MetaRow, string>;
  constructor() {
    super('habit-tracker');
    this.version(1).stores({ tasks: 'id', entries: 'key, date, taskId', meta: 'k' });
  }
}

export const db = new HabitDB();
