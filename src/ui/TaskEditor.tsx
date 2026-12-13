import { useEffect, useMemo, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { PRESET_COLORS, taskPalette } from '../domain/colors';
import { DEFAULT_CHOICE_LEVELS, levelLabels, validateTaskInput } from '../domain/levels';
import { todayStr } from '../domain/dates';
import type { Level, Task, TaskInput, TaskKind } from '../domain/types';
import { db } from '../store/db';
import { createTask, deleteTask, removeChoiceLevel, updateTask } from '../store/repo';

const KINDS: { kind: TaskKind; label: string }[] = [
  { kind: 'binary', label: '有/無' },
  { kind: 'number', label: '數值' },
  { kind: 'choice', label: '程度' },
];

export default function TaskEditor() {
  const { id } = useParams();
  const navigate = useNavigate();
  const [existing, setExisting] = useState<Task | null>(null);
  const [loaded, setLoaded] = useState(!id);
  const [name, setName] = useState('');
  const [color, setColor] = useState(PRESET_COLORS[0]);
  const [kind, setKind] = useState<TaskKind>('binary');
  const [unit, setUnit] = useState('');
  const [step, setStep] = useState('1');
  const [bounds, setBounds] = useState<string[]>([]);
  const [levels, setLevels] = useState<Level[]>(DEFAULT_CHOICE_LEVELS);
  const [removing, setRemoving] = useState<{ id: string; to: string } | null>(null);
  const [confirmDelete, setConfirmDelete] = useState(false);
  const [saveError, setSaveError] = useState('');

  useEffect(() => {
    if (!id) return;
    void (async () => {
      const t = await db.tasks.get(id);
      if (t) {
        setExisting(t);
        setName(t.name);
        setColor(t.color);
        setKind(t.kind);
        setUnit(t.unit ?? '');
        setStep(String(t.step ?? 1));
        setBounds((t.bounds ?? []).map(String));
        if (t.kind === 'choice' && t.levels) setLevels(t.levels);
      }
      setLoaded(true);
    })();
  }, [id]);

  const input: TaskInput = useMemo(() => {
    const base = { name, color, kind };
    if (kind === 'number') {
      return { ...base, unit: unit.trim() || undefined, step: Number(step), bounds: bounds.map((b) => (b.trim() === '' ? NaN : Number(b))) };
    }
    if (kind === 'choice') return { ...base, levels };
    return base;
  }, [name, color, kind, unit, step, bounds, levels]);

  const error = validateTaskInput(input);
  const preview: Task | null = error ? null : { ...input, id: 'preview', createdDate: '', order: 0, updatedAt: { t: 0, c: 0, device: '' } };

  async function save() {
    if (error) return;
    try {
      if (existing) {
        // 只送出這次實際改過的欄位，避免用開啟頁面時的舊值蓋掉其他裝置同步來的修改
        const { kind: _k, ...fields } = input;
        const patch: Partial<Omit<TaskInput, 'kind'>> = {};
        for (const k of Object.keys(fields) as (keyof typeof fields)[]) {
          if (JSON.stringify(fields[k]) !== JSON.stringify(existing[k])) Object.assign(patch, { [k]: fields[k] });
        }
        if (Object.keys(patch).length) await updateTask(existing.id, patch);
      } else {
        await createTask(input, todayStr());
      }
      navigate('/tasks');
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  }

  function moveLevel(i: number, dir: -1 | 1) {
    const j = i + dir;
    if (j < 1 || j >= levels.length || i < 1) return; // 最低等級固定在第一位
    const next = [...levels];
    [next[i], next[j]] = [next[j], next[i]];
    setLevels(next);
  }

  function askRemove(l: Level, i: number) {
    // 已儲存過的等級一律要指定替代等級：其他裝置可能有尚未同步的紀錄用到它
    if (existing?.levels?.some((x) => x.id === l.id)) setRemoving({ id: l.id, to: levels[i - 1].id });
    else setLevels(levels.filter((x) => x.id !== l.id));
  }

  async function confirmRemove() {
    if (!removing || !existing) return;
    try {
      await removeChoiceLevel(existing.id, removing.id, removing.to);
      setLevels(levels.filter((x) => x.id !== removing.id));
      setRemoving(null);
    } catch (err) {
      setSaveError(err instanceof Error ? err.message : String(err));
    }
  }

  if (!loaded) return null;
  if (id && !existing) return <p>找不到這個任務。</p>;

  return (
    <div className="editor">
      <h1>{existing ? '編輯任務' : '新增任務'}</h1>
      <div className="card">
        <label className="field">
          名稱
          <input value={name} onChange={(e) => setName(e.target.value)} />
        </label>

        <fieldset className="field">
          <legend>顏色</legend>
          <div className="swatches">
            {PRESET_COLORS.map((c) => (
              <label key={c} className={`swatch-pick ${c === color ? 'on' : ''}`} style={{ background: c }}>
                <input type="radio" name="color" aria-label={`顏色 ${c}`} checked={c === color} onChange={() => setColor(c)} />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="field">
          <legend>類型{existing && '（建立後不可修改）'}</legend>
          <div className="row">
            {KINDS.map((k) => (
              <label key={k.kind} className="radio">
                <input type="radio" name="kind" checked={kind === k.kind} disabled={!!existing} onChange={() => setKind(k.kind)} />
                {k.label}
              </label>
            ))}
          </div>
        </fieldset>

        {kind === 'number' && (
          <>
            <div className="row">
              <label className="field grow">
                單位
                <input value={unit} onChange={(e) => setUnit(e.target.value)} placeholder="例如 公里、杯（可留空）" />
              </label>
              <label className="field grow">
                每次 +/−
                <input value={step} inputMode="decimal" onChange={(e) => setStep(e.target.value)} />
              </label>
            </div>
            <fieldset className="field">
              <legend>等級分界（由小到大）</legend>
              {bounds.map((b, i) => (
                <div key={i} className="row">
                  <input aria-label={`分界 ${i + 1}`} value={b} inputMode="decimal"
                    onChange={(e) => setBounds(bounds.map((x, j) => (j === i ? e.target.value : x)))} />
                  <button type="button" aria-label={`移除分界 ${i + 1}`} onClick={() => setBounds(bounds.filter((_, j) => j !== i))}>✕</button>
                </div>
              ))}
              <button type="button" onClick={() => setBounds([...bounds, ''])}>新增分界</button>
            </fieldset>
          </>
        )}

        {kind === 'choice' && (
          <fieldset className="field">
            <legend>等級（由低到高）</legend>
            {levels.map((l, i) => (
              <div key={l.id} className="row">
                <input aria-label={`等級名稱 ${i + 1}`} value={l.label}
                  onChange={(e) => setLevels(levels.map((x) => (x.id === l.id ? { ...x, label: e.target.value } : x)))} />
                {i > 0 && (
                  <>
                    <button type="button" aria-label={`上移等級 ${l.label}`} disabled={i === 1} onClick={() => moveLevel(i, -1)}>↑</button>
                    <button type="button" aria-label={`下移等級 ${l.label}`} disabled={i === levels.length - 1} onClick={() => moveLevel(i, 1)}>↓</button>
                    <button type="button" aria-label={`刪除等級 ${l.label}`} disabled={levels.length <= 2} onClick={() => askRemove(l, i)}>✕</button>
                  </>
                )}
              </div>
            ))}
            {removing && (
              <div className="notice warn">
                刪除這個等級：其他裝置上用到它的紀錄也會一併改成：
                <label>
                  舊紀錄改為
                  <select value={removing.to} onChange={(e) => setRemoving({ ...removing, to: e.target.value })}>
                    {levels.filter((x) => x.id !== removing.id).map((x) => <option key={x.id} value={x.id}>{x.label}</option>)}
                  </select>
                </label>
                <div className="row">
                  <button type="button" onClick={() => void confirmRemove()}>確定刪除等級</button>
                  <button type="button" onClick={() => setRemoving(null)}>取消</button>
                </div>
              </div>
            )}
            <button type="button" onClick={() => setLevels([...levels, { id: crypto.randomUUID(), label: '' }])}>新增等級</button>
          </fieldset>
        )}

        {error ? <p className="notice error">{error}</p> : preview && (
          <div className="preview" data-testid="level-preview">
            {levelLabels(preview).map((label, i) => (
              <span key={i} className="preview-item">
                <span className="swatch" style={{ background: taskPalette(preview)[i] }} />
                {label}
              </span>
            ))}
          </div>
        )}
        {saveError && <p className="notice error">{saveError}</p>}

        <div className="row">
          <button type="button" className="primary" disabled={!!error} onClick={() => void save()}>儲存</button>
          <button type="button" onClick={() => navigate('/tasks')}>取消</button>
        </div>
      </div>

      {existing && (
        <div className="card">
          {confirmDelete ? (
            <div className="row">
              <span>刪除後所有裝置都會移除這個任務。</span>
              <button type="button" className="danger" onClick={() => void deleteTask(existing.id).then(() => navigate('/tasks'))}>確定刪除</button>
              <button type="button" onClick={() => setConfirmDelete(false)}>取消</button>
            </div>
          ) : (
            <button type="button" className="danger" onClick={() => setConfirmDelete(true)}>刪除任務</button>
          )}
        </div>
      )}
    </div>
  );
}
