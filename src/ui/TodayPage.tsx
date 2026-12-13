import { useEffect, useRef, useState } from 'react';
import { useLiveQuery } from 'dexie-react-hooks';
import { Link, useSearchParams } from 'react-router-dom';
import { taskPalette } from '../domain/colors';
import { addDays, todayStr, weekdayLabel } from '../domain/dates';
import { BINARY_LEVELS, levelIndex } from '../domain/levels';
import { entryKey, type DateStr, type Entry, type Task } from '../domain/types';
import { db } from '../store/db';
import { bumpEntryValue, setEntryLevel, setEntryNote } from '../store/repo';

const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

/** 今天頁要列出的任務：可補填建立日之前的日子，所以不看建立日；已刪除、封存日當天及之後不列。 */
function listedOn(t: Task, date: DateStr): boolean {
  return !t.deleted && !(t.archivedDate && date >= t.archivedDate);
}

function NumberControl({ task, entry, date }: { task: Task; entry?: Entry; date: DateStr }) {
  const value = entry?.value ?? 0;
  const step = task.step ?? 1;
  const [text, setText] = useState(String(value));
  const [editing, setEditing] = useState(false);
  // 點進輸入框就全選，直接打字即可蓋掉原值。滑鼠／觸控放開時瀏覽器會把選取改成游標，所以擋掉聚焦後的第一次放開。
  const justFocused = useRef(false);
  useEffect(() => {
    if (!editing) setText(String(value));
  }, [value, editing]);

  const commit = () => {
    setEditing(false);
    const n = Number(text.trim());
    if (text.trim() === '' || !Number.isFinite(n) || n < 0) {
      setText(String(value));
      return;
    }
    if (n !== value || !entry) void setEntryLevel(task.id, date, { value: n });
  };
  const bump = (dir: 1 | -1) => void bumpEntryValue(task.id, date, dir * step, step);

  return (
    <div className="num-control">
      <button type="button" aria-label={`${task.name} 減`} onClick={() => bump(-1)}>−</button>
      <input
        aria-label={`${task.name} 數值`} inputMode="decimal" value={text}
        onFocus={(e) => {
          setEditing(true);
          justFocused.current = true;
          e.currentTarget.select();
        }}
        onMouseUp={(e) => {
          if (justFocused.current) e.preventDefault();
          justFocused.current = false;
        }}
        onChange={(e) => setText(e.target.value)} onBlur={commit}
        onKeyDown={(e) => e.key === 'Enter' && (e.target as HTMLInputElement).blur()}
      />
      {task.unit && <span className="unit">{task.unit}</span>}
      <button type="button" aria-label={`${task.name} 加`} onClick={() => bump(1)}>+</button>
    </div>
  );
}

function LevelButtons({ task, entry, date }: { task: Task; entry?: Entry; date: DateStr }) {
  const levels = task.levels?.length ? task.levels : BINARY_LEVELS;
  const current = levelIndex(task, entry);
  return (
    <div className="level-buttons">
      {levels.map((l, i) => (
        <button
          key={l.id} type="button" aria-label={`${task.name} ${l.label}`} aria-pressed={i === current}
          className={i === current ? 'on' : ''}
          onClick={() => i !== current && void setEntryLevel(task.id, date, { levelId: l.id })}
        >
          {l.label}
        </button>
      ))}
    </div>
  );
}

function NoteEditor({ task, entry, date, onDone }: { task: Task; entry?: Entry; date: DateStr; onDone: () => void }) {
  const [text, setText] = useState(entry?.note ?? '');
  return (
    <textarea
      aria-label={`${task.name} 備註內容`} className="note" rows={2} autoFocus value={text}
      onChange={(e) => setText(e.target.value)}
      onBlur={() => {
        if (text !== (entry?.note ?? '')) void setEntryNote(task.id, date, text);
        onDone();
      }}
    />
  );
}

function TaskRow({ task, entry, date }: { task: Task; entry?: Entry; date: DateStr }) {
  const [noteOpen, setNoteOpen] = useState(false);
  const level = levelIndex(task, entry);
  const hasNote = !!entry?.note;
  return (
    <li className="today-row">
      <div className="today-main">
        <span className="today-name">{task.name}</span>
        {task.kind === 'number' ? <NumberControl task={task} entry={entry} date={date} /> : <LevelButtons task={task} entry={entry} date={date} />}
        <span className="swatch big" data-testid={`swatch-${task.name}`} data-level={level} style={{ background: taskPalette(task)[level] }} />
        <button
          type="button" className={`note-btn ${hasNote ? 'filled' : ''}`} aria-label={`${task.name} 備註`}
          data-has-note={hasNote} aria-expanded={noteOpen} onClick={() => setNoteOpen(!noteOpen)}
        >
          ✎
        </button>
      </div>
      {noteOpen && <NoteEditor task={task} entry={entry} date={date} onDone={() => setNoteOpen(false)} />}
      {!noteOpen && hasNote && <p className="note-preview">{entry!.note}</p>}
    </li>
  );
}

export default function TodayPage() {
  const [params, setParams] = useSearchParams();
  const today = todayStr();
  const q = params.get('date') ?? '';
  const date = DATE_RE.test(q) && q <= today ? q : today;
  const goto = (d: DateStr) => setParams(d === today ? {} : { date: d });

  const data = useLiveQuery(async () => {
    const tasks = await db.tasks.toArray();
    const entries = await db.entries.where('date').equals(date).toArray();
    return { tasks, entries: new Map(entries.map((e) => [entryKey(e.taskId, e.date), e])) };
  }, [date]);

  const md = `${date.slice(5, 7)}/${date.slice(8, 10)} (${weekdayLabel(date)})`;
  const title = date === today ? `今天 ${md}` : md;
  const tasks = data
    ? data.tasks
        .filter((t) => listedOn(t, date))
        .sort((a, b) => a.order - b.order)
    : [];

  return (
    <div>
      <div className="day-nav">
        <button type="button" aria-label="前一天" onClick={() => goto(addDays(date, -1))}>‹</button>
        <h1>{title}</h1>
        <button type="button" aria-label="後一天" disabled={date >= today} onClick={() => goto(addDays(date, 1))}>›</button>
      </div>
      {date !== today && (
        <button type="button" className="link" onClick={() => goto(today)}>回到今天</button>
      )}
      {data && tasks.length === 0 && (
        <p className="hint">
          還沒有任務。<Link to="/tasks/new">新增任務</Link>
        </p>
      )}
      <ul className="today-list">
        {tasks.map((t) => (
          <TaskRow key={t.id} task={t} entry={data!.entries.get(entryKey(t.id, date))} date={date} />
        ))}
      </ul>
    </div>
  );
}
