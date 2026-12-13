# 習慣追蹤 App 實作計畫

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** 一個單人使用的習慣追蹤 PWA：手機快速記錄、電腦回顧，資料透過 GitHub 私人 repo 同步。

**Architecture:** 純前端 React SPA，部署在 GitHub Pages。所有讀寫先落在本機 IndexedDB（Dexie），畫面從本機讀取；背景以 GitHub Contents API 與私人 repo `habit-data` 中的 JSON 檔做「讀取 → 逐筆合併（HLC 時戳）→ 寫回」同步。領域邏輯（等級、顏色、日期、分數、合併）全是純函式，與 UI 和儲存分離。

**Tech Stack:** Vite、React 18、TypeScript（strict）、react-router-dom（HashRouter）、Dexie + dexie-react-hooks、vite-plugin-pwa、Vitest + jsdom + @testing-library/react + @testing-library/user-event + fake-indexeddb。

**Spec:** `docs/superpowers/specs/2026-12-13-habit-tracker-design.md`

## Global Constraints

- 單一使用者；沒有帳號系統、分享、提醒通知、streak 統計、原生 App。
- 介面文字一律繁體中文。
- 不載入任何外部 CDN 或第三方腳本；建置版的 CSP：`default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; img-src 'self' data:; connect-src 'self' https://api.github.com; manifest-src 'self'; worker-src 'self'`。
- Vite `base` 為 `/habit_viewer/`（GitHub Pages 子路徑）。
- 資料檔路徑：`tasks.json`、`entries/YYYY.json`（位於 `habit-data` repo）。
- 日期一律是 `'YYYY-MM-DD'` 字串，以記錄當下裝置時區計算，存入後不再換算。
- 一週從週一開始。
- 所有時間軸畫面：舊的在上、新的在下，開啟時捲到最底部。
- 沒有紀錄的日子 = 最低等級（灰色 `#e5e7eb`）。
- 同步只在 App 開著時進行（開啟、資料變動後 2 秒、`online`、回到前景）；不使用 Background Sync。
- Token、owner、repo 存在 localStorage；其餘資料存在 IndexedDB。

## Review Focus

1. **小數邊界與浮點誤差**：步進 0.1 連按 30 次應是 3，必須落在「3–5」級而不是「0–3」級。→ Task 2 測試 `roundToStep` 與 `levelIndex` 邊界。
2. **兩台裝置離線時分別修改同一天的數值和備註**：同步後兩者都應保留；時鐘落後的裝置做的新修改仍應勝出。→ Task 4 測試。
3. **同步途中遠端被另一台裝置更新（409）**：重試後兩邊的資料都要在，不能覆蓋。→ Task 7 測試。
4. **已刪除的任務被一台很久沒同步的裝置帶著舊版本傳上來**：任務應維持刪除。→ Task 4 測試。
5. **Token 失效或網路中斷**：本機資料不可遺失，待上傳標記保留，畫面顯示錯誤／離線。→ Task 7 測試。

---

## File Structure

```
index.html
vite.config.ts                 # base、PWA、建置時注入 CSP
src/
  main.tsx, App.tsx            # 進入點、路由、底部分頁列
  domain/                      # 純函式，無 I/O
    types.ts                   # Task, Entry, Stamp, Level, DateStr
    levels.ts                  # 等級計算、標籤、步進捨入
    colors.ts                  # 主色深淺、預設調色盤、總覽色階
    dates.ts                   # 日期運算、範圍、月曆格
    score.ts                   # 當天有效任務、平均分數、色階桶
  sync/
    hlc.ts                     # 混合邏輯時鐘
    merge.ts                   # Task / Entry 合併
    github.ts                  # GitHub Contents API 用戶端
    engine.ts                  # syncOnce：讀取→合併→寫回
    controller.ts              # 觸發時機、狀態訂閱
  store/
    db.ts                      # Dexie schema
    repo.ts                    # 本機寫入 API（打時戳、標記 dirty）
    settings.ts                # localStorage 設定
    backup.ts                  # 匯出 / 匯入
  ui/
    TodayPage.tsx              # 每日記錄（首頁）
    TasksPage.tsx              # 任務列表、排序、封存
    TaskEditor.tsx             # 新增 / 編輯任務
    ViewPage.tsx               # 檢視：選任務與範圍
    TaskCalendar.tsx           # 單一任務月曆（多月堆疊）
    AllTasksGrid.tsx           # 全部任務並排
    OverviewCalendar.tsx       # 全部任務總覽
    DayDetail.tsx              # 點格子後的明細（等級、備註）
    SettingsPage.tsx           # token、匯出入、清除
    SyncBadge.tsx              # 同步狀態
    InstallHint.tsx            # iOS 加入主畫面提示
    useScrollToBottom.ts
tests/                         # 與 src 對應的 *.test.ts(x)
  helpers/fakeRemote.ts
.github/workflows/deploy.yml
docs/setup-github.md           # 建立 repo、token、Pages 的步驟
```

---

### Task 1: 專案骨架與測試環境

**Files:**
- Create: `package.json`, `tsconfig.json`, `vite.config.ts`, `index.html`, `src/main.tsx`, `src/App.tsx`, `vitest.config.ts`（或併入 vite.config）, `tests/setup.ts`, `tests/smoke.test.tsx`, `.gitignore`

**Interfaces:**
- Produces: `npm test`（vitest run）、`npm run build`、`npm run dev`；`tests/setup.ts` 載入 `fake-indexeddb/auto` 與 `@testing-library/jest-dom`。

- [ ] **Step 1:** repo 已在 `main` 初始化（含 `.gitignore` 與 docs）；開發在功能分支 `feat/habit-tracker` 上進行，完成後再合併回 `main`。用 `npm create vite@latest` 在暫存資料夾產生 react-ts 範本後搬入（目前資料夾非空，直接產生會被拒絕），保留既有 `.gitignore` 與 `docs/`，安裝本計畫 Tech Stack 列出的所有套件。
- [ ] **Step 2:** 設定 `vite.config.ts`：`base: '/habit_viewer/'`；Vitest `environment: 'jsdom'`、`setupFiles: ['tests/setup.ts']`。`tsconfig` 開啟 `strict`。
- [ ] **Step 3: 寫 smoke test**

```tsx
// tests/smoke.test.tsx
import { render, screen } from '@testing-library/react';
import App from '../src/App';
test('renders bottom tabs', () => {
  render(<App />);
  for (const label of ['今天', '檢視', '任務', '設定'])
    expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
});
```

