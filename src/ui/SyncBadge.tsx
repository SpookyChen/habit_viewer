import { useSyncState } from '../sync/controller';

export default function SyncBadge() {
  const s = useSyncState();
  const pending = s.pending > 0;
  const [text, tone] =
    s.status === 'unconfigured' ? ['尚未設定同步', 'muted']
    : s.status === 'syncing' ? ['同步中…', 'muted']
    : s.status === 'offline' ? [pending ? '離線（有變更待上傳）' : '離線', 'warn']
    : s.status === 'error' ? [`同步錯誤：${s.lastError ?? ''}`, 'error']
    : pending ? ['有變更待上傳', 'warn'] : ['已同步', 'ok'];
  return (
    <div className={`sync-badge sync-${tone}`} role="status" aria-live="polite">
      {text}
    </div>
  );
}
