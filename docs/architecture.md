# drink-water 架構說明

這份文件說明目前 PWA、IndexedDB 與雲端提醒後端的資料流；完整喝水明細仍只保存在使用者裝置。

## 功能範圍

- 手機優先的首次設定、今日、水族箱、七日歷史與設定介面，採五層分離結構：`src/views/` 與 `src/components/`（含 `reminders/`、`settings/`）、狀態協調 Hooks（`src/usePersistentAppState.ts`、`src/useCloudReminders.ts`、`src/usePwaStatus.ts`、`src/hooks/`）、資料與外部服務層（`src/storage/`、`src/cloud/`）、純業務領域層（`src/aquarium/`、`src/domain/`、`src/appState.ts`）以及共用 Helper 層（`src/utils/`、`src/i18n/`、`src/styles/`）。原核心入口檔（`aquarium.ts`、`indexedDb.ts`、`CloudReminderCard.tsx`）皆保留完整 re-export 維持零破壞相容。
- `UserProfile`、`Container`、`DrinkRecord`、`ReminderSettings` 與 `AquariumState` 核心型別。
- 集中式 reducer 與 IndexedDB 原子操作持久化，支援多分頁共同記錄。
- 啟動 hydration、操作佇列、分頁同步、格式驗證、保存失敗重試與清除資料流程。
- 最近七個本地日曆日的飲水明細自動保存期限；長期達標進度、連勝與海洋頭套貓咪圖鑑永久留存本機。
- 貓福珊迪水族箱與 12 隻海洋頭套貓咪圖鑑：嚴格要求當日達標 100% 才算 1 個達標日、一天最多解鎖 1 隻、解鎖前純黑剪影保密、4 種水彩海底背景隨收集隻數自動解鎖。
- 水彩鯊魚貓主題、動態水波英雄卡、自訂容量記水、Undo 復原提示、歷史補記與跨午夜自動切換日期。
- 每筆紀錄的歷史目標快照與原生互動七日趨勢圖。
- Web App Manifest、安裝圖示與 production Service Worker。
- App shell 靜態資源預快取、離線重新啟動與自動版本更新。
- Chromium 安裝入口，以及 iOS Safari「加入主畫面」指引。
- Public GitHub repository 與手動發布的 GitHub Pages HTTPS 網站。
- 可開關的本機提醒偏好，以及每天開始、結束時間與 30／60／90 分鐘間隔。
- 舊版 IndexedDB 快照缺少提醒欄位時的向後相容預設補值。
- Supabase Anonymous Auth 裝置身分、一次性邀請碼與 owner bootstrap／recovery。
- 成員、提醒偏好、Push Subscription 與通知 delivery 的 RLS 資料模型。
- Turnstile 防濫用、Push Service Worker、Cron、測試通知與每時段只嘗試一次的 Edge Function 發送流程。

不包含：

- 帳號、跨裝置同步、資料匯出或備份。
- Supabase 資料庫 migration 的自動套用（Edge Functions 已於 `.github/workflows/deploy-supabase-functions.yml` 在驗證所有 migration 已套用後自動部署）。
- 依每日飲水進度判斷的智慧提醒。

## 本機資料流

`App.tsx` 透過持久化 hook 管理 reducer 與 IndexedDB：

1. App 啟動時顯示載入狀態並開啟 `drink-water` version 3 資料庫，沿用 `app-state` object store。
2. 讀取 `app-state/current`，驗證並補齊舊格式，移除七日範圍外的紀錄。有設定時進入今日頁，否則進入首次設定。
3. 使用者操作先立即顯示；待保存佇列保存的是 `AppAction`，不是整份畫面快照。
4. `commitAppActions` 在同一個 IndexedDB readwrite transaction 內讀取最新狀態、套用操作並寫回。不同分頁由 IndexedDB 排隊，因此各分頁新增的紀錄不會互相覆蓋。
5. 保存成功後取得 `{ state, revision, resetId }`，以最新保存狀態加上剩餘待存操作更新畫面。舊的非同步讀取結果不能蓋過較新的 revision。
6. 寫入失敗時停止佇列、保留待存操作並提供重試。新增操作用固定 ID 去重；同筆修改以最後保存為準，修改已刪除的紀錄不會重新新增。
7. `BroadcastChannel` 只通知資料版本變動，各分頁重新從 IndexedDB 讀取資料；回到前景或取得焦點也會重新讀取。不支援分頁通知時，原子保存仍然有效。
8. 清除資料會以不含使用者資料的空值取代快照，增加 revision 並換一個隨機 resetId。清除前排隊的操作因 resetId 不同而被捨棄，不能復活舊資料。清除進行中暫停本分頁的新操作。
9. 清除前仍會先保存待雲端清理旗標；本機清除成功後，先解除這台瀏覽器的 Push Subscription（不需要有效登入），再由伺服器刪除該成員的提醒設定、訂閱、發送紀錄與成員資格，最後登出匿名 session。匿名 Auth user 本身與邀請碼嘗試次數會保留，避免藉由清除資料重設次數限制。離線或暫時失敗時，於下次啟動或恢復網路後重試雲端清理。這不等於重試發送通知。