- [ ] **Step 4:** `src/App.tsx`：HashRouter，路由 `/`（今天）、`/view`、`/tasks`、`/settings`，每頁先放標題佔位；底部分頁列四個 `NavLink`。
- [ ] **Step 5:** 執行 `npm test` → PASS；`npm run build` → 成功。
- [ ] **Step 6:** Commit `chore: scaffold vite react-ts app with vitest`

---

### Task 2: 領域型別與等級計算

**Files:**
- Create: `src/domain/types.ts`, `src/domain/levels.ts`
- Test: `tests/domain/levels.test.ts`

**Interfaces:**
- Produces（`types.ts`）：

```ts
export type DateStr = string; // 'YYYY-MM-DD'
export type Stamp = { t: number; c: number; device: string };
export type Level = { id: string; label: string };
export type TaskKind = 'binary' | 'number' | 'choice';
export interface Task {
  id: string; name: string; color: string; kind: TaskKind;
  unit?: string; step?: number; bounds?: number[];   // number
  levels?: Level[];                                   // binary / choice，由低到高
  levelRedirects?: Record<string, string>;            // choice：已刪除等級 id → 替代等級 id
  createdDate: DateStr; archivedDate?: DateStr;
  order: number; updatedAt: Stamp; deleted?: boolean;
}
export interface Entry {
  taskId: string; date: DateStr;
  value?: number; levelId?: string; valueAt: Stamp;
  note?: string; noteAt?: Stamp;
}
export const entryKey = (taskId: string, date: DateStr) => `${taskId}:${date}`;
```

- Produces（`levels.ts`）：
  - `BINARY_LEVELS: Level[]` = `[{id:'none',label:'無'},{id:'done',label:'有'}]`
  - `DEFAULT_CHOICE_LEVELS(): Level[]` → 新 id 的 `無 / 低 / 中 / 高`
  - `levelCount(task: Task): number` — number 型為 `(bounds ?? []).length + 2`；binary 為 2；choice 為 `(levels ?? BINARY_LEVELS).length`。讀取端一律容忍缺欄位，不可拋錯
  - `levelIndex(task: Task, entry?: Entry): number` — choice 先依 `levelRedirects` 追溯（可能連續多次，設上限 10 次防循環）再找 id；找不到則為 0
  - `validateTaskInput(input: TaskInput): string | null` — 回傳中文錯誤訊息或 `null`：名稱不可空白；number 的 `step` 必須是有限正數；`bounds` 必須嚴格遞增且 > 0；choice 至少 2 個等級、id 不重複（`TaskInput` 型別定義在 Task 5，此處以 `Pick<Task, ...>` 相同欄位宣告並由 Task 5 引用）
  - `levelLabels(task: Task): string[]`
  - `roundToStep(value: number, step: number): number` — 依 step 的小數位數四捨五入；**只用在 +/− 運算**，不用在等級判定
  - `LEVEL_EPSILON = 1e-9`：等級判定時 `v >= bound - LEVEL_EPSILON` 視為達到分界，吸收浮點誤差但不改變使用者輸入的值

- [ ] **Step 1: 寫失敗測試**

```ts
const run = mkTask({ kind: 'number', unit: '公里', step: 0.1, bounds: [3, 5] });
test('number levels use half-open ranges', () => {
  expect(levelIndex(run, undefined)).toBe(0);
  expect(levelIndex(run, e({ value: 0 }))).toBe(0);
  expect(levelIndex(run, e({ value: 0.1 }))).toBe(1);
  expect(levelIndex(run, e({ value: 3 }))).toBe(2);
  expect(levelIndex(run, e({ value: 4.99 }))).toBe(2);
  expect(levelIndex(run, e({ value: 5 }))).toBe(3);
  expect(levelCount(run)).toBe(4);
});
test('float drift is rounded to step', () => {
  let v = 0; for (let i = 0; i < 30; i++) v = roundToStep(v + 0.1, 0.1);
  expect(v).toBe(3);
  expect(levelIndex(run, e({ value: v }))).toBe(2);
});
test('direct input is compared raw, not snapped to step', () => {
  expect(levelIndex(run, e({ value: 2.96 }))).toBe(1); // step 0.1，但不能被捨入成 3
  expect(levelIndex(run, e({ value: 3 - 1e-12 }))).toBe(2); // 浮點誤差視為 3
});
test('empty bounds: any positive is level 1', () => {
  expect(levelIndex(mkTask({ kind: 'number', bounds: [] }), e({ value: 2 }))).toBe(1);
});
test('choice level by id, unknown id falls back to 0', () => {
  const t = mkTask({ kind: 'choice', levels: [L('a','無'), L('b','低'), L('c','高')] });
  expect(levelIndex(t, e({ levelId: 'c' }))).toBe(2);
  expect(levelIndex(t, e({ levelId: 'zzz' }))).toBe(0);
});
test('missing bounds/levels never throw', () => {
  expect(levelCount(mkTask({ kind: 'number', bounds: undefined }))).toBe(2);
  expect(levelIndex(mkTask({ kind: 'number', bounds: undefined }), e({ value: 1 }))).toBe(1);
});
test('removed choice level follows redirects', () => {
  const t = mkTask({ kind: 'choice', levels: [L('a','無'), L('c','高')], levelRedirects: { b: 'x', x: 'c' } });
  expect(levelIndex(t, e({ levelId: 'b' }))).toBe(1);
});
test('validateTaskInput', () => {
  expect(validateTaskInput({ ...numInput, step: 0 })).not.toBeNull();
  expect(validateTaskInput({ ...numInput, step: NaN })).not.toBeNull();
  expect(validateTaskInput({ ...numInput, bounds: [5, 3] })).toBe('分界必須由小到大');
  expect(validateTaskInput({ ...numInput, name: '  ' })).not.toBeNull();
  expect(validateTaskInput(numInput)).toBeNull();
});
test('labels', () => {
  expect(levelLabels(run)).toEqual(['無', '0–3 公里', '3–5 公里', '5 公里以上']);
  expect(levelLabels(mkTask({ kind: 'binary', levels: BINARY_LEVELS }))).toEqual(['無', '有']);
});
```

（`mkTask`、`e`、`L` 為測試檔內的小工廠函式，填預設欄位。）

- [ ] **Step 2:** `npx vitest run tests/domain/levels.test.ts` → FAIL（模組不存在）。
- [ ] **Step 3:** 實作 `types.ts`、`levels.ts`。`levelIndex` 對 number 型用原始數值搭配 `LEVEL_EPSILON` 比較。
- [ ] **Step 4:** 同一指令 → PASS。
- [ ] **Step 5:** Commit `feat(domain): task/entry types and level calculation`

