# 專案名稱：水豚 vs 豎琴海豹（雙人拋物線對戰遊戲）

## 1. 核心開發與協作規則（強制遵守）
1. **檔案結構鎖定**：不可自行修改本文件定義的檔案結構。若評估有更好的方案，必須先停止實作，說明原因並提供選項讓使用者選擇。
2. **兩階段測試流程**：
   - 第一階段（純代碼測試）：必須先以純程式碼執行邏輯與單元測試（物理公式、風向計算、碰撞判定、回合切換、多語系鍵值一致性、素材規格檢查、網路指令序列化）。
   - 第二階段（真實測試）：純代碼測試零錯誤後，才可進行真實環境測試（瀏覽器渲染、動畫、降級與互動）。
   - 兩階段皆通過後才可向使用者回報；途中若遇任何問題，必須停止並提出解決方案讓使用者選擇。
3. **子代理模型指派**：
   - 一般測試與輕量任務（Flash model）：使用 `hydrogen`。
   - 困難任務（複雜除錯、架構評估、物理調校）：使用 `Neon`。
4. **程式碼原則**：以最節儉的程式碼（Minimal & Clean Code）與高可擴展性（Config-driven）完成目標，禁止過度設計。
5. **開發進度與版控紀律**：
   - 每次僅實作單一 Phase，禁止單次修改跨越多個 Phase。
   - 必須在通過兩階段測試並經使用者確認後，才執行 Git Commit 與進入下一階段。
6. **語言、註解、提交與套件規範**：
   - 與用戶溝通及執行計畫使用繁體中文。
   - 介面優先使用繁體中文，但必須提供多語言切換選項（繁體中文 / 英文）。
   - 程式碼註解、Git Commit Message（必須遵循 Conventional Commits，如 `feat: ...`、`fix: ...`）一律使用英文。
   - 引入任何新的生產環境 npm 套件前，必須先向使用者討論其必要性並取得同意。
7. **多語系與樣式規範**：
   - 所有使用者可見文字與提示必須透過 `useLanguage().target()` 取得，並同步維護 `src/i18n/zh-TW.ts` 與 `src/i18n/en.ts`，嚴禁硬編碼任何文案。
   - 每個頁面或元件必須自行引入所需 CSS，不得隱式依賴其他路由或外層載入的樣式。
8. **畫布比例與縮放規範**：
   - 遊戲邏輯畫布固定基準解析度為 `1280x720`（16:9），並透過 CSS 等比縮放適應不同螢幕，確保物理距離與手感一致。
9. **Readme.md 規範**：
   - 採用頂部語言切換列設定：
     - 英文預設首頁：`README.md` 純英文內容，頂部提供 `English | 繁體中文` 切換連結至 `./README.zh-TW.md`。
     - 繁體中文版本：`README.zh-TW.md` 純繁體中文內容，頂部提供 `English | 繁體中文` 切換連結返回 `./README.md`。

---

