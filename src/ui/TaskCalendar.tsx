import { useRef } from 'react';
import { taskPalette } from '../domain/colors';
import { monthGrid, type DateRange, type YearMonth } from '../domain/dates';
import { levelIndex } from '../domain/levels';
import { entryKey, type DateStr, type Entry, type Task } from '../domain/types';
import { useScrollToBottom } from './useScrollToBottom';

export const WEEK_HEAD = ['一', '二', '三', '四', '五', '六', '日'];

/** 多月堆疊月曆；cellColor 決定每格顏色（null = 留白），供單一任務與總覽共用。 */
export function MonthStack({ months, range, label, cellColor, hasNote, cellData, onCellClick }: {
  months: YearMonth[]; range: DateRange; label: (d: DateStr) => string;
  cellColor: (d: DateStr) => string | null; hasNote?: (d: DateStr) => boolean;
  cellData?: (d: DateStr) => Record<string, string>; onCellClick: (d: DateStr) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollToBottom(ref, [months.length, range.start]);
  return (
    <div className="grid-scroll" ref={ref}>
      {months.map(({ year, month }) => (
        <section key={`${year}-${month}`} className="month" data-testid="month">
          <h3 data-testid="month-title">{`${year} / ${String(month).padStart(2, '0')}`}</h3>
          <div className="cal" role="table">
            <div role="row" className="cal-row">
              {WEEK_HEAD.map((w) => <div key={w} role="columnheader" className="cal-head">{w}</div>)}
            </div>
            {monthGrid(year, month).map((week, wi) => (
              <div role="row" className="cal-row" key={wi}>
                {week.map((d, ci) => {
                  const inRange = d !== null && d >= range.start && d <= range.end;
                  const color = inRange ? cellColor(d) : null;
                  return (
                    <div role="cell" key={ci} data-col={ci} className="cal-cell">
                      {inRange && (
                        <button
                          type="button" aria-label={label(d)} className="cell cal-day"
                          style={{ background: color ?? 'transparent' }} onClick={() => onCellClick(d)}
                          {...cellData?.(d)}
                        >
                          <span className="day-num">{Number(d.slice(8))}</span>
                          {hasNote?.(d) && <span className="note-dot" />}
                        </button>
                      )}
                    </div>
                  );
                })}
              </div>
            ))}
          </div>
        </section>
      ))}
    </div>
  );
}

export default function TaskCalendar({ task, entries, months, range, onCellClick }: {
  task: Task; entries: Map<string, Entry>; months: YearMonth[]; range: DateRange; onCellClick: (d: DateStr) => void;
}) {
  const palette = taskPalette(task);
  return (
    <MonthStack
      months={months} range={range} onCellClick={onCellClick}
      label={(d) => `${task.name} ${d}`}
      cellColor={(d) => palette[levelIndex(task, entries.get(entryKey(task.id, d)))]}
      hasNote={(d) => !!entries.get(entryKey(task.id, d))?.note}
    />
  );
}
