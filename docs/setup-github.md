# GitHub 設定步驟

這份文件說明第一次部署時需要在 GitHub 上做的設定。全部只需要做一次。

## 1. 建立放程式碼的 repo（公開）

1. 在 GitHub 建立新的 repo，名稱為 `habit_viewer`，設為 **Public**（GitHub 免費方案的 Pages 需要公開 repo）。
2. 在本機專案資料夾執行：

   ```bash
   git remote add origin https://github.com/<你的帳號>/habit_viewer.git
   git push -u origin main
   ```

> 程式碼與網址是公開的，但你的習慣紀錄不在這個 repo，沒有 token 就讀不到。

## 2. 開啟 GitHub Pages

1. 進入 `habit_viewer` repo → **Settings** → **Pages**。
2. **Source** 選擇 **GitHub Actions**。
3. 回到 **Actions** 分頁，等「Deploy to GitHub Pages」跑完（約 1–2 分鐘）。
4. 網址為 `https://<你的帳號>.github.io/habit_viewer/`。

之後每次 push 到 `main` 都會自動測試、建置並重新部署。

## 3. 建立放資料的 repo（私人）

1. 建立新的 repo，名稱為 `habit-data`，設為 **Private**。
2. 勾選 **Add a README file**（讓 repo 一開始就不是空的）。
3. 其他什麼都不用做，資料檔由 App 自動建立：
   - `tasks.json`：任務
   - `entries/2026.json`：該年度的每日紀錄

## 4. 建立 Fine-grained token

1. GitHub 右上角頭像 → **Settings** → **Developer settings** → **Personal access tokens** → **Fine-grained tokens** → **Generate new token**。
2. 設定：
   - **Token name**：例如 `habit-tracker`
   - **Expiration**：自訂（到期後要重新產生並在各裝置重新貼上）
   - **Repository access**：**Only select repositories** → 只選 `habit-data`
   - **Permissions** → **Repository permissions** → **Contents**：**Read and write**（其他保持 No access）
3. 產生後複製 token（只會顯示一次）。

> 這把 token 只能讀寫 `habit-data` 這一個 repo，碰不到你 GitHub 上的其他東西。

## 5. 在各裝置設定

### iPhone

1. 用 Safari 開啟 `https://<你的帳號>.github.io/habit_viewer/`。
2. 點「分享」→「**加入主畫面**」。
3. **從主畫面的圖示開啟 App**，進入「設定」頁，貼上 token、填入帳號與 repo（預設 `habit-data`），按「儲存並同步」。

> 主畫面 App 與 Safari 的資料是分開保存的。請一律從主畫面開啟，token 也要在主畫面 App 裡設定。

### 電腦

1. 用瀏覽器開啟同一個網址（Chrome / Edge 可從網址列「安裝」成 App）。
2. 在「設定」頁貼上同一把 token，按「儲存並同步」。

## 疑難排解

| 狀況 | 處理 |
|---|---|
| 顯示「Token 無效或已過期」 | token 貼錯（應以 `github_pat_` 開頭）或已過期。重新產生後再貼上。 |
| 顯示「Token 權限不足」 | 到 GitHub 的 token 頁面編輯：Permissions → Contents 改成 **Read and write**，存檔後回 App 按「儲存並同步」（不必重新產生）。 |
| 顯示「找不到資料 repo」 | 帳號要填 GitHub 使用者名稱（不是 email）、repo 填 `habit-data`，且 token 的 Repository access 有選到 `habit-data`。 |
| 顯示「資料檔格式錯誤，已停止同步」 | `habit-data` 裡的 JSON 檔被手動改壞了。到 repo 的 commit 歷史把該檔案還原到上一個版本。 |
| 換了新手機 | 依「iPhone」步驟重新設定，App 會從 GitHub 下載全部歷史資料。 |
