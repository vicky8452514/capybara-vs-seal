// Traditional Chinese (default) localization dictionary and shared schema.

export interface TranslationSchema {
  readonly meta: {
    readonly title: string;
  };
  readonly players: {
    readonly capybara: string;
    readonly seal: string;
  };
  readonly weapons: {
    readonly orange: string;
    readonly fish: string;
  };
  readonly hud: {
    readonly p1Badge: string;
    readonly p2Badge: string;
    readonly hp: string;
    readonly hpValueTemplate: string;
    readonly wind: string;
    readonly windCalm: string;
    readonly windLeft: string;
    readonly windRight: string;
    readonly roundTemplate: string;
    readonly activeTurnTag: string;
    readonly power: string;
    readonly powerReadoutTemplate: string;
    readonly turnHintTemplate: string;
    readonly buffActiveHintTemplate: string;
    readonly flyingHint: string;
    readonly restart: string;
    readonly lobby: string;
    readonly modeLocalBadge: string;
    readonly modeConnectingBadge: string;
    readonly modeWaitingBadgeTemplate: string;
    readonly modeOnlineHostBadgeTemplate: string;
    readonly modeOnlineGuestBadgeTemplate: string;
    readonly modeDisconnectedBadge: string;
    readonly waitingOpponentTurnTemplate: string;
    readonly opponentChargingTemplate: string;
    readonly syncingMatchHint: string;
    readonly disconnectedHint: string;
    readonly requestRematch: string;
    readonly rematchSent: string;
    readonly switchLanguage: string;
    readonly switchLanguageAria: string;
  };
  readonly lobby: {
    readonly title: string;
    readonly subtitle: string;
    readonly localCardTitle: string;
    readonly localCardDesc: string;
    readonly localPlayButton: string;
    readonly onlineDivider: string;
    readonly hostTab: string;
    readonly joinTab: string;
    readonly hostHint: string;
    readonly createRoomButton: string;
    readonly creatingRoom: string;
    readonly roomCodeLabel: string;
    readonly waitingForFriend: string;
    readonly copyCodeButton: string;
    readonly copyLinkButton: string;
    readonly copiedFeedback: string;
    readonly cancelWaitingButton: string;
    readonly joinInputLabel: string;
    readonly joinInputPlaceholder: string;
    readonly joinRoomButton: string;
    readonly joiningRoomTemplate: string;
    readonly syncingRoom: string;
    readonly cancelJoinButton: string;
    readonly backToGameButton: string;
    readonly disconnectedTitle: string;
    readonly disconnectedDesc: string;
    readonly errors: {
      readonly invalid_room_code: string;
      readonly room_not_found: string;
      readonly room_id_taken: string;
      readonly connection_timeout: string;
      readonly signaling_error: string;
      readonly peer_disconnected: string;
      readonly webrtc_unsupported: string;
    };
  };
  readonly items: {
    readonly doubleShotName: string;
    readonly doubleShotDescTemplate: string;
    readonly powerAttackName: string;
    readonly powerAttackDescTemplate: string;
    readonly healName: string;
    readonly healDescTemplate: string;
    readonly stockTemplate: string;
    readonly used: string;
  };
  readonly feedback: {
    readonly hitTemplate: string;
    readonly powerHitTemplate: string;
    readonly blocked: string;
    readonly missed: string;
    readonly healedTemplate: string;
  };
  readonly gameOver: {
    readonly title: string;
    readonly winnerTemplate: string;
    readonly summaryTemplate: string;
    readonly playAgain: string;
  };
}