---

### Task 3: 顏色、日期、分數

**Files:**
- Create: `src/domain/colors.ts`, `src/domain/dates.ts`, `src/domain/score.ts`
- Test: `tests/domain/colors.test.ts`, `tests/domain/dates.test.ts`, `tests/domain/score.test.ts`

**Interfaces:**
- Consumes: Task 2 的型別與 `levelIndex`、`levelCount`。
- Produces:
  - `NONE_COLOR = '#e5e7eb'`；`PRESET_COLORS: string[]`（8 個 hex 主色）；`OVERVIEW_COLORS: string[]`（5 個，[0] = NONE_COLOR，其後為深淺漸進的中性藍灰）
  - `shades(base: string, n: number): string[]` — n 個 hex，由淺到深，最後一個等於 `base`
  - `taskPalette(task: Task): string[]` — 長度 = `levelCount(task)`，`[0] = NONE_COLOR`，其後為 `shades(task.color, count-1)`
  - `toDateStr(d: Date): DateStr`（本地時區）、`addDays(d: DateStr, n: number): DateStr`、`yearOf(d: DateStr): string`
  - `type RangePreset = '1m' | '3m' | '6m' | '1y' | 'all'`
  - `rangeFor(p: RangePreset, today: DateStr, earliest: DateStr): { start: DateStr; end: DateStr }` — `start` 為月份第一天（1m = 本月，3m = 含本月共 3 個月…，all = `earliest` 所在月份），`end = today`
  - `monthsInRange(r): { year: number; month: number }[]`（由舊到新）、`daysInRange(r): DateStr[]`（由舊到新）
  - `monthGrid(year: number, month: number): (DateStr | null)[][]` — 每列 7 格，週一開始
  - `isTaskActiveOn(task: Task, date: DateStr, hasEntry: boolean): boolean`
  - `dayScore(tasks: Task[], entries: Map<string, Entry>, date: DateStr): number | null` — 無有效任務時為 `null`
  - `scoreBucket(s: number | null): number | null` — `null→null`、`0→0`、其餘 `Math.ceil(s*4)`（1–4）

- [ ] **Step 1: 寫失敗測試**（重點斷言）

```ts
// colors
expect(shades('#22c55e', 3)).toHaveLength(3);
expect(shades('#22c55e', 3)[2]).toBe('#22c55e');
expect(luminance(shades('#22c55e', 3)[0])).toBeGreaterThan(luminance('#22c55e'));
expect(taskPalette(run)[0]).toBe(NONE_COLOR);
// dates
expect(toDateStr(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
expect(addDays('2026-02-28', 1)).toBe('2026-03-01');
expect(rangeFor('3m', '2026-12-13', '2025-01-01')).toEqual({ start: '2026-10-01', end: '2026-12-13' });
expect(rangeFor('all', '2026-12-13', '2025-03-20').start).toBe('2025-03-01');
// 2026-12-01 是週二
expect(monthGrid(2026, 12)[0]).toEqual([null, '2026-12-01', '2026-12-02', '2026-12-03', '2026-12-04', '2026-12-05', '2026-12-06']);
expect(monthGrid(2026, 12).at(-1)).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', null, null, null]);
// score
// 任務 A 建立於 12/10、B 建立於 12/01 且封存於 12/12
expect(isTaskActiveOn(A, '2026-12-09', false)).toBe(false);
expect(isTaskActiveOn(A, '2026-12-09', true)).toBe(true);   // 建立前補記也算
expect(isTaskActiveOn(B, '2026-12-12', false)).toBe(false); // 封存日當天起不算
expect(dayScore([A, B], entries, '2026-12-11')).toBeCloseTo((1/3 + 1) / 2);
expect(dayScore([], new Map(), '2026-12-11')).toBeNull();
expect([0, 0.1, 0.25, 0.26, 1].map(scoreBucket)).toEqual([0, 1, 1, 2, 4]);
expect(dayScore([deletedTask], new Map(), '2026-12-11')).toBeNull(); // deleted 任務不算
```

（`luminance` 為測試內輔助函式；`run` 同 Task 2 測試中的數值型任務，A 為 bounds `[3, 5]` 的數值型任務且當天值為 1（等級 1/3），B 為有/無型且當天為「有」。）

