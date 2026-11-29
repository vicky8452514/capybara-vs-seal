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
    readonly switchLanguage: string;
    readonly switchLanguageAria: string;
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
    switchLanguage: 'English',
    switchLanguageAria: '切換介面語言為英文',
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
