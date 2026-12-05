// Canvas 2D renderer with 8-frame sprite sheet animations, geometric fallbacks, and input control.

import './GameCanvas.css';
import { GAME_CONFIG, getEmojiReactionConfig } from '../config/gameConfig.ts';
import type {
  AnimationClipConfig,
  CharacterClipName,
  EmojiReactionId,
  FacingDirection,
  PlayerId,
  SpriteSheetConfig,
  WeaponId,
} from '../config/gameConfig.ts';
import type { ActiveProjectile, FeedbackState, GameState, PlayerState } from '../core/gameState.ts';
import { formatMessage, useLanguage } from '../i18n/useLanguage.ts';

export interface GameCanvasHandlers {
  readonly onStartCharge: () => void;
  readonly onReleaseCharge: () => void;
  readonly canControl?: () => boolean;
}

interface CachedImage {
  readonly image: HTMLImageElement;
  loaded: boolean;
  failed: boolean;
}

interface VisualParticle {
  x: number;
  y: number;
  vx: number;
  vy: number;
  radius: number;
  color: string;
  lifeSec: number;
  maxLifeSec: number;
  gravity: number;
}

interface ActiveEmojiBubble {
  readonly emojiId: EmojiReactionId;
  elapsedSec: number;
  readonly durationSec: number;
}

export class GameCanvas {
  public readonly stageElement: HTMLDivElement;
  public readonly canvasElement: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly handlers: GameCanvasHandlers;
  private readonly imageCache = new Map<string, CachedImage>();

  private activePointerId: number | null = null;
  private isSpaceHeld = false;

  // Pure visual animation timers decoupled from deterministic gameplay state.
  private elapsedSec = 0;
  private lastObservedShotCount = 0;
  private lastObservedPendingShots = 0;
  private lastObservedFeedback: FeedbackState | null = null;
  private readonly lastObservedHp: Record<PlayerId, number> = {
    p1: GAME_CONFIG.players.p1.maxHp,
    p2: GAME_CONFIG.players.p2.maxHp,
  };
  private readonly throwAnimSec: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private readonly hurtAnimSec: Record<PlayerId, number> = { p1: 0, p2: 0 };
  private shakeRemainingSec = 0;
  private shakeDurationSec = 0.2;
  private shakeMagnitude = 0;
  private particles: VisualParticle[] = [];
  private readonly emojiBubbles: Record<PlayerId, ActiveEmojiBubble | null> = {
    p1: null,
    p2: null,
  };

  constructor(handlers: GameCanvasHandlers) {
    this.handlers = handlers;

    this.stageElement = document.createElement('div');
    this.stageElement.className = 'game-canvas-stage';

    this.canvasElement = document.createElement('canvas');
    this.canvasElement.className = 'game-canvas';
    this.canvasElement.width = GAME_CONFIG.canvas.width;
    this.canvasElement.height = GAME_CONFIG.canvas.height;

    const context = this.canvasElement.getContext('2d');
    if (!context) {
      throw new Error('Failed to initialize 2D canvas context.');
    }
    this.ctx = context;

    this.stageElement.appendChild(this.canvasElement);
    this.preloadSprites();
    this.bindInputEvents();
  }

  /** Renders a complete 1280x720 frame and advances visual sprite-sheet timers. */
  public render(state: GameState, dt = 0): void {
    this.updateVisualTimers(state, dt);

    const canControlNow = this.isControlAllowed() && state.phase !== 'game_over';
    this.canvasElement.classList.toggle('game-canvas--locked', !canControlNow);

    const ctx = this.ctx;
    const { width, height } = GAME_CONFIG.canvas;
    const activePlayer = state.players[state.activePlayerId];
    const isMatchActive = state.phase !== 'game_over';
    const isHoldingWeapon = isMatchActive && state.phase !== 'flying';
    const isPowerArmed = isHoldingWeapon && state.activeTurnBuff === 'powerAttack';
    const isDoubleArmed = isHoldingWeapon && state.activeTurnBuff === 'doubleShot';

    ctx.clearRect(0, 0, width, height);

    ctx.save();
    if (this.shakeRemainingSec > 0 && this.shakeMagnitude > 0) {
      const progress = this.shakeRemainingSec / Math.max(0.01, this.shakeDurationSec);
      const amp = this.shakeMagnitude * progress;
      const offsetX = Math.sin(this.elapsedSec * 92) * amp;
      const offsetY = Math.cos(this.elapsedSec * 116) * amp * 0.7;
      ctx.translate(offsetX, offsetY);
    }

    this.drawBackdrop(ctx);
    this.drawWindStreaks(ctx, state.windLevel);
    this.drawObstacle(ctx, state);

    this.drawPlayer(
      ctx,
      state,
      state.players.p1,
      isHoldingWeapon && state.activePlayerId === 'p1',
      isPowerArmed,
      isDoubleArmed,
    );
    this.drawPlayer(
      ctx,
      state,
      state.players.p2,
      isHoldingWeapon && state.activePlayerId === 'p2',
      isPowerArmed,
      isDoubleArmed,
    );

    if (isMatchActive) {
      this.drawLaunchDirectionNotch(ctx, activePlayer, state.phase === 'charging');

      if (state.phase === 'idle') {
        this.drawTurnIndicator(ctx, activePlayer);
      }

      if (state.phase === 'charging') {
        this.drawChargeBar(ctx, activePlayer, state.chargePower);
      }
    }

    if (state.projectiles.length > 0) {
      this.drawProjectiles(ctx, state.projectiles);
    }

    if (this.particles.length > 0) {
      this.drawParticles(ctx);
    }

    ctx.restore();

    this.drawEmojiBubbles(ctx, state);

    if (state.lastFeedback) {
      this.drawFeedback(ctx, state);
    }
  }

  /** Displays an animated OpenMoji speech bubble above the specified player's character. */
  public showEmojiReaction(playerId: PlayerId, emojiId: EmojiReactionId): void {
    this.emojiBubbles[playerId] = {
      emojiId,
      elapsedSec: 0,
      durationSec: GAME_CONFIG.chat.emojiBubbleDurationSec,
    };
  }

  /** Clears active character emoji bubbles when leaving an online match. */
  public clearEmojiReactions(): void {
    this.emojiBubbles.p1 = null;
    this.emojiBubbles.p2 = null;
  }

  private preloadSprites(): void {
    const urls = [
      GAME_CONFIG.environment.backgroundUrl,
      GAME_CONFIG.obstacle.sprite.url,
      GAME_CONFIG.players.p1.sprite.url,
      GAME_CONFIG.players.p2.sprite.url,
      GAME_CONFIG.weapon.sprites.orange.url,
      GAME_CONFIG.weapon.sprites.fish.url,
      ...GAME_CONFIG.chat.emojis.map((emoji) => emoji.url),
    ];

    for (const url of urls) {
      if (this.imageCache.has(url)) {
        continue;
      }
      const image = new Image();
      const entry: CachedImage = { image, loaded: false, failed: false };
      image.addEventListener('load', () => {
        entry.loaded = true;
      });
      image.addEventListener('error', () => {
        entry.failed = true;
      });
      image.src = url;
      this.imageCache.set(url, entry);
    }
  }

  private getLoadedImage(url: string): HTMLImageElement | null {
    const entry = this.imageCache.get(url);
    if (!entry || entry.failed || !entry.loaded || entry.image.naturalWidth <= 0) {
      return null;
    }
    return entry.image;
  }

  private updateVisualTimers(state: GameState, dt: number): void {
    const safeDt = Math.max(0, dt);
    this.elapsedSec += safeDt;

    for (const id of ['p1', 'p2'] as const) {
      this.throwAnimSec[id] = Math.max(0, this.throwAnimSec[id] - safeDt);
      this.hurtAnimSec[id] = Math.max(0, this.hurtAnimSec[id] - safeDt);
      const bubble = this.emojiBubbles[id];
      if (bubble) {
        bubble.elapsedSec += safeDt;
        if (bubble.elapsedSec >= bubble.durationSec) {
          this.emojiBubbles[id] = null;
        }
      }
    }
    this.shakeRemainingSec = Math.max(0, this.shakeRemainingSec - safeDt);
    this.stepParticles(safeDt);

    const currentPendingShots = state.pendingVolley?.remainingShots ?? 0;

    // Reset transient animation timers on match restart.
    if (state.shotCount < this.lastObservedShotCount) {
      this.throwAnimSec.p1 = 0;
      this.throwAnimSec.p2 = 0;
      this.hurtAnimSec.p1 = 0;
      this.hurtAnimSec.p2 = 0;
      this.shakeRemainingSec = 0;
      this.particles = [];
    } else if (state.shotCount > this.lastObservedShotCount) {
      this.throwAnimSec[state.activePlayerId] =
        GAME_CONFIG.characterAnimations.throw.durationSec ?? 0.35;
    } else if (
      currentPendingShots < this.lastObservedPendingShots &&
      state.projectiles.length > 0
    ) {
      // Re-trigger throw pose when Double Shot spawns its follow-up projectile.
      this.throwAnimSec[state.activePlayerId] =
        GAME_CONFIG.characterAnimations.throw.durationSec ?? 0.35;
    }
    this.lastObservedShotCount = state.shotCount;
    this.lastObservedPendingShots = currentPendingShots;

    if (state.lastFeedback !== this.lastObservedFeedback) {
      this.lastObservedFeedback = state.lastFeedback;
      if (state.lastFeedback) {
        this.spawnFeedbackVisuals(state.lastFeedback);
      }
    }

    for (const id of ['p1', 'p2'] as const) {
      const currentHp = state.players[id].hp;
      if (currentHp < this.lastObservedHp[id]) {
        this.hurtAnimSec[id] = GAME_CONFIG.characterAnimations.hurt.durationSec ?? 0.45;
      }
      this.lastObservedHp[id] = currentHp;
    }
  }

  private spawnFeedbackVisuals(feedback: FeedbackState): void {
    const point = feedback.impactPoint;
    if (!point) {
      return;
    }

    if (feedback.outcome === 'hit_target') {
      const isCrit = feedback.hitZone === 'head' || feedback.isPowerShot;
      this.shakeMagnitude = isCrit ? 5.5 : feedback.hitZone === 'limb' ? 2.0 : 3.2;
      this.shakeDurationSec = isCrit ? 0.24 : 0.16;
      this.shakeRemainingSec = this.shakeDurationSec;

      const count = isCrit ? 18 : 12;
      const palette =
        feedback.hitZone === 'head'
          ? ['#ef4444', '#fbbf24', '#fef08a']
          : feedback.hitZone === 'limb'
            ? ['#38bdf8', '#bae6fd', '#fbbf24']
            : ['#fb923c', '#facc15', '#ffffff'];

      for (let i = 0; i < count; i += 1) {
        const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.35;
        const speed = 75 + Math.random() * (isCrit ? 165 : 115);
        const life = 0.32 + Math.random() * 0.28;
        this.particles.push({
          x: point.x,
          y: point.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 45,
          radius: 2.5 + Math.random() * (isCrit ? 3.5 : 2.5),
          color: palette[i % palette.length],
          lifeSec: life,
          maxLifeSec: life,
          gravity: 340,
        });
      }
      return;
    }

    if (feedback.outcome === 'healed') {
      const palette = ['#34d399', '#6ee7b7', '#d1fae5'];
      for (let i = 0; i < 14; i += 1) {
        const life = 0.55 + Math.random() * 0.35;
        this.particles.push({
          x: point.x + (Math.random() - 0.5) * 64,
          y: point.y + 42 + (Math.random() - 0.5) * 24,
          vx: (Math.random() - 0.5) * 26,
          vy: -(48 + Math.random() * 56),
          radius: 2.5 + Math.random() * 2.5,
          color: palette[i % palette.length],
          lifeSec: life,
          maxLifeSec: life,
          gravity: -25,
        });
      }
      return;
    }

    if (feedback.outcome === 'hit_obstacle' || feedback.outcome === 'hit_ground') {
      const palette = ['#f3d59b', '#e2b96f', '#c99a52'];
      for (let i = 0; i < 9; i += 1) {
        const angle = -Math.PI * (0.15 + Math.random() * 0.7);
        const speed = 45 + Math.random() * 85;
        const life = 0.28 + Math.random() * 0.22;
        this.particles.push({
          x: point.x,
          y: point.y,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed,
          radius: 2.5 + Math.random() * 2.8,
          color: palette[i % palette.length],
          lifeSec: life,
          maxLifeSec: life,
          gravity: 260,
        });
      }
    }
  }