舊快照自動補上 `revision: 0`、`resetId: "legacy"`。資料庫使用 version 3：version 2 的舊程式不認得 `aquarium`，保存時會把它洗掉，所以升版讓舊程式無法再開啟或寫入。代價是退回舊版 App 時會打不開資料（資料仍在，換回新版即可讀取）；之後若新增舊程式會遺失的資料，也要再升版。載入缺少 `aquarium` 欄位的舊版快照時，`normalizeAppState` 會透過 `createAquariumStateFromRecords` 自動回溯計算現有 7 天內的非示範紀錄並裝備前 6 隻已解鎖夥伴。`aquarium` 有不合法內容時，`repairAquariumState` 只移除壞掉的部分，缺少的日期再用現有紀錄補回，不會擋下整個 App。升級時若有舊頁面占用，先關閉其他舊分頁／PWA 視窗，再重新開啟新版；不要清除瀏覽器資料。

喝水紀錄的 `goalMlAtTime` 保存建立當下的目標，同一天使用第一筆紀錄的目標判斷是否達標；今日、水族箱與歷史頁都透過 `getDayGoal` 取得同一個目標，當天已有紀錄時，新目標從隔天開始計算。舊版以 `isDemo` 標記的示範紀錄會在載入時移除，真實紀錄不受影響。

水族箱進度保存在 `AppState.aquarium`（`dailyProgress`、`activeZone`、`equippedCompanionIds`、`dismissedCompanionIds`、`lastSeenUnlockedCount`）：
- 每次 `addRecord`／`updateRecord`／`deleteRecord` 都由 `syncAquariumForDates` 從該日剩餘的 `records` 重新聚合 `{ totalMl, goalMl }`，避免透過新增後復原／刪除刷達標天數。
- 只有 `totalMl >= goalMl` 且 `goalMl > 0` 的日曆日計入 `completedDays`，同一天喝超過 100% 仍只算 1 天，確保一天最多解鎖 1 隻角色（門檻：`1, 3, 5, 7, 9, 12, 15, 18, 21, 24, 27, 30`）。
- 4 種海底背景依已解鎖隻數（`0, 3, 6, 9`）解鎖；水族箱同時最多展示 6 隻，手動收起的夥伴記錄在 `dismissedCompanionIds` 中不會被自動塞回。達標天數暫時減少時仍保留選過的海域與收起的夥伴，只在顯示時退回已解鎖的海域。
- 未解鎖角色於 UI 與無障礙屬性中皆隱藏真實名稱與介紹，圖片以純黑剪影（`brightness(0) saturate(0)`）呈現並停用拖曳與指標互動。
- 今日頁、水族箱頁與歷史頁的連勝天數統一由 `computeAquariumStats` 計算，可正確跨超過 7 天。

介面支援英文、繁體中文與泰文（拆分於 `src/i18n/`）。語言保存在 `AppState.language`，載入舊快照時預設補上繁體中文。

## 本機提醒偏好

`ReminderSettings` 與其他 App 設定一起保存在 IndexedDB 快照，預設為關閉、每天 `07:00–23:00`、每 60 分鐘。使用者可選擇 30、60 或 90 分鐘間隔；第一版只接受同一天內開始時間早於結束時間的時段。

未設定雲端環境時，關閉提醒只會把本機 `enabled` 設為 `false`。雲端模式下，伺服器保存的提醒設定是唯一真實狀態；設定頁讀取完整設定後會校正 IndexedDB 與畫面，避免本機顯示關閉但伺服器仍排程。開啟提醒必須由使用者明確點擊，完成通知權限、Push Subscription 與伺服器設定同步；關閉時只有在伺服器確認後才更新本機，停止排程但保留 subscription，方便重新開啟。

