// English localization dictionary matching the shared schema.

import type { TranslationSchema } from './zh-TW.ts';

export const en: TranslationSchema = {
  meta: {
    title: 'Capybara vs Harp Seal',
  },
  players: {
    capybara: 'Capybara',
    seal: 'Harp Seal',
  },
  hud: {
    p1Badge: 'P1',
    p2Badge: 'P2',
    hp: 'HP',
    wind: 'Wind',
    windCalm: 'Calm',
    windLeft: 'Left',
    windRight: 'Right',
    power: 'Power',
    controlsHint: 'Hold canvas or Spacebar to charge, release to throw',
    resetTarget: 'Reset Target HP',
    targetDefeated: 'Harp Seal defeated! Click reset to keep testing',
  },
  feedback: {
    hit: 'Direct Hit!',
    blocked: 'Blocked by Obstacle!',
    missed: 'Missed!',
  },
};