- [ ] **Step 2:** 執行三個測試檔 → FAIL。
- [ ] **Step 3:** 實作三個模組。`shades` 以主色與白色線性混合，比例由 `0.75` 遞減到 `0`。日期運算一律用本地時區的 `new Date(y, m-1, d)`，不要用 `Date.parse('YYYY-MM-DD')`（會被當成 UTC）。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(domain): colors, date ranges, day score`

---

### Task 4: HLC 時鐘與合併

**Files:**
- Create: `src/sync/hlc.ts`, `src/sync/merge.ts`
- Test: `tests/sync/hlc.test.ts`, `tests/sync/merge.test.ts`

**Interfaces:**
- Consumes: Task 2 型別、`entryKey`。
- Produces:
  - `compareStamp(a: Stamp, b: Stamp): number` — 依 `t`、`c`、`device` 字串排序
  - `class Clock { constructor(device: string, state?: { t: number; c: number }, nowFn?: () => number); now(): Stamp; receive(s: Stamp): void; get state(): { t: number; c: number } }`
  - `mergeTask(a?: Task, b?: Task): Task`、`mergeEntry(a?: Entry, b?: Entry): Entry`
  - `mergeTasks(local: Task[], remote: Task[]): Task[]`（依 `id` 排序）
  - `mergeEntries(local: Entry[], remote: Entry[]): Entry[]`（依 `entryKey` 排序）

- [ ] **Step 1: 寫失敗測試**

```ts
test('clock is monotonic even if wall clock goes back', () => {
  let wall = 1000; const c = new Clock('d1', undefined, () => wall);
  const a = c.now(); wall = 500; const b = c.now();
  expect(compareStamp(b, a)).toBeGreaterThan(0);
});
test('receive moves clock past a remote future stamp', () => {
  const c = new Clock('slow', undefined, () => 100);
  c.receive({ t: 9000, c: 3, device: 'fast' });
  expect(compareStamp(c.now(), { t: 9000, c: 3, device: 'fast' })).toBeGreaterThan(0);
});
test('value and note merge independently', () => {
  const phone = ent({ value: 5, valueAt: s(20), note: '', noteAt: s(1) });
  const pc    = ent({ value: 3, valueAt: s(10), note: '配速 6', noteAt: s(30) });
  expect(mergeEntry(phone, pc)).toMatchObject({ value: 5, note: '配速 6' });
  expect(mergeEntry(pc, phone)).toEqual(mergeEntry(phone, pc)); // 對稱
});
test('deleted task stays deleted even if stale edit is newer', () => {
  const del = task({ deleted: true, updatedAt: s(10) });
  const stale = task({ name: '改名', updatedAt: s(20) });
  expect(mergeTask(del, stale).deleted).toBe(true);
});
test('removed choice level is not resurrected by a newer stale task', () => {
  const a = task({ kind: 'choice', levels: [L('n','無'), L('h','高')], levelRedirects: { m: 'h' }, updatedAt: s(10) });
  const b = task({ kind: 'choice', name: '改名', levels: [L('n','無'), L('m','中'), L('h','高')], updatedAt: s(20) });
  const r = mergeTask(a, b);
  expect(r.name).toBe('改名');
  expect(r.levels!.map(l => l.id)).toEqual(['n', 'h']);
  expect(r.levelRedirects).toEqual({ m: 'h' });
  expect(mergeTask(b, a)).toEqual(r);
});
test('mergeEntries is a union keyed by taskId:date', () => {
  const r = mergeEntries([ent({ date: '2026-12-01' })], [ent({ date: '2026-12-02' })]);
  expect(r.map(x => x.date)).toEqual(['2026-12-01', '2026-12-02']);
});
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。`Clock.now()`：`t = max(wall, last.t)`；`c = t === last.t ? last.c + 1 : 0`。`receive(s)`：`t = max(wall, last.t, s.t)`，`c` 依標準 HLC 規則更新。`mergeTask`：取 `updatedAt` 較大者為基礎；任一方 `deleted` 則結果 `deleted: true`、`updatedAt` 取兩者較大；`levelRedirects` 取兩邊聯集（衝突時以 `updatedAt` 較大者的值為準），再從結果的 `levels` 濾掉所有出現在 `levelRedirects` 鍵中的 id。等級一旦刪除不可復原（重新新增會產生新 id），所以聯集是安全的。`mergeEntry`：`value/levelId/valueAt` 依 `valueAt` 取勝；`note/noteAt` 依 `noteAt` 取勝（沒有 `noteAt` 視為最小）。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(sync): hybrid logical clock and record merge`

---

### Task 5: 本機資料庫與寫入 API

**Files:**
- Create: `src/store/db.ts`, `src/store/repo.ts`
- Test: `tests/store/repo.test.ts`

**Interfaces:**
- Consumes: Task 2 型別與 `levels`、Task 3 `toDateStr`/`yearOf`、Task 4 `Clock`。
- Produces:
  - `db`：Dexie，tables：`tasks`（主鍵 `id`）、`entries`（主鍵 `key` = `entryKey`，索引 `date`、`taskId`；存的物件 = `Entry & { key: string }`）、`meta`（主鍵 `k`，值 `v`）
  - meta 鍵：`deviceId`、`clock`、`fileSha`（`Record<path, sha>`）、`dirty`（`Record<path, number>`，每次寫入 +1 的世代號）
  - `TASKS_PATH = 'tasks.json'`；`entriesPath(date: DateStr): string` → `entries/YYYY.json`
  - `type TaskInput = Pick<Task, 'name' | 'color' | 'kind' | 'unit' | 'step' | 'bounds' | 'levels'>`
  - `createTask(input: TaskInput, today: DateStr): Promise<Task>`（`order` = 現有最大 + 1；binary 自動帶 `BINARY_LEVELS`）
  - `createTask` **先正規化、再**呼叫 `validateTaskInput`，失敗時拋 `InvalidTaskError(message)`。正規化：number 的 `bounds ?? []`、`step ?? 1`；binary 固定 `BINARY_LEVELS`；choice 未給時用 `DEFAULT_CHOICE_LEVELS()`
  - `updateTask(id: string, patch: Partial<Omit<TaskInput, 'kind'>>): Promise<void>` — 類型建立後不可變；執行期若 patch 含 `kind` 則拋錯；合併後再跑一次 `validateTaskInput`
  - `archiveTask(id: string, today: DateStr)`、`unarchiveTask(id: string)`、`deleteTask(id: string)`、`moveTask(id: string, dir: -1 | 1)`
  - `setEntryLevel(taskId: string, date: DateStr, v: { value?: number; levelId?: string }): Promise<void>`
  - `setEntryNote(taskId: string, date: DateStr, note: string): Promise<void>`
  - `removeChoiceLevel(taskId: string, levelId: string, replaceWith: string): Promise<void>` — 從 `levels` 移除，並寫入 `levelRedirects[levelId] = replaceWith`（同時把原本指向 `levelId` 的轉址改指 `replaceWith`）。**不改寫 entries**：轉址隨 Task 同步，其他裝置（包括離線後才上傳舊 levelId 的裝置）讀取時都會解析到替代等級，結果一致
  - `observeStamps(stamps: Stamp[]): Promise<void>` — 在一個 transaction 內載入 clock、逐一 `receive`、存回。所有從遠端或匯入取得的時戳都必須經過這裡
  - `getFileShas(): Promise<Record<string, string>>`、`setFileSha(path: string, sha: string): Promise<void>`
  - `localRecords(path: string): Promise<Task[] | Entry[]>` — `tasks.json` 回傳全部 Task（含 deleted），`entries/YYYY.json` 回傳該年 Entry（不含 `key` 欄位）
  - `applyRemote(path: string, records: Task[] | Entry[]): Promise<void>` — 在一個 transaction 內，對每筆遠端紀錄與**當下**本機紀錄做 `mergeTask`/`mergeEntry` 後寫入；有變動才寫；**不**增加 dirty 世代號（這不是本機使用者的修改）
  - `getDirty(): Promise<Record<string, number>>`、`clearDirty(path: string, gen: number): Promise<void>`（只有世代號仍等於 `gen` 時才清除）
  - `getClock(): Promise<Clock>`、`saveClock(c: Clock)`
  - `onLocalChange(cb: () => void): () => void` — 每次本機寫入後通知（給同步控制器做 2 秒延遲觸發）

- [ ] **Step 1: 寫失敗測試**（每個測試前 `await db.delete(); await db.open()`）

```ts
test('setEntryLevel stamps and marks year file dirty', async () => {
  const t = await createTask(numberInput, '2026-12-13');
  await setEntryLevel(t.id, '2026-12-13', { value: 4.5 });
  const e = await db.entries.get(entryKey(t.id, '2026-12-13'));
  expect(e?.value).toBe(4.5);
  expect(e?.valueAt.t).toBeGreaterThan(0);
  expect(await getDirty()).toMatchObject({ 'tasks.json': expect.any(Number), 'entries/2026.json': expect.any(Number) });
});
test('note does not touch valueAt', async () => { /* setEntryLevel → setEntryNote → valueAt 不變、noteAt 存在 */ });
test('clearDirty ignores stale generation', async () => {
  await setEntryLevel(id, '2026-01-01', { value: 1 });
  const gen = (await getDirty())['entries/2026.json'];
  await setEntryLevel(id, '2026-01-02', { value: 2 });
  await clearDirty('entries/2026.json', gen);
  expect((await getDirty())['entries/2026.json']).toBeDefined();
});
test('removeChoiceLevel redirects instead of rewriting entries', async () => { /* 有 entry 用 'mid' → 移除 'mid' 改 'high' → task.levels 不含 'mid'、levelRedirects.mid === 'high'、levelIndex(task, entry) 等於 'high' 的索引 */ });
test('createTask choice without levels gets defaults', async () => { /* createTask({ kind: 'choice', name: '品質', color }) → levels 為 無/低/中/高，不拋錯 */ });
test('updateTask rejects kind change and invalid input', async () => { /* patch 含 kind → rejects；step: 0 → rejects InvalidTaskError */ });
test('local write after observing a future remote stamp wins', async () => {
  await observeStamps([{ t: Date.now() + 3_600_000, c: 0, device: 'other' }]);
  await setEntryLevel(id, '2026-12-01', { value: 2 });
  const e = await db.entries.get(entryKey(id, '2026-12-01'));
  expect(e!.valueAt.t).toBeGreaterThanOrEqual(Date.now() + 3_600_000);
});
test('applyRemote merges with current local data and does not mark dirty', async () => { /* ... */ });
test('archive / unarchive set and clear archivedDate', async () => { /* ... */ });
```

- [ ] **Step 2:** `npx vitest run tests/store/repo.test.ts` → FAIL。
- [ ] **Step 3:** 實作。每個寫入函式在同一個 Dexie transaction 內：讀 clock → `now()` → 寫資料 → 存 clock → `dirty[path]++`。`deviceId` 首次需要時以 `crypto.randomUUID()` 產生並存入 meta。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(store): dexie schema and stamped local writes`

---

### Task 6: GitHub Contents API 用戶端

**Files:**
- Create: `src/sync/github.ts`
- Test: `tests/sync/github.test.ts`

**Interfaces:**
- Produces:
  - `interface RemoteStore { getFile(path: string): Promise<{ text: string; sha: string } | null>; listDir(path: string): Promise<{ path: string; sha: string }[]>; putFile(path: string, text: string, sha: string | undefined, message: string): Promise<{ sha: string }> }`
  - `class GitHubClient implements RemoteStore { constructor(cfg: { token: string; owner: string; repo: string }, fetchFn?: typeof fetch) }`
  - 錯誤類別：`ConflictError`（HTTP 409，或 422 且訊息含 `sha`）、`AuthError`（401、403）、`NetworkError`（fetch 拋錯）、`RemoteError`（其他）
  - `encodeUtf8Base64(s: string): string`、`decodeUtf8Base64(b64: string): string`

- [ ] **Step 1: 寫失敗測試**（`fetchFn` 用 `vi.fn` 模擬）

```ts
test('round-trips Chinese text through base64', () => {
  expect(decodeUtf8Base64(encodeUtf8Base64('配速 6 分 🏃'))).toBe('配速 6 分 🏃');
});
test('getFile returns null on 404', ...);
test('getFile decodes content (with newlines in base64)', ...);
test('listDir returns [] on 404', ...);
test('putFile sends sha, auth header, and returns new sha', async () => {
  // 斷言 URL = https://api.github.com/repos/o/r/contents/entries/2026.json
  // method PUT、headers.Authorization === 'Bearer tok'、Accept 'application/vnd.github+json'
  // body JSON 含 { message, content, sha }
});
test('maps 409 → ConflictError, 401 → AuthError, fetch reject → NetworkError', ...);
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。GET 時加 `cache: 'no-store'`，避免瀏覽器快取到舊 sha。路徑中的每段要 `encodeURIComponent`。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(sync): github contents api client`

---

### Task 7: 同步引擎

**Files:**
- Create: `src/sync/engine.ts`, `tests/helpers/fakeRemote.ts`
- Test: `tests/sync/engine.test.ts`

**Interfaces:**
- Consumes: Task 5 `getDirty`/`clearDirty`/`observeStamps`/`getFileShas`/`setFileSha`/`localRecords`/`applyRemote`/`TASKS_PATH`、Task 6 `RemoteStore` 與錯誤類別。
- Produces:
  - `syncOnce(remote: RemoteStore): Promise<{ pushed: string[]; pulled: string[] }>` — 失敗時拋出 Task 6 的錯誤
  - 檔案格式：`tasks.json` = `{ "version": 1, "tasks": Task[] }`；`entries/YYYY.json` = `{ "version": 1, "entries": Entry[] }`（不含 `key` 欄位），`JSON.stringify(x, null, 1)`，讓 git diff 好讀
  - `FakeRemote implements RemoteStore`：記憶體內的檔案，sha 為內容雜湊；方法 `seed(path, records)`、`readEntries(path)`、`writeEntries(path, records)`、`delete(path)`、`failWith(err)`（下一次呼叫拋出）、`beforeNextPut(fn, { conflict?: boolean })`（在下一次 putFile 前執行 fn；`conflict` 為真時該次 putFile 拋 `ConflictError`）；`calls: { getFile, listDir, putFile }` 計數

**演算法**（以下順序不由型別決定，照此實作）：

```
shas    = getFileShas()
listing = listDir('entries')
paths   = { TASKS_PATH }
        ∪ listing 中 sha ≠ shas[path] 的檔案
        ∪ shas 中有、但 listing 沒有的 entries/* 檔案（遠端被刪：視為 remote = null，用本機資料重建）
        ∪ getDirty() 的 key
對每個 path（tasks.json 優先）：
  重試最多 3 次（每次都重新讀取，不沿用上一輪的快照）：
    gen    = getDirty()[path]（可能 undefined）——每輪重新讀
    remote = getFile(path)
    若 remote 且 remote.sha === shas[path] 且 gen 為 undefined → 跳過
    remoteRecords = parse(remote) 或 []
    observeStamps(remoteRecords 的所有時戳)          // 持久化，見 Task 5
    applyRemote(path, remoteRecords)                 // 與「當下」本機資料合併，見 Task 5
    text = serialize(localRecords(path))             // 合併後重新從本機讀
    若 remote 為 null 或 text ≠ remote.text → putFile(path, text, remote?.sha) → newSha
    否則 newSha = remote.sha
    setFileSha(path, newSha)；若 gen !== undefined 則 clearDirty(path, gen)
    成功即 break；ConflictError → 下一輪；其他錯誤 → 往外拋
  3 次都衝突 → 拋 ConflictError（由控制器顯示錯誤，下次觸發再試）
```

