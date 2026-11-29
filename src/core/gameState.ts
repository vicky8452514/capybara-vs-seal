// Pure DOM-free MVP game state machine managing charging, projectile flight, HP, and wind.

import { GAME_CONFIG } from '../config/gameConfig.ts';
import type {
  CharacterConfig,
  FacingDirection,
  PlayerId,
  Point2D,
  RectBounds,
} from '../config/gameConfig.ts';
import {
  calculateLaunchVelocity,
  clamp,
  evaluateShotStep,
  generateRandomWind,
  windLevelToAcceleration,
} from './physics.ts';
import type { ProjectilePhysicsState, ShotOutcome } from './physics.ts';

export type GamePhase = 'idle' | 'charging' | 'flying';
export type ResolvedShotOutcome = Exclude<ShotOutcome, 'flying'>;

export interface PlayerState {
  readonly id: PlayerId;
  readonly nameKey: CharacterConfig['nameKey'];
  readonly facing: FacingDirection;
  readonly maxHp: number;
  hp: number;
  readonly hitbox: RectBounds;
  readonly muzzle: Point2D;
}

export interface ActiveProjectile extends ProjectilePhysicsState {
  readonly trail: Point2D[];
}

export interface FeedbackState {
  readonly outcome: ResolvedShotOutcome;
  readonly impactPoint: Point2D | null;
  remainingSec: number;
}

export interface GameState {
  phase: GamePhase;
  activePlayerId: PlayerId;
  readonly players: Record<PlayerId, PlayerState>;
  readonly obstacle: RectBounds;
  windLevel: number;
  chargePower: number;
  projectile: ActiveProjectile | null;
  lastFeedback: FeedbackState | null;
  targetDefeated: boolean;
  shotCount: number;
}

function createPlayerState(config: CharacterConfig): PlayerState {
  return {
    id: config.id,
    nameKey: config.nameKey,
    facing: config.facing,
    maxHp: config.maxHp,
    hp: config.maxHp,
    hitbox: { ...config.hitbox },
    muzzle: {
      x: config.hitbox.x + config.muzzleOffset.x,
      y: config.hitbox.y + config.muzzleOffset.y,
    },
  };
}

/** Creates a fresh Phase 1 MVP game state with P1 ready to fire and randomized wind. */
export function createInitialGameState(rng: () => number = Math.random): GameState {
  return {
    phase: 'idle',
    activePlayerId: 'p1',
    players: {
      p1: createPlayerState(GAME_CONFIG.players.p1),
      p2: createPlayerState(GAME_CONFIG.players.p2),
    },
    obstacle: { ...GAME_CONFIG.obstacle.hitbox },
    windLevel: generateRandomWind(
      GAME_CONFIG.physics.windMinLevel,
      GAME_CONFIG.physics.windMaxLevel,
      rng,
    ),
    chargePower: 0,
    projectile: null,
    lastFeedback: null,
    targetDefeated: false,
    shotCount: 0,
  };
}

/** Deducts damage from a player's HP, clamped to [0, maxHp]. */
export function applyDamage(player: PlayerState, damage: number): number {
  const safeDamage = Math.max(0, damage);
  player.hp = clamp(player.hp - safeDamage, 0, player.maxHp);
  return player.hp;
}

/** Begins charging a throw when idle and the target is still standing. */
export function startCharge(state: GameState): boolean {
  if (state.phase !== 'idle' || state.targetDefeated) {
    return false;
  }
  state.phase = 'charging';
  state.chargePower = 0;
  return true;
}

/** Advances charge power linearly based on elapsed time, clamped to [0, 1]. */
export function updateCharge(state: GameState, dt: number): void {
  if (state.phase !== 'charging' || dt <= 0) {
    return;
  }
  const deltaPower = GAME_CONFIG.physics.chargeRatePerSecond * dt;
  state.chargePower = clamp(state.chargePower + deltaPower, 0, 1);
}

