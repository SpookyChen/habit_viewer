import { useLiveQuery } from 'dexie-react-hooks';
import { Link } from 'react-router-dom';
import { todayStr } from '../domain/dates';
import type { TaskKind } from '../domain/types';
import { db } from '../store/db';
import { archiveTask, moveTask, unarchiveTask } from '../store/repo';

const KIND_LABEL: Record<TaskKind, string> = { binary: '有/無', number: '數值', choice: '程度' };

export default function TasksPage() {
  const tasks = useLiveQuery(() => db.tasks.toArray(), []);
  if (!tasks) return null;
  const live = tasks.filter((t) => !t.deleted).sort((a, b) => a.order - b.order);
  const active = live.filter((t) => !t.archivedDate);
  const archived = live.filter((t) => t.archivedDate);

  return (
    <div>
      <div className="row spread">
        <h1>任務</h1>
        <Link className="button primary" to="/tasks/new">新增任務</Link>
      </div>
      {active.length === 0 && <p className="hint">還沒有任務，按「新增任務」開始。</p>}
      <ul className="task-list" data-testid="active-tasks">
        {active.map((t, i) => (
          <li key={t.id} data-name={t.name}>
            <span className="dot" style={{ background: t.color }} />
            <span className="grow">
              {t.name}
              <small className="hint"> {KIND_LABEL[t.kind]}{t.unit ? `・${t.unit}` : ''}</small>
            </span>
            <button aria-label={`上移 ${t.name}`} disabled={i === 0} onClick={() => void moveTask(t.id, -1)}>↑</button>
            <button aria-label={`下移 ${t.name}`} disabled={i === active.length - 1} onClick={() => void moveTask(t.id, 1)}>↓</button>
            <Link className="button" to={`/tasks/${t.id}`} aria-label={`編輯 ${t.name}`}>編輯</Link>
            <button aria-label={`封存 ${t.name}`} onClick={() => void archiveTask(t.id, todayStr())}>封存</button>
          </li>
        ))}
      </ul>
      {archived.length > 0 && (
        <section data-testid="archived-tasks">
          <h2>已封存</h2>
          <ul className="task-list">
            {archived.map((t) => (
              <li key={t.id} data-name={t.name}>
                <span className="dot" style={{ background: t.color }} />
                <span className="grow">{t.name}</span>
                <Link className="button" to={`/tasks/${t.id}`} aria-label={`編輯 ${t.name}`}>編輯</Link>
                <button aria-label={`取消封存 ${t.name}`} onClick={() => void unarchiveTask(t.id)}>取消封存</button>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}
