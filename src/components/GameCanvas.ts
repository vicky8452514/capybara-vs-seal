// Canvas 2D renderer and input controller locked to 1280x720 logical coordinates.

import './GameCanvas.css';
import { GAME_CONFIG } from '../config/gameConfig.ts';
import type { FacingDirection, WeaponId } from '../config/gameConfig.ts';
import type { ActiveProjectile, GameState, PlayerState } from '../core/gameState.ts';
import { formatMessage, useLanguage } from '../i18n/useLanguage.ts';

export interface GameCanvasHandlers {
  readonly onStartCharge: () => void;
  readonly onReleaseCharge: () => void;
}

export class GameCanvas {
  public readonly stageElement: HTMLDivElement;
  public readonly canvasElement: HTMLCanvasElement;
  private readonly ctx: CanvasRenderingContext2D;
  private readonly handlers: GameCanvasHandlers;
  private activePointerId: number | null = null;
  private isSpaceHeld = false;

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
    this.bindInputEvents();
  }

  /** Renders a complete 1280x720 frame from the current pure game state. */
  public render(state: GameState): void {
    const ctx = this.ctx;
    const { width, height } = GAME_CONFIG.canvas;
    const activePlayer = state.players[state.activePlayerId];
    const isMatchActive = state.phase !== 'game_over';
    const isHoldingWeapon = isMatchActive && state.phase !== 'flying';
    const isPowerArmed = isHoldingWeapon && state.activeTurnBuff === 'powerAttack';
    const isDoubleArmed = isHoldingWeapon && state.activeTurnBuff === 'doubleShot';

    ctx.clearRect(0, 0, width, height);
    this.drawBackdrop(ctx);
    this.drawObstacle(ctx, state);
    this.drawCapybara(
      ctx,
      state.players.p1,
      isHoldingWeapon && state.activePlayerId === 'p1',
      isPowerArmed,
      isDoubleArmed,
      state.players.p1.hp <= 0,
    );
    this.drawSeal(
      ctx,
      state.players.p2,
      isHoldingWeapon && state.activePlayerId === 'p2',
      isPowerArmed,
      isDoubleArmed,
      state.players.p2.hp <= 0,
    );

    if (isMatchActive) {
      this.drawLaunchDirectionNotch(ctx, activePlayer);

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

    if (state.lastFeedback) {
      this.drawFeedback(ctx, state);
    }
  }

  private bindInputEvents(): void {
    this.canvasElement.addEventListener('pointerdown', (event: PointerEvent) => {
      if (event.button !== 0 && event.pointerType === 'mouse') {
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
      if (event.target instanceof HTMLButtonElement || event.target instanceof HTMLInputElement) {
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
    const { width, height, groundY } = GAME_CONFIG.canvas;
    const env = GAME_CONFIG.environment;

    const skyGradient = ctx.createLinearGradient(0, 0, 0, groundY);
    skyGradient.addColorStop(0, env.skyTopColor);
    skyGradient.addColorStop(1, env.skyBottomColor);
    ctx.fillStyle = skyGradient;
    ctx.fillRect(0, 0, width, groundY);

    ctx.fillStyle = 'rgba(255, 255, 255, 0.55)';
    this.drawCloud(ctx, 260, 175, 1.0);
    this.drawCloud(ctx, 690, 145, 1.15);
    this.drawCloud(ctx, 1020, 195, 0.85);

    ctx.fillStyle = env.groundBodyColor;
    ctx.fillRect(0, groundY, width, height - groundY);
    ctx.fillStyle = env.groundTopColor;
    ctx.fillRect(0, groundY, width, 16);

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

  private drawObstacle(ctx: CanvasRenderingContext2D, state: GameState): void {
    const { x, y, width, height } = state.obstacle;
    const obsConfig = GAME_CONFIG.obstacle;

    ctx.save();
    ctx.fillStyle = obsConfig.fillColor;
    this.fillRoundedRect(ctx, x, y, width, height, 8);

    ctx.fillStyle = obsConfig.highlightColor;
    this.fillRoundedRect(ctx, x + 4, y + 4, 10, height - 8, 4);

    ctx.strokeStyle = obsConfig.strokeColor;
    ctx.lineWidth = 2;
    for (let rowY = y + 36; rowY < y + height - 10; rowY += 36) {
      ctx.beginPath();
      ctx.moveTo(x + 2, rowY);
      ctx.lineTo(x + width - 2, rowY);
      ctx.stroke();
    }

    ctx.lineWidth = 3;
    this.strokeRoundedRect(ctx, x, y, width, height, 8);
    ctx.restore();
  }

  private drawCapybara(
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

  private drawSeal(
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
    ctx.beginPath();
    ctx.moveTo(x + width - 10, y + height - 24);
    ctx.lineTo(x + width + 12, y + height - 36);
    ctx.lineTo(x + width + 8, y + height - 8);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = colors.primaryColor;
    this.fillRoundedRect(ctx, x + 4, y + 14, width - 8, height - 16, 28);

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
    const heldRadius = GAME_CONFIG.weapon.radius * 0.76;
    const defaultAngle = player.facing === 1 ? 0 : Math.PI;

    if (isDoubleArmed) {
      this.drawWeapon(
        ctx,
        player.weaponId,
        player.muzzle.x - player.facing * 12,
        player.muzzle.y - 11,
        heldRadius * 0.86,
        defaultAngle,
        false,
        player.facing,
      );
    }

    this.drawWeapon(
      ctx,
      player.weaponId,
      player.muzzle.x,
      player.muzzle.y,
      heldRadius,
      defaultAngle,
      isPowerArmed,
      player.facing,
    );
  }

  private drawTurnIndicator(ctx: CanvasRenderingContext2D, player: PlayerState): void {
    const centerX = player.hitbox.x + player.hitbox.width / 2;
    const tipY = player.hitbox.y - 16;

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

  private drawLaunchDirectionNotch(ctx: CanvasRenderingContext2D, player: PlayerState): void {
    const rad = (GAME_CONFIG.physics.fixedLaunchAngleDeg * Math.PI) / 180;
    const length = 26;
    const startX = player.muzzle.x + player.facing * 12;
    const startY = player.muzzle.y - 10;
    const endX = startX + player.facing * Math.cos(rad) * length;
    const endY = startY - Math.sin(rad) * length;

    ctx.save();
    ctx.strokeStyle = 'rgba(255, 255, 255, 0.78)';
    ctx.lineWidth = 3;
    ctx.lineCap = 'round';
    ctx.beginPath();
    ctx.moveTo(startX, startY);
    ctx.lineTo(endX, endY);
    ctx.stroke();
    ctx.restore();
  }

  private drawChargeBar(ctx: CanvasRenderingContext2D, player: PlayerState, power: number): void {
    const barWidth = 104;
    const barHeight = 16;
    const barX = player.hitbox.x + (player.hitbox.width - barWidth) / 2;
    const barY = player.hitbox.y - 38;
    const hudCopy = useLanguage().target().hud;

    ctx.save();
    ctx.fillStyle = 'rgba(19, 24, 32, 0.82)';
    this.fillRoundedRect(ctx, barX - 3, barY - 3, barWidth + 6, barHeight + 6, 8);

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
          : `rgba(255, 255, 255, ${progress * 0.45})`;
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
  ): void {
    if (isPowerShot) {
      this.drawPowerAura(ctx, x, y, radius);
    }

    if (weaponId === 'fish') {
      this.drawSmallFish(ctx, x, y, radius, angleRad, facing);
      return;
    }

    this.drawOrange(ctx, x, y, radius);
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

  private drawOrange(ctx: CanvasRenderingContext2D, x: number, y: number, radius: number): void {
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

  private drawSmallFish(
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

    // Tail fin at rear (-X).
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

    // Dorsal fin on top (-Y).
    ctx.beginPath();
    ctx.moveTo(-radius * 0.25, -radius * 0.5);
    ctx.lineTo(radius * 0.15, -radius * 0.92);
    ctx.lineTo(radius * 0.3, -radius * 0.48);
    ctx.closePath();
    ctx.fill();
    ctx.stroke();

    // Streamlined body pointing toward +X.
    ctx.fillStyle = colors.bodyColor;
    ctx.beginPath();
    ctx.ellipse(radius * 0.08, 0, radius * 0.95, radius * 0.56, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();

    // Lighter lower belly highlight.
    ctx.fillStyle = colors.bellyColor;
    ctx.beginPath();
    ctx.ellipse(radius * 0.12, radius * 0.16, radius * 0.65, radius * 0.22, 0, 0, Math.PI * 2);
    ctx.fill();

    // Crisp eye near the front snout.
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
      const template = feedback.isPowerShot ? copy.powerHitTemplate : copy.hitTemplate;
      message = formatMessage(template, { amount: feedback.amount ?? 0 });
      badgeBg = feedback.isPowerShot ? 'rgba(234, 88, 12, 0.94)' : 'rgba(22, 163, 74, 0.92)';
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
    const badgeY = 176;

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
