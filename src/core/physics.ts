// Pure DOM-free physics formulas: launch kinematics, wind, and collision detection.

import { GAME_CONFIG } from '../config/gameConfig.ts';
import type {
  CharacterHitZones,
  FacingDirection,
  HitZoneKind,
  Point2D,
  RectBounds,
} from '../config/gameConfig.ts';

export interface Velocity2D {
  readonly vx: number;
  readonly vy: number;
}

export interface CircleBody {
  readonly x: number;
  readonly y: number;
  readonly radius: number;
}

export interface ProjectilePhysicsState extends CircleBody {
  readonly vx: number;
  readonly vy: number;
}

export interface WorldCollisionBounds {
  readonly width: number;
  readonly groundY: number;
  readonly obstacle: RectBounds;
  readonly target: RectBounds;
  readonly targetZones?: CharacterHitZones;
}

export type ShotOutcome =
  | 'flying'
  | 'hit_target'
  | 'hit_obstacle'
  | 'hit_ground'
  | 'out_of_bounds';

export interface StepEvaluationResult {
  readonly projectile: ProjectilePhysicsState;
  readonly outcome: ShotOutcome;
  readonly impactPoint: Point2D | null;
  readonly hitZone: HitZoneKind | null;
}

/** Clamps a numeric value to the inclusive [min, max] range. */
export function clamp(value: number, min: number, max: number): number {
  return Math.min(Math.max(value, min), max);
}

/** Converts a signed wind level into horizontal acceleration (px/s^2). */
export function windLevelToAcceleration(windLevel: number, forcePerLevel: number): number {
  const acceleration = windLevel * forcePerLevel;
  return acceleration === 0 ? 0 : acceleration;
}

/** Generates an integer wind level within [minLevel, maxLevel] inclusive. */
export function generateRandomWind(
  minLevel: number,
  maxLevel: number,
  rng: () => number = Math.random,
): number {
  const low = Math.ceil(Math.min(minLevel, maxLevel));
  const high = Math.floor(Math.max(minLevel, maxLevel));
  const span = high - low + 1;
  const sample = clamp(rng(), 0, 0.999999999);
  const level = low + Math.floor(sample * span);
  return level === 0 ? 0 : level;
}

/** Computes initial velocity vector from normalized charge power [0, 1] and fixed angle. */
export function calculateLaunchVelocity(
  power: number,
  angleDeg: number,
  facing: FacingDirection,
  minSpeed: number,
  maxSpeed: number,
): Velocity2D {
  const clampedPower = clamp(power, 0, 1);
  const speed = minSpeed + clampedPower * (maxSpeed - minSpeed);
  const radians = (angleDeg * Math.PI) / 180;
  return {
    vx: facing * speed * Math.cos(radians),
    vy: -speed * Math.sin(radians),
  };
}

/**
 * Advances projectile kinematics using exact constant-acceleration integration.
 * Because average velocity over dt is exact for constant acceleration, trajectories
 * remain analytical and frame-rate independent.
 */
export function stepProjectileMotion(
  projectile: ProjectilePhysicsState,
  windAccel: number,
  gravity: number,
  dt: number,
): ProjectilePhysicsState {
  const nextVx = projectile.vx + windAccel * dt;
  const nextVy = projectile.vy + gravity * dt;
  const nextX = projectile.x + 0.5 * (projectile.vx + nextVx) * dt;
  const nextY = projectile.y + 0.5 * (projectile.vy + nextVy) * dt;

  return {
    x: nextX,
    y: nextY,
    vx: nextVx,
    vy: nextVy,
    radius: projectile.radius,
  };
}

/** Checks exact intersection between a circle and an axis-aligned bounding box. */
export function checkCircleRectCollision(circle: CircleBody, rect: RectBounds): boolean {
  const closestX = clamp(circle.x, rect.x, rect.x + rect.width);
  const closestY = clamp(circle.y, rect.y, rect.y + rect.height);
  const dx = circle.x - closestX;
  const dy = circle.y - closestY;
  return dx * dx + dy * dy <= circle.radius * circle.radius;
}

/**
 * Evaluates which anatomical zone a projectile strikes (head > body > limb priority).
 * Falls back to single-box body collision when targetZones is omitted.
 */
export function detectHitZone(
  circle: CircleBody,
  target: RectBounds,
  targetZones?: CharacterHitZones,
): HitZoneKind | null {
  if (!targetZones) {
    return checkCircleRectCollision(circle, target) ? 'body' : null;
  }
  if (checkCircleRectCollision(circle, targetZones.head)) {
    return 'head';
  }
  if (checkCircleRectCollision(circle, targetZones.body)) {
    return 'body';
  }
  if (checkCircleRectCollision(circle, targetZones.limb)) {
    return 'limb';
  }
  return null;
}

/** Computes rounded integer damage for a struck zone scaled by any item multiplier. */
export function calculateZoneDamage(hitZone: HitZoneKind, damageMultiplier = 1): number {
  return Math.round(GAME_CONFIG.weapon.zoneDamage[hitZone] * damageMultiplier);
}

/**
 * Steps a flying projectile forward with fine sub-stepping to prevent tunneling
 * through thin obstacles or targets at high speeds.
 */
export function evaluateShotStep(
  projectile: ProjectilePhysicsState,
  windAccel: number,
  gravity: number,
  dt: number,
  world: WorldCollisionBounds,
  subStepSec: number = GAME_CONFIG.physics.subStepSec,
): StepEvaluationResult {
  if (dt <= 0) {
    return { projectile, outcome: 'flying', impactPoint: null, hitZone: null };
  }

  const safeSubStep = Math.max(subStepSec, 1 / 1000);
  const stepCount = Math.max(1, Math.ceil(dt / safeSubStep));
  const stepDt = dt / stepCount;
  let current = projectile;

  for (let i = 0; i < stepCount; i += 1) {
    current = stepProjectileMotion(current, windAccel, gravity, stepDt);

    if (checkCircleRectCollision(current, world.obstacle)) {
      return {
        projectile: current,
        outcome: 'hit_obstacle',
        impactPoint: { x: current.x, y: current.y },
        hitZone: null,
      };
    }

    const hitZone = detectHitZone(current, world.target, world.targetZones);
    if (hitZone !== null) {
      return {
        projectile: current,
        outcome: 'hit_target',
        impactPoint: { x: current.x, y: current.y },
        hitZone,
      };
    }

    if (current.y + current.radius >= world.groundY) {
      return {
        projectile: current,
        outcome: 'hit_ground',
        impactPoint: { x: current.x, y: world.groundY - current.radius },
        hitZone: null,
      };
    }

    if (current.x + current.radius < 0 || current.x - current.radius > world.width) {
      return {
        projectile: current,
        outcome: 'out_of_bounds',
        impactPoint: null,
        hitZone: null,
      };
    }
  }

  return {
    projectile: current,
    outcome: 'flying',
    impactPoint: null,
    hitZone: null,
  };
}
