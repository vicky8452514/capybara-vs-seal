// Traditional Chinese (default) localization dictionary and shared schema.

export interface TranslationSchema {
  readonly meta: {
    readonly title: string;
  };
  readonly players: {
    readonly capybara: string;
    readonly seal: string;
  };
  readonly hud: {
    readonly p1Badge: string;
    readonly p2Badge: string;
    readonly hp: string;
    readonly wind: string;
    readonly windCalm: string;
    readonly windLeft: string;
    readonly windRight: string;
    readonly power: string;
    readonly controlsHint: string;
    readonly resetTarget: string;
    readonly targetDefeated: string;
  };
  readonly feedback: {
    readonly hit: string;
    readonly blocked: string;
    readonly missed: string;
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
  hud: {
    p1Badge: 'P1',
    p2Badge: 'P2',
    hp: '血量',
    wind: '風向',
    windCalm: '無風',
    windLeft: '左風',
    windRight: '右風',
    power: '力道',
    controlsHint: '長按畫面或空白鍵（Space）蓄力，放開投擲橘子',
    resetTarget: '重置目標血量',
    targetDefeated: '豎琴海豹已倒下！點擊重置繼續測試',
  },
  feedback: {
    hit: '命中目標！',
    blocked: '撞到障礙物！',
    missed: '落空！',
  },
};
