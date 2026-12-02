// HUD overlay component displaying HP bars, turn indicators, items, wind/round gauge, language toggle, and match-over modal.

import './GameHUD.css';
import { GAME_CONFIG, ITEM_ORDER } from '../config/gameConfig.ts';
import type { BuffItemType, ItemType, PlayerId } from '../config/gameConfig.ts';
import { canUseItem } from '../core/gameState.ts';
import type { GameState } from '../core/gameState.ts';
import { formatMessage, useLanguage } from '../i18n/useLanguage.ts';
import type { SupportedLocale } from '../i18n/useLanguage.ts';
import type { TranslationSchema } from '../i18n/zh-TW.ts';

export interface GameHUDHandlers {
  readonly onUseItem: (item: ItemType) => void;
  readonly onRestart: () => void;
  readonly onToggleLanguage: () => void;
  readonly onOpenLobby: () => void;
  readonly onToggleMute: () => void;
}

export type SessionConnectionState =
  | 'local'
  | 'connecting'
  | 'waiting'
  | 'connected'
  | 'disconnected';

export type GameSessionMode = 'single' | 'local' | 'online';

export interface GameHudSessionInfo {
  readonly mode: GameSessionMode;
  readonly connectionState: SessionConnectionState;
  readonly localPlayerId: PlayerId | null;
  readonly aiPlayerId: PlayerId | null;
  readonly isRoomHost: boolean;
  readonly roomCode: string | null;
  readonly matchReady: boolean;
  readonly rematchRequested: boolean;
  readonly muted: boolean;
}

const DEFAULT_LOCAL_SESSION: GameHudSessionInfo = {
  mode: 'local',
  connectionState: 'local',
  localPlayerId: null,
  aiPlayerId: null,
  isRoomHost: false,
  roomCode: null,
  matchReady: true,
  rematchRequested: false,
  muted: false,
};

interface ItemButtonRefs {
  readonly buttonEl: HTMLButtonElement;
  readonly nameEl: HTMLSpanElement;
  readonly stockEl: HTMLSpanElement;
  readonly descEl: HTMLSpanElement;
}

interface PlayerCardRefs {
  readonly cardEl: HTMLDivElement;
  readonly badgeEl: HTMLSpanElement;
  readonly nameEl: HTMLSpanElement;
  readonly turnTagEl: HTMLSpanElement;
  readonly hpTextEl: HTMLSpanElement;
  readonly hpFillEl: HTMLDivElement;
  readonly itemButtons: Record<ItemType, ItemButtonRefs>;
}

export class GameHUD {
  public readonly element: HTMLDivElement;

  private readonly playerCards: Record<PlayerId, PlayerCardRefs>;
  private readonly roundEl: HTMLDivElement;
  private readonly windLabelEl: HTMLDivElement;
  private readonly windReadoutEl: HTMLDivElement;
  private readonly windBarEl: HTMLDivElement;
  private readonly modeBadgeEl: HTMLSpanElement;
  private readonly lobbyButtonEl: HTMLButtonElement;
  private readonly langButtonEl: HTMLButtonElement;
  private readonly soundButtonEl: HTMLButtonElement;
  private readonly restartTopButtonEl: HTMLButtonElement;

  private readonly hintPillEl: HTMLDivElement;
  private readonly gameOverOverlayEl: HTMLDivElement;
  private readonly gameOverTitleEl: HTMLDivElement;
  private readonly gameOverWinnerEl: HTMLDivElement;
  private readonly gameOverSummaryEl: HTMLDivElement;
  private readonly playAgainButtonEl: HTMLButtonElement;

  private cachedLocale: SupportedLocale | null = null;
  private cachedP1Hp = -1;
  private cachedP2Hp = -1;
  private cachedWind = Number.NaN;
  private cachedRound = -1;
  private cachedActivePlayer: PlayerId | null = null;
  private cachedActiveBuff: BuffItemType | null = null;
  private cachedPowerPct = -1;
  private cachedPhase: GameState['phase'] | null = null;
  private cachedWinnerId: PlayerId | null = null;
  private cachedInventoryKey = '';
  private cachedSessionKey = '';

