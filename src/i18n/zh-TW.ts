// Traditional Chinese (default) localization dictionary and shared schema.

import type { EmojiReactionId } from '../config/gameConfig.ts';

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
    readonly cpuTag: string;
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
    readonly modeSingleBadge: string;
    readonly modeLocalBadge: string;
    readonly modeConnectingBadge: string;
    readonly modeWaitingBadgeTemplate: string;
    readonly modeOnlineHostBadgeTemplate: string;
    readonly modeOnlineGuestBadgeTemplate: string;
    readonly modeDisconnectedBadge: string;
    readonly cpuThinkingTemplate: string;
    readonly cpuChargingTemplate: string;
    readonly waitingOpponentTurnTemplate: string;
    readonly opponentChargingTemplate: string;
    readonly syncingMatchHint: string;
    readonly disconnectedHint: string;
    readonly requestRematch: string;
    readonly rematchSent: string;
    readonly switchLanguage: string;
    readonly switchLanguageAria: string;
    readonly soundOn: string;
    readonly soundOff: string;
    readonly muteSoundAria: string;
    readonly unmuteSoundAria: string;
  };
  readonly lobby: {
    readonly title: string;
    readonly subtitle: string;
    readonly singleModeTab: string;
    readonly localModeTab: string;
    readonly onlineModeTab: string;
    readonly singlePickHint: string;
    readonly singleStartButton: string;
    readonly pickRequiredButton: string;
    readonly clearPickButton: string;
    readonly pickSelectedTag: string;
    readonly pickCapybaraDesc: string;
    readonly pickSealDesc: string;
    readonly localCardTitle: string;
    readonly localCardDesc: string;
    readonly localPlayButton: string;
    readonly onlineCapacityNote: string;
    readonly hostTab: string;
    readonly joinTab: string;
    readonly hostPickHint: string;
    readonly hostSideSummaryTemplate: string;
    readonly createRoomButton: string;
    readonly creatingRoom: string;
    readonly roomCodeLabel: string;
    readonly waitingForFriend: string;
    readonly copyCodeButton: string;
    readonly copyLinkButton: string;
    readonly copiedFeedback: string;
    readonly cancelWaitingButton: string;
    readonly joinHint: string;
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
    readonly headHitTemplate: string;
    readonly powerHeadHitTemplate: string;
    readonly hitTemplate: string;
    readonly powerHitTemplate: string;
    readonly limbHitTemplate: string;
    readonly powerLimbHitTemplate: string;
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
  readonly chat: {
    readonly emojiBtnAria: string;
    readonly chatBtnLabel: string;
    readonly chatBtnAria: string;
    readonly closeChatAria: string;
    readonly closePickerAria: string;
    readonly drawerTitle: string;
    readonly pickerTitle: string;
    readonly emptyState: string;
    readonly inputPlaceholder: string;
    readonly inputAria: string;
    readonly sendButton: string;
    readonly openMojiCredit: string;
    readonly cooldownHint: string;
    readonly reactedAriaTemplate: string;
    readonly unreadAriaTemplate: string;
    readonly emojis: Readonly<Record<EmojiReactionId, string>>;
  };
}

export const zhTW: TranslationSchema = {
  meta: {
    title: '水豚 vs 海豹',
  },
  players: {
    capybara: '水豚',
    seal: '海豹',
  },
  weapons: {
    orange: '橘子',
    fish: '小魚',
  },
  hud: {
    p1Badge: 'P1',
    p2Badge: 'P2',
    cpuTag: '電腦',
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
    modeSingleBadge: '單人 vs 電腦',
    modeLocalBadge: '單機雙人',
    modeConnectingBadge: '線上連線中…',
    modeWaitingBadgeTemplate: '等待加入 · {code}',
    modeOnlineHostBadgeTemplate: '線上 P1 · {code}',
    modeOnlineGuestBadgeTemplate: '線上 P2 · {code}',
    modeDisconnectedBadge: '連線中斷',
    cpuThinkingTemplate: '電腦（{player}）思考中…',
    cpuChargingTemplate: '電腦（{player}）蓄力中…',
    waitingOpponentTurnTemplate: '等待對手（{player}）行動…',
    opponentChargingTemplate: '對手（{player}）蓄力中…',
    syncingMatchHint: '正在同步對戰資料…',
    disconnectedHint: '對手已斷線，請點上方「連線 / 模式」重新配對或切換單機／單人',
    requestRematch: '請求再戰',
    rematchSent: '已送出再戰請求…',
    switchLanguage: 'English',
    switchLanguageAria: '切換介面語言為英文',
    soundOn: '🔊',
    soundOff: '🔇',
    muteSoundAria: '關閉遊戲音效',
    unmuteSoundAria: '開啟遊戲音效',
  },
  lobby: {
    title: '選擇對戰模式',
    subtitle: '單人挑戰電腦、同裝置雙人，或透過免費 P2P 跨裝置開房對戰',
    singleModeTab: '單人 vs 電腦',
    localModeTab: '單機雙人',
    onlineModeTab: '線上 P2P',
    singlePickHint: '請選擇你要扮演的動物（再點一下可取消），另一方將由電腦控制：',
    singleStartButton: '開始單人對戰',
    pickRequiredButton: '請先選擇角色',
    clearPickButton: '取消不選',
    pickSelectedTag: '已選擇',
    pickCapybaraDesc: '左側木棧道 · 投擲橘子（先手）',
    pickSealDesc: '右側海岸邊 · 投擲小魚（後手）',
    localCardTitle: '同裝置單機雙人對戰',
    localCardDesc: 'P1 水豚與 P2 海豹在同一台裝置上輪流蓄力投擲，無需網路即可開玩。',
    localPlayButton: '開始單機雙人對戰',
    onlineCapacityNote: '每組 2 人獨立 P2P 連線，不同配對碼互不干擾，可多人同時在線上開房對戰。',
    hostTab: '建立新房間',
    joinTab: '加入房間',
    hostPickHint: '可任選想扮演的一方來建立房間（再點一下可取消），加入的朋友將扮演另一方：',
    hostSideSummaryTemplate: '你將扮演：{badge} {player}',
    createRoomButton: '建立線上房間',
    creatingRoom: '正在向免費信令伺服器註冊房間…',
    roomCodeLabel: '房間配對碼',
    waitingForFriend: '等待朋友加入房間…',
    copyCodeButton: '複製配對碼',
    copyLinkButton: '複製邀請連結',
    copiedFeedback: '已複製！',
    cancelWaitingButton: '取消等待',
    joinHint: '輸入朋友給你的 6 碼配對碼，將自動配對房主留下的另一隻動物。',
    joinInputLabel: '輸入 6 碼配對碼',
    joinInputPlaceholder: '例如 AB3K9M',
    joinRoomButton: '加入對戰',
    joiningRoomTemplate: '正在連線至房間 {code}…',
    syncingRoom: '連線成功！正在同步雙方角色與風向…',
    cancelJoinButton: '取消連線',
    backToGameButton: '返回目前對戰',
    disconnectedTitle: '與對手的連線已中斷',
    disconnectedDesc: 'P2P 連線已關閉。你可以重新建立／加入房間，或切換為單人／單機雙人繼續遊玩。',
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
    headHitTemplate: '命中頭部！-{amount}',
    powerHeadHitTemplate: '強力爆頭！-{amount}',
    hitTemplate: '命中身體！-{amount}',
    powerHitTemplate: '強力命中！-{amount}',
    limbHitTemplate: '擦邊命中！-{amount}',
    powerLimbHitTemplate: '強力擦邊！-{amount}',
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
  chat: {
    emojiBtnAria: '開啟 OpenMoji 表情符號選單',
    chatBtnLabel: '對話',
    chatBtnAria: '開啟或關閉雙人對戰對話框',
    closeChatAria: '關閉對話框',
    closePickerAria: '關閉表情符號選單',
    drawerTitle: '線上對戰對話',
    pickerTitle: '傳送表情符號',
    emptyState: '點擊表情符號或輸入訊息與對手互動！',
    inputPlaceholder: '輸入訊息按 Enter 送出…',
    inputAria: '輸入對戰對話訊息',
    sendButton: '送出',
    openMojiCredit: '圖示來源：OpenMoji (CC BY-SA 4.0)',
    cooldownHint: '傳送太快了，請稍候一下',
    reactedAriaTemplate: '{player} 傳送了表情：{emoji}',
    unreadAriaTemplate: '有 {count} 則未讀訊息',
    emojis: {
      '1F604': '開心',
      '1F923': '笑到打滾',
      '1F60E': '帥氣',
      '1F61C': '調皮吐舌',
      '1F608': '壞笑',
      '1F631': '震驚',
      '1F62D': '大哭',
      '1F624': '燃起鬥志',
      '1F92C': '氣炸',
      '1FAE0': '融化',
      '1F914': '思考風向',
      '1F97A': '手下留情',
      '1F921': '小丑',
      '1F4A9': '便便',
      '1FAE1': '致敬',
      '1F44D': '好球按讚',
      '1F44B': '打招呼',
      '1F525': '火力全開',
      '1F389': '慶祝',
      '2764': '愛心',
    },
  },
};
