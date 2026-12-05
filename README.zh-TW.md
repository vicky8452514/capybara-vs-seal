[English](./README.md) | **繁體中文**

# 水豚 vs 豎琴海豹（Capybara vs Harp Seal）

[![Deploy to GitHub Pages](https://github.com/vicky8452514/capybara-vs-seal/actions/workflows/deploy.yml/badge.svg)](https://github.com/vicky8452514/capybara-vs-seal/actions/workflows/deploy.yml)

晴朗海岸木棧道主題的回合制拋物線對戰遊戲！左側木棧道上的**水豚（P1**投擲橘子，對決右側沙灘海岸邊的**豎琴海豹（P2**投擲小魚，越過中央沙堡展開攻防。

**[立即線上遊玩（GitHub Pages）](https://vicky8452514.github.io/capybara-vs-seal/)**

---

## 遊戲亮點

- **三種對戰模式**：
  - **單人 vs 電腦**：可自由選擇扮演 **P1 水豚** 或 **P2 豎琴海豹**（再點一次即可取消／重選），另一方由電腦控制，具備風向與沙堡障礙計算（約 30% 平衡命中率）及戰術道具決策。
  - **單機雙人**：同一台裝置上輪流操作，無需網路即可立即開玩。
  - **線上 P2P 對戰（多組獨立開房）**：免架設付費後端，採用 PeerJS + WebRTC DataChannel 跨裝置點對點連線。每組對戰皆擁有獨立的 6 碼房間配對碼與邀請連結（`?room=XXXXXX`），可同時容納數十名玩家各自開房對戰；房主可任選水豚或豎琴海豹開房（或取消不選），加入的朋友會自動分配另一隻動物。
- **部位命中差異傷害與整輪換風**：固定 50° 仰角搭配長按蓄力投擲，每完成一整輪（P1 與 P2 各行動一次）隨機更換風向（`-10` ～ `+10` 級），命中不同部位造成不同傷害。
- **經典戰術道具**：每位玩家每場皆持有 **雙發 ×1**、**強力攻擊 ×1**、**補血 ×1**。
- **海濱音效與體感打磨**：內建 7 種輕量 Web Audio `.wav` 音效（首次點擊自動解鎖，附記憶靜音開關），並加入命中微震、濺射／沙塵／補血粒子、天空微風線與投擲起點導引點。
- **確定性線上同步**：採用固定步長物理模擬（`1/60s` 步長、`1/120s` 防穿隧子步長）與房主派發的 Mulberry32 PRNG 種子，僅需傳輸極輕量動作封包即可保持雙方軌跡、風向、道具與血量 100% 一致。
- **線上 P2P 表情符號與即時對話**：雙人連線對戰期間，可透過右下角 OpenMoji 圖示點選 20 款精選彩色表情，於角色頭頂即時冒出動畫氣泡；亦可展開可收合對話框輸入文字互動，完全不遮擋蓄力與拋物線操作。
- **即時雙語介面與 16:9 等比舞台**：預設繁體中文並支援一鍵切換英文；固定 `1280×720` 邏輯畫布等比縮放適應桌機與行動裝置，具備 8 格序列精靈圖動畫與無圖幾何圖形降級機制。

---

## 玩法與數值規則

### 對戰角色與場景

| 陣營 | 角色 | 武器 | 初始站位 | 血量上限 |
| :--- | :--- | :--- | :--- | :---: |
| **P1** | 水豚（Capybara） | 橘子 | 左側木棧道（朝右） | 100 |
| **P2** | 豎琴海豹（Harp Seal） | 小魚 | 右側沙灘海岸（朝左） | 100 |
| **中央** | 海濱沙堡 | 障礙物 | 中央沙灘（`x = 640`） | 阻擋投擲武器 |

### 部位命中傷害

水豚與豎琴海豹採用對稱的部位判定（優先順序：`頭部 > 身體 > 屁股／尾巴`）：

| 命中部位 | 一般命中 | 強力攻擊（`1.6×`） |
| :--- | :---: | :---: |
| **頭部（爆頭要害）** | `-30 血量` | `-48 血量` |
| **身體（正面命中）** | `-20 血量` | `-32 血量` |
| **屁股／尾巴（擦邊命中）** | `-15 血量` | `-24 血量` |

### 戰術道具（每場各限用 1 次）

| 道具 | 效果說明 | 回合行為 |
| :--- | :--- | :--- |
| **雙發** | 以相同蓄力力道連續投出 2 發武器（間隔 `0.25 秒`） | 蓄力前點擊啟用增幅（再點一次可取消） |
| **強力攻擊** | 本次命中傷害提升為 `1.6 倍`（`48 / 32 / 24`）並附帶光焰特效 | 蓄力前點擊啟用增幅（再點一次可取消） |
| **補血** | 立即回復 `+30 血量`（不超過 `100`）並觸發療癒光點 | 點擊後立即生效並結束當前回合 |

---

## 操作說明與線上配對教學

### 操作方式

- **蓄力投擲**：輪到己方行動時，長按畫布任意處（滑鼠左鍵或觸控）或長按 `Space` 空白鍵蓄力，放開即投出武器。
- **使用道具**：輪到己方且尚未開始蓄力前，點擊己方角色卡片上的道具按鈕。
- **音效靜音**：點擊上方中央工具列的喇叭按鈕（`🔊` / `🔇`），狀態會自動保存於瀏覽器 `localStorage`。
- **切換語言**：點擊上方工具列的語言按鈕，可於繁體中文與英文間即時切換。
- **切換模式／重開**：隨時點擊 **「連線 / 模式」** 切換對戰模式，或點擊 **「重新開始」** 開啟新一局。
- **線上表情與對話（僅限 P2P 模式）**：點擊右下角 OpenMoji 圖示開啟表情面板送出角色頭頂氣泡，或點擊 **「對話」** 展開可收合聊天室與對手打字交流。

### 與朋友線上跨裝置對戰

1. 開啟[線上遊戲網址](https://vicky8452514.github.io/capybara-vs-seal/)，在大廳視窗選擇 **「線上 P2P 對戰」**（或點擊畫面上方 **「連線 / 模式」**）。
2. **房主開房**：點選想扮演的 **P1 水豚** 或 **P2 豎琴海豹** 後點擊 **「建立房間」**，取得 6 碼配對碼並可一鍵複製邀請連結（`?room=XXXXXX`）。
3. **朋友加入**：直接開啟邀請連結，或切換至 **「加入房間」** 分頁輸入 6 碼配對碼。
4. 雙方透過 WebRTC 連線完成後立即開戰，風向、回合、道具與血量全程即時同步。

---

## 技術架構

| 層級 | 採用技術 |
| :--- | :--- |
| 語言與建置 | TypeScript 5.8（嚴格模式）、Vite 6（`--base=./`） |
| 畫面與音效 | HTML5 Canvas 2D（8 格序列精靈圖＋向量降級）、Web Audio API |
| 線上連線 | PeerJS（`peerjs`）＋ WebRTC DataChannel ＋ Google 公共 STUN |
| 自動化測試 | Node.js 22+ 內建測試執行器（`node --test tests/physics.test.ts`） |
| 部署與 CI/CD | GitHub Actions（`.github/workflows/deploy.yml`）→ GitHub Pages |

---

## 專案目錄結構

```text
capybara-vs-seal/
├── ARCHITECTURE_AND_RULES.md     # 開發規範、鎖定檔案結構、美術規格與分階段計畫
├── .github/workflows/deploy.yml  # GitHub Actions 自動測試、建置與 Pages 部署
├── README.md                     # 英文預設說明文件
├── README.zh-TW.md               # 繁體中文說明文件
├── index.html                    # 應用程式入口 HTML
├── package.json                  # 專案腳本與依賴設定
├── src/
│   ├── main.ts                   # 主程式入口、固定步長主迴圈、音效與連線串接
│   ├── config/
│   │   └── gameConfig.ts         # 集中管理物理、部位判定、電腦 AI、精靈圖、音效與連線常數
│   ├── core/
│   │   ├── physics.ts            # 純邏輯拋物線運動、風力加速度與部位防穿隧碰撞偵測
│   │   ├── gameState.ts          # 回合制狀態機、道具庫存、連射排程與 AiTurnController
│   │   ├── network.ts            # 封包驗證、6 碼房號、Mulberry32 種子隨機與 PeerJS 同步
│   │   └── audio.ts              # Web Audio 音效預載、互動解鎖、靜音記憶與事件音效偵測
│   ├── i18n/
│   │   ├── useLanguage.ts        # 響應式多語系控制器（useLanguage().target()）
│   │   ├── zh-TW.ts              # 繁體中文語系檔（預設）
│   │   └── en.ts                 # 英文語系檔（與繁中嚴格鍵值對齊）
│   ├── components/
│   │   ├── GameCanvas.ts/.css    # 16:9 畫布渲染、序列動畫、粒子回饋與回合輸入鎖定
│   │   ├── GameHUD.ts/.css       # 角色血條、風向橫幅、道具按鈕與頂部工具列
│   │   ├── LobbyModal.ts/.css    # 三模式切換、選角介面、房號配對與斷線提示
│   │   └── OnlineChat.ts/.css    # 線上 P2P OpenMoji 表情面板與可收合雙人對話框
│   └── assets/
│       ├── characters/           # 1024×512（4×2，每格 256×256）透明 PNG 角色精靈圖
│       ├── weapons/              # 256×128（4×2，每格 64×64）透明 PNG 武器精靈圖
│       ├── backgrounds/          # 1280×720 WebP 海岸背景與 256×256 PNG 中央沙堡
│       ├── emojis/               # 20 個精選 OpenMoji 彩色 SVG 表情圖檔（CC BY-SA 4.0）
│       └── audio/                # 7 個 16-bit PCM .wav 遊戲音效檔
└── tests/
    └── physics.test.ts           # 純代碼測試（物理、部位傷害、AI、多語系、素材、音效、連線同步）
```

---

## 本地開發

### 環境需求

- **Node.js 22 以上** 與 **npm**

### 安裝與常用指令

```bash
git clone https://github.com/vicky8452514/capybara-vs-seal.git
cd capybara-vs-seal
npm install

npm run dev        # 啟動 Vite 本地開發伺服器
npm run typecheck  # 執行嚴格 TypeScript 型別檢查（tsc --noEmit）
npm test           # 執行全部 34 項純代碼單元、素材、音效與連線同步測試
npm run build      # 型別檢查並以相對路徑（--base=./）建置至 ./dist
npm run preview    # 本地預覽正式建置版本
```

---

## GitHub Pages 自動部署

每次推送至 `main` 分支皆會自動觸發 [.github/workflows/deploy.yml](./.github/workflows/deploy.yml)：

1. 於 Node.js 22 環境執行 `npm ci` 安裝依賴。
2. 執行 `npm run typecheck` 與 `npm test` 驗證程式品質。
3. 執行 `npm run build`（`vite build --base=./`，確保子路徑靜態資源正確載入）。
4. 自動部署 `./dist` 至 GitHub Pages。

若 Fork 本專案自行部署，請至倉庫的 **Settings → Pages → Source** 選擇 **GitHub Actions**。

> **跨網路連線說明**：免費 P2P WebRTC 使用 PeerJS 公共信令伺服器（`0.peerjs.com`）與 Google 公共 STUN 伺服器（`stun.l.google.com:19302`），未配置付費 TURN 中繼。一般家用 Wi-Fi 與多數行動網路均可順暢直連；若處於嚴格企業防火牆或對稱型 NAT 環境下可能發生連線逾時。由於 `src/core/network.ts` 已將傳輸層抽象解耦，日後若有需求可無痛替換為 Cloudflare Workers WebSocket 中繼而不影響核心遊戲邏輯。

## 授權致謝

- 線上對戰表情符號圖形採用開源專案 [OpenMoji](https://openmoji.org/)，依 [CC BY-SA 4.0](https://creativecommons.org/licenses/by-sa/4.0/) 授權使用。