說明：使用者在 `gen` 讀取之後才做的修改會讓世代號 +1，`clearDirty` 因世代號不符而不清除，下次同步會再推送；`applyRemote` 在 transaction 內與當下資料合併，所以不會用舊快照蓋掉新修改。

- [ ] **Step 1: 寫失敗測試**

```ts
test('new device pulls every year file', async () => {
  remote.seed('tasks.json', [taskA]); remote.seed('entries/2025.json', [e2025]); remote.seed('entries/2026.json', [e2026]);
  await syncOnce(remote);
  expect(await db.entries.count()).toBe(2);
});
test('local edits are pushed and dirty cleared', async () => { ... });
test('unchanged clean file is not fetched again', async () => {
  await syncOnce(remote); remote.calls.getFile = 0;
  await syncOnce(remote);
  expect(remote.calls.getFile).toBe(1); // 只有 tasks.json
});
test('409 mid-sync: retry keeps both devices data', async () => {
  await setEntryLevel(A, '2026-12-01', { value: 1 });
  remote.beforeNextPut(() => remote.writeEntries('entries/2026.json', [otherDeviceEntry_1202]), { conflict: true });
  await syncOnce(remote);
  expect(remote.readEntries('entries/2026.json').map(e => e.date).sort()).toEqual(['2026-12-01', '2026-12-02']);
});
test('auth error keeps local data and dirty flag', async () => {
  await setEntryLevel(A, '2026-12-01', { value: 1 });
  remote.failWith(new AuthError());
  await expect(syncOnce(remote)).rejects.toBeInstanceOf(AuthError);
  expect(await db.entries.count()).toBe(1);
  expect(await getDirty()).toHaveProperty('entries/2026.json');
});
test('edit during sync is not marked clean', async () => {
  // 在 FakeRemote 的 putFile 期間呼叫 setEntryLevel → 同步結束後 dirty 仍存在
});
test('edit during a conflicting PUT survives the retry', async () => {
  // 第一次 putFile 前：使用者把 12/01 改成 value 4、note '新備註'，且遠端被另一台裝置改寫 → ConflictError
  // 重試後：本機與遠端的 12/01 都是 value 4、note '新備註'
});
test('remotely deleted year file is rebuilt from local data', async () => {
  // 先同步成功（fileSha 有 entries/2025.json）→ remote.delete('entries/2025.json') → syncOnce
  // → 遠端重新出現 entries/2025.json，內容與本機相同
});
test('pulled future stamps are persisted to the clock', async () => {
  // 遠端 entry valueAt.t = now + 1h → syncOnce → 本機再 setEntryLevel 同一天 → 新 valueAt 勝出、再同步後遠端是本機的值
});
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作 `engine.ts` 與 `FakeRemote`。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(sync): pull-merge-push sync engine`

---

### Task 8: 設定、備份、同步控制器、狀態徽章

**Files:**
- Create: `src/store/settings.ts`, `src/store/backup.ts`, `src/sync/controller.ts`, `src/ui/SyncBadge.tsx`, `src/ui/SettingsPage.tsx`
- Modify: `src/App.tsx`（掛上 SyncBadge 與 SettingsPage、啟動時 `startSync()` 與 `navigator.storage?.persist?.()`）
- Test: `tests/store/backup.test.ts`, `tests/sync/controller.test.ts`, `tests/ui/SettingsPage.test.tsx`

**Interfaces:**
- Consumes: Task 5、6、7。
- Produces:
  - `type Settings = { token: string; owner: string; repo: string }`；`loadSettings(): Settings | null`、`saveSettings(s: Settings)`、`clearSettings()`（localStorage key `habit.settings`）
  - `exportAll(): Promise<string>`（`{ version: 1, exportedAt, tasks, entries }`）、`importAll(json: string): Promise<void>`（先 `observeStamps` 全部時戳，再以 `mergeTasks`/`mergeEntries` 與當下本機資料合併，並把受影響的檔案標記 dirty）
  - `type SyncState = { status: 'unconfigured' | 'idle' | 'syncing' | 'offline' | 'error'; pending: number; lastError?: string; lastSyncedAt?: number }`
  - `startSync(deps?: { remoteFactory?: (s: Settings) => RemoteStore; debounceMs?: number }): () => void` — 立即同步一次；訂閱 `onLocalChange`（延遲 2000 ms）、`window` 的 `online`、`document` 的 `visibilitychange`（變為 visible 時）；同一時間只跑一個 `syncOnce`，執行中又被觸發則結束後再跑一次
  - `requestSync(): void`、`useSyncState(): SyncState`
  - 錯誤對應：`NetworkError` 或 `navigator.onLine === false` → `offline`；`AuthError` → `error`、`lastError = 'Token 無效或權限不足'`；未設定 → `unconfigured`
  - `pending` = dirty 的 key 數量
  - **首次啟動導向設定頁**：`loadSettings()` 為 `null` 且本機沒有任何任務時，App 啟動直接導向 `#/settings`（使用者仍可離開，未設定也能先在本機使用）

- [ ] **Step 1: 寫失敗測試**

```ts
// backup
test('export → import on empty db restores everything', ...);
test('import merges rather than overwrites newer local data', ...);
// controller（vi.useFakeTimers）
test('local change triggers one sync after 2s debounce', ...);  // 連續 3 次寫入 → 2 秒後只呼叫 syncOnce 一次
test('network error → offline, auth error → error', ...);
test('no settings → unconfigured and never calls remote', ...);
// SettingsPage
test('saving settings triggers sync; clear removes token', ...);
test('shows pending count when there are unsynced changes', ...);
test('first launch without settings lands on settings page', ...);
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。SettingsPage 欄位：Token（password input）、Owner、Repo（預設 `habit-data`）、[儲存並同步]、[清除 token]、[匯出 JSON]（下載檔案 `habit-backup-YYYY-MM-DD.json`）、[匯入 JSON]（檔案選擇），並顯示 `docs/setup-github.md` 摘要中的 token 權限說明一句：「Fine-grained token，只選 habit-data repo，Contents: Read and write」。SyncBadge 用文字 + 顏色顯示：已同步 / 同步中 / 離線（N 筆待上傳）/ 錯誤 / 尚未設定。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat: settings, backup, sync controller and status badge`

