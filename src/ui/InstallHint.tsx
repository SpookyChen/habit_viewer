import { useState } from 'react';

const KEY = 'habit.installHintDismissed';

function shouldShow(): boolean {
  if (typeof navigator === 'undefined') return false;
  const ios = /iPhone|iPad|iPod/.test(navigator.userAgent);
  const standalone =
    (navigator as Navigator & { standalone?: boolean }).standalone === true ||
    window.matchMedia?.('(display-mode: standalone)').matches === true;
  return ios && !standalone && localStorage.getItem(KEY) !== '1';
}

/** iOS Safari 提示：加入主畫面後的 App 與 Safari 的資料分開保存。 */
export default function InstallHint() {
  const [show, setShow] = useState(shouldShow);
  if (!show) return null;
  return (
    <div className="notice warn install-hint">
      請點 Safari 的「分享」→「加入主畫面」，之後都從主畫面開啟。主畫面 App 與 Safari 的資料是分開保存的，token 請在主畫面 App 裡設定。
      <button
        type="button"
        onClick={() => {
          localStorage.setItem(KEY, '1');
          setShow(false);
        }}
      >
        知道了
      </button>
    </div>
  );
}
