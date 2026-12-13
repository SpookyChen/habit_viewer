import { OVERVIEW_COLORS } from '../domain/colors';
import type { DateRange, YearMonth } from '../domain/dates';
import { OVERVIEW_LEGEND, dayScore, scoreBucket } from '../domain/score';
import { entryKey, type DateStr, type Entry, type Task } from '../domain/types';
import { MonthStack } from './TaskCalendar';

export default function OverviewCalendar({ tasks, entries, months, range, onCellClick }: {
  tasks: Task[]; entries: Map<string, Entry>; months: YearMonth[]; range: DateRange; onCellClick: (d: DateStr) => void;
}) {
  const bucket = (d: DateStr) => scoreBucket(dayScore(tasks, entries, d));
  return (
    <>
      <MonthStack
        months={months} range={range} onCellClick={onCellClick}
        label={(d) => `總覽 ${d}`}
        cellColor={(d) => {
          const b = bucket(d);
          return b === null ? null : OVERVIEW_COLORS[b];
        }}
        cellData={(d) => ({ 'data-bucket': String(bucket(d) ?? 'none') })}
        hasNote={(d) => tasks.some((t) => !!entries.get(entryKey(t.id, d))?.note)}
      />
      <div className="legend" data-testid="overview-legend">
        <span className="legend-title">有做到的任務佔幾成</span>
        {OVERVIEW_COLORS.map((c, i) => (
          <span key={c} className="legend-step" data-testid="legend-step">
            <span className="swatch" style={{ background: c }} />
            {OVERVIEW_LEGEND[i]}
          </span>
        ))}
      </div>
    </>
  );
}
