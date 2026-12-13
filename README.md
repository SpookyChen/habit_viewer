# 習慣追蹤（habit_viewer）

為自己打造的習慣追蹤 App。手機上快速記錄，電腦上回顧長期趨勢；資料存在你自己的 GitHub 私人 repo，不經過任何第三方服務。

- 網頁 App（PWA）：手機可「加入主畫面」，電腦可直接開啟或安裝
- 離線也能記錄，回到線上後自動同步
- 部署在 GitHub Pages，資料同步到私人 repo `habit-data`

## 功能

**任務（習慣）有三種類型**

| 類型 | 記錄方式 | 例子 |
|---|---|---|
| 有/無 | 點一下切換 | 有沒有閱讀 |
| 數值 | +/− 或直接輸入，支援小數與單位；依自訂分界換算等級 | 跑步 4.5 公里、喝水 6 杯 |
| 程度 | 從自訂的等級中選一個 | 冥想品質：無 / 低 / 中 / 高 |

每個任務選一個主色，等級越高顏色越深。每天每個任務都可以寫備註（例如配速）。

**檢視**

- **今天**：每日記錄頁，可切換到過去的日期補記
- **全部任務（並排）**：日期在左、任務在上，舊的在上、新的在下，打開時停在今天
- **全部任務（總覽）**：月曆，每天的顏色代表有做到的任務佔幾成（不論程度；記了「無」或 0 不算），下方圖例標示各顏色的比例
- **單一任務**：月曆，多個月由舊到新排列
- 範圍：1 個月、3 個月、半年、全年、全部；點任何格子可看當天明細與備註

**其他**：任務可封存（歷史保留）、排序、刪除；設定頁可匯出／匯入 JSON 備份。

## 開始使用

第一次部署與各裝置設定請看 **[docs/setup-github.md](docs/setup-github.md)**，內容包括：

1. 建立公開 repo `habit_viewer` 並開啟 GitHub Pages
2. 建立私人 repo `habit-data`
3. 建立只能存取 `habit-data` 的 fine-grained token
4. 在 iPhone（加入主畫面）與電腦上貼上 token

## 本機開發

需要 Node.js 22 以上。

```bash
npm install
npm run dev        # 開發伺服器：http://localhost:5173/habit_viewer/
npm test           # 執行所有測試（Vitest）
npm run build      # 建置到 dist/
npm run preview    # 預覽建置結果：http://localhost:4173/habit_viewer/
```

推送到 `main` 後，GitHub Actions 會自動測試、建置並部署（[.github/workflows/deploy.yml](.github/workflows/deploy.yml)）。

## 專案結構

```
src/
  domain/   純邏輯：型別、等級換算、顏色、日期、每日完成比例
  sync/     同步：混合邏輯時鐘、合併、GitHub API、同步引擎、觸發控制、資料驗證
  store/    本機資料：IndexedDB（Dexie）、寫入 API、設定、備份
  ui/       畫面：今天、檢視、任務、設定
tests/      與 src 對應的測試；helpers/fakeRemote.ts 是記憶體版的 GitHub
docs/       設計文件、實作計畫、GitHub 設定步驟
```

## 資料與同步

所有讀寫都先在本機的 IndexedDB 完成，畫面不必等網路；同步在背景進行。

**資料檔（在 `habit-data` repo）**

```
tasks.json           { "version": 1, "tasks": [...] }
entries/2026.json    { "version": 1, "entries": [...] }   ← 依年份拆檔
```

每筆紀錄存的是**實際數值**而不是等級，所以修改等級分界後，歷史紀錄會依新分界重新上色。每次同步都是一次 commit，誤改可以從 git 歷史還原。

**同步流程**：讀取遠端檔案 → 與本機逐筆合併 → 有差異才寫回。觸發時機為 App 開啟、資料變動後 2 秒、恢復連線、回到前景；App 關閉時不會在背景同步。

**合併規則**

- 每次修改都帶有混合邏輯時鐘（HLC）時戳，裝置時鐘不準也能正確排序
- 每日紀錄的「數值」與「備註」分開比較：兩台裝置分別改數值與備註，兩者都會保留
- 刪除的任務不會被其他裝置的舊版本救回；程度型刪除的等級以「舊等級 → 替代等級」轉址處理
- 寫入時若遠端已被其他裝置更新（409），重新讀取、合併後再寫
- 遠端檔案格式不正確時停止同步，不會覆蓋

## 安全性

- Token 只存在各裝置的瀏覽器（localStorage），只開放 `habit-data` 的 Contents 讀寫權限
- 不載入任何外部腳本；建置版設有 Content Security Policy，對外連線只允許 `api.github.com`
- 最壞情況是習慣紀錄被讀取或修改，可從 git 歷史還原，不影響其他 GitHub 資源

## 技術

Vite、React、TypeScript、react-router（HashRouter）、Dexie、vite-plugin-pwa、Vitest、Testing Library。

設計與決策紀錄：[設計文件](docs/superpowers/specs/2026-12-13-habit-tracker-design.md)、[實作計畫](docs/superpowers/plans/2026-12-13-habit-tracker.md)。
