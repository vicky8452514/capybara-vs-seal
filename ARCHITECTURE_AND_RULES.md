# 專案名稱：水豚 vs 豎琴海豹（雙人拋物線對戰遊戲）

## 1. 核心開發與協作規則（強制遵守）
1. **檔案結構鎖定**：不可自行修改本文件定義的檔案結構。若評估有更好的方案，必須先停止實作，說明原因並提供選項讓使用者選擇。
2. **兩階段測試流程**：
   - 第一階段（純代碼測試）：必須先以純程式碼執行邏輯與單元測試（物理公式、風向計算、碰撞判定、回合切換、多語系鍵值一致性）。
   - 第二階段（真實測試）：純代碼測試零錯誤後，才可進行真實環境測試（瀏覽器渲染與互動）。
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
8. **Readme.md規範**：
   - 採用頂部語言切換列設定：
     - 英文預設首頁：README.md 純英文內容，頂部提供 English | 繁體中文 切換連結至 ./README.zh-TW.md。
     - 繁體中文版本：README.zh-TW.md 純繁體中文內容，頂部提供 English | 繁體中文 切換連結返回 ./README.md。

---

## 2. 專案檔案結構（鎖定）
```text
capybara-vs-seal/
├── ARCHITECTURE_AND_RULES.md   # 本規則與架構檔
├── package.json                # 專案依賴與腳本（新增生產環境套件須先討論）
├── index.html                  # 入口 HTML
├── src/
│   ├── main.ts                 # 應用程式入口與主迴圈啟動
│   ├── config/
│   │   └── gameConfig.ts       # 角色、武器、背景、物理常數設定檔（核心擴展點）
│   ├── core/
│   │   ├── physics.ts          # 純邏輯：拋物線、重力、風向、碰撞偵測（不依賴 DOM）
│   │   └── gameState.ts        # 遊戲狀態機：回合制、蓄力、血量、道具系統
│   ├── i18n/
│   │   ├── useLanguage.ts      # 多語系管理與 useLanguage().target() 實作
│   │   ├── zh-TW.ts            # 繁體中文語系檔（預設）
│   │   └── en.ts               # 英文語系檔
│   ├── components/
│   │   ├── GameCanvas.ts       # Canvas 繪圖與畫布控制（獨立引入 GameCanvas.css）
│   │   ├── GameCanvas.css      # 畫布 16:9 等比縮放樣式
│   │   ├── GameHUD.ts          # 血條、風向、道具與語系切換 UI（獨立引入 GameHUD.css）
│   │   └── GameHUD.css         # HUD 專屬樣式
│   └── assets/
│       ├── characters/         # 角色透明 PNG（256x256 px）
│       ├── weapons/            # 武器透明 PNG（64x64 px）
│       ├── backgrounds/        # 背景圖（1280x720 px）
│       └── audio/              # 投擲、命中、風聲、勝利音效
└── tests/
    └── physics.test.ts         # 純代碼自動化測試
```

---

## 3. 角色、武器與美術風格規範
- **對戰角色與武器**：
  - Player 1（左側，朝右）：水豚（Capybara），投擲武器為橘子（Orange）。
  - Player 2（右側，朝左）：豎琴海豹（Harp Seal），投擲武器為小魚（Small Fish）。
- **統一圖片風格**：韓系類寫實，高解析度，筆觸細膩，且帶有清晰的紋理質感，著重精確的動物姿態描繪，以及和諧的整體色調。
- **生成與後製規格**：
  - 生成「角色」與「武器」時，背景必須為**純綠背景**（`#00FF00`），以利精準去背。
  - 去背後必須統一壓縮為以下標準尺寸再放入 `src/assets/`：
    - 角色圖片：`256x256` px（透明 PNG）
    - 武器圖片：`64x64` px（透明 PNG）
    - 背景圖片：`1280x720` px（PNG 或 WebP）
- **通用英文 Prompt 後綴**：
  - 角色/武器：`Korean semi-realistic illustration style, high resolution, delicate brushwork, clear fur and surface texture, accurate animal anatomy and posture, harmonious color palette, side view, isolated on solid bright green background (#00FF00)`
  - 背景：`Korean semi-realistic illustration style, high resolution, delicate brushwork, clear texture, harmonious color palette, 2D side-scrolling game background, 16:9 aspect ratio, clean central obstacle area`

---

## 4. 分階段開發計畫（嚴格依序執行）

### Phase 1：最小可行原型（MVP）
- **目標**：建立專案骨架、多語系機制與核心物理引擎。
- **內容**：建立 `1280x720` 固定比例等比縮放畫布；實作 `useLanguage().target()` 與雙語檔；用純色幾何圖形代替水豚、海豹與障礙物；完成長按蓄力、拋物線軌跡（重力 + 風向）、碰撞偵測與基礎扣血。
- **驗收**：純代碼測試（`physics.test.ts`）零錯誤 -> 瀏覽器真實測試通過 -> 使用者確認後執行 Git Commit。

### Phase 2：雙人對戰與道具系統
- **目標**：完成完整遊戲循環與雙語 UI。
- **內容**：實作 P1/P2 回合切換、勝負判定、重新開始與語系切換按鈕；加入經典道具（雙發、強力攻擊、補血），所有介面文字透過 `useLanguage().target()` 讀取，數值集中於 `gameConfig.ts`。
- **驗收**：純代碼測試零錯誤 -> 瀏覽器雙人完整對局測試通過 -> 使用者確認後執行 Git Commit。

### Phase 3：抽離素材與替換美術
- **目標**：接入水豚、豎琴海豹、橘子、小魚與背景素材。
- **內容**：依規格壓縮並放入 `src/assets/`；在 `gameConfig.ts` 設定素材路徑與角色翻轉方向；更新 `GameCanvas.ts` 繪製圖片並保留無圖時的幾何降級顯示（Fallback）。
- **驗收**：純代碼設定檔檢查零錯誤 -> 瀏覽器畫面正確呈現所有角色、武器與背景 -> 使用者確認後執行 Git Commit。

### Phase 4：音效、手感微調與部署
- **目標**：完善遊戲體驗並上線。
- **內容**：加入投擲、命中、風向與勝利音效（含靜音開關）；微調重力與蓄力速度；部署至 GitHub Pages。
- **驗收**：純代碼與真實測試全數通過、無主控台報錯 -> 使用者確認後執行最終 Git Commit 並上線。