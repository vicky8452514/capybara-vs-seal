// Pure DOM-free 2-player turn-based state machine managing items, volleys, wind rounds, and win/loss.

import { GAME_CONFIG } from '../config/gameConfig.ts';
import type {
  BuffItemType,
  CharacterConfig,
  CharacterHitZones,
  FacingDirection,
  HitZoneKind,
  ItemType,
  PlayerId,
  Point2D,
  RectBounds,
  WeaponId,
} from '../config/gameConfig.ts';
import {
  calculateLaunchVelocity,
  calculateZoneDamage,
  clamp,
  evaluateShotStep,
  generateRandomWind,
  windLevelToAcceleration,
} from './physics.ts';
import type { ProjectilePhysicsState, ShotOutcome } from './physics.ts';

export type GamePhase = 'idle' | 'charging' | 'flying' | 'game_over';
export type ResolvedShotOutcome = Exclude<ShotOutcome, 'flying'>;
export type FeedbackKind = ResolvedShotOutcome | 'healed';
export type PlayerInventory = Record<ItemType, number>;

export interface PlayerState {
  readonly id: PlayerId;
  readonly nameKey: CharacterConfig['nameKey'];
  readonly weaponId: WeaponId;
  readonly facing: FacingDirection;
  readonly maxHp: number;
  hp: number;
  readonly hitbox: RectBounds;
  readonly hitZones: CharacterHitZones;
  readonly muzzle: Point2D;
  readonly inventory: PlayerInventory;
}

export interface ActiveProjectile extends ProjectilePhysicsState {
  readonly ownerId: PlayerId;
  readonly weaponId: WeaponId;
  readonly damageMultiplier: number;
  readonly isPowerShot: boolean;
  readonly trail: Point2D[];
}

export interface PendingVolley {
  remainingShots: number;
  cooldownSec: number;
  readonly ownerId: PlayerId;
  readonly weaponId: WeaponId;
  readonly damageMultiplier: number;
  readonly isPowerShot: boolean;
  readonly spawnX: number;
  readonly spawnY: number;
  readonly vx: number;
  readonly vy: number;
  readonly radius: number;
}

export interface FeedbackState {
  readonly outcome: FeedbackKind;
  readonly impactPoint: Point2D | null;
  readonly amount: number | null;
  readonly hitZone: HitZoneKind | null;
  readonly isPowerShot: boolean;
  remainingSec: number;
}

export interface GameState {
  phase: GamePhase;
  activePlayerId: PlayerId;
  roundNumber: number;
  readonly players: Record<PlayerId, PlayerState>;
  readonly obstacle: RectBounds;
  windLevel: number;
  chargePower: number;
  activeTurnBuff: BuffItemType | null;
  projectiles: ActiveProjectile[];
  pendingVolley: PendingVolley | null;
  lastFeedback: FeedbackState | null;
  winnerId: PlayerId | null;
  shotCount: number;
}

function createInitialInventory(): PlayerInventory {
  return {
    doubleShot: GAME_CONFIG.items.initialInventory.doubleShot,
    powerAttack: GAME_CONFIG.items.initialInventory.powerAttack,
    heal: GAME_CONFIG.items.initialInventory.heal,
  };
}

function createPlayerState(config: CharacterConfig): PlayerState {
  return {
    id: config.id,
    nameKey: config.nameKey,
    weaponId: config.weaponId,
    facing: config.facing,
    maxHp: config.maxHp,
    hp: config.maxHp,
    hitbox: { ...config.hitbox },
    hitZones: {
      head: { ...config.hitZones.head },
      body: { ...config.hitZones.body },
      limb: { ...config.hitZones.limb },
    },
    muzzle: {
      x: config.hitbox.x + config.muzzleOffset.x,
      y: config.hitbox.y + config.muzzleOffset.y,
    },
    inventory: createInitialInventory(),
  };
}