  constructor(handlers: GameHUDHandlers) {
    this.element = document.createElement('div');
    this.element.className = 'game-hud';

    const topBar = document.createElement('div');
    topBar.className = 'game-hud-top';

    const p1Card = this.createPlayerCard('p1', handlers);
    const p2Card = this.createPlayerCard('p2', handlers);
    this.playerCards = { p1: p1Card, p2: p2Card };

    // Center column: round + wind panel and compact utility buttons.
    const centerCol = document.createElement('div');
    centerCol.className = 'hud-center-column';

    const windPanel = document.createElement('div');
    windPanel.className = 'hud-wind-panel';

    const windMeta = document.createElement('div');
    windMeta.className = 'hud-wind-meta';

    this.roundEl = document.createElement('div');
    this.roundEl.className = 'hud-round-tag';
    this.roundEl.dataset.testid = 'round-indicator';

    this.windLabelEl = document.createElement('div');
    this.windLabelEl.className = 'hud-wind-label';

    windMeta.append(this.roundEl, this.windLabelEl);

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

    windPanel.append(windMeta, this.windReadoutEl, windGauge);

    const utilityRow = document.createElement('div');
    utilityRow.className = 'hud-utility-row';

    this.modeBadgeEl = document.createElement('span');
    this.modeBadgeEl.className = 'hud-mode-badge';
    this.modeBadgeEl.dataset.testid = 'hud-mode-badge';

    this.lobbyButtonEl = document.createElement('button');
    this.lobbyButtonEl.type = 'button';
    this.lobbyButtonEl.className = 'hud-utility-btn';
    this.lobbyButtonEl.dataset.testid = 'lobby-open-btn';
    this.lobbyButtonEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    this.lobbyButtonEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.lobbyButtonEl.blur();
      handlers.onOpenLobby();
    });

    this.langButtonEl = document.createElement('button');
    this.langButtonEl.type = 'button';
    this.langButtonEl.className = 'hud-utility-btn';
    this.langButtonEl.dataset.testid = 'lang-toggle-btn';
    this.langButtonEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    this.langButtonEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.langButtonEl.blur();
      handlers.onToggleLanguage();
    });

    this.soundButtonEl = document.createElement('button');
    this.soundButtonEl.type = 'button';
    this.soundButtonEl.className = 'hud-utility-btn hud-utility-btn--sound';
    this.soundButtonEl.dataset.testid = 'sound-toggle-btn';
    this.soundButtonEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    this.soundButtonEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.soundButtonEl.blur();
      handlers.onToggleMute();
    });

    this.restartTopButtonEl = document.createElement('button');
    this.restartTopButtonEl.type = 'button';
    this.restartTopButtonEl.className = 'hud-utility-btn hud-utility-btn--restart';
    this.restartTopButtonEl.dataset.testid = 'restart-top-btn';
    this.restartTopButtonEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    this.restartTopButtonEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.restartTopButtonEl.blur();
      handlers.onRestart();
    });

    // Group wind panel and mode badge so narrow portrait viewports can dock them below player item bars.
    const windRow = document.createElement('div');
    windRow.className = 'hud-wind-row';
    windRow.append(windPanel, this.modeBadgeEl);

    utilityRow.append(
      this.lobbyButtonEl,
      this.langButtonEl,
      this.soundButtonEl,
      this.restartTopButtonEl,
    );
    centerCol.append(windRow, utilityRow);

    topBar.append(p1Card.cardEl, centerCol, p2Card.cardEl);

    // Bottom single-line turn & power hint pill.
    const bottomBar = document.createElement('div');
    bottomBar.className = 'game-hud-bottom';

    this.hintPillEl = document.createElement('div');
    this.hintPillEl.className = 'hud-hint-pill';
    this.hintPillEl.dataset.testid = 'controls-hint';
    bottomBar.appendChild(this.hintPillEl);

    // Match-over overlay modal.
    this.gameOverOverlayEl = document.createElement('div');
    this.gameOverOverlayEl.className = 'hud-gameover-overlay';
    this.gameOverOverlayEl.dataset.testid = 'gameover-overlay';
    this.gameOverOverlayEl.hidden = true;
    this.gameOverOverlayEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });

    const modalCard = document.createElement('div');
    modalCard.className = 'hud-gameover-card';

    this.gameOverTitleEl = document.createElement('div');
    this.gameOverTitleEl.className = 'hud-gameover-title';

    this.gameOverWinnerEl = document.createElement('div');
    this.gameOverWinnerEl.className = 'hud-gameover-winner';
    this.gameOverWinnerEl.dataset.testid = 'gameover-winner';

    this.gameOverSummaryEl = document.createElement('div');
    this.gameOverSummaryEl.className = 'hud-gameover-summary';
    this.gameOverSummaryEl.dataset.testid = 'gameover-summary';

    this.playAgainButtonEl = document.createElement('button');
    this.playAgainButtonEl.type = 'button';
    this.playAgainButtonEl.className = 'hud-play-again-btn';
    this.playAgainButtonEl.dataset.testid = 'restart-match-btn';
    this.playAgainButtonEl.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
    this.playAgainButtonEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.playAgainButtonEl.blur();
      handlers.onRestart();
    });

    modalCard.append(
      this.gameOverTitleEl,
      this.gameOverWinnerEl,
      this.gameOverSummaryEl,
      this.playAgainButtonEl,
    );
    this.gameOverOverlayEl.appendChild(modalCard);

    this.element.append(topBar, bottomBar, this.gameOverOverlayEl);
  }

  /** Synchronizes HUD DOM nodes only when underlying state, session, or locale changes. */
  public update(
    state: GameState,
    session: GameHudSessionInfo = DEFAULT_LOCAL_SESSION,
  ): void {
    const lang = useLanguage();
    const locale = lang.getLocale();
    const copy = lang.target();
    const localeChanged = locale !== this.cachedLocale;
    const sessionKey = [
      session.mode,
      session.connectionState,
      session.localPlayerId ?? '',
      session.aiPlayerId ?? '',
      session.isRoomHost ? 1 : 0,
      session.roomCode ?? '',
      session.matchReady ? 1 : 0,
      session.rematchRequested ? 1 : 0,
      session.muted ? 1 : 0,
    ].join('|');
    const sessionChanged = sessionKey !== this.cachedSessionKey;

    if (localeChanged) {
      this.cachedLocale = locale;
      this.applyStaticCopy(state, copy);
    }

    if (localeChanged || sessionChanged) {
      this.cachedSessionKey = sessionKey;
      this.updateSessionControls(session, copy);
    }

    if (localeChanged || state.players.p1.hp !== this.cachedP1Hp) {
      this.cachedP1Hp = state.players.p1.hp;
      this.updateHpBar('p1', state, copy);
    }

    if (localeChanged || state.players.p2.hp !== this.cachedP2Hp) {
      this.cachedP2Hp = state.players.p2.hp;
      this.updateHpBar('p2', state, copy);
    }

    if (localeChanged || state.roundNumber !== this.cachedRound) {
      this.cachedRound = state.roundNumber;
      this.roundEl.textContent = formatMessage(copy.hud.roundTemplate, {
        round: state.roundNumber,
      });
    }

    if (localeChanged || state.windLevel !== this.cachedWind) {
      this.cachedWind = state.windLevel;
      this.updateWindDisplay(state.windLevel, copy);
    }

    const inventoryKey = [
      state.players.p1.inventory.doubleShot,
      state.players.p1.inventory.powerAttack,
      state.players.p1.inventory.heal,
      state.players.p2.inventory.doubleShot,
      state.players.p2.inventory.powerAttack,
      state.players.p2.inventory.heal,
      state.players.p1.hp < state.players.p1.maxHp ? 1 : 0,
      state.players.p2.hp < state.players.p2.maxHp ? 1 : 0,
    ].join(',');

    const powerPct = Math.round(state.chargePower * 100);
    const turnUiChanged =
      localeChanged ||
      sessionChanged ||
      state.activePlayerId !== this.cachedActivePlayer ||
      state.activeTurnBuff !== this.cachedActiveBuff ||
      state.phase !== this.cachedPhase ||
      state.winnerId !== this.cachedWinnerId ||
      inventoryKey !== this.cachedInventoryKey;

    if (turnUiChanged) {
      this.cachedActivePlayer = state.activePlayerId;
      this.cachedActiveBuff = state.activeTurnBuff;
      this.cachedPhase = state.phase;
      this.cachedWinnerId = state.winnerId;
      this.cachedInventoryKey = inventoryKey;
      this.updateTurnAndItems(state, session, copy);
      this.updateGameOverOverlay(state, session, copy);
    }

    if (turnUiChanged || powerPct !== this.cachedPowerPct) {
      this.cachedPowerPct = powerPct;
      this.updateFooter(state, session, powerPct, copy);
    }
  }

  private createPlayerCard(id: PlayerId, handlers: GameHUDHandlers): PlayerCardRefs {
    const cardEl = document.createElement('div');
    cardEl.className = `hud-player-card hud-player-card--${id}`;
    cardEl.dataset.testid = `${id}-card`;

    const headerEl = document.createElement('div');
    headerEl.className = 'hud-player-header';

    const identityEl = document.createElement('div');
    identityEl.className = 'hud-player-identity';

    const badgeEl = document.createElement('span');
    badgeEl.className = 'hud-badge';

    const nameEl = document.createElement('span');
    nameEl.className = 'hud-player-name';

    const turnTagEl = document.createElement('span');
    turnTagEl.className = 'hud-turn-tag';
    turnTagEl.dataset.testid = `${id}-turn-tag`;

    identityEl.append(badgeEl, nameEl, turnTagEl);

    const hpTextEl = document.createElement('span');
    hpTextEl.className = 'hud-hp-text';
    hpTextEl.dataset.testid = `${id}-hp`;

    headerEl.append(identityEl, hpTextEl);

    const hpTrackEl = document.createElement('div');
    hpTrackEl.className = 'hud-hp-track';

    const hpFillEl = document.createElement('div');
    hpFillEl.className = 'hud-hp-fill';
    hpTrackEl.appendChild(hpFillEl);

    const itemRowEl = document.createElement('div');
    itemRowEl.className = 'hud-item-row';

    const itemButtons = {} as Record<ItemType, ItemButtonRefs>;
    for (const itemType of ITEM_ORDER) {
      const buttonEl = document.createElement('button');
      buttonEl.type = 'button';
      buttonEl.className = `hud-item-btn hud-item-btn--${itemType}`;
      buttonEl.dataset.testid = `${id}-item-${itemType}`;
      buttonEl.addEventListener('pointerdown', (event) => {
        event.stopPropagation();
      });
      buttonEl.addEventListener('click', (event) => {
        event.stopPropagation();
        buttonEl.blur();
        handlers.onUseItem(itemType);
      });

      const topLineEl = document.createElement('span');
      topLineEl.className = 'hud-item-top';

      const itemNameEl = document.createElement('span');
      itemNameEl.className = 'hud-item-name';

      const stockEl = document.createElement('span');
      stockEl.className = 'hud-item-stock';

      topLineEl.append(itemNameEl, stockEl);

      const descEl = document.createElement('span');
      descEl.className = 'hud-item-desc';

      buttonEl.append(topLineEl, descEl);
      itemRowEl.appendChild(buttonEl);

      itemButtons[itemType] = {
        buttonEl,
        nameEl: itemNameEl,
        stockEl,
        descEl,
      };
    }

    cardEl.append(headerEl, hpTrackEl, itemRowEl);
    return {
      cardEl,
      badgeEl,
      nameEl,
      turnTagEl,
      hpTextEl,
      hpFillEl,
      itemButtons,
    };
  }

  private applyStaticCopy(state: GameState, copy: TranslationSchema): void {
    this.playerCards.p1.badgeEl.textContent = copy.hud.p1Badge;
    this.playerCards.p1.nameEl.textContent = copy.players[state.players.p1.nameKey];
    this.playerCards.p1.turnTagEl.textContent = copy.hud.activeTurnTag;

    this.playerCards.p2.badgeEl.textContent = copy.hud.p2Badge;
    this.playerCards.p2.nameEl.textContent = copy.players[state.players.p2.nameKey];
    this.playerCards.p2.turnTagEl.textContent = copy.hud.activeTurnTag;

    this.windLabelEl.textContent = copy.hud.wind;
    this.lobbyButtonEl.textContent = copy.hud.lobby;
    this.langButtonEl.textContent = copy.hud.switchLanguage;
    this.langButtonEl.setAttribute('aria-label', copy.hud.switchLanguageAria);

    this.gameOverTitleEl.textContent = copy.gameOver.title;

    const itemDescriptions: Record<ItemType, { name: string; desc: string }> = {
      doubleShot: {
        name: copy.items.doubleShotName,
        desc: formatMessage(copy.items.doubleShotDescTemplate, {
          count: GAME_CONFIG.items.doubleShot.projectileCount,
        }),
      },
      powerAttack: {
        name: copy.items.powerAttackName,
        desc: formatMessage(copy.items.powerAttackDescTemplate, {
          multiplier: GAME_CONFIG.items.powerAttack.damageMultiplier,
        }),
      },
      heal: {
        name: copy.items.healName,
        desc: formatMessage(copy.items.healDescTemplate, {
          amount: GAME_CONFIG.items.heal.amount,
        }),
      },
    };

    for (const playerId of ['p1', 'p2'] as const) {
      for (const itemType of ITEM_ORDER) {
        const refs = this.playerCards[playerId].itemButtons[itemType];
        refs.nameEl.textContent = itemDescriptions[itemType].name;
        refs.descEl.textContent = itemDescriptions[itemType].desc;
      }
    }
  }

  private updateHpBar(playerId: PlayerId, state: GameState, copy: TranslationSchema): void {
    const player = state.players[playerId];
    const refs = this.playerCards[playerId];
    const ratio = player.maxHp > 0 ? player.hp / player.maxHp : 0;
    const pct = Math.max(0, Math.min(100, ratio * 100));

    refs.hpTextEl.textContent = formatMessage(copy.hud.hpValueTemplate, {
      label: copy.hud.hp,
      hp: player.hp,
      maxHp: player.maxHp,
    });
    refs.hpFillEl.style.width = `${pct}%`;
    refs.hpFillEl.classList.toggle('hud-hp-fill--mid', pct > 25 && pct <= 50);
    refs.hpFillEl.classList.toggle('hud-hp-fill--low', pct <= 25);
  }

  private updateWindDisplay(windLevel: number, copy: TranslationSchema): void {
    const maxAbs = Math.max(
      Math.abs(GAME_CONFIG.physics.windMinLevel),
      Math.abs(GAME_CONFIG.physics.windMaxLevel),
    );
    const halfWidthPct = maxAbs > 0 ? (Math.abs(windLevel) / maxAbs) * 50 : 0;

    if (windLevel === 0) {
      this.windReadoutEl.textContent = `• ${copy.hud.windCalm} (0)`;
      this.windBarEl.style.left = '50%';
      this.windBarEl.style.width = '0%';
      return;
    }

    if (windLevel < 0) {
      this.windReadoutEl.textContent = `← ${copy.hud.windLeft} ${Math.abs(windLevel)}`;
      this.windBarEl.style.left = `${50 - halfWidthPct}%`;
      this.windBarEl.style.width = `${halfWidthPct}%`;
      return;
    }

    this.windReadoutEl.textContent = `${copy.hud.windRight} ${windLevel} →`;
    this.windBarEl.style.left = '50%';
    this.windBarEl.style.width = `${halfWidthPct}%`;
  }

  private updateSessionControls(
    session: GameHudSessionInfo,
    copy: TranslationSchema,
  ): void {
    const isSingle = session.mode === 'single';
    const isOnline = session.mode === 'online';
    const isConnected = session.connectionState === 'connected';
    const isDisconnected = session.connectionState === 'disconnected';
    const isGuest = isOnline && !session.isRoomHost;

    this.playerCards.p1.badgeEl.textContent =
      isSingle && session.aiPlayerId === 'p1'
        ? `${copy.hud.p1Badge} · ${copy.hud.cpuTag}`
        : copy.hud.p1Badge;
    this.playerCards.p2.badgeEl.textContent =
      isSingle && session.aiPlayerId === 'p2'
        ? `${copy.hud.p2Badge} · ${copy.hud.cpuTag}`
        : copy.hud.p2Badge;

    this.modeBadgeEl.classList.toggle('hud-mode-badge--online', isOnline && !isDisconnected);
    this.modeBadgeEl.classList.toggle('hud-mode-badge--disconnected', isDisconnected);

    if (isSingle) {
      this.modeBadgeEl.textContent = copy.hud.modeSingleBadge;
    } else if (!isOnline) {
      this.modeBadgeEl.textContent = copy.hud.modeLocalBadge;
    } else if (isDisconnected) {
      this.modeBadgeEl.textContent = copy.hud.modeDisconnectedBadge;
    } else if (session.connectionState === 'waiting' && session.roomCode) {
      this.modeBadgeEl.textContent = formatMessage(copy.hud.modeWaitingBadgeTemplate, {
        code: session.roomCode,
      });
    } else if (session.connectionState === 'connecting' || !isConnected) {
      this.modeBadgeEl.textContent = copy.hud.modeConnectingBadge;
    } else if (session.localPlayerId === 'p1') {
      this.modeBadgeEl.textContent = formatMessage(copy.hud.modeOnlineHostBadgeTemplate, {
        code: session.roomCode ?? '',
      });
    } else {
      this.modeBadgeEl.textContent = formatMessage(copy.hud.modeOnlineGuestBadgeTemplate, {
        code: session.roomCode ?? '',
      });
    }

    const canRestartOnline = !isOnline || (isConnected && session.matchReady);
    this.restartTopButtonEl.disabled = !canRestartOnline || (isGuest && session.rematchRequested);
    this.playAgainButtonEl.disabled = !canRestartOnline || (isGuest && session.rematchRequested);

    this.soundButtonEl.textContent = session.muted ? copy.hud.soundOff : copy.hud.soundOn;
    const soundAria = session.muted ? copy.hud.unmuteSoundAria : copy.hud.muteSoundAria;
    this.soundButtonEl.setAttribute('aria-label', soundAria);
    this.soundButtonEl.setAttribute('aria-pressed', String(session.muted));
    this.soundButtonEl.title = soundAria;
    this.soundButtonEl.classList.toggle('hud-utility-btn--muted', session.muted);

    if (isGuest) {
      const label = session.rematchRequested ? copy.hud.rematchSent : copy.hud.requestRematch;
      this.restartTopButtonEl.textContent = label;
      this.playAgainButtonEl.textContent = label;
    } else {
      this.restartTopButtonEl.textContent = copy.hud.restart;
      this.playAgainButtonEl.textContent = copy.gameOver.playAgain;
    }
  }

  private updateTurnAndItems(
    state: GameState,
    session: GameHudSessionInfo,
    copy: TranslationSchema,
  ): void {
    const isMatchActive = state.phase !== 'game_over';

    for (const playerId of ['p1', 'p2'] as const) {
      const card = this.playerCards[playerId];
      const player = state.players[playerId];
      const isActive = isMatchActive && state.activePlayerId === playerId;
      const isLocalPlayerAllowed =
        session.mode === 'local' ||
        (session.mode === 'single' && session.localPlayerId === playerId) ||
        (session.mode === 'online' &&
          session.connectionState === 'connected' &&
          session.matchReady &&
          session.localPlayerId === playerId);

      card.cardEl.classList.toggle('hud-player-card--active', isActive);
      card.turnTagEl.hidden = !isActive;

      for (const itemType of ITEM_ORDER) {
        const refs = card.itemButtons[itemType];
        const count = player.inventory[itemType];
        const isArmed = isActive && state.activeTurnBuff === itemType;
        const usable = isLocalPlayerAllowed && canUseItem(state, playerId, itemType);

        refs.buttonEl.disabled = !usable;
        refs.buttonEl.classList.toggle('hud-item-btn--active', isArmed);
        refs.buttonEl.classList.toggle('hud-item-btn--spent', count <= 0);
        refs.buttonEl.setAttribute('aria-pressed', String(isArmed));
        refs.stockEl.textContent =
          count > 0
            ? formatMessage(copy.items.stockTemplate, { count })
            : copy.items.used;
      }
    }
  }

  private updateFooter(
    state: GameState,
    session: GameHudSessionInfo,
    powerPct: number,
    copy: TranslationSchema,
  ): void {
    if (state.phase === 'game_over') {
      this.hintPillEl.hidden = true;
      return;
    }

    this.hintPillEl.hidden = false;

    if (session.mode === 'single' && state.activePlayerId === session.aiPlayerId) {
      const cpuName = copy.players[state.players[state.activePlayerId].nameKey];
      if (state.phase === 'charging') {
        this.hintPillEl.textContent = formatMessage(copy.hud.cpuChargingTemplate, {
          player: cpuName,
        });
        return;
      }
      if (state.phase === 'flying') {
        this.hintPillEl.textContent = copy.hud.flyingHint;
        return;
      }
      this.hintPillEl.textContent = formatMessage(copy.hud.cpuThinkingTemplate, {
        player: cpuName,
      });
      return;
    }

    if (session.mode === 'online') {
      if (session.connectionState === 'disconnected') {
        this.hintPillEl.textContent = copy.hud.disconnectedHint;
        return;
      }
      if (session.connectionState !== 'connected' || !session.matchReady) {
        this.hintPillEl.textContent = copy.hud.syncingMatchHint;
        return;
      }
      if (state.activePlayerId !== session.localPlayerId) {
        const opponentName = copy.players[state.players[state.activePlayerId].nameKey];
        if (state.phase === 'charging') {
          this.hintPillEl.textContent = formatMessage(copy.hud.opponentChargingTemplate, {
            player: opponentName,
          });
          return;
        }
        if (state.phase === 'flying') {
          this.hintPillEl.textContent = copy.hud.flyingHint;
          return;
        }
        this.hintPillEl.textContent = formatMessage(copy.hud.waitingOpponentTurnTemplate, {
          player: opponentName,
        });
        return;
      }
    }

    if (state.phase === 'charging') {
      this.hintPillEl.textContent = formatMessage(copy.hud.powerReadoutTemplate, {
        label: copy.hud.power,
        pct: powerPct,
      });
      return;
    }

    if (state.phase === 'flying') {
      this.hintPillEl.textContent = copy.hud.flyingHint;
      return;
    }

    const activePlayer = state.players[state.activePlayerId];
    const playerName = copy.players[activePlayer.nameKey];
    const weaponName = copy.weapons[activePlayer.weaponId];

    if (state.activeTurnBuff) {
      const buffName =
        state.activeTurnBuff === 'doubleShot'
          ? copy.items.doubleShotName
          : copy.items.powerAttackName;
      this.hintPillEl.textContent = formatMessage(copy.hud.buffActiveHintTemplate, {
        player: playerName,
        item: buffName,
        weapon: weaponName,
      });
      return;
    }

    this.hintPillEl.textContent = formatMessage(copy.hud.turnHintTemplate, {
      player: playerName,
      weapon: weaponName,
    });
  }

  private updateGameOverOverlay(
    state: GameState,
    session: GameHudSessionInfo,
    copy: TranslationSchema,
  ): void {
    const isGameOver = state.phase === 'game_over' && state.winnerId !== null;
    this.gameOverOverlayEl.hidden = !isGameOver;

    if (!isGameOver || !state.winnerId) {
      return;
    }

    const winner = state.players[state.winnerId];
    const winnerName = copy.players[winner.nameKey];

    this.gameOverWinnerEl.textContent = formatMessage(copy.gameOver.winnerTemplate, {
      player: winnerName,
    });
    this.gameOverSummaryEl.textContent = formatMessage(copy.gameOver.summaryTemplate, {
      rounds: state.roundNumber,
      hp: winner.hp,
      maxHp: winner.maxHp,
    });
    if (session.mode === 'online' && session.connectionState !== 'connected') {
      this.playAgainButtonEl.disabled = true;
    }
  }
}