/** Releases the current charge and spawns a flying projectile from the active player's muzzle. */
export function releaseCharge(state: GameState): boolean {
  if (state.phase !== 'charging') {
    return false;
  }

  const shooter = state.players[state.activePlayerId];
  const velocity = calculateLaunchVelocity(
    state.chargePower,
    GAME_CONFIG.physics.fixedLaunchAngleDeg,
    shooter.facing,
    GAME_CONFIG.physics.minLaunchSpeed,
    GAME_CONFIG.physics.maxLaunchSpeed,
  );

  state.projectile = {
    x: shooter.muzzle.x,
    y: shooter.muzzle.y,
    vx: velocity.vx,
    vy: velocity.vy,
    radius: GAME_CONFIG.weapon.radius,
    trail: [{ x: shooter.muzzle.x, y: shooter.muzzle.y }],
  };
  state.phase = 'flying';
  state.shotCount += 1;
  return true;
}

/** Advances charging, active projectile flight, collision resolution, and feedback timers. */
export function advanceGame(
  state: GameState,
  dt: number,
  rng: () => number = Math.random,
): ShotOutcome | null {
  if (dt <= 0) {
    return null;
  }

  if (state.lastFeedback) {
    state.lastFeedback.remainingSec -= dt;
    if (state.lastFeedback.remainingSec <= 0) {
      state.lastFeedback = null;
    }
  }

  if (state.phase === 'charging') {
    updateCharge(state, dt);
    return null;
  }

  if (state.phase !== 'flying' || !state.projectile) {
    return null;
  }

  const targetId: PlayerId = state.activePlayerId === 'p1' ? 'p2' : 'p1';
  const targetPlayer = state.players[targetId];
  const windAccel = windLevelToAcceleration(
    state.windLevel,
    GAME_CONFIG.physics.windForcePerLevel,
  );

  const evaluation = evaluateShotStep(
    state.projectile,
    windAccel,
    GAME_CONFIG.physics.gravity,
    dt,
    {
      width: GAME_CONFIG.canvas.width,
      groundY: GAME_CONFIG.canvas.groundY,
      obstacle: state.obstacle,
      target: targetPlayer.hitbox,
    },
    GAME_CONFIG.physics.subStepSec,
  );

  if (evaluation.outcome === 'flying') {
    const nextTrail = state.projectile.trail;
    nextTrail.push({ x: evaluation.projectile.x, y: evaluation.projectile.y });
    if (nextTrail.length > GAME_CONFIG.weapon.trailMaxPoints) {
      nextTrail.shift();
    }
    state.projectile = {
      ...evaluation.projectile,
      trail: nextTrail,
    };
    return 'flying';
  }

  if (evaluation.outcome === 'hit_target') {
    applyDamage(targetPlayer, GAME_CONFIG.weapon.baseDamage);
    state.targetDefeated = targetPlayer.hp <= 0;
  }

  state.lastFeedback = {
    outcome: evaluation.outcome,
    impactPoint: evaluation.impactPoint,
    remainingSec: GAME_CONFIG.environment.feedbackDurationSec,
  };
  state.projectile = null;
  state.chargePower = 0;
  state.phase = 'idle';
  state.windLevel = generateRandomWind(
    GAME_CONFIG.physics.windMinLevel,
    GAME_CONFIG.physics.windMaxLevel,
    rng,
  );

  return evaluation.outcome;
}

/** Resets P2 HP and active shot state so Phase 1 MVP can be tested repeatedly without reload. */
export function resetTargetForMvp(state: GameState, rng: () => number = Math.random): void {
  state.players.p2.hp = state.players.p2.maxHp;
  state.targetDefeated = false;
  state.projectile = null;
  state.chargePower = 0;
  state.phase = 'idle';
  state.lastFeedback = null;
  state.windLevel = generateRandomWind(
    GAME_CONFIG.physics.windMinLevel,
    GAME_CONFIG.physics.windMaxLevel,
    rng,
  );
}