export const zhTW: TranslationSchema = {
  meta: {
    title: '水豚 vs 豎琴海豹',
  },
  players: {
    capybara: '水豚',
    seal: '豎琴海豹',
  },
  weapons: {
    orange: '橘子',
    fish: '小魚',
  },
  hud: {
    p1Badge: 'P1',
    p2Badge: 'P2',
    hp: '血量',
    hpValueTemplate: '{label} {hp} / {maxHp}',
    wind: '風向',
    windCalm: '無風',
    windLeft: '左風',
    windRight: '右風',
    roundTemplate: '第 {round} 輪',
    activeTurnTag: '行動中',
    power: '力道',
    powerReadoutTemplate: '{label} {pct}%',
    turnHintTemplate: '{player}的回合：長按畫面或空白鍵蓄力，放開投擲{weapon}',
    buffActiveHintTemplate: '{player}已啟用「{item}」：長按蓄力放開投擲{weapon}',
    flyingHint: '武器飛行中…',
    restart: '重新開始',
    lobby: '連線 / 模式',
    modeLocalBadge: '單機雙人',
    modeConnectingBadge: '線上連線中…',
    modeWaitingBadgeTemplate: '等待加入 · {code}',
    modeOnlineHostBadgeTemplate: '線上 P1 · {code}',
    modeOnlineGuestBadgeTemplate: '線上 P2 · {code}',
    modeDisconnectedBadge: '連線中斷',
    waitingOpponentTurnTemplate: '等待對手（{player}）行動…',
    opponentChargingTemplate: '對手（{player}）蓄力中…',
    syncingMatchHint: '正在同步對戰資料…',
    disconnectedHint: '對手已斷線，請點上方「連線 / 模式」重新配對或切換單機雙人',
    requestRematch: '請求再戰',
    rematchSent: '已送出再戰請求…',
    switchLanguage: 'English',
    switchLanguageAria: '切換介面語言為英文',
  },
  lobby: {
    title: '選擇對戰模式',
    subtitle: '同裝置雙人輪流對戰，或透過免費 P2P 配對碼跨裝置連線',
    localCardTitle: '單機雙人對戰',
    localCardDesc: '同裝置輪流蓄力投擲，無需網路即可開玩',
    localPlayButton: '開始單機對戰',
    onlineDivider: '或免費線上 P2P 連線對戰',
    hostTab: '建立房間（P1 水豚）',
    joinTab: '加入房間（P2 海豹）',
    hostHint: '建立房間後，將 6 碼配對碼或邀請連結分享給朋友',
    createRoomButton: '建立線上房間',
    creatingRoom: '正在向免費信令伺服器註冊房間…',
    roomCodeLabel: '房間配對碼',
    waitingForFriend: '等待朋友加入房間…',
    copyCodeButton: '複製配對碼',
    copyLinkButton: '複製邀請連結',
    copiedFeedback: '已複製！',
    cancelWaitingButton: '取消等待',
    joinInputLabel: '輸入 6 碼配對碼',
    joinInputPlaceholder: '例如 AB3K9M',
    joinRoomButton: '加入對戰',
    joiningRoomTemplate: '正在連線至房間 {code}…',
    syncingRoom: '連線成功！正在同步初始風向…',
    cancelJoinButton: '取消連線',
    backToGameButton: '返回目前對戰',
    disconnectedTitle: '與對手的連線已中斷',
    disconnectedDesc: 'P2P 連線已關閉。你可以重新建立／加入房間，或直接切換回單機雙人模式繼續遊玩。',
    errors: {
      invalid_room_code: '請輸入有效的 6 碼配對碼（不含 O / I / L / 0 / 1）。',
      room_not_found: '找不到此房間，請確認配對碼或房主是否仍在等候。',
      room_id_taken: '配對碼暫時碰撞，請再試一次。',
      connection_timeout: '連線逾時：房間可能已關閉，或雙方網路防火牆限制了 P2P 穿透。',
      signaling_error: '無法連接免費配對伺服器，請檢查網路狀態後再試。',
      peer_disconnected: '對手已離開房間或連線中斷。',
      webrtc_unsupported: '目前瀏覽器不支援 WebRTC DataChannel。',
    },
  },
  items: {
    doubleShotName: '雙發',
    doubleShotDescTemplate: '連投 {count} 發',
    powerAttackName: '強力攻擊',
    powerAttackDescTemplate: '{multiplier} 倍傷害',
    healName: '補血',
    healDescTemplate: '+{amount} 血量',
    stockTemplate: '×{count}',
    used: '已用',
  },
  feedback: {
    hitTemplate: '命中！-{amount}',
    powerHitTemplate: '強力命中！-{amount}',
    blocked: '撞到障礙物！',
    missed: '落空！',
    healedTemplate: '回復血量 +{amount}',
  },
  gameOver: {
    title: '對戰結束',
    winnerTemplate: '{player} 獲勝！',
    summaryTemplate: '共進行 {rounds} 輪 · 勝方剩餘血量 {hp}/{maxHp}',
    playAgain: '再玩一局',
  },
};