/** Ends the active player's turn; refreshes wind only after both P1 and P2 finish a round. */
function completeTurn(state: GameState, rng: () => number): void {
  state.chargePower = 0;
  state.activeTurnBuff = null;
  state.phase = 'idle';

  if (state.activePlayerId === 'p1') {
    state.activePlayerId = 'p2';
    return;
  }

  state.activePlayerId = 'p1';
  state.roundNumber += 1;
  state.windLevel = generateRandomWind(
    GAME_CONFIG.physics.windMinLevel,
    GAME_CONFIG.physics.windMaxLevel,
    rng,
  );
}

/** Creates a fresh 2-player match state with P1 starting Round 1 and randomized wind. */
export function createInitialGameState(rng: () => number = Math.random): GameState {
  return {
    phase: 'idle',
    activePlayerId: 'p1',
    roundNumber: 1,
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
    activeTurnBuff: null,
    projectiles: [],
    pendingVolley: null,
    lastFeedback: null,
    winnerId: null,
    shotCount: 0,
  };
}

/** Deducts damage from a player's HP, clamped to [0, maxHp]. */
export function applyDamage(player: PlayerState, damage: number): number {
  const safeDamage = Math.max(0, damage);
  player.hp = clamp(player.hp - safeDamage, 0, player.maxHp);
  return player.hp;
}

/** Restores HP to a player, clamped to maxHp, and returns the actual amount healed. */
export function applyHeal(player: PlayerState, amount: number): number {
  const safeAmount = Math.max(0, amount);
  const previousHp = player.hp;
  player.hp = clamp(player.hp + safeAmount, 0, player.maxHp);
  return player.hp - previousHp;
}

/** Returns whether a specific player can currently activate or toggle the given item. */
export function canUseItem(state: GameState, playerId: PlayerId, itemType: ItemType): boolean {
  if (state.phase !== 'idle' || state.winnerId !== null || state.activePlayerId !== playerId) {
    return false;
  }

  const player = state.players[playerId];
  if (player.inventory[itemType] <= 0) {
    return false;
  }

  if (itemType === 'heal') {
    return player.hp < player.maxHp;
  }

  return true;
}

/**
 * Activates an item for the active player during their idle phase.
 * Heal applies immediately and ends the turn; buff items toggle pre-selection until release.
 */
export function useItem(
  state: GameState,
  itemType: ItemType,
  rng: () => number = Math.random,
): boolean {
  if (!canUseItem(state, state.activePlayerId, itemType)) {
    return false;
  }

  const activePlayer = state.players[state.activePlayerId];

  if (itemType === 'heal') {
    const healedAmount = applyHeal(activePlayer, GAME_CONFIG.items.heal.amount);
    activePlayer.inventory.heal -= 1;
    state.lastFeedback = {
      outcome: 'healed',
      impactPoint: {
        x: activePlayer.hitbox.x + activePlayer.hitbox.width / 2,
        y: activePlayer.hitbox.y + 12,
      },
      amount: healedAmount,
      hitZone: null,
      isPowerShot: false,
      remainingSec: GAME_CONFIG.environment.feedbackDurationSec,
    };
    completeTurn(state, rng);
    return true;
  }

  if (state.activeTurnBuff === itemType) {
    state.activeTurnBuff = null;
    return true;
  }

  state.activeTurnBuff = itemType;
  return true;
}