---

### Task 9: 任務管理（列表與編輯器）

**Files:**
- Create: `src/ui/TasksPage.tsx`, `src/ui/TaskEditor.tsx`
- Modify: `src/App.tsx`（路由 `/tasks`、`/tasks/new`、`/tasks/:id`）
- Test: `tests/ui/TaskEditor.test.tsx`, `tests/ui/TasksPage.test.tsx`

**Interfaces:**
- Consumes: Task 2 `levels`、Task 3 `PRESET_COLORS`/`taskPalette`、Task 5 寫入 API。
- Produces: 路由頁面（無對外 API）。

**行為**（依規格 5.1）：
- 編輯器欄位：名稱、主色（PRESET_COLORS 色塊）、類型（有/無、數值、程度；**建立後不可改類型**，避免舊紀錄失去意義）。
- 數值型：單位、步進（預設 1）、分界清單（可新增 / 刪除，必須嚴格遞增且 > 0），即時預覽 `levelLabels` 搭配 `taskPalette` 色塊。
- 程度型：等級清單（預設 `DEFAULT_CHOICE_LEVELS`），可改名、新增、上下移動；第一個等級（最低）不可刪除；刪除一個已被使用的等級時，跳出選單請使用者選擇替代等級，再呼叫 `removeChoiceLevel`。
- 列表：未封存任務依 `order` 排列，有上移 / 下移按鈕；「已封存」區塊可展開，可取消封存；刪除前要確認（用頁面內的確認列，不用 `window.confirm`）。

- [ ] **Step 1: 寫失敗測試**

```tsx
test('number task: rejects non-increasing bounds', ...);         // 輸入 5, 3 → 顯示「分界必須由小到大」且不能儲存
test('number task: preview shows labels with unit', ...);        // 單位「公里」、分界 3,5 → 看到「3–5 公里」「5 公里以上」
test('choice task: deleting a used level asks for replacement', ...);
test('kind selector is disabled when editing an existing task', ...);
test('archive moves task to archived section', ...);
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。資料讀取用 `useLiveQuery`。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(ui): task list and editor`

---

### Task 10: 每日記錄頁（首頁）

**Files:**
- Create: `src/ui/TodayPage.tsx`
- Modify: `src/App.tsx`
- Test: `tests/ui/TodayPage.test.tsx`

**Interfaces:**
- Consumes: Task 2 `levelIndex`/`roundToStep`/`levelLabels`、Task 3 `taskPalette`/`addDays`/`toDateStr`、Task 5 `setEntryLevel`/`setEntryNote`。
- Produces: 路由 `#/` 與 `#/?date=YYYY-MM-DD`（HashRouter；以 `useSearchParams` 讀取）。

**行為**（依規格 5.2）：
- 標題「今天 12/13 (日)」，星期由日期計算（日一二三四五六）；有 ‹ 前一天、› 後一天（不可超過今天）、回到今天。
- 只列出當天有效的任務（`isTaskActiveOn`），依 `order` 排序。
- 數值型：[−] 數值 單位 [+]，依步進增減並經 `roundToStep`，下限為 0；點數值可直接輸入（`inputMode="decimal"`），存入原始數值不捨入；空白、非數字、負數不儲存並還原原值。
- 有/無、程度型：一排按鈕，目前選定者高亮；點已選定的按鈕不做事。
- 每列右側為色塊（`taskPalette[levelIndex]`）與 ✎；✎ 展開多行文字框，失焦時儲存；有備註時 ✎ 呈實心。
- 沒有任務時顯示「還沒有任務」與前往 `/tasks/new` 的連結。

- [ ] **Step 1: 寫失敗測試**

```tsx
test('+ increments by step and updates swatch color', ...);   // step 0.5、bounds [3]：從 2.5 按 + → 顯示 3、色塊變為 palette[2]
test('− never goes below 0', ...);
test('typing 4.5 stores 4.5', ...);
test('typing 2.96 with step 0.1 stores 2.96; blank or "abc" is rejected', ...);
test('choice buttons store levelId', ...);
test('note saved on blur and shown as filled icon', ...);
test('cannot navigate past today', ...);
test('date query #/?date=2026-12-01 opens that day, title shows (二)', ...);
test('archived task not listed', ...);
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。手機上的觸控目標至少 44px。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(ui): daily record page`

---

### Task 11: 檢視頁——單一任務月曆與全部任務並排

**Files:**
- Create: `src/ui/ViewPage.tsx`, `src/ui/TaskCalendar.tsx`, `src/ui/AllTasksGrid.tsx`, `src/ui/DayDetail.tsx`, `src/ui/useScrollToBottom.ts`
- Modify: `src/App.tsx`
- Test: `tests/ui/AllTasksGrid.test.tsx`, `tests/ui/TaskCalendar.test.tsx`

**Interfaces:**
- Consumes: Task 3 `rangeFor`/`monthsInRange`/`daysInRange`/`monthGrid`/`taskPalette`、Task 2 `levelIndex`/`levelLabels`。
- Produces:
  - `ViewPage` 的檢視選擇：`'grid' | 'overview' | taskId`（預設 `'grid'`），範圍 `RangePreset`（預設 `'1m'`），「顯示已封存」勾選（預設不勾）；選擇記在 URL query（`#/view?v=grid&r=3m`，HashRouter + `useSearchParams`；重新整理後要還原）
  - `DayDetail({ date, tasks, entries, onClose })` — 列出每個任務的等級標籤、數值與單位、備註（Task 12 也會用）
  - `useScrollToBottom(ref, deps)` — 內容變動後捲到最底

**行為**（依規格 5.3、5.4、5.6）：
- 並排：第一欄日期（`12/01 二`）固定（`position: sticky; left: 0`），任務欄標題固定在上方；欄寬固定，任務多時橫向捲動。列由舊到新；每個月第一天之前插入月份分隔列「── 2026 / 11 ──」。
- 單一任務：`monthsInRange` 每月一張 `monthGrid` 月曆，由舊到新上下排列，月曆標題為「2026 / 11」。
- 有備註的格子右上角一個小點。點任何格子 → 開啟 `DayDetail`。
- 兩者開啟時與切換範圍後都捲到最底。
- 範圍為 `all` 時 `earliest` = 所有任務最早的 `createdDate` 與最早 entry 日期兩者取早。

