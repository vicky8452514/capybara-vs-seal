// HUD overlay component displaying HP bars, wind gauge, controls hint, and MVP reset button.

import './GameHUD.css';
import { GAME_CONFIG } from '../config/gameConfig.ts';
import type { GameState } from '../core/gameState.ts';
import { useLanguage } from '../i18n/useLanguage.ts';
import type { SupportedLocale } from '../i18n/useLanguage.ts';

export interface GameHUDHandlers {
  readonly onResetTarget: () => void;
}

export class GameHUD {
  public readonly element: HTMLDivElement;

  private readonly p1BadgeEl: HTMLSpanElement;
  private readonly p1NameEl: HTMLSpanElement;
  private readonly p1HpTextEl: HTMLSpanElement;
  private readonly p1HpFillEl: HTMLDivElement;

  private readonly p2BadgeEl: HTMLSpanElement;
  private readonly p2NameEl: HTMLSpanElement;
  private readonly p2HpTextEl: HTMLSpanElement;
  private readonly p2HpFillEl: HTMLDivElement;

  private readonly windLabelEl: HTMLDivElement;
  private readonly windReadoutEl: HTMLDivElement;
  private readonly windBarEl: HTMLDivElement;

  private readonly hintPillEl: HTMLDivElement;
  private readonly resetButtonEl: HTMLButtonElement;

  private cachedLocale: SupportedLocale | null = null;
  private cachedP1Hp = -1;
  private cachedP2Hp = -1;
  private cachedWind = Number.NaN;
  private cachedPowerPct = -1;
  private cachedPhase: GameState['phase'] | null = null;
  private cachedDefeated: boolean | null = null;

  constructor(handlers: GameHUDHandlers) {
    this.element = document.createElement('div');
    this.element.className = 'game-hud';

    const topBar = document.createElement('div');
    topBar.className = 'game-hud-top';

    // P1 card.
    const p1Card = this.createPlayerCard('p1');
    this.p1BadgeEl = p1Card.badgeEl;
    this.p1NameEl = p1Card.nameEl;
    this.p1HpTextEl = p1Card.hpTextEl;
    this.p1HpFillEl = p1Card.hpFillEl;

    // Wind center panel.
    const windPanel = document.createElement('div');
    windPanel.className = 'hud-wind-panel';

    this.windLabelEl = document.createElement('div');
    this.windLabelEl.className = 'hud-wind-label';

    this.windReadoutEl = document.createElement('div');
    this.windReadoutEl.className = 'hud-wind-readout';
    this.windReadoutEl.dataset.testid = 'wind-readout';

    const windGauge = document.createElement('div');
    windGauge.className = 'hud-wind-gauge';
    const centerMark = document.createElement('div');
    centerMark.className = 'hud-wind-center-mark';
    this.windBarEl = document.createElement('div');
    this.windBarEl.className = 'hud-wind-bar';
    windGauge.append(centerMark, this.windBarEl);

    windPanel.append(this.windLabelEl, this.windReadoutEl, windGauge);

    // P2 card.
    const p2Card = this.createPlayerCard('p2');
    this.p2BadgeEl = p2Card.badgeEl;
    this.p2NameEl = p2Card.nameEl;
    this.p2HpTextEl = p2Card.hpTextEl;
    this.p2HpFillEl = p2Card.hpFillEl;

    topBar.append(p1Card.cardEl, windPanel, p2Card.cardEl);

    // Bottom hint and MVP reset controls.
    const bottomBar = document.createElement('div');
    bottomBar.className = 'game-hud-bottom';

    this.hintPillEl = document.createElement('div');
    this.hintPillEl.className = 'hud-hint-pill';
    this.hintPillEl.dataset.testid = 'controls-hint';

    this.resetButtonEl = document.createElement('button');
    this.resetButtonEl.type = 'button';
    this.resetButtonEl.className = 'hud-reset-btn';
    this.resetButtonEl.dataset.testid = 'reset-target-btn';
    this.resetButtonEl.hidden = true;
    this.resetButtonEl.addEventListener('click', () => {
      this.resetButtonEl.blur();
      handlers.onResetTarget();
    });

    bottomBar.append(this.hintPillEl, this.resetButtonEl);
    this.element.append(topBar, bottomBar);
  }