  private stepParticles(dt: number): void {
    if (this.particles.length === 0 || dt <= 0) {
      return;
    }
    const next: VisualParticle[] = [];
    for (const p of this.particles) {
      p.lifeSec -= dt;
      if (p.lifeSec <= 0) {
        continue;
      }
      p.vy += p.gravity * dt;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      next.push(p);
    }
    this.particles = next;
  }

  private drawParticles(ctx: CanvasRenderingContext2D): void {
    ctx.save();
    for (const p of this.particles) {
      const ratio = Math.max(0, p.lifeSec / p.maxLifeSec);
      ctx.globalAlpha = ratio * 0.92;
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.radius * (0.45 + 0.55 * ratio), 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawWindStreaks(ctx: CanvasRenderingContext2D, windLevel: number): void {
    const absWind = Math.abs(windLevel);
    if (absWind === 0) {
      return;
    }

    const { width } = GAME_CONFIG.canvas;
    const dir = windLevel > 0 ? 1 : -1;
    const count = Math.min(9, 2 + Math.ceil(absWind * 0.7));
    const speed = (65 + absWind * 28) * dir;
    const span = width + 220;

    ctx.save();
    ctx.lineCap = 'round';
    ctx.lineWidth = 2;
    for (let i = 0; i < count; i += 1) {
      const length = 36 + (i % 3) * 18 + absWind * 3;
      const rawX = (i * 197 + this.elapsedSec * speed) % span;
      const x = ((rawX + span) % span) - 110;
      const y = 112 + ((i * 53) % 190) + Math.sin(this.elapsedSec * 2 + i) * 5;
      const alpha = 0.1 + (absWind / 10) * 0.18;

      const grad = ctx.createLinearGradient(x, y, x + length * dir, y);
      grad.addColorStop(0, 'rgba(255, 255, 255, 0)');
      grad.addColorStop(0.5, `rgba(255, 255, 255, ${alpha.toFixed(3)})`);
      grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
      ctx.strokeStyle = grad;

      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(x + length * dir, y);
      ctx.stroke();
    }
    ctx.restore();
  }

  private resolveCharacterClip(state: GameState, player: PlayerState): CharacterClipName {
    if (player.hp <= 0) {
      return 'hurt';
    }
    if (state.phase === 'game_over' && state.winnerId === player.id) {
      return 'victory';
    }
    if (this.hurtAnimSec[player.id] > 0) {
      return 'hurt';
    }
    if (this.throwAnimSec[player.id] > 0) {
      return 'throw';
    }
    if (state.phase === 'charging' && state.activePlayerId === player.id) {
      return 'charge';
    }
    return 'idle';
  }

  private getFrameIndex(clip: AnimationClipConfig, phaseOffsetSec = 0): number {
    if (clip.frames.length <= 1) {
      return clip.frames[0] ?? 0;
    }
    const step = Math.floor((this.elapsedSec + phaseOffsetSec) * clip.fps);
    return clip.frames[step % clip.frames.length];
  }

  /** Clears any held pointer or keyboard charge input without firing a release. */
  public resetInputState(): void {
    if (this.activePointerId !== null) {
      if (this.canvasElement.hasPointerCapture(this.activePointerId)) {
        this.canvasElement.releasePointerCapture(this.activePointerId);
      }
      this.activePointerId = null;
    }
    this.isSpaceHeld = false;
  }

  private isControlAllowed(): boolean {
    return this.handlers.canControl ? this.handlers.canControl() : true;
  }

  private bindInputEvents(): void {
    this.canvasElement.addEventListener('pointerdown', (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') {
        return;
      }
      if (
        document.activeElement instanceof HTMLElement &&
        document.activeElement !== this.canvasElement
      ) {
        document.activeElement.blur();
      }
      if (!this.isControlAllowed()) {
        return;
      }
      event.preventDefault();
      this.activePointerId = event.pointerId;
      this.canvasElement.setPointerCapture(event.pointerId);
      this.handlers.onStartCharge();
    });

    const endPointerCharge = (event: PointerEvent): void => {
      if (this.activePointerId !== event.pointerId) {
        return;
      }
      this.activePointerId = null;
      if (this.canvasElement.hasPointerCapture(event.pointerId)) {
        this.canvasElement.releasePointerCapture(event.pointerId);
      }
      this.handlers.onReleaseCharge();
    };

    this.canvasElement.addEventListener('pointerup', endPointerCharge);
    this.canvasElement.addEventListener('pointercancel', endPointerCharge);

    window.addEventListener('keydown', (event: KeyboardEvent) => {
      if (event.code !== 'Space' || event.repeat || this.isSpaceHeld) {
        return;
      }
      if (
        event.target instanceof Element &&
        event.target.closest('button, input, textarea, [contenteditable="true"]')
      ) {
        return;
      }
      if (!this.isControlAllowed()) {
        return;
      }
      event.preventDefault();
      this.isSpaceHeld = true;
      this.handlers.onStartCharge();
    });

    window.addEventListener('keyup', (event: KeyboardEvent) => {
      if (event.code !== 'Space' || !this.isSpaceHeld) {
        return;
      }
      event.preventDefault();
      this.isSpaceHeld = false;
      this.handlers.onReleaseCharge();
    });

    window.addEventListener('blur', () => {
      if (this.isSpaceHeld || this.activePointerId !== null) {
        this.isSpaceHeld = false;
        this.activePointerId = null;
        this.handlers.onReleaseCharge();
      }
    });
  }

  private drawBackdrop(ctx: CanvasRenderingContext2D): void {
    const { width, height } = GAME_CONFIG.canvas;
    const bgImage = this.getLoadedImage(GAME_CONFIG.environment.backgroundUrl);

    if (bgImage) {
      ctx.drawImage(bgImage, 0, 0, width, height);
      return;
    }

    this.drawBackdropFallback(ctx);
  }

  private drawBackdropFallback(ctx: CanvasRenderingContext2D): void {
    const { width, height, groundY } = GAME_CONFIG.canvas;
    const env = GAME_CONFIG.environment;

    // Vivid azure sky gradient for clear figure-ground contrast.
    const skyGradient = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGradient.addColorStop(0, env.skyTopColor);
    skyGradient.addColorStop(1, env.skyBottomColor);
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, width, groundY);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.72)';
    this.drawCloud(ctx, 260, 145, 1.0);
    this.drawCloud(ctx, 690, 120, 1.12);
    this.drawCloud(ctx, 1020, 165, 0.85);

