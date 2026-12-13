import { Fragment, useRef } from 'react';
import { taskPalette } from '../domain/colors';
import { weekdayLabel } from '../domain/dates';
import { levelIndex } from '../domain/levels';
import { entryKey, type DateStr, type Entry, type Task } from '../domain/types';
import { useScrollToBottom } from './useScrollToBottom';

export default function AllTasksGrid({ tasks, entries, days, onCellClick }: {
  tasks: Task[]; entries: Map<string, Entry>; days: DateStr[]; onCellClick: (d: DateStr) => void;
}) {
  const ref = useRef<HTMLDivElement>(null);
  useScrollToBottom(ref, [days.length, days[0]]);
  const palettes = tasks.map(taskPalette);
  return (
    <div className="grid-scroll" ref={ref}>
      <div className="grid" role="table" style={{ gridTemplateColumns: `5.2em repeat(${tasks.length}, 3.2em)` }}>
        <div role="row" className="grid-head">
          <div role="columnheader" className="grid-date" />
          {tasks.map((t) => (
            <div key={t.id} role="columnheader" className="grid-th" style={{ borderBottomColor: t.color }}>{t.name}</div>
          ))}
        </div>
        {days.map((d, i) => (
          <Fragment key={d}>
            {(i === 0 || d.endsWith('-01')) && (
              <div role="row">
                <div role="cell" className="month-sep" data-testid="month-sep">{`${d.slice(0, 4)} / ${d.slice(5, 7)}`}</div>
              </div>
            )}
            <div role="row" className="grid-row" data-testid="grid-row" data-date={d}>
              <div role="rowheader" className="grid-date">{`${d.slice(5, 7)}/${d.slice(8, 10)} ${weekdayLabel(d)}`}</div>
              {tasks.map((t, j) => {
                const e = entries.get(entryKey(t.id, d));
                const lv = levelIndex(t, e);
                return (
                  <div role="cell" key={t.id} className="grid-cell">
                    <button
                      type="button" aria-label={`${t.name} ${d}`} data-level={lv} data-note={!!e?.note}
                      className="cell" style={{ background: palettes[j][lv] }} onClick={() => onCellClick(d)}
                    >
                      {e?.note && <span className="note-dot" />}
                    </button>
                  </div>
                );
              })}
            </div>
          </Fragment>
        ))}
      </div>
    </div>
  );
}
