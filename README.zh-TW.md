[English](./README.md) | **繁體中文**

# 水豚 vs 豎琴海豹（Capybara vs Harp Seal）

雙人回合制海岸拋物線對戰遊戲！左側木棧道上的**水豚（P1）**投擲橘子，對決右側海岸邊的**豎琴海豹（P2）**投擲小魚，越過中央沙堡展開攻防。支援同裝置**單機雙人**，以及免付費後端的 **WebRTC P2P 跨裝置線上對戰**。

## 遊戲特色

- **拋物線物理與整輪換風**：長按畫面或 `Space` 空白鍵蓄力、放開以固定 50° 仰角投擲；每完成一整輪（P1 與 P2 各行動一次）隨機更換風向與風速。
- **經典戰術道具（每場各限用 1 次）**：
  - **雙發**：單回合連續投出 2 發武器。
  - **強力攻擊**：強化武器光焰動態，直接命中造成 1.6 倍傷害。
  - **補血**：立即回復 +30 血量（不超過上限）並結束當前回合。
- **免費跨裝置線上對戰（WebRTC P2P）**：
  - 房主（**P1 水豚**）建立房間即可取得 **6 碼短配對碼**與一鍵複製 `?room=...` 邀請連結，透過免費公共信令伺服器（`0.peerjs.com`）與 WebRTC DataChannel 建立點對點連線。
  - 朋友（**P2 豎琴海豹**）輸入 6 碼或直接開啟邀請連結即可配對開戰。
  - 採用固定步長物理（`1/60s`）搭配房主發放之確定性 PRNG 種子，確保雙方落點、風向、道具與血量 100% 同步。
- **即時雙語介面**：預設繁體中文，支援一鍵切換繁體中文／英文。
- **等比縮放舞台**：固定 `1280x720`（16:9）邏輯畫布自適應螢幕大小，具備 8 格序列精靈圖動畫與幾何圖形降級顯示。

## 操作方式

- **蓄力投擲**：長按畫布任意位置（滑鼠左鍵／觸控）或長按 `Space` 空白鍵蓄力，放開後投出武器。
- **使用道具**：輪到己方回合且尚未開始蓄力時，點擊角色面板上的道具按鈕（可再次點擊取消增幅）。
- **切換模式**：隨時點擊上方中央的 **「連線 / 模式」** 按鈕，切換單機雙人、建立線上房間或加入房間。

## 本地開發

### 環境需求

- Node.js 22 以上與 npm

### 常用指令

```bash
npm install
npm run dev        # 啟動 Vite 本地開發伺服器
npm run typecheck  # 執行嚴格 TypeScript 型別檢查（tsc --noEmit）
npm test           # 執行 Node 純代碼單元與同步協議測試
npm run build      # 型別檢查並以相對路徑（--base=./）建置至 ./dist
npm run preview    # 本地預覽正式建置結果
```

## 系統架構

- `src/config/gameConfig.ts` — 集中管理物理常數、角色與武器屬性、8 格序列精靈圖、道具與連線設定。
- `src/core/physics.ts` — 不依賴 DOM 的純數學拋物線運動、風力加速度與防穿隧碰撞偵測。
- `src/core/gameState.ts` — 回合制狀態機、道具庫存、雙發連射排程與勝負判定。
- `src/core/network.ts` — 傳輸層抽象介面、指令格式驗證、6 碼配對碼工具、Mulberry32 確定性隨機數、`OnlineMatchSync` 與 `PeerJS` 實作。
- `src/components/GameCanvas.ts` — Canvas 2D 序列精靈圖繪製、無圖幾何降級與操作權限鎖定。
- `src/components/GameHUD.ts` 與 `src/components/LobbyModal.ts` — 雙語對戰介面、開房／加入大廳與斷線提醒。
- `src/i18n/` — 多語系控制器（`useLanguage().target()`）與嚴格鍵值對齊之 `zh-TW.ts`、`en.ts`。

## GitHub Pages 自動部署

推送至 `main` 分支後，[.github/workflows/deploy.yml](./.github/workflows/deploy.yml) 會自動執行 `typecheck`、`test` 與 `build`（`vite build --base=./`），並將 `./dist` 發布至 GitHub Pages。請確認 GitHub 倉庫的 **Settings → Pages → Source** 已設定為 **GitHub Actions**。

> **跨網路連線說明**：免費 P2P 連線採用公共 STUN 伺服器（`stun.l.google.com:19302`），未架設付費 TURN 中繼伺服器。一般家用 Wi-Fi 與多數行動網路皆可順利連線；若處於嚴格企業防火牆或對稱型 NAT 環境下，可能出現連線逾時提示。