    // Deep blue sea band behind the center/right coastal shore so the white seal pops cleanly.
    const seaY = 475;
    ctx.fillStyle = env.seaColor;
    ctx.fillRect(320, seaY, width - 320, groundY - seaY);

    // Sandy beach ground strip across the stage.
    ctx.fillStyle = env.groundBodyColor;
    ctx.fillRect(0, groundY - 12, width, height - (groundY - 12));
    ctx.fillStyle = env.sandColor;
    ctx.fillRect(0, groundY - 56, width, 54);

    // Left wooden boardwalk platform under P1.
    ctx.fillStyle = env.boardwalkColor;
    ctx.fillRect(0, groundY - 64, 430, 52);
    ctx.strokeStyle = '#6b4c2e';
    ctx.lineWidth = 2;
    ctx.strokeRect(0, groundY - 64, 430, 52);

    ctx.strokeStyle = env.groundLineColor;
    ctx.lineWidth = 3;
    ctx.beginPath();
    ctx.moveTo(0, groundY);
    ctx.lineTo(width, groundY);
    ctx.stroke();
  }

  private drawCloud(ctx: CanvasRenderingContext2D, x: number, y: number, scale: number): void {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);
    ctx.beginPath();
    ctx.arc(0, 0, 26, 0, Math.PI * 2);
    ctx.arc(28, -8, 32, 0, Math.PI * 2);
    ctx.arc(60, 0, 24, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawGroundShadow(
    ctx: CanvasRenderingContext2D,
    centerX: number,
    contactY: number,
    radiusX: number,
    radiusY: number,
    surface: 'wood' | 'sand',
  ): void {
    ctx.save();
    ctx.translate(centerX, contactY);
    ctx.scale(radiusX, radiusY);

    const gradient = ctx.createRadialGradient(0, 0, 0, 0, 0, 1);
    if (surface === 'wood') {
      gradient.addColorStop(0, 'rgba(38, 24, 12, 0.44)');
      gradient.addColorStop(0.55, 'rgba(38, 24, 12, 0.2)');
      gradient.addColorStop(1, 'rgba(38, 24, 12, 0)');
    } else {
      gradient.addColorStop(0, 'rgba(122, 86, 38, 0.4)');
      gradient.addColorStop(0.55, 'rgba(122, 86, 38, 0.16)');
      gradient.addColorStop(1, 'rgba(122, 86, 38, 0)');
    }

    ctx.fillStyle = gradient;
    ctx.beginPath();
    ctx.arc(0, 0, 1, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  }

  private drawObstacle(ctx: CanvasRenderingContext2D, state: GameState): void {
    const { x, y, width, height } = state.obstacle;
    const obsConfig = GAME_CONFIG.obstacle;
    const centerX = x + width / 2;
    const bottomY = y + height;

    this.drawGroundShadow(
      ctx,
      centerX,
      bottomY + obsConfig.sprite.offsetY - 3,
      obsConfig.sprite.drawSize * 0.49,
      10,
      'sand',
    );

    const castleImg = this.getLoadedImage(obsConfig.sprite.url);
    if (castleImg) {
      const size = obsConfig.sprite.drawSize;
      ctx.drawImage(
        castleImg,
        centerX - size / 2,
        bottomY + obsConfig.sprite.offsetY - size,
        size,
        size,
      );
      return;
    }

    this.drawSandcastleFallback(ctx, x, y, width, height);
  }

  private drawSandcastleFallback(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
  ): void {
    const obs = GAME_CONFIG.obstacle;
    ctx.save();

    // Central keep tower.
    const keepW = width * 0.56;
    const keepX = x + (width - keepW) / 2;
    ctx.fillStyle = obs.sandColor;
    ctx.strokeStyle = obs.strokeColor;
    ctx.lineWidth = 2.5;
    this.fillRoundedRect(ctx, keepX, y + 20, keepW, height - 20, 6);
    this.strokeRoundedRect(ctx, keepX, y + 20, keepW, height - 20, 6);

    // Side turrets.
    const turretW = width * 0.28;
    const turretH = height * 0.64;
    ctx.fillStyle = obs.sandShadeColor;
    this.fillRoundedRect(ctx, x, y + height - turretH, turretW, turretH, 5);
    this.strokeRoundedRect(ctx, x, y + height - turretH, turretW, turretH, 5);
    this.fillRoundedRect(ctx, x + width - turretW, y + height - turretH, turretW, turretH, 5);
    this.strokeRoundedRect(ctx, x + width - turretW, y + height - turretH, turretW, turretH, 5);

    // Small arched wooden door.
    ctx.fillStyle = '#7c4d25';
    this.fillRoundedRect(ctx, x + width / 2 - 12, y + height - 34, 24, 34, 10);

    // Red pennant flag at top spire.
    const poleX = x + width / 2;
    ctx.strokeStyle = obs.strokeColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(poleX, y + 20);
    ctx.lineTo(poleX, y);
    ctx.stroke();

    ctx.fillStyle = obs.flagColor;
    ctx.beginPath();
    ctx.moveTo(poleX, y);
    ctx.lineTo(poleX + 20, y + 7);
    ctx.lineTo(poleX, y + 14);
    ctx.closePath();
    ctx.fill();

    ctx.restore();
  }

  private drawPlayer(
    ctx: CanvasRenderingContext2D,
    state: GameState,
    player: PlayerState,
    showHeldWeapon: boolean,
    isPowerArmed: boolean,
    isDoubleArmed: boolean,
  ): void {
    const config = GAME_CONFIG.players[player.id];
    const centerX = player.hitbox.x + player.hitbox.width / 2;
    const bottomY = player.hitbox.y + player.hitbox.height;
    const defeated = player.hp <= 0;

    if (player.id === 'p1') {
      this.drawGroundShadow(ctx, centerX, bottomY - 3, 42, 6, 'wood');
    } else {
      this.drawGroundShadow(ctx, centerX, bottomY - 5, 58, 7, 'sand');
    }

    const sheetImg = this.getLoadedImage(config.sprite.url);
    if (sheetImg) {
      const clipName = this.resolveCharacterClip(state, player);
      const clip = GAME_CONFIG.characterAnimations[clipName];
      const phaseOffset = player.id === 'p2' ? 0.45 : 0;
      const frameIndex = this.getFrameIndex(clip, phaseOffset);

      ctx.save();
      if (defeated) {
        ctx.globalAlpha = 0.6;
      }

      this.drawSpriteSheetFrame(
        ctx,
        sheetImg,
        config.sprite,
        frameIndex,
        centerX,
        bottomY + config.sprite.offsetY,
        config.sprite.drawSize,
        config.sprite.drawSize,
        'bottom',
        config.sprite.flipX,
        defeated ? player.facing * -0.1 : 0,
      );

      ctx.restore();

      if (showHeldWeapon) {
        this.drawHeldWeapon(ctx, player, isPowerArmed, isDoubleArmed);
      }
      return;
    }

    // Geometric fallback when sprite sheet has not loaded or failed to load.
    if (player.id === 'p1') {
      this.drawCapybaraFallback(ctx, player, showHeldWeapon, isPowerArmed, isDoubleArmed, defeated);
    } else {
      this.drawSealFallback(ctx, player, showHeldWeapon, isPowerArmed, isDoubleArmed, defeated);
    }
  }

  private drawSpriteSheetFrame(
    ctx: CanvasRenderingContext2D,
    image: HTMLImageElement,
    sheet: SpriteSheetConfig,
    frameIndex: number,
    anchorX: number,
    anchorY: number,
    drawWidth: number,
    drawHeight: number,
    anchor: 'bottom' | 'center',
    flipX = false,
    rotationRad = 0,
    flipY = false,
  ): void {
    const col = frameIndex % sheet.columns;
    const row = Math.floor(frameIndex / sheet.columns);
    const sx = col * sheet.frameWidth;
    const sy = row * sheet.frameHeight;

    ctx.save();
    ctx.translate(anchorX, anchor === 'bottom' ? anchorY - drawHeight / 2 : anchorY);
    if (rotationRad !== 0) {
      ctx.rotate(rotationRad);
    }
    if (flipX || flipY) {
      ctx.scale(flipX ? -1 : 1, flipY ? -1 : 1);
    }
    ctx.drawImage(
      image,
      sx,
      sy,
      sheet.frameWidth,
      sheet.frameHeight,
      -drawWidth / 2,
      -drawHeight / 2,
      drawWidth,
      drawHeight,
    );
    ctx.restore();
  }

  private drawCapybaraFallback(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    showHeldWeapon: boolean,
    isPowerArmed: boolean,
    isDoubleArmed: boolean,
    defeated: boolean,
  ): void {
    const { x, y, width, height } = player.hitbox;
    const colors = GAME_CONFIG.players.p1.visual;

    ctx.save();
    if (defeated) {
      ctx.globalAlpha = 0.55;
    }

    ctx.fillStyle = colors.accentColor;
    this.fillRoundedRect(ctx, x + 10, y + height - 14, 18, 14, 5);
    this.fillRoundedRect(ctx, x + width - 28, y + height - 14, 18, 14, 5);

    ctx.fillStyle = colors.primaryColor;
    this.fillRoundedRect(ctx, x + 4, y + 18, width - 10, height - 28, 18);

    ctx.fillStyle = colors.secondaryColor;
    this.fillRoundedRect(ctx, x + width - 30, y + 8, 30, 34, 10);

    ctx.fillStyle = colors.accentColor;
    ctx.beginPath();
    ctx.arc(x + width - 34, y + 14, 8, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.eyeColor;
    if (defeated) {
      ctx.strokeStyle = colors.eyeColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + width - 23, y + 16);
      ctx.lineTo(x + width - 15, y + 24);
      ctx.moveTo(x + width - 15, y + 16);
      ctx.lineTo(x + width - 23, y + 24);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x + width - 19, y + 20, 3.2, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.fillRect(x + width - 8, y + 26, 4, 2.5);

    if (showHeldWeapon) {
      this.drawHeldWeapon(ctx, player, isPowerArmed, isDoubleArmed);
    }

    ctx.restore();
  }

  private drawSealFallback(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    showHeldWeapon: boolean,
    isPowerArmed: boolean,
    isDoubleArmed: boolean,
    defeated: boolean,
  ): void {
    const { x, y, width, height } = player.hitbox;
    const colors = GAME_CONFIG.players.p2.visual;

    ctx.save();
    if (defeated) {
      ctx.globalAlpha = 0.55;
    }

    ctx.fillStyle = colors.secondaryColor;
    ctx.strokeStyle = '#475569';
    ctx.lineWidth = 2.2;
    ctx.beginPath();
    ctx.moveTo(x + width - 10, y + height - 24);
    ctx.lineTo(x + width + 12, y + height - 36);
    ctx.lineTo(x + width + 8, y + height - 8);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = colors.primaryColor;
    this.fillRoundedRect(ctx, x + 4, y + 14, width - 8, height - 16, 28);
    this.strokeRoundedRect(ctx, x + 4, y + 14, width - 8, height - 16, 28);

    ctx.fillStyle = colors.accentColor;
    this.fillRoundedRect(ctx, x + 28, y + 20, 38, 22, 11);

    ctx.fillStyle = colors.secondaryColor;
    this.fillRoundedRect(ctx, x + 22, y + height - 16, 26, 14, 7);

    ctx.fillStyle = colors.eyeColor;
    if (defeated) {
      ctx.strokeStyle = colors.eyeColor;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x + 16, y + 26);
      ctx.lineTo(x + 24, y + 34);
      ctx.moveTo(x + 24, y + 26);
      ctx.lineTo(x + 16, y + 34);
      ctx.stroke();
    } else {
      ctx.beginPath();
      ctx.arc(x + 20, y + 30, 3.8, 0, Math.PI * 2);
      ctx.fill();
    }

    ctx.beginPath();
    ctx.arc(x + 8, y + 37, 3.2, 0, Math.PI * 2);
    ctx.fill();

    if (showHeldWeapon) {
      this.drawHeldWeapon(ctx, player, isPowerArmed, isDoubleArmed);
    }

    ctx.restore();
  }

  private drawHeldWeapon(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    isPowerArmed: boolean,
    isDoubleArmed: boolean,
  ): void {
    const config = GAME_CONFIG.players[player.id];
    const heldX = player.hitbox.x + config.heldWeaponOffset.x;
    const heldY = player.hitbox.y + config.heldWeaponOffset.y;
    const surface: 'wood' | 'sand' = player.id === 'p1' ? 'wood' : 'sand';
    const heldRadius = GAME_CONFIG.weapon.radius * 0.76;
    const defaultAngle = player.facing === 1 ? 0 : Math.PI;
    const shadowOffsetY = player.weaponId === 'orange' ? 11 : 6;
    const shadowRx = player.weaponId === 'orange' ? 12 : 16;

    if (isDoubleArmed) {
      const secondX = heldX + player.facing * 18;
      const secondY = heldY - (player.weaponId === 'orange' ? 3 : 8);
      this.drawGroundShadow(ctx, secondX, secondY + shadowOffsetY, shadowRx * 0.88, 3.2, surface);
      this.drawWeapon(
        ctx,
        player.weaponId,
        secondX,
        secondY,
        heldRadius * 0.86,
        defaultAngle,
        false,
        player.facing,
        true,
      );
    }

    this.drawGroundShadow(ctx, heldX, heldY + shadowOffsetY, shadowRx, 3.5, surface);
    this.drawWeapon(
      ctx,
      player.weaponId,
      heldX,
      heldY,
      heldRadius,
      defaultAngle,
      isPowerArmed,
      player.facing,
      true,
    );
  }

  private drawTurnIndicator(ctx: CanvasRenderingContext2D, player: PlayerState): void {
    const centerX = player.hitbox.x + player.hitbox.width / 2;
    const bobOffset = Math.sin(this.elapsedSec * 4.5) * 3;
    const tipY = player.hitbox.y - 28 + bobOffset;

    ctx.save();
    ctx.fillStyle = player.id === 'p1' ? '#f59e0b' : '#38bdf8';
    ctx.strokeStyle = '#0f172a';
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.moveTo(centerX, tipY);
    ctx.lineTo(centerX - 11, tipY - 15);
    ctx.lineTo(centerX + 11, tipY - 15);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();
    ctx.restore();
  }

  private drawLaunchDirectionNotch(
    ctx: CanvasRenderingContext2D,
    player: PlayerState,
    isCharging: boolean,
  ): void {
    const rad = (GAME_CONFIG.physics.fixedLaunchAngleDeg * Math.PI) / 180;
    const dx = player.facing * Math.cos(rad);
    const dy = -Math.sin(rad);
    const startX = player.muzzle.x + player.facing * 12;
    const startY = player.muzzle.y - 10;

    ctx.save();
    for (let i = 0; i < 3; i += 1) {
      const dist = i * 14;
      const alpha = (isCharging ? 0.94 : 0.72) * (1 - i * 0.22);
      const radius = (isCharging ? 3.8 : 3.0) - i * 0.55;
      ctx.fillStyle = `rgba(255, 255, 255, ${alpha.toFixed(2)})`;
      ctx.beginPath();
      ctx.arc(startX + dx * dist, startY + dy * dist, radius, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.restore();
  }

  private drawChargeBar(ctx: CanvasRenderingContext2D, player: PlayerState, power: number): void {
    const barWidth = 104;
    const barHeight = 16;
    const barX = player.hitbox.x + (player.hitbox.width - barWidth) / 2;
    const barY = player.hitbox.y - 48;
    const hudCopy = useLanguage().target().hud;

    ctx.save();
    ctx.fillStyle = 'rgba(19, 24, 32, 0.86)';
    this.fillRoundedRect(ctx, barX - 3, barY - 3, barWidth + 6, barHeight + 6, 8);
    if (power >= 0.85) {
      const pulse = 0.55 + 0.45 * Math.sin(this.elapsedSec * 16);
      ctx.strokeStyle = `rgba(251, 146, 60, ${pulse.toFixed(2)})`;
      ctx.lineWidth = 2;
      this.strokeRoundedRect(ctx, barX - 4, barY - 4, barWidth + 8, barHeight + 8, 9);
    }

    const fillGradient = ctx.createLinearGradient(barX, 0, barX + barWidth, 0);
    fillGradient.addColorStop(0, '#4ade80');
    fillGradient.addColorStop(0.55, '#facc15');
    fillGradient.addColorStop(1, '#ef4444');
    ctx.fillStyle = fillGradient;

    const filledWidth = Math.max(0, barWidth * power);
    if (filledWidth > 0) {
      this.fillRoundedRect(ctx, barX, barY, filledWidth, barHeight, 5);
    }

    const label = formatMessage(hudCopy.powerReadoutTemplate, {
      label: hudCopy.power,
      pct: Math.round(power * 100),
    });
    ctx.font = 'bold 13px "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif';
    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'bottom';
    ctx.fillText(label, barX + barWidth / 2, barY - 6);
    ctx.restore();
  }

  private drawProjectiles(
    ctx: CanvasRenderingContext2D,
    projectiles: readonly ActiveProjectile[],
  ): void {
    for (const projectile of projectiles) {
      ctx.save();
      const trailLength = projectile.trail.length;
      for (let i = 0; i < trailLength; i += 1) {
        const point = projectile.trail[i];
        const progress = (i + 1) / trailLength;
        ctx.fillStyle = projectile.isPowerShot
          ? GAME_CONFIG.weapon.powerTrailColor
          : `rgba(255, 255, 255, ${progress * 0.48})`;
        if (projectile.isPowerShot) {
          ctx.globalAlpha = progress * 0.72;
        }
        ctx.beginPath();
        ctx.arc(point.x, point.y, 2.5 + progress * (projectile.isPowerShot ? 4.5 : 3), 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      const angleRad = Math.atan2(projectile.vy, projectile.vx);
      const facing: FacingDirection = projectile.vx >= 0 ? 1 : -1;
      this.drawWeapon(
        ctx,
        projectile.weaponId,
        projectile.x,
        projectile.y,
        projectile.radius,
        angleRad,
        projectile.isPowerShot,
        facing,
        false,
      );
      ctx.restore();
    }
  }

  private drawWeapon(
    ctx: CanvasRenderingContext2D,
    weaponId: WeaponId,
    x: number,
    y: number,
    radius: number,
    angleRad: number,
    isPowerShot: boolean,
    facing: FacingDirection,
    isHeld: boolean,
  ): void {
    const spriteConfig = GAME_CONFIG.weapon.sprites[weaponId];
    const spriteImg = this.getLoadedImage(spriteConfig.url);

    if (isPowerShot) {
      this.drawPowerAura(ctx, x, y, radius);
    }

    if (spriteImg) {
      const clip = isPowerShot
        ? GAME_CONFIG.weapon.animations.power
        : GAME_CONFIG.weapon.animations.normal;
      const frameIndex = isHeld && !isPowerShot ? clip.frames[0] : this.getFrameIndex(clip);
      const baseSize = isHeld ? spriteConfig.heldDrawSize : spriteConfig.flightDrawSize;
      const drawSize = isPowerShot ? baseSize * spriteConfig.powerDrawScale : baseSize;

      if (weaponId === 'fish') {
        const flipY =
          Math.cos(angleRad) < 0 || (Math.abs(Math.cos(angleRad)) < 1e-6 && facing === -1);
        this.drawSpriteSheetFrame(
          ctx,
          spriteImg,
          spriteConfig,
          frameIndex,
          x,
          y,
          drawSize,
          drawSize,
          'center',
          false,
          angleRad,
          flipY,
        );
        return;
      }

      // Orange sprite sheet already bakes 90-degree clockwise rotation across its 4 frames.
      this.drawSpriteSheetFrame(
        ctx,
        spriteImg,
        spriteConfig,
        frameIndex,
        x,
        y,
        drawSize,
        drawSize,
        'center',
      );
      return;
    }

    // Geometric fallback when weapon sprite sheet is unavailable.
    if (weaponId === 'fish') {
      this.drawSmallFishFallback(ctx, x, y, radius, angleRad, facing);
      return;
    }
    this.drawOrangeFallback(ctx, x, y, radius);
  }

  private drawPowerAura(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
    ctx.save();
    ctx.fillStyle = GAME_CONFIG.weapon.powerAuraColor;
    ctx.beginPath();
    ctx.arc(x, y, radius * GAME_CONFIG.weapon.powerAuraRadiusScale, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = GAME_CONFIG.weapon.powerAuraCoreColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, radius * 1.18, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  private drawOrangeFallback(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
  ): void {
    const colors = GAME_CONFIG.weapon.visuals.orange;

    ctx.fillStyle = colors.fillColor;
    ctx.strokeStyle = colors.strokeColor;
    ctx.lineWidth = 2.5;
    ctx.beginPath();
    ctx.arc(x, y, radius, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
    ctx.beginPath();
    ctx.arc(x - radius * 0.3, y - radius * 0.3, radius * 0.28, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.leafColor;
    ctx.beginPath();
    ctx.ellipse(x + 2, y - radius + 1, radius * 0.35, radius * 0.18, -0.35, 0, Math.PI * 2);
    ctx.fill();
  }

  private drawSmallFishFallback(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    radius: number,
    angleRad: number,
    facing: FacingDirection,
  ): void {
    const colors = GAME_CONFIG.weapon.visuals.fish;

    ctx.save();
    ctx.translate(x, y);
    ctx.rotate(angleRad);
    if (Math.cos(angleRad) < 0 || (Math.abs(Math.cos(angleRad)) < 1e-6 && facing === -1)) {
      ctx.scale(1, -1);
    }

    ctx.fillStyle = colors.finColor;
    ctx.strokeStyle = colors.strokeColor;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.moveTo(-radius * 0.6, 0);
    ctx.lineTo(-radius * 1.25, -radius * 0.56);
    ctx.lineTo(-radius * 1.05, 0);
    ctx.lineTo(-radius * 1.25, radius * 0.56);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.beginPath();
    ctx.moveTo(-radius * 0.25, -radius * 0.5);
    ctx.lineTo(radius * 0.15, -radius * 0.92);
    ctx.lineTo(radius * 0.3, -radius * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = colors.bodyColor;
    ctx.beginPath();
    ctx.ellipse(radius * 0.08, 0, radius * 0.95, radius * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = colors.bellyColor;
    ctx.beginPath();
    ctx.ellipse(radius * 0.12, radius * 0.16, radius * 0.65, radius * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = '#ffffff';
    ctx.beginPath();
    ctx.arc(radius * 0.55, -radius * 0.12, radius * 0.18, 0, Math.PI * 2);
    ctx.fill();

    ctx.fillStyle = colors.eyeColor;
    ctx.beginPath();
    ctx.arc(radius * 0.59, -radius * 0.12, radius * 0.09, 0, Math.PI * 2);
    ctx.fill();

    ctx.restore();
  }

  private drawEmojiBubbles(ctx: CanvasRenderingContext2D, state: GameState): void {
    for (const playerId of ['p1', 'p2'] as const) {
      const bubble = this.emojiBubbles[playerId];
      if (!bubble) {
        continue;
      }

      const player = state.players[playerId];
      const centerX = player.hitbox.x + player.hitbox.width / 2;
      const t = bubble.elapsedSec;
      const remaining = Math.max(0, bubble.durationSec - t);
      const alpha = Math.max(0, Math.min(1, t / 0.14, remaining / 0.42));

      let scale = 1;
      if (t < 0.14) {
        scale = 0.65 + (t / 0.14) * 0.47;
      } else if (t < 0.24) {
        scale = 1.12 - ((t - 0.14) / 0.1) * 0.12;
      }

      const floatOffsetY = -10 * Math.min(1, t / Math.max(0.01, bubble.durationSec));
      const bubbleWidth = 86;
      const bubbleHeight = 76;
      const tailHeight = 11;
      const bubbleCenterY = 382 + floatOffsetY;
      const borderColor = playerId === 'p1' ? '#f59e0b' : '#38bdf8';

      ctx.save();
      ctx.globalAlpha = alpha;
      ctx.translate(centerX, bubbleCenterY);
      ctx.scale(scale, scale);

      ctx.shadowColor = 'rgba(15, 23, 42, 0.28)';
      ctx.shadowBlur = 14;
      ctx.shadowOffsetY = 5;

      // Speech bubble body + downward pointer tail.
      ctx.fillStyle = 'rgba(255, 255, 255, 0.96)';
      ctx.strokeStyle = borderColor;
      ctx.lineWidth = 3;

      const left = -bubbleWidth / 2;
      const top = -bubbleHeight / 2;
      const right = bubbleWidth / 2;
      const bottom = bubbleHeight / 2;
      const r = 18;

      ctx.beginPath();
      ctx.moveTo(left + r, top);
      ctx.lineTo(right - r, top);
      ctx.quadraticCurveTo(right, top, right, top + r);
      ctx.lineTo(right, bottom - r);
      ctx.quadraticCurveTo(right, bottom, right - r, bottom);
      ctx.lineTo(10, bottom);
      ctx.lineTo(0, bottom + tailHeight);
      ctx.lineTo(-10, bottom);
      ctx.lineTo(left + r, bottom);
      ctx.quadraticCurveTo(left, bottom, left, bottom - r);
      ctx.lineTo(left, top + r);
      ctx.quadraticCurveTo(left, top, left + r, top);
      ctx.closePath();
      ctx.fill();

      ctx.shadowColor = 'transparent';
      ctx.shadowBlur = 0;
      ctx.shadowOffsetY = 0;
      ctx.stroke();

      const emojiConfig = getEmojiReactionConfig(bubble.emojiId);
      const img = this.getLoadedImage(emojiConfig.url);
      if (img) {
        const iconSize = 54;
        ctx.drawImage(img, -iconSize / 2, -iconSize / 2, iconSize, iconSize);
      } else {
        ctx.font = '42px "Segoe UI Emoji", "Apple Color Emoji", "Noto Color Emoji", sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillStyle = '#0f172a';
        ctx.fillText(emojiConfig.fallback, 0, 2);
      }

      ctx.restore();
    }
  }

  private drawFeedback(ctx: CanvasRenderingContext2D, state: GameState): void {
    const feedback = state.lastFeedback;
    if (!feedback) {
      return;
    }

    const alpha = Math.min(1, feedback.remainingSec / 0.4);
    const copy = useLanguage().target().feedback;

    let message: string;
    let badgeBg: string;

    if (feedback.outcome === 'hit_target') {
      const amount = feedback.amount ?? 0;
      if (feedback.hitZone === 'head') {
        const template = feedback.isPowerShot
          ? copy.powerHeadHitTemplate
          : copy.headHitTemplate;
        message = formatMessage(template, { amount });
        badgeBg = feedback.isPowerShot
          ? 'rgba(185, 28, 28, 0.96)'
          : 'rgba(220, 38, 38, 0.94)';
      } else if (feedback.hitZone === 'limb') {
        const template = feedback.isPowerShot
          ? copy.powerLimbHitTemplate
          : copy.limbHitTemplate;
        message = formatMessage(template, { amount });
        badgeBg = feedback.isPowerShot
          ? 'rgba(234, 88, 12, 0.94)'
          : 'rgba(2, 132, 199, 0.92)';
      } else {
        const template = feedback.isPowerShot ? copy.powerHitTemplate : copy.hitTemplate;
        message = formatMessage(template, { amount });
        badgeBg = feedback.isPowerShot
          ? 'rgba(234, 88, 12, 0.94)'
          : 'rgba(22, 163, 74, 0.92)';
      }
    } else if (feedback.outcome === 'healed') {
      message = formatMessage(copy.healedTemplate, { amount: feedback.amount ?? 0 });
      badgeBg = 'rgba(13, 148, 136, 0.94)';
    } else if (feedback.outcome === 'hit_obstacle') {
      message = copy.blocked;
      badgeBg = 'rgba(217, 119, 6, 0.92)';
    } else {
      message = copy.missed;
      badgeBg = 'rgba(71, 85, 105, 0.9)';
    }

    ctx.save();
    ctx.globalAlpha = alpha;

    if (feedback.impactPoint) {
      ctx.strokeStyle = badgeBg;
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.arc(
        feedback.impactPoint.x,
        feedback.impactPoint.y,
        16 + (1 - alpha) * 20,
        0,
        Math.PI * 2,
      );
      ctx.stroke();
    }

    ctx.font = 'bold 23px "Segoe UI", "PingFang TC", "Microsoft JhengHei", sans-serif';
    const textWidth = ctx.measureText(message).width;
    const badgeWidth = textWidth + 44;
    const badgeHeight = 44;
    const badgeX = (GAME_CONFIG.canvas.width - badgeWidth) / 2;
    const badgeY = 246;

    ctx.fillStyle = badgeBg;
    this.fillRoundedRect(ctx, badgeX, badgeY, badgeWidth, badgeHeight, 22);

    ctx.fillStyle = '#ffffff';
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillText(message, GAME_CONFIG.canvas.width / 2, badgeY + badgeHeight / 2);
    ctx.restore();
  }

  private fillRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): void {
    this.traceRoundedRect(ctx, x, y, width, height, radius);
    ctx.fill();
  }

  private strokeRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): void {
    this.traceRoundedRect(ctx, x, y, width, height, radius);
    ctx.stroke();
  }

  private traceRoundedRect(
    ctx: CanvasRenderingContext2D,
    x: number,
    y: number,
    width: number,
    height: number,
    radius: number,
  ): void {
    const r = Math.min(radius, width / 2, height / 2);
    ctx.beginPath();
    ctx.moveTo(x + r, y);
    ctx.lineTo(x + width - r, y);
    ctx.quadraticCurveTo(x + width, y, x + width, y + r);
    ctx.lineTo(x + width, y + height - r);
    ctx.quadraticCurveTo(x + width, y + height, x + width - r, y + height);
    ctx.lineTo(x + r, y + height);
    ctx.quadraticCurveTo(x, y + height, x, y + height - r);
    ctx.lineTo(x, y + r);
    ctx.quadraticCurveTo(x, y, x + r, y);
    ctx.closePath();
  }
}
