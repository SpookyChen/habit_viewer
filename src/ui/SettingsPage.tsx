import { useRef, useState, type FormEvent } from 'react';
import { exportAll, importAll } from '../store/backup';
import { clearSettings, loadSettings, saveSettings } from '../store/settings';
import { requestSync, useSyncState } from '../sync/controller';
import { todayStr } from '../domain/dates';
import { useLiveQuery } from 'dexie-react-hooks';
import { getDirty } from '../store/repo';

export default function SettingsPage() {
  const initial = loadSettings();
  const [token, setToken] = useState(initial?.token ?? '');
  const [owner, setOwner] = useState(initial?.owner ?? '');
  const [repo, setRepo] = useState(initial?.repo ?? 'habit-data');
  const [msg, setMsg] = useState('');
  const fileRef = useRef<HTMLInputElement>(null);
  const sync = useSyncState();
  const dirty = useLiveQuery(getDirty, []);
  const pending = dirty ? Object.keys(dirty).length > 0 : false;

  function save(e: FormEvent) {
    e.preventDefault();
    if (!token.trim() || !owner.trim() || !repo.trim()) {
      setMsg('三個欄位都要填');
      return;
    }
    saveSettings({ token: token.trim(), owner: owner.trim(), repo: repo.trim() });
    setMsg('已儲存，開始同步');
    requestSync();
  }

  function clear() {
    clearSettings();
    setToken('');
    setMsg('已清除 token');
    requestSync();
  }

  async function doExport() {
    const blob = new Blob([await exportAll()], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `habit-backup-${todayStr()}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  }

  async function doImport(file: File) {
    try {
      await importAll(await file.text());
      setMsg('匯入完成');
    } catch (err) {
      setMsg(`匯入失敗：${err instanceof Error ? err.message : String(err)}`);
    }
  }

  return (
    <div className="settings">
      <h1>設定</h1>
      {pending && <p className="notice warn">有尚未上傳的變更{sync.status === 'offline' ? '（目前離線）' : ''}</p>}
      {sync.status === 'error' && <p className="notice error">同步錯誤：{sync.lastError}</p>}

      <form onSubmit={save} className="card">
        <h2>GitHub 同步</h2>
        <label>
          Token
          <input type="password" value={token} onChange={(e) => setToken(e.target.value)} autoComplete="off" />
        </label>
        <label>
          帳號（Owner）
          <input value={owner} onChange={(e) => setOwner(e.target.value)} autoCapitalize="off" />
        </label>
        <label>
          資料 Repo
          <input value={repo} onChange={(e) => setRepo(e.target.value)} autoCapitalize="off" />
        </label>
        <p className="hint">
          建立 Fine-grained token，Repository access 只選 habit-data，Permissions → Contents: Read and write。
          Token 只存在這台裝置。
        </p>
        <div className="row">
          <button type="submit" className="primary">儲存並同步</button>
          <button type="button" onClick={clear}>清除 token</button>
        </div>
      </form>

      <div className="card">
        <h2>備份</h2>
        <div className="row">
          <button type="button" onClick={doExport}>匯出 JSON</button>
          <button type="button" onClick={() => fileRef.current?.click()}>匯入 JSON</button>
          <input
            ref={fileRef} type="file" accept="application/json" hidden
            onChange={(e) => e.target.files?.[0] && void doImport(e.target.files[0])}
          />
        </div>
      </div>
      {msg && <p className="notice">{msg}</p>}
    </div>
  );
}