## 2. 專案檔案結構（鎖定）
```text
capybara-vs-seal/
├── ARCHITECTURE_AND_RULES.md     # 本規則與架構檔
├── .github/
│   └── workflows/
│       └── deploy.yml            # Phase 4：GitHub Pages 免費自動建置部署
├── README.md                     # Phase 4：英文預設首頁（含雙語切換列）
├── README.zh-TW.md               # Phase 4：繁體中文版說明（含雙語切換列）
├── package.json                  # 專案依賴與腳本（新增生產環境套件須先討論）
├── index.html                    # 入口 HTML
├── src/
│   ├── main.ts                   # 應用程式入口與主迴圈啟動
│   ├── config/
│   │   └── gameConfig.ts         # 角色、武器、精靈圖動畫、背景、物理常數設定檔（核心擴展點）
│   ├── core/
│   │   ├── physics.ts            # 純邏輯：確定性拋物線、重力、風向、碰撞偵測（不依賴 DOM）
│   │   ├── gameState.ts          # 遊戲狀態機：回合制、蓄力、血量、道具系統
│   │   ├── network.ts            # Phase 4：免費 WebRTC P2P 配對碼連線與指令同步（抽象介面解耦）
│   │   └── audio.ts              # Phase 5：音效預載、播放解鎖、靜音管理與降級處理
│   ├── i18n/
│   │   ├── useLanguage.ts        # 多語系管理與 useLanguage().target() 實作
│   │   ├── zh-TW.ts              # 繁體中文語系檔（預設）
│   │   └── en.ts                 # 英文語系檔
│   ├── components/
│   │   ├── GameCanvas.ts         # Canvas 繪圖、8 格序列精靈圖動畫與幾何降級（獨立引入 GameCanvas.css）
│   │   ├── GameCanvas.css        # 畫布 16:9 等比縮放樣式
│   │   ├── GameHUD.ts            # 血條、風向、道具與語系切換 UI（獨立引入 GameHUD.css）
│   │   ├── GameHUD.css           # HUD 專屬樣式
│   │   ├── LobbyModal.ts         # Phase 4：單機雙人 / 線上配對開房與加入介面（獨立引入 LobbyModal.css）
│   │   ├── LobbyModal.css        # Phase 4：連線大廳專屬樣式
│   │   ├── OnlineChat.ts         # 線上 P2P：OpenMoji 表情符號面板與可收合雙人對話框（獨立引入 OnlineChat.css）
│   │   └── OnlineChat.css        # 線上 P2P：表情面板與對話框專屬樣式
│   └── assets/
│       ├── characters/           # 角色 8 格序列精靈圖透明 PNG（1024x512，4x2，每格 256x256 px）
│       ├── weapons/              # 武器 8 格序列精靈圖透明 PNG（256x128，4x2，每格 64x64 px）
│       ├── backgrounds/          # 背景圖（1280x720 WebP/PNG）與中央沙堡障礙物（256x256 透明 PNG）
│       ├── emojis/               # 線上 P2P 精選 20 個 OpenMoji 彩色 SVG（CC BY-SA 4.0）
│       └── audio/                # Phase 5：投擲、命中、風聲、勝利音效
└── tests/
    └── physics.test.ts           # 純代碼自動化測試（物理、狀態機、多語系、素材規格、網路同步）
```

---

## 3. 角色、武器、序列精靈圖與美術風格規範
- **對戰角色、武器與場景**：
  - Player 1（左側陸地木棧道，朝右）：水豚（Capybara），投擲武器為橘子（Orange）。
  - Player 2（右側海岸邊，朝左）：豎琴海豹（Harp Seal），投擲武器為小魚（Small Fish）。
  - 中央障礙物：精緻海濱沙堡（Sandcastle），立足於左右地形自然銜接的中央沙灘上。
  - **高對比度原則**：背景天空須為晴朗飽和藍天，且右側海豹後方配置較深邃飽和的鈷藍／深海藍水面與海平線，確保白銀色豎琴海豹輪廓清晰、絕不與背景融合。
- **統一圖片風格**：韓系類寫實，高解析度，筆觸細膩，且帶有清晰的紋理質感，著重精確的動物姿態描繪，以及和諧的整體色調。
- **生成與後製規格（8 格序列精靈圖）**：
  - 生成「角色」、「武器」與「沙堡」時，背景必須為**純綠背景**（`#00FF00`）、無地面陰影、無格線框、避免主體出現亮綠色塊（橘子須為褐色短梗無綠葉），以利精準去背與除綠溢色（Green Despill）。
  - 後製須統一對齊基準線並壓縮為以下標準尺寸再放入 `src/assets/`：
    - **角色 8 格序列精靈圖**：`1024x512` px 透明 PNG（`4 欄 x 2 列`，每格嚴格 `256x256` px，底部腳跟基準對齊）
      - Row 0（格 0–3）：待機呼吸循環（`idle`）
      - Row 1（格 4–7）：`4: charge` 蓄力、`5: throw` 投擲、`6: hurt` 受擊／擊倒、`7: victory` 勝利慶祝
    - **武器 8 格序列精靈圖**：`256x128` px 透明 PNG（`4 欄 x 2 列`，每格嚴格 `64x64` px，中心基準對齊）
      - Row 0（格 0–3）：一般飛行循環（`normal`：橘子滾動 / 小魚擺尾）
      - Row 1（格 4–7）：強力攻擊強化循環（`power`：能量光焰動態）
    - **中央沙堡障礙物**：`256x256` px 透明 PNG（存放於 `src/assets/backgrounds/sandcastle.png`，底部對齊）
    - **背景圖片**：`1280x720` px（PNG 或 WebP，存放於 `src/assets/backgrounds/arena.webp`）