  /** Synchronizes HUD DOM nodes only when underlying state or locale changes. */
  public update(state: GameState): void {
    const lang = useLanguage();
    const locale = lang.getLocale();
    const copy = lang.target();
    const localeChanged = locale !== this.cachedLocale;

    if (localeChanged) {
      this.cachedLocale = locale;
      this.p1BadgeEl.textContent = copy.hud.p1Badge;
      this.p1NameEl.textContent = copy.players[state.players.p1.nameKey];
      this.p2BadgeEl.textContent = copy.hud.p2Badge;
      this.p2NameEl.textContent = copy.players[state.players.p2.nameKey];
      this.windLabelEl.textContent = copy.hud.wind;
      this.resetButtonEl.textContent = copy.hud.resetTarget;
    }

    if (localeChanged || state.players.p1.hp !== this.cachedP1Hp) {
      this.cachedP1Hp = state.players.p1.hp;
      this.updateHpBar(
        this.p1HpTextEl,
        this.p1HpFillEl,
        copy.hud.hp,
        state.players.p1.hp,
        state.players.p1.maxHp,
      );
    }

    if (localeChanged || state.players.p2.hp !== this.cachedP2Hp) {
      this.cachedP2Hp = state.players.p2.hp;
      this.updateHpBar(
        this.p2HpTextEl,
        this.p2HpFillEl,
        copy.hud.hp,
        state.players.p2.hp,
        state.players.p2.maxHp,
      );
    }

    if (localeChanged || state.windLevel !== this.cachedWind) {
      this.cachedWind = state.windLevel;
      this.updateWindDisplay(state.windLevel);
    }

    const powerPct = Math.round(state.chargePower * 100);
    if (
      localeChanged ||
      state.phase !== this.cachedPhase ||
      powerPct !== this.cachedPowerPct ||
      state.targetDefeated !== this.cachedDefeated
    ) {
      this.cachedPhase = state.phase;
      this.cachedPowerPct = powerPct;
      this.cachedDefeated = state.targetDefeated;
      this.updateFooter(state.phase, powerPct, state.targetDefeated);
    }
  }

  private createPlayerCard(id: 'p1' | 'p2') {
    const cardEl = document.createElement('div');
    cardEl.className = `hud-player-card hud-player-card--${id}`;

    const headerEl = document.createElement('div');
    headerEl.className = 'hud-player-header';

    const identityEl = document.createElement('div');
    identityEl.className = 'hud-player-identity';

    const badgeEl = document.createElement('span');
    badgeEl.className = 'hud-badge';

    const nameEl = document.createElement('span');
    nameEl.className = 'hud-player-name';

    identityEl.append(badgeEl, nameEl);

    const hpTextEl = document.createElement('span');
    hpTextEl.className = 'hud-hp-text';
    hpTextEl.dataset.testid = `${id}-hp`;

    headerEl.append(identityEl, hpTextEl);

    const hpTrackEl = document.createElement('div');
    hpTrackEl.className = 'hud-hp-track';

    const hpFillEl = document.createElement('div');
    hpFillEl.className = 'hud-hp-fill';
    hpTrackEl.appendChild(hpFillEl);

    cardEl.append(headerEl, hpTrackEl);
    return { cardEl, badgeEl, nameEl, hpTextEl, hpFillEl };
  }

  private updateHpBar(
    textEl: HTMLSpanElement,
    fillEl: HTMLDivElement,
    hpLabel: string,
    hp: number,
    maxHp: number,
  ): void {
    const ratio = maxHp > 0 ? hp / maxHp : 0;
    const pct = Math.max(0, Math.min(100, ratio * 100));

    textEl.textContent = `${hpLabel} ${hp} / ${maxHp}`;
    fillEl.style.width = `${pct}%`;
    fillEl.classList.toggle('hud-hp-fill--mid', pct > 25 && pct <= 50);
    fillEl.classList.toggle('hud-hp-fill--low', pct <= 25);
  }

  private updateWindDisplay(windLevel: number): void {
    const copy = useLanguage().target().hud;
    const maxAbs = Math.max(
      Math.abs(GAME_CONFIG.physics.windMinLevel),
      Math.abs(GAME_CONFIG.physics.windMaxLevel),
    );
    const halfWidthPct = maxAbs > 0 ? (Math.abs(windLevel) / maxAbs) * 50 : 0;

    if (windLevel === 0) {
      this.windReadoutEl.textContent = `• ${copy.windCalm} (0)`;
      this.windBarEl.style.left = '50%';
      this.windBarEl.style.width = '0%';
      return;
    }

    if (windLevel < 0) {
      this.windReadoutEl.textContent = `← ${copy.windLeft} ${Math.abs(windLevel)}`;
      this.windBarEl.style.left = `${50 - halfWidthPct}%`;
      this.windBarEl.style.width = `${halfWidthPct}%`;
      return;
    }

    this.windReadoutEl.textContent = `${copy.windRight} ${windLevel} →`;
    this.windBarEl.style.left = '50%';
    this.windBarEl.style.width = `${halfWidthPct}%`;
  }

  private updateFooter(phase: GameState['phase'], powerPct: number, defeated: boolean): void {
    const copy = useLanguage().target().hud;
    this.resetButtonEl.hidden = !defeated;

    if (defeated) {
      this.hintPillEl.textContent = copy.targetDefeated;
      return;
    }

    if (phase === 'charging') {
      this.hintPillEl.textContent = `${copy.power}: ${powerPct}%`;
      return;
    }

    this.hintPillEl.textContent = copy.controlsHint;
  }
}