- [ ] **Step 1: 寫失敗測試**

```tsx
test('grid rows are oldest-first with month separators', ...);  // 3m 範圍：第一列是 10/01，最後一列是今天；出現「2026 / 11」「2026 / 12」分隔
test('grid cell color follows level and shows note dot', ...);
test('archived tasks hidden unless toggled', ...);
test('calendar months stacked oldest-first, Monday first column', ...);
test('clicking a cell opens DayDetail with note text', ...);
```

（測試中以 `vi.setSystemTime(new Date(2026, 11, 13))` 固定今天。）

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。`all` 範圍可能有上千列：只要每列是簡單的 div 就不用虛擬捲動；若實測 1000 列以上卡頓，再記錄為後續工作，不在本任務處理。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(ui): single-task calendar and all-tasks grid views`

---

### Task 12: 全部任務總覽月曆

**Files:**
- Create: `src/ui/OverviewCalendar.tsx`
- Modify: `src/ui/ViewPage.tsx`
- Test: `tests/ui/OverviewCalendar.test.tsx`

**Interfaces:**
- Consumes: Task 3 `dayScore`/`scoreBucket`/`OVERVIEW_COLORS`/`monthGrid`、Task 11 `DayDetail`/`useScrollToBottom`。

**行為**（依規格 5.5、6.7）：與單一任務月曆相同的多月堆疊版型；每格顏色 = `OVERVIEW_COLORS[scoreBucket(dayScore(...))]`，`null` 時留白；底部圖例 5 格色階「少 → 多」。點格子開啟 `DayDetail`。

- [ ] **Step 1: 寫失敗測試**

```tsx
test('day color reflects average score bucket', ...);  // 兩任務，一個滿級一個最低 → 0.5 → bucket 2 的顏色
test('days with no active task are blank', ...);
test('click opens DayDetail', ...);
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作。
- [ ] **Step 4:** 執行 → PASS。
- [ ] **Step 5:** Commit `feat(ui): overview calendar`

---

### Task 13: PWA、CSP、iOS 提示、部署

**Files:**
- Create: `src/ui/InstallHint.tsx`, `.github/workflows/deploy.yml`, `docs/setup-github.md`, `public/icon-192.png`, `public/icon-512.png`, `public/apple-touch-icon.png`
- Modify: `vite.config.ts`, `index.html`, `src/App.tsx`
- Test: `tests/ui/InstallHint.test.tsx`, `tests/build/csp.test.ts`

**Interfaces:**
- Consumes: 全部 UI。

**內容：**
- `vite-plugin-pwa`：`registerType: 'autoUpdate'`；manifest `name: '習慣追蹤'`、`short_name: '習慣'`、`start_url: '/habit_viewer/'`、`scope: '/habit_viewer/'`、`display: 'standalone'`、`lang: 'zh-Hant'`；workbox 預快取所有建置產物；**不快取 `api.github.com`**。
- CSP：一個只在 `apply: 'build'` 時生效的 Vite plugin，在 `transformIndexHtml` 注入 Global Constraints 中的 `<meta http-equiv="Content-Security-Policy">`（dev 模式不注入，避免擋住 HMR）。
- `index.html`：`<meta name="apple-mobile-web-app-capable" content="yes">`、`apple-touch-icon`、`viewport` 含 `viewport-fit=cover`。
- `InstallHint`：在 iOS Safari 且不是 standalone（`navigator.standalone !== true` 且 `matchMedia('(display-mode: standalone)')` 不成立）時顯示「請點分享 → 加入主畫面，之後都從主畫面開啟（資料與 Safari 分開保存）」，可關閉，關閉狀態存 localStorage。
- `deploy.yml`：push 到 `main` 時 `actions/checkout@v4` → `actions/setup-node@v4`（`node-version: 22`、`cache: npm`）→ `actions/configure-pages@v5` → `npm ci` → `npm test` → `npm run build` → `actions/upload-pages-artifact`（`dist`）→ `actions/deploy-pages`。workflow 需 `permissions: { contents: read, pages: write, id-token: write }`，deploy job 設 `environment: { name: github-pages, url: ${{ steps.deployment.outputs.page_url }} }`，並加 `concurrency: { group: pages, cancel-in-progress: false }`。
- `docs/setup-github.md`：(1) 建立公開 repo `habit_viewer` 並 push；(2) Settings → Pages → Source 選 GitHub Actions；(3) 建立私人 repo `habit-data`，勾選 Add a README；(4) 建立 fine-grained token：Repository access 只選 `habit-data`，Permissions → Contents: Read and write，到期日自訂；(5) 手機開網址 → 加入主畫面 → 在主畫面 App 的設定頁貼 token；電腦同樣設定一次。

- [ ] **Step 1: 寫失敗測試**

```ts
test('InstallHint shows on iOS Safari, hides in standalone, remembers dismiss', ...);
test('built index.html contains CSP restricting connect-src', async () => {
  // 執行 vite build（或讀取 Step 3 後的 dist/index.html）
  expect(html).toContain("connect-src 'self' https://api.github.com");
  expect(html).not.toMatch(/<script[^>]+src="https?:/);
});
```

- [ ] **Step 2:** 執行 → FAIL。
- [ ] **Step 3:** 實作上述內容；圖示可用主色圓角方塊加「習」字產生 PNG。
- [ ] **Step 4:** `npm test` → PASS；`npm run build && npx vite preview` 後在瀏覽器開啟 `http://localhost:4173/habit_viewer/`，確認 DevTools → Application 中 manifest 與 Service Worker 正常、Console 沒有 CSP 違規。
- [ ] **Step 5:** Commit `feat: pwa, csp, ios install hint, pages deploy`

---

### Task 14: 端對端驗收（人工，需使用者參與）

- [ ] **Step 1:** 依 `docs/setup-github.md` 與使用者一起建立兩個 repo、token，push 並確認 Pages 網址可開啟。
- [ ] **Step 2:** 電腦上設定 token，建立三種類型任務各一個，記錄今天 → `habit-data` repo 出現 `tasks.json`、`entries/2026.json`。
- [ ] **Step 3:** iPhone 加入主畫面，設定 token → 看到電腦建立的任務與紀錄。
- [ ] **Step 4:** 手機開飛航模式，改數值；電腦改同一天同任務的備註 → 手機恢復連線、開啟 App → 兩邊都顯示新數值與新備註。
- [ ] **Step 5:** 匯出 JSON，確認檔案內容完整。
- [ ] **Step 6:** 把發現的問題記錄成後續工作；Commit 任何修正。