- **通用英文 Prompt 後綴**：
  - 角色/武器/沙堡：`Korean semi-realistic illustration style, high resolution, delicate brushwork, clear fur and surface texture, accurate animal anatomy and posture, harmonious color palette, side view, isolated on solid bright green background (#00FF00)`
  - 背景：`Korean semi-realistic illustration style, high resolution, delicate brushwork, clear texture, harmonious color palette, 2D side-scrolling game background, 16:9 aspect ratio, clean central obstacle area`

---

## 4. 分階段開發計畫（嚴格依序執行）

### Phase 1：最小可行原型（MVP）
- **目標**：建立專案骨架、多語系機制與核心物理引擎。
- **內容**：建立 `1280x720` 固定比例等比縮放畫布；實作 `useLanguage().target()` 與雙語檔；用純色幾何圖形代替水豚、海豹與障礙物；完成長按蓄力、拋物線軌跡（重力 + 風向）、碰撞偵測與基礎扣血。
- **驗收**：純代碼測試（`physics.test.ts`）零錯誤 -> 瀏覽器真實測試通過 -> 使用者確認後執行 Git Commit。

### Phase 2：雙人對戰與道具系統
- **目標**：完成完整遊戲循環與雙語 UI。
- **內容**：實作 P1/P2 回合切換、整輪換風、勝負判定、重新開始與語系切換按鈕；加入經典道具（雙發、強力攻擊、補血），所有介面文字透過 `useLanguage().target()` 讀取，數值集中於 `gameConfig.ts`。
- **驗收**：純代碼測試零錯誤 -> 瀏覽器雙人完整對局測試通過 -> 使用者確認後執行 Git Commit。

### Phase 3：抽離素材與替換美術（8 格序列精靈圖與海岸場景）
- **目標**：接入水豚、豎琴海豹、橘子、小魚之 8 格序列精靈圖，以及左木棧道→中沙灘沙堡→右湛藍海岸高對比背景素材。
- **內容**：先產出原圖經使用者預覽確認，再執行 `#00FF00` 精準去背、除綠邊與統一縮放封裝並放入 `src/assets/`；在 `gameConfig.ts` 設定素材路徑、翻轉方向與 8 格動畫片段；更新 `GameCanvas.ts` 播放精靈圖序列動畫並完整保留無圖時的幾何降級顯示（Fallback）。
- **驗收**：純代碼設定檔與素材像素規格檢查零錯誤 -> 瀏覽器畫面正確呈現所有序列動畫、高對比視覺與無圖降級 -> 使用者確認後執行 Git Commit。

### Phase 4：免費線上雙人對戰與 GitHub Pages 部署
- **目標**：不需付費或申請額外雲端後端，直接透過 GitHub Pages 與朋友跨裝置連線對戰。
- **連線與免費部署架構**：
  - **靜態免費託管**：透過 `.github/workflows/deploy.yml` 自動建置並部署至 GitHub Pages。
  - **零費用跨端連線**：採用 **WebRTC P2P DataChannel ＋ 免費 PeerJS 公共信令伺服器**，支援房主建立房間取得 **6 碼短配對碼**與**一鍵複製邀請連結（`?room=...`）**，朋友開啟連結或輸入配對碼即可加入對戰；並保留單機雙人模式隨時切換。
  - **確定性指令同步**：善用純邏輯確定性物理公式，房主（P1）決定初始與每輪換風風值，雙方僅透過 DataChannel 傳輸輕量動作指令（`match_init`、`item_action`、`throw_action`、`restart_match`）即可保持落點與血量 100% 同步；連線層透過 `src/core/network.ts` 介面解耦，未來若需應對嚴格企業 NAT 可無痛替換為 Cloudflare Workers WebSocket。
  - **套件與文件**：開始實作前向使用者正式確認引入輕量套件 `peerjs`，並依規則 9 完成雙語 `README.md` 與 `README.zh-TW.md`。
- **驗收**：純代碼同步協議與狀態機測試零錯誤 -> 瀏覽器雙分頁模擬完整開房、配對、同步回合至分出勝負通過 -> 使用者確認後執行 Git Commit 並部署上線。

### Phase 5：音效、手感微調與體驗打磨
- **目標**：完善視聽回饋與拋物線對戰體感並更新線上版本。
- **內容**：加入投擲、命中、補血、風向與勝利音效（含靜音開關，置於 `src/assets/audio/`）；微調重力、蓄力速度與精靈圖播放節奏；更新 GitHub Pages 正式版。
- **驗收**：純代碼與真實測試全數通過、無主控台報錯 -> 使用者確認後執行最終 Git Commit 並發布更新。