設定頁會讀取 `next_reminder_at` 顯示伺服器排好的下次通知時間。`test-reminder` 只接受已登入的 active member，且只會傳送到該使用者目前瀏覽器提供的有效 Push endpoint。

IndexedDB version 3 沿用原本的 object store。載入舊快照時，如果其他資料有效但缺少 `reminderSettings`，仍會自動補上預設值。

## PWA 資源與更新流程

1. Production build 產生 Manifest、Service Worker 與帶版本的靜態資源清單；開發模式不註冊 Service Worker。Vite 建置透過 `manualChunks` 將 `vendor-react` 與 `vendor-supabase` 從主程式拆離以提升更新時的快取複用率，所有 JS chunk 皆納入 Workbox 預快取以確保離線切換分頁完全可用。
2. 首次線上開啟後，Service Worker 預先快取 App shell、所有 JS chunks、樣式與圖示，之後可離線重新載入前端入口。字型隨 App 一起發布，不連線到 Google；只有用過的字型檔會存進 Cache Storage 的 `fonts`。正式 build 會在 `index.html` 加入 CSP（`contentSecurityPolicy.ts`），只允許自己的檔案、Cloudflare Turnstile 與設定的 Supabase；新增外部來源時要同步更新。
3. 喝水資料仍只由 IndexedDB 管理，不會寫入 Cache Storage，也不會使用 localStorage 備份。
4. localStorage 透過 `src/utils/storage.ts` 統一安全讀寫防呆，只保存語系快取（`drink-water:language`）、已關閉主動安裝提示（`drink-water:pwa-install-prompt-dismissed`）、待雲端清理時間（`drink-water:pending-cloud-cleanup`）與儲存世代標記（`drink-water:storage-epoch`）；不包含 JWT、Push endpoint 或喝水資料，Supabase session 仍由 Auth SDK 自己管理。
5. 新 Service Worker 下載完成後會先等待，並跳出更新彈窗（`src/components/UpdateDialog.tsx`）。彈窗無法關閉，按「更新」才會啟用新版本、重新載入頁面並繼續使用。若 App 的所有視窗都已關閉，瀏覽器會在下次開啟時直接使用新版本，不再詢問。
6. 全域狀態提示依序處理 IndexedDB 保存錯誤、離線與安裝，避免多個訊息同時競爭畫面。有變更尚未保存時不顯示更新彈窗，因為重新載入會遺失該變更。

## GitHub Pages 發布與公開安全

1. 原始碼放在 public `21godman/drink-water` repository，網站由 `gh-pages` branch 提供。
2. Push 到 `main` 時由 GitHub Actions 自動發布，也可在本機手動執行 `npm run deploy`；兩者都會先完成 lint、測試與 `/drink-water/` base 的 production build，再推送 `dist/`。
3. 本機開發與一般 build 維持 `/` base，避免 GitHub Pages 子路徑影響本機流程。
4. 網站使用 robots metadata 降低搜尋曝光，但所有前端程式與 `pages.dev` 類似的公開網站一樣，都不能保存任何秘密。
5. 只有 Supabase URL、publishable key、VAPID public key 與 Turnstile site key 可進入前端；secret key、VAPID private key、Turnstile secret 與管理憑證只能存在受控後端。
6. Supabase Auth 允許建立受 Turnstile 保護的匿名裝置身分，但只有原子兌換一次性邀請碼的 active member 能使用提醒資料；Database 以 RLS 限制每位使用者只能存取自己的 rows。

## 七日保存規則

七天是裝置本地時區的今天加前 6 個日曆日，而不是精確 168 小時。清理界線是今天往前第 6 天的 00:00；未來時間與更早時間都不能作為有效紀錄。

過期喝水紀錄會從 IndexedDB 永久刪除，但 `aquarium.dailyProgress`（僅含日期鍵與當日總量／目標）不會被清理。Profile、containers、App 設定與水族箱圖鑑進度會持續保留，直到使用者在設定頁確認清除全部本機資料。

## 最終三層架構

### 1. React PWA

使用者看見與操作的 App。現在已可安裝並離線啟動；元件、型別、reducer 和資料庫介面會繼續沿用。

### 2. 手機 IndexedDB

