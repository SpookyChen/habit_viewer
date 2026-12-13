import { taskPalette } from '../domain/colors';
import { weekdayLabel } from '../domain/dates';
import { levelIndex, levelLabels } from '../domain/levels';
import { isTaskActiveOn } from '../domain/score';
import { entryKey, type DateStr, type Entry, type Task } from '../domain/types';

export default function DayDetail({ date, tasks, entries, onClose }: {
  date: DateStr; tasks: Task[]; entries: Map<string, Entry>; onClose: () => void;
}) {
  const title = `${date.slice(5, 7)}/${date.slice(8, 10)} (${weekdayLabel(date)})`;
  return (
    <div className="sheet-backdrop" onClick={onClose}>
      <div className="sheet" role="dialog" aria-label={`${title} 明細`} onClick={(e) => e.stopPropagation()}>
        <div className="row spread">
          <h2>{title}</h2>
          <button type="button" onClick={onClose}>關閉</button>
        </div>
        <ul className="detail-list">
          {tasks.filter((t) => isTaskActiveOn(t, date, entries.has(entryKey(t.id, date)))).map((t) => {
            const e = entries.get(entryKey(t.id, date));
            const lv = levelIndex(t, e);
            return (
              <li key={t.id}>
                <span className="swatch" style={{ background: taskPalette(t)[lv] }} />
                <strong>{t.name}</strong>
                <span>{levelLabels(t)[lv]}</span>
                {t.kind === 'number' && e?.value !== undefined && <span>{t.unit ? `${e.value} ${t.unit}` : e.value}</span>}
                {e?.note && <p className="note-preview">{e.note}</p>}
              </li>
            );
          })}
        </ul>
      </div>
    </div>
  );
}
