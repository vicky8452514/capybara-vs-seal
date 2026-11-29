// Application entrypoint: initializes language, mounts stage components, and runs the RAF loop.

import { GAME_CONFIG } from './config/gameConfig.ts';
import {
  advanceGame,
  createInitialGameState,
  releaseCharge,
  restartGame,
  startCharge,
  useItem,
} from './core/gameState.ts';
import { GameCanvas } from './components/GameCanvas.ts';
import { GameHUD } from './components/GameHUD.ts';
import { useLanguage } from './i18n/useLanguage.ts';

function syncDocumentLanguage(): void {
  const lang = useLanguage();
  document.documentElement.lang = lang.getLocale();
  document.title = lang.target().meta.title;
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('Root container #app not found.');
  }

  syncDocumentLanguage();
  useLanguage().subscribe(syncDocumentLanguage);

  const state = createInitialGameState();

  const gameCanvas = new GameCanvas({
    onStartCharge: () => {
      startCharge(state);
    },
    onReleaseCharge: () => {
      releaseCharge(state);
    },
  });

  const gameHud = new GameHUD({
    onUseItem: (item) => {
      useItem(state, item);
    },
    onRestart: () => {
      restartGame(state);
    },
    onToggleLanguage: () => {
      const lang = useLanguage();
      lang.setLocale(lang.getLocale() === 'zh-TW' ? 'en' : 'zh-TW');
    },
  });

  gameCanvas.stageElement.appendChild(gameHud.element);
  root.appendChild(gameCanvas.stageElement);

  gameCanvas.render(state);
  gameHud.update(state);

  let lastTimestamp = performance.now();

  const frame = (timestamp: number): void => {
    const rawDeltaSec = Math.max(0, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    const clampedDt = Math.min(rawDeltaSec, GAME_CONFIG.physics.maxFrameDeltaSec);

    advanceGame(state, clampedDt);
    gameCanvas.render(state, clampedDt);
    gameHud.update(state);

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