/** Begins charging a throw when idle and the match is still active. */
export function startCharge(state: GameState): boolean {
  if (state.phase !== 'idle' || state.winnerId !== null) {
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

/** Releases the current charge, consumes any armed buff, and spawns the projectile or volley. */
export function releaseCharge(state: GameState): boolean {
  if (state.phase !== 'charging' || state.winnerId !== null) {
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

  let totalShots = 1;
  let damageMultiplier = 1;
  let isPowerShot = false;

  if (state.activeTurnBuff === 'powerAttack' && shooter.inventory.powerAttack > 0) {
    shooter.inventory.powerAttack -= 1;
    damageMultiplier = GAME_CONFIG.items.powerAttack.damageMultiplier;
    isPowerShot = true;
  } else if (state.activeTurnBuff === 'doubleShot' && shooter.inventory.doubleShot > 0) {
    shooter.inventory.doubleShot -= 1;
    totalShots = GAME_CONFIG.items.doubleShot.projectileCount;
    damageMultiplier = GAME_CONFIG.items.doubleShot.damageMultiplier;
  }

  const firstProjectile: ActiveProjectile = {
    x: shooter.muzzle.x,
    y: shooter.muzzle.y,
    vx: velocity.vx,
    vy: velocity.vy,
    radius: GAME_CONFIG.weapon.radius,
    ownerId: shooter.id,
    weaponId: shooter.weaponId,
    damageMultiplier,
    isPowerShot,
    trail: [{ x: shooter.muzzle.x, y: shooter.muzzle.y }],
  };

  state.projectiles = [firstProjectile];
  state.pendingVolley =
    totalShots > 1
      ? {
          remainingShots: totalShots - 1,
          cooldownSec: GAME_CONFIG.items.doubleShot.intervalSec,
          ownerId: shooter.id,
          weaponId: shooter.weaponId,
          damageMultiplier,
          isPowerShot,
          spawnX: shooter.muzzle.x,
          spawnY: shooter.muzzle.y,
          vx: velocity.vx,
          vy: velocity.vy,
          radius: GAME_CONFIG.weapon.radius,
        }
      : null;

  state.activeTurnBuff = null;
  state.phase = 'flying';
  state.shotCount += 1;
  return true;
}

/** Applies a remote player's charge-start notification when turn and round align. */
export function applyRemoteStartCharge(
  state: GameState,
  playerId: PlayerId,
  roundNumber: number,
): boolean {
  if (state.activePlayerId !== playerId || state.roundNumber !== roundNumber) {
    return false;
  }
  return startCharge(state);
}

/** Applies a remote player's item activation when turn and round align. */
export function applyRemoteItem(
  state: GameState,
  playerId: PlayerId,
  roundNumber: number,
  itemType: ItemType,
  rng: () => number = Math.random,
): boolean {
  if (state.activePlayerId !== playerId || state.roundNumber !== roundNumber) {
    return false;
  }
  return useItem(state, itemType, rng);
}

/** Applies a remote player's authoritative throw power and buff cleanly via releaseCharge. */
export function applyRemoteThrow(
  state: GameState,
  params: {
    readonly playerId: PlayerId;
    readonly roundNumber: number;
    readonly buff: BuffItemType | null;
    readonly chargePower: number;
  },
): boolean {
  if (state.winnerId !== null) {
    return false;
  }
  if (state.phase !== 'idle' && state.phase !== 'charging') {
    return false;
  }
  if (state.activePlayerId !== params.playerId || state.roundNumber !== params.roundNumber) {
    return false;
  }

  const shooter = state.players[params.playerId];
  state.activeTurnBuff =
    params.buff !== null && shooter.inventory[params.buff] > 0 ? params.buff : null;
  state.phase = 'charging';
  state.chargePower = clamp(params.chargePower, 0, 1);
  return releaseCharge(state);
}

/** Advances charging, active projectile volleys, collisions, turn switching, and feedback timers. */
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

  if (state.phase === 'game_over') {
    return null;
  }

  if (state.phase === 'charging') {
    updateCharge(state, dt);
    return null;
  }

  if (state.phase !== 'flying') {
    return null;
  }

  const targetId: PlayerId = state.activePlayerId === 'p1' ? 'p2' : 'p1';
  const targetPlayer = state.players[targetId];
  const windAccel = windLevelToAcceleration(
    state.windLevel,
    GAME_CONFIG.physics.windForcePerLevel,
  );

  const surviving: ActiveProjectile[] = [];
  let resolvedOutcome: ResolvedShotOutcome | null = null;

  for (const projectile of state.projectiles) {
    const evaluation = evaluateShotStep(
      projectile,
      windAccel,
      GAME_CONFIG.physics.gravity,
      dt,
      {
        width: GAME_CONFIG.canvas.width,
        groundY: GAME_CONFIG.canvas.groundY,
        obstacle: state.obstacle,
        target: targetPlayer.hitbox,
        targetZones: targetPlayer.hitZones,
      },
      GAME_CONFIG.physics.subStepSec,
    );

    if (evaluation.outcome === 'flying') {
      const nextTrail = projectile.trail;
      nextTrail.push({ x: evaluation.projectile.x, y: evaluation.projectile.y });
      if (nextTrail.length > GAME_CONFIG.weapon.trailMaxPoints) {
        nextTrail.shift();
      }
      surviving.push({
        ...projectile,
        ...evaluation.projectile,
        trail: nextTrail,
      });
      continue;
    }

    resolvedOutcome = evaluation.outcome;

    if (evaluation.outcome === 'hit_target') {
      const hitZone = evaluation.hitZone ?? 'body';
      const dealtDamage = calculateZoneDamage(hitZone, projectile.damageMultiplier);
      applyDamage(targetPlayer, dealtDamage);
      state.lastFeedback = {
        outcome: 'hit_target',
        impactPoint: evaluation.impactPoint,
        amount: dealtDamage,
        hitZone,
        isPowerShot: projectile.isPowerShot,
        remainingSec: GAME_CONFIG.environment.feedbackDurationSec,
      };

      if (targetPlayer.hp <= 0) {
        state.winnerId = state.activePlayerId;
        state.phase = 'game_over';
        state.projectiles = [];
        state.pendingVolley = null;
        state.chargePower = 0;
        state.activeTurnBuff = null;
        return 'hit_target';
      }
    } else {
      state.lastFeedback = {
        outcome: evaluation.outcome,
        impactPoint: evaluation.impactPoint,
        amount: null,
        hitZone: null,
        isPowerShot: projectile.isPowerShot,
        remainingSec: GAME_CONFIG.environment.feedbackDurationSec,
      };
    }
  }

  state.projectiles = surviving;

  // Spawn queued double-shot follow-up projectiles once the interval elapses.
  if (state.pendingVolley) {
    state.pendingVolley.cooldownSec -= dt;
    while (state.pendingVolley && state.pendingVolley.cooldownSec <= 0) {
      const volley = state.pendingVolley;
      state.projectiles.push({
        x: volley.spawnX,
        y: volley.spawnY,
        vx: volley.vx,
        vy: volley.vy,
        radius: volley.radius,
        ownerId: volley.ownerId,
        weaponId: volley.weaponId,
        damageMultiplier: volley.damageMultiplier,
        isPowerShot: volley.isPowerShot,
        trail: [{ x: volley.spawnX, y: volley.spawnY }],
      });
      volley.remainingShots -= 1;
      if (volley.remainingShots <= 0) {
        state.pendingVolley = null;
      } else {
        volley.cooldownSec += GAME_CONFIG.items.doubleShot.intervalSec;
      }
    }
  }

  if (state.projectiles.length === 0 && state.pendingVolley === null) {
    completeTurn(state, rng);
    return resolvedOutcome ?? 'out_of_bounds';
  }

  return resolvedOutcome ?? 'flying';
}

/** Fully resets both players, inventories, round counter, winner state, and wind for a new match. */
export function restartGame(state: GameState, rng: () => number = Math.random): void {
  const freshInventoryP1 = createInitialInventory();
  const freshInventoryP2 = createInitialInventory();

  state.players.p1.hp = state.players.p1.maxHp;
  state.players.p1.inventory.doubleShot = freshInventoryP1.doubleShot;
  state.players.p1.inventory.powerAttack = freshInventoryP1.powerAttack;
  state.players.p1.inventory.heal = freshInventoryP1.heal;

  state.players.p2.hp = state.players.p2.maxHp;
  state.players.p2.inventory.doubleShot = freshInventoryP2.doubleShot;
  state.players.p2.inventory.powerAttack = freshInventoryP2.powerAttack;
  state.players.p2.inventory.heal = freshInventoryP2.heal;

  state.phase = 'idle';
  state.activePlayerId = 'p1';
  state.roundNumber = 1;
  state.chargePower = 0;
  state.activeTurnBuff = null;
  state.projectiles = [];
  state.pendingVolley = null;
  state.lastFeedback = null;
  state.winnerId = null;
  state.shotCount = 0;
  state.windLevel = generateRandomWind(
    GAME_CONFIG.physics.windMinLevel,
    GAME_CONFIG.physics.windMaxLevel,
    rng,
  );
}

export interface AiShotPlan {
  readonly itemToUse: ItemType | null;
  readonly targetPower: number;
}

/**
 * Evaluates candidate launch powers against exact wind and obstacle geometry
 * to target a configured AI hit rate (30% accurate hits, 70% realistic near-misses).
 */
export function computeAiShotPlan(
  state: GameState,
  aiPlayerId: PlayerId,
  rng: () => number = Math.random,
): AiShotPlan {
  const aiPlayer = state.players[aiPlayerId];
  const opponentId: PlayerId = aiPlayerId === 'p1' ? 'p2' : 'p1';
  const opponent = state.players[opponentId];

  if (
    aiPlayer.inventory.heal > 0 &&
    aiPlayer.hp <= aiPlayer.maxHp * GAME_CONFIG.ai.healThresholdRatio
  ) {
    return { itemToUse: 'heal', targetPower: 0 };
  }

  const {
    gravity,
    fixedLaunchAngleDeg,
    minLaunchSpeed,
    maxLaunchSpeed,
    windForcePerLevel,
    subStepSec,
    fixedStepSec,
  } = GAME_CONFIG.physics;
  const {
    accuracyRate,
    powerSearchSteps,
    maxSimSteps,
    nearMissMinPx,
    nearMissMaxPx,
    missFallbackOffset,
    minPower,
    maxPower,
    powerAttackChance,
    doubleShotChance,
  } = GAME_CONFIG.ai;

  const windAccel = windLevelToAcceleration(state.windLevel, windForcePerLevel);
  const targetCenterX = opponent.hitbox.x + opponent.hitbox.width / 2;
  const world = {
    width: GAME_CONFIG.canvas.width,
    groundY: GAME_CONFIG.canvas.groundY,
    obstacle: state.obstacle,
    target: opponent.hitbox,
    targetZones: opponent.hitZones,
  };

  let bestPower = (minPower + maxPower) / 2;
  let bestScore = -Infinity;
  const hitPowers: number[] = [];
  const nearMissPowers: number[] = [];
  const fallbackMissPowers: number[] = [];

  for (let stepIdx = 0; stepIdx <= powerSearchSteps; stepIdx += 1) {
    const candidatePower = minPower + ((maxPower - minPower) * stepIdx) / powerSearchSteps;
    const velocity = calculateLaunchVelocity(
      candidatePower,
      fixedLaunchAngleDeg,
      aiPlayer.facing,
      minLaunchSpeed,
      maxLaunchSpeed,
    );
    let projectile: ProjectilePhysicsState = {
      x: aiPlayer.muzzle.x,
      y: aiPlayer.muzzle.y,
      vx: velocity.vx,
      vy: velocity.vy,
      radius: GAME_CONFIG.weapon.radius,
    };

    let score = -20_000;
    for (let simStep = 0; simStep < maxSimSteps; simStep += 1) {
      const result = evaluateShotStep(
        projectile,
        windAccel,
        gravity,
        fixedStepSec,
        world,
        subStepSec,
      );
      projectile = result.projectile;
      if (result.outcome === 'flying') {
        continue;
      }

      const missDistance = result.impactPoint
        ? Math.abs(result.impactPoint.x - targetCenterX)
        : GAME_CONFIG.canvas.width;

      if (result.outcome === 'hit_target') {
        hitPowers.push(candidatePower);
        score = 1_000_000 - missDistance;
      } else if (result.outcome === 'hit_ground') {
        score = -missDistance;
        fallbackMissPowers.push(candidatePower);
        if (missDistance >= nearMissMinPx && missDistance <= nearMissMaxPx) {
          nearMissPowers.push(candidatePower);
        }
      } else if (result.outcome === 'hit_obstacle') {
        score = -10_000 - missDistance;
        fallbackMissPowers.push(candidatePower);
        if (missDistance >= nearMissMinPx && missDistance <= nearMissMaxPx) {
          nearMissPowers.push(candidatePower);
        }
      } else {
        score = -20_000;
      }
      break;
    }

    if (score > bestScore) {
      bestScore = score;
      bestPower = candidatePower;
    }
  }

  const pickFrom = (pool: readonly number[]): number => {
    const sample = clamp(rng(), 0, 0.999999999);
    return pool[Math.floor(sample * pool.length)];
  };

  const shouldHit = hitPowers.length > 0 && rng() < accuracyRate;
  let targetPower: number;
  if (shouldHit) {
    targetPower = pickFrom(hitPowers);
  } else if (nearMissPowers.length > 0) {
    targetPower = pickFrom(nearMissPowers);
  } else if (fallbackMissPowers.length > 0) {
    targetPower = pickFrom(fallbackMissPowers);
  } else {
    const dir = rng() < 0.5 ? -1 : 1;
    targetPower = clamp(bestPower + dir * missFallbackOffset, minPower, maxPower);
  }

  let itemToUse: ItemType | null = null;
  if (hitPowers.length > 0) {
    const powerDamage = Math.round(
      GAME_CONFIG.weapon.baseDamage * GAME_CONFIG.items.powerAttack.damageMultiplier,
    );
    if (
      aiPlayer.inventory.powerAttack > 0 &&
      (opponent.hp <= powerDamage || rng() < powerAttackChance)
    ) {
      itemToUse = 'powerAttack';
    } else if (aiPlayer.inventory.doubleShot > 0 && rng() < doubleShotChance) {
      itemToUse = 'doubleShot';
    }
  }

  return { itemToUse, targetPower };
}

/** Stateful helper driving the computer opponent through think -> item -> charge -> throw. */
export class AiTurnController {
  private thinkRemainingSec = 0;
  private plannedShot: AiShotPlan | null = null;

  public reset(): void {
    this.thinkRemainingSec = 0;
    this.plannedShot = null;
  }

  public step(
    state: GameState,
    aiPlayerId: PlayerId,
    dt: number,
    rng: () => number = Math.random,
  ): void {
    if (dt <= 0 || state.winnerId !== null || state.activePlayerId !== aiPlayerId) {
      this.reset();
      return;
    }

    if (state.phase === 'flying') {
      return;
    }

    if (state.phase === 'idle') {
      if (!this.plannedShot) {
        this.plannedShot = computeAiShotPlan(state, aiPlayerId, rng);
        this.thinkRemainingSec = GAME_CONFIG.ai.thinkDelaySec;
      }

      this.thinkRemainingSec -= dt;
      if (this.thinkRemainingSec > 0) {
        return;
      }

      if (this.plannedShot.itemToUse === 'heal') {
        useItem(state, 'heal', rng);
        this.reset();
        return;
      }

      if (this.plannedShot.itemToUse !== null) {
        useItem(state, this.plannedShot.itemToUse, rng);
      }
      startCharge(state);
      return;
    }

    if (state.phase === 'charging') {
      if (!this.plannedShot) {
        this.plannedShot = computeAiShotPlan(state, aiPlayerId, rng);
      }
      if (state.chargePower >= this.plannedShot.targetPower) {
        state.chargePower = this.plannedShot.targetPower;
        releaseCharge(state);
        this.reset();
      }
    }
  }
}
