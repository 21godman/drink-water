# drink-water 專案開發規範

這份文件記錄 `drink-water` 的程式碼分層原則、共用工具紀律與零破壞維護規範。修改或新增功能時請一律遵守。

## 1. 架構分層與單向依賴

程式碼依職責分為五層，**禁止下層反向依賴上層**（例如 Domain／Utils 不得 import React 元件或 Hooks）：

| 層級 | 目錄／入口 | 職責 |
| --- | --- | --- |
| **UI 呈現層** | `src/views/`、`src/components/`（含 `reminders/`、`settings/`） | 畫面呈現與使用者互動，不直接操作 IndexedDB／Supabase |
| **狀態協調層** | `src/usePersistentAppState.ts`、`src/useCloudReminders.ts`、`src/usePwaStatus.ts`、`src/hooks/` | React 狀態管理、副作用生命週期與事件監聽 cleanup |
| **資料與外部服務層** | `src/storage/`、`src/cloud/`、`src/supabaseClient.ts`、`src/storageEpochReset.ts` | IndexedDB 原子交易、Supabase 查詢／Edge Functions、Web Push 訂閱 |
| **純業務領域層** | `src/aquarium/`、`src/domain/`、`src/appState.ts`、`src/types.ts` | 飲水目標計算、reducer、七日統計與水族箱解鎖規則（純函式） |
| **共用 Helper 層** | `src/utils/`、`supabase/functions/_shared/` | 跨模組共用的純函式與平台副作用防呆工具 |

## 2. 共用 Helper 紀律（禁止跨模組複製貼上）

- **跨模組重複邏輯一律抽離為共用 helper**，不得在多個元件、視圖、Hook 或 Edge Function 之間複製貼上相同實作。
- 抽離時明確區分兩類工具：
  - **純函式邏輯**：放入 `src/utils/date.ts`、`src/utils/validation.ts`、`src/utils/asset.ts` 或對應領域模組（`src/domain/`、`src/aquarium/`）。
  - **跨模組平台工具 Helper**：放入 `src/utils/storage.ts`（`localStorage` 統一 `try/catch` 防呆）與 `src/utils/platform.ts`（裝置偵測、時區、剪貼簿、動態偏好、錯誤訊息擷取）。
- Supabase Edge Functions 的環境變數讀取、CORS、HTTP 回應、輸入驗證與 Web Push 設定統一收斂於 `supabase/functions/_shared/`。

## 3. 零破壞相容與儲存安全

- **大檔拆分必須保留原入口 re-export**：將核心檔案拆為子模組目錄時，目錄提供 `index.ts` 統一匯出，原路徑保留相容 re-export，確保既有呼叫端與測試契約零破壞。
- **不任意更動本機儲存 key 與資料庫結構**：
  - IndexedDB：`drink-water`（version 3，object store `app-state`，key `current`）。若新增舊版程式會遺失的欄位，必須升版 `DATABASE_VERSION`。
  - `localStorage` keys：`drink-water:language`、`drink-water:pwa-install-prompt-dismissed`、`drink-water:pending-cloud-cleanup`、`drink-water:storage-epoch`。
- **事件與非同步保護**：所有 `addEventListener`、`setTimeout`、`BroadcastChannel` 與 `requestAnimationFrame` 必須有對應 cleanup；非同步讀取（如 `refresh()`）須具序號或取消防護避免競態覆寫；第三方 SDK（如 Turnstile）載入失敗須允許安全重試。

## 4. 變更前驗證與文件同步

完成任何重構或功能變更後，必須全部通過以下指令，且同步更新受影響的文件（`README.md`、`docs/architecture.md`、`.env.example`）：

```bash
npx tsc -b
npm run lint
npm run test
npm run build
npm run build:pages
```

新增共用 helper 或修復邊界隱憂時，須同步補齊對應單元測試（例如 `tests/utils.test.tsx`）。