目前已保存 profile、containers、records、reminder settings 與 App 設定。完整飲水明細只留在使用者裝置，因此不需要帳號；離線時仍可直接使用。

### 3. Supabase

Supabase 只處理 App 關閉後仍需運作的能力：匿名裝置身分、一次性邀請碼、提醒設定、Push Subscription 與排程 delivery。它不會取代 IndexedDB，也不保存完整喝水明細。

第一位 owner 由 SQL Editor 呼叫 `private.bootstrap_owner_invite()` 取得一次性代碼。一般使用者完成 Turnstile 後建立匿名 Auth user，再透過 `redeem-invite` 原子兌換。只有 active owner 可呼叫 `create-invite`，也只有 active owner 可透過 `members` 查看已加入的裝置並移除其中一台（刪除該成員的雲端提醒資料與成員資格，不影響其他人）；清單只回傳推播服務的主機名稱，不含完整 endpoint 或金鑰；owner 裝置遺失或需全部重置時由 SQL Editor 執行 `private.recover_owner_invite()`，會停用所有提醒與推播訂閱、取消尚未開始發送的工作、撤銷所有成員（owner 與一般 member）、刪除所有舊邀請碼，並產生一組新的 24 小時 owner 邀請碼。

Cron 每小時的第 0 與第 30 分鐘呼叫 `send-reminders`。開始與結束時間只能選整點或半點。資料庫先將到期時槽推進到下一個未來時間，再以 `(subscription_id, scheduled_for)` 去重 delivery；每個時段最多嘗試送出一次，失敗或逾時就等下一個正常時段。Push endpoint 回傳 404／410 時永久停用該 subscription。發送紀錄只保留 30 天，由每日排程 `drink-water-prune-deliveries` 清除。

領取時只接受尚未嘗試、未過期且提醒／成員／訂閱都有效的工作。超過原定時間兩分鐘的工作略過；已開始但超過五分鐘未完成的工作結束為失敗，永不重新領取。

送出前呼叫 `begin_notification_delivery` 再次核對資格與兩分鐘期限，並原子設定 `send_started_at`；同一工作只能成功開始一次。關閉提醒或解除裝置時，同一資料庫 transaction 會取消尚未開始發送的工作。已開始向 Push Service 發送的那則無法收回。

Push endpoint 只接受瀏覽器真正使用的推播服務（FCM、Mozilla、Apple、Windows），登記與發送前都會檢查，避免成員讓伺服器連到任意網址；名單在 `supabase/functions/_shared/validation.ts`。每位成員最多保留 3 個有效 subscription，登記新的會停用最久沒更新的。已被別人登記的 endpoint，只有金鑰也相同（同一個瀏覽器換了身分）才能轉移。

每批最多同時處理 10 則，每則推播最多等 10 秒，慢的 endpoint 不會讓後面的人超過兩分鐘期限。發送結果與保存結果分開處理：推播成功但結果保存失敗，只記錄錯誤，不改記成推播失敗，也不重新發送。批次結果包含 `claimed`、`sent`、`failed`、`skipped` 與 `finishErrors`，`sent` 表示 Push Service 接受請求，不代表手機已顯示。

## 測試與更新順序

`npm run test` 包含 IndexedDB 多分頁操作測試、通知發送流程測試，以及 PGlite 記憶體 PostgreSQL 的 SQL 測試。PGlite 僅為開發依賴，不打包進 App；不需要 Docker，也不連線到正式 Supabase。SQL 測試直接讀取 migration 中的資料表、權限與提醒函式；Supabase 平台的 Auth 外殼以測試資料替代，Cron／網路服務與正式環境的多連線鎖定仍需部署後驗證。

這輪交付程式與測試，不直接部署。日後更新雲端時，先暫停 `drink-water-send-reminders` 排程並等正在執行的舊 worker 結束，再套用新增 migration、部署 Edge Functions，最後恢復原本每半小時的排程。migration 會結束舊的 pending／processing 工作；新的 worker 依賴 `begin_notification_delivery`，必須在 migration 之後啟用。保留既有 migration 歷史，修正請新增 migration。

## 為什麼仍保持簡單

目前不需要伺服器端渲染、完整會員系統、路由框架或狀態管理套件。IndexedDB 使用原生 API，以一份 AppState 原子快照保存；對七日資料量而言足夠簡單可靠。若未來改為長期歷史或大量查詢，再遷移成多個 object store 與索引即可。
