# drink-water

一個手機優先、刻意保持簡單的本機喝水紀錄與提醒 PWA 專案。

正式網址：<https://21godman.github.io/drink-water/>

喝水明細保存在瀏覽器本機 IndexedDB；設定好 Supabase、Cloudflare Turnstile 與 VAPID 後，受邀裝置可在 App 關閉時接收固定間隔 Web Push 提醒。後端只使用 linked 的 Supabase 雲端 Project，不需要本機 Docker。

## 核心功能

- **個人目標與快速記水**：支援 `(身高 cm＋體重 kg) × 10` 或自訂每日目標；常用容器一鍵記水、臨時自訂容量與 Undo 復原提示。
- **七日紀錄與補記**：保留本地時區最近 7 個日曆日明細（含當時目標快照），支援互動趨勢圖、編輯／刪除與 6 天內補記。
- **貓福珊迪水族箱（12 隻海洋頭套貓咪＋4 種海底背景）**：當日喝滿 100% 計 1 個達標日（一天最多解鎖 1 位，未解鎖前純黑剪影保密），長期進度與圖鑑永久保留本機。
- **多語系與離線 PWA**：支援繁體中文、英文與泰文，可安裝至主畫面離線使用，新版本透過更新彈窗確認套用。
- **受控雲端提醒（選用）**：一次性 24 小時邀請碼加入（免 Email）、固定間隔 Web Push、測試通知、Owner 裝置管理與離線延遲雲端清理。

## 分享給朋友

1. Owner 到「設定」頁產生一次性邀請碼（24 小時有效、僅顯示一次、限一台裝置）。
2. 將網址 <https://21godman.github.io/drink-water/> 與邀請碼傳給朋友。
3. 朋友完成首次設定後，在「設定」頁通過 Turnstile 驗證並兌換邀請碼。
4. iPhone 使用者需先以 Safari「加入主畫面」，再從主畫面開啟並允許通知。

## 高層次架構

專案採單向依賴的五層分離結構（詳細資料流見 [`docs/architecture.md`](docs/architecture.md)，開發規範見 [`AGENTS.md`](AGENTS.md)）：

| 層級 | 位置 | 職責摘要 |
| --- | --- | --- |
| UI 呈現層 | `src/views/`、`src/components/` | 頁面視圖、動態水波卡、水族箱舞台、提醒與設定子卡片 |
| 狀態協調層 | `src/usePersistentAppState.ts`、`src/useCloudReminders.ts`、`src/usePwaStatus.ts`、`src/hooks/` | React 狀態佇列、跨分頁同步、PWA 更新與雲端提醒生命週期 |
| 資料與服務層 | `src/storage/`、`src/cloud/`、`src/supabaseClient.ts` | IndexedDB v3 原子交易、Supabase 查詢／Edge Functions 與 Web Push |
| 純業務領域層 | `src/aquarium/`、`src/domain/`、`src/appState.ts` | 目標公式、reducer、七日統計與水族箱解鎖同步規則 |
| 共用 Helper 層 | `src/utils/`、`supabase/functions/_shared/` | 日期、驗證、資源路徑、安全 `localStorage` 與平台工具 |

主要技術棧：React 19、TypeScript、原生 IndexedDB、Vite 8、Vite PWA（Workbox）、Supabase（Auth／Postgres／Edge Functions／Cron）、Cloudflare Turnstile、Vitest + Testing Library + fake-indexeddb + PGlite。

## 快速上手與驗證

需求：Node.js 22.12 以上。

```bash
npm install
npm run dev
```

開發模式刻意不註冊 Service Worker；驗證安裝、離線與更新請使用 production preview：

```bash
npm run build
npm run preview
```

完整驗證（SQL 測試於記憶體 PGlite 執行，不需 Docker、不連正式資料庫）：

```bash
npx tsc -b
npm run lint
npm run test
npm run build
```

## 部署與環境變數

### Supabase 雲端部署

```bash
npm run supabase:check
npm run supabase:push
npm run supabase:lint
npm run supabase:advisors
npm run supabase:deploy
```

- Push 到 `main` 且變更 `supabase/functions/**` 或 `supabase/config.toml` 時，`.github/workflows/deploy-supabase-functions.yml` 會在驗證通過且確認所有 migration 已套用後自動部署 Edge Functions（需設定 Secret `SUPABASE_ACCESS_TOKEN`）。
- 完整雲端設定與實機驗證步驟請見 [`docs/web-push-setup.md`](docs/web-push-setup.md)。

### GitHub Pages 發布

- Push 到 `main` 時由 `.github/workflows/deploy.yml` 自動驗證並發布；需於 repository Actions Variables 設定 4 個公開變數：`VITE_SUPABASE_URL`、`VITE_SUPABASE_PUBLISHABLE_KEY`、`VITE_VAPID_PUBLIC_KEY`、`VITE_TURNSTILE_SITE_KEY`（參考 [`.env.example`](.env.example)）。
- 亦可手動執行 `npm run deploy`（自動執行 lint、測試、`build:pages` 並推送至 `gh-pages` branch）。

> 安全提醒：未設定雲端公開變數時會自動退回純本機模式。Supabase secret／service-role key、VAPID private key、Turnstile secret、CRON secret 與邀請碼原文不得寫入 Git、`VITE_*` 變數或前端 bundle。
