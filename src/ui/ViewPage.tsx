import { useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { useSearchParams } from 'react-router-dom';
import { daysInRange, monthsInRange, rangeFor, todayStr, type RangePreset } from '../domain/dates';
import { entryKey, type DateStr } from '../domain/types';
import { db } from '../store/db';
import AllTasksGrid from './AllTasksGrid';
import DayDetail from './DayDetail';
import OverviewCalendar from './OverviewCalendar';
import TaskCalendar from './TaskCalendar';

const RANGES: { r: RangePreset; label: string }[] = [
  { r: '1m', label: '1 個月' }, { r: '3m', label: '3 個月' }, { r: '6m', label: '半年' },
  { r: '1y', label: '全年' }, { r: 'all', label: '全部' },
];

export default function ViewPage() {
  const [params, setParams] = useSearchParams();
  const v = params.get('v') ?? 'grid';
  const r = (RANGES.find((x) => x.r === params.get('r'))?.r ?? '1m') as RangePreset;
  const showArchived = params.get('a') === '1';
  const [detail, setDetail] = useState<DateStr | null>(null);
  const update = (patch: Record<string, string | null>) => {
    const next = new URLSearchParams(params);
    for (const [k, val] of Object.entries(patch)) if (val === null) next.delete(k); else next.set(k, val);
    setParams(next, { replace: true });
  };

  const today = todayStr();
  const data = useLiveQuery(async () => {
    const tasks = (await db.tasks.toArray()).filter((t) => !t.deleted).sort((a, b) => a.order - b.order);
    const live = new Set(tasks.map((t) => t.id));
    const firstEntry = await db.entries.orderBy('date').filter((e) => live.has(e.taskId)).first();
    const earliest = [today, firstEntry?.date, ...tasks.map((t) => t.createdDate)]
      .filter((x): x is string => !!x).sort()[0];
    const range = rangeFor(r, today, earliest);
    const entries = await db.entries.where('date').between(range.start, range.end, true, true).toArray();
    return { tasks, range, entries: new Map(entries.map((e) => [entryKey(e.taskId, e.date), e])) };
  }, [r, today]);

  if (!data) return null;
  const visible = data.tasks.filter((t) => showArchived || !t.archivedDate);
  const single = data.tasks.find((t) => t.id === v);
  const mode = single ? 'task' : v === 'overview' ? 'overview' : 'grid';

  return (
    <div className="view">
      <div className="view-controls">
        <select aria-label="檢視" value={mode === 'task' ? v : mode} onChange={(e) => update({ v: e.target.value })}>
          <option value="grid">全部任務（並排）</option>
          <option value="overview">全部任務（總覽）</option>
          {visible.map((t) => <option key={t.id} value={t.id}>{t.name}</option>)}
        </select>
        <div className="seg">
          {RANGES.map((x) => (
            <button key={x.r} type="button" aria-pressed={x.r === r} className={x.r === r ? 'on' : ''} onClick={() => update({ r: x.r })}>
              {x.label}
            </button>
          ))}
        </div>
        <label className="radio">
          <input type="checkbox" checked={showArchived} onChange={(e) => update({ a: e.target.checked ? '1' : null })} />
          顯示已封存
        </label>
      </div>

      {data.tasks.length === 0 ? <p className="hint">還沒有任務。</p>
        : mode === 'task' ? (
          <TaskCalendar task={single!} entries={data.entries} months={monthsInRange(data.range)} range={data.range} onCellClick={setDetail} />
        ) : mode === 'overview' ? (
          <OverviewCalendar tasks={data.tasks} entries={data.entries} months={monthsInRange(data.range)} range={data.range} onCellClick={setDetail} />
        ) : (
          <AllTasksGrid tasks={visible} entries={data.entries} days={daysInRange(data.range)} onCellClick={setDetail} />
        )}

      {detail && (
        <DayDetail date={detail} tasks={single ? [single] : mode === 'overview' ? data.tasks : visible} entries={data.entries} onClose={() => setDetail(null)} />
      )}
    </div>
  );
}
