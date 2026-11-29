// English localization dictionary kept in strict key parity with zh-TW.ts.

import type { TranslationSchema } from './zh-TW.ts';

export const en: TranslationSchema = {
  meta: {
    title: 'Capybara vs Harp Seal',
  },
  players: {
    capybara: 'Capybara',
    seal: 'Harp Seal',
  },
  weapons: {
    orange: 'Orange',
    fish: 'Small Fish',
  },
  hud: {
    p1Badge: 'P1',
    p2Badge: 'P2',
    hp: 'HP',
    hpValueTemplate: '{label} {hp} / {maxHp}',
    wind: 'Wind',
    windCalm: 'Calm',
    windLeft: 'Left',
    windRight: 'Right',
    roundTemplate: 'Round {round}',
    activeTurnTag: 'Turn',
    power: 'Power',
    powerReadoutTemplate: '{label} {pct}%',
    turnHintTemplate: "{player}'s turn: Hold canvas or Space to charge and throw {weapon}",
    buffActiveHintTemplate: '{player} armed {item}: Hold canvas or Space to throw {weapon}',
    flyingHint: 'Projectile in flight…',
    restart: 'Restart',
    switchLanguage: '繁體中文',
    switchLanguageAria: 'Switch interface language to Traditional Chinese',
  },
  items: {
    doubleShotName: 'Double',
    doubleShotDescTemplate: '{count} shots',
    powerAttackName: 'Power',
    powerAttackDescTemplate: '{multiplier}x DMG',
    healName: 'Heal',
    healDescTemplate: '+{amount} HP',
    stockTemplate: 'x{count}',
    used: 'Used',
  },
  feedback: {
    hitTemplate: 'Direct Hit! -{amount}',
    powerHitTemplate: 'Power Hit! -{amount}',
    blocked: 'Blocked!',
    missed: 'Missed!',
    healedTemplate: 'Healed +{amount}',
  },
  gameOver: {
    title: 'Match Over',
    winnerTemplate: '{player} Wins!',
    summaryTemplate: '{rounds} rounds · Winner HP {hp}/{maxHp}',
    playAgain: 'Play Again',
  },
};
