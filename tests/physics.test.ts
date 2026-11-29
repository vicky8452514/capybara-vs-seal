// Stage 1 pure-code automated tests covering physics, wind, collisions, state, and i18n parity.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';

import { GAME_CONFIG } from '../src/config/gameConfig.ts';
import {
  calculateLaunchVelocity,
  checkCircleRectCollision,
  evaluateShotStep,
  generateRandomWind,
  stepProjectileMotion,
  windLevelToAcceleration,
} from '../src/core/physics.ts';
import {
  advanceGame,
  applyDamage,
  createInitialGameState,
  releaseCharge,
  resetTargetForMvp,
  startCharge,
  updateCharge,
} from '../src/core/gameState.ts';
import { zhTW } from '../src/i18n/zh-TW.ts';
import { en } from '../src/i18n/en.ts';
import { useLanguage } from '../src/i18n/useLanguage.ts';

/** Simulates a full shot until resolution or timeout using fixed frame steps. */
function simulateUntilResolved(
  state: ReturnType<typeof createInitialGameState>,
  rng: () => number = () => 0.5,
  dt = 1 / 60,
  maxSteps = 600,
) {
  for (let i = 0; i < maxSteps; i += 1) {
    const outcome = advanceGame(state, dt, rng);
    if (outcome !== null && outcome !== 'flying') {
      return outcome;
    }
  }
  return 'flying';
}

/** Collects sorted dot-separated leaf paths from a nested translation object. */
function collectKeyPaths(record: Record<string, unknown>, prefix = ''): string[] {
  const paths: string[] = [];
  for (const key of Object.keys(record).sort()) {
    const value = record[key];
    const nextPath = prefix ? `${prefix}.${key}` : key;
    if (typeof value === 'object' && value !== null) {
      paths.push(...collectKeyPaths(value as Record<string, unknown>, nextPath));
    } else {
      paths.push(nextPath);
    }
  }
  return paths;
}

describe('Physics formulas & kinematics', () => {
  it('computes symmetric launch velocities for left and right facing players', () => {
    const { fixedLaunchAngleDeg, minLaunchSpeed, maxLaunchSpeed } = GAME_CONFIG.physics;
    const right = calculateLaunchVelocity(0.5, fixedLaunchAngleDeg, 1, minLaunchSpeed, maxLaunchSpeed);
    const left = calculateLaunchVelocity(0.5, fixedLaunchAngleDeg, -1, minLaunchSpeed, maxLaunchSpeed);

    assert.ok(right.vx > 0);
    assert.ok(right.vy < 0);
    assert.ok(Math.abs(right.vx + left.vx) < 1e-9);
    assert.ok(Math.abs(right.vy - left.vy) < 1e-9);
  });

  it('clamps power outside [0, 1] to min and max launch speeds', () => {
    const { fixedLaunchAngleDeg, minLaunchSpeed, maxLaunchSpeed } = GAME_CONFIG.physics;
    const under = calculateLaunchVelocity(-0.5, fixedLaunchAngleDeg, 1, minLaunchSpeed, maxLaunchSpeed);
    const zero = calculateLaunchVelocity(0, fixedLaunchAngleDeg, 1, minLaunchSpeed, maxLaunchSpeed);
    const full = calculateLaunchVelocity(1, fixedLaunchAngleDeg, 1, minLaunchSpeed, maxLaunchSpeed);
    const over = calculateLaunchVelocity(2.5, fixedLaunchAngleDeg, 1, minLaunchSpeed, maxLaunchSpeed);

    assert.deepEqual(under, zero);
    assert.deepEqual(over, full);
    assert.ok(Math.hypot(zero.vx, zero.vy) - minLaunchSpeed < 1e-9);
    assert.ok(Math.hypot(full.vx, full.vy) - maxLaunchSpeed < 1e-9);
  });

  it('matches exact analytical parabola equations under gravity and wind', () => {
    const start = { x: 200, y: 580, vx: 480, vy: -560, radius: 14 };
    const windAccel = -110;
    const gravity = GAME_CONFIG.physics.gravity;
    const totalTime = 1.0;
    const steps = 60;
    const dt = totalTime / steps;

    let current = start;
    for (let i = 0; i < steps; i += 1) {
      current = stepProjectileMotion(current, windAccel, gravity, dt);
    }

    const expectedX = start.x + start.vx * totalTime + 0.5 * windAccel * totalTime * totalTime;
    const expectedY = start.y + start.vy * totalTime + 0.5 * gravity * totalTime * totalTime;
    const expectedVx = start.vx + windAccel * totalTime;
    const expectedVy = start.vy + gravity * totalTime;

    assert.ok(Math.abs(current.x - expectedX) < 1e-9);
    assert.ok(Math.abs(current.y - expectedY) < 1e-9);
    assert.ok(Math.abs(current.vx - expectedVx) < 1e-9);
    assert.ok(Math.abs(current.vy - expectedVy) < 1e-9);
  });
});

describe('Wind calculation & range effects', () => {
  it('converts wind level to signed horizontal acceleration without negative zero', () => {
    assert.equal(windLevelToAcceleration(0, 22), 0);
    assert.equal(Object.is(windLevelToAcceleration(-0, 22), -0), false);
    assert.equal(windLevelToAcceleration(5, 22), 110);
    assert.equal(windLevelToAcceleration(-5, 22), -110);
  });

  it('generates bounded integer wind levels across rng edge cases', () => {
    const { windMinLevel, windMaxLevel } = GAME_CONFIG.physics;
    assert.equal(generateRandomWind(windMinLevel, windMaxLevel, () => 0), windMinLevel);
    assert.equal(generateRandomWind(windMinLevel, windMaxLevel, () => 0.999999), windMaxLevel);
    assert.equal(generateRandomWind(windMinLevel, windMaxLevel, () => 0.5), 0);
  });

  it('extends range on tailwind and shortens range on headwind', () => {
    const launch = calculateLaunchVelocity(
      0.55,
      GAME_CONFIG.physics.fixedLaunchAngleDeg,
      1,
      GAME_CONFIG.physics.minLaunchSpeed,
      GAME_CONFIG.physics.maxLaunchSpeed,
    );

    const simulateGroundX = (windLevel: number): number => {
      let body = { x: 216, y: 580, vx: launch.vx, vy: launch.vy, radius: 14 };
      const windAccel = windLevelToAcceleration(windLevel, GAME_CONFIG.physics.windForcePerLevel);
      for (let i = 0; i < 600; i += 1) {
        body = stepProjectileMotion(body, windAccel, GAME_CONFIG.physics.gravity, 1 / 60);
        if (body.y + body.radius >= GAME_CONFIG.canvas.groundY) {
          return body.x;
        }
      }
      return body.x;
    };

    const headwindX = simulateGroundX(-8);
    const calmX = simulateGroundX(0);
    const tailwindX = simulateGroundX(8);

    assert.ok(headwindX < calmX);
    assert.ok(calmX < tailwindX);
  });
});

describe('Collision detection & anti-tunneling', () => {
  it('accurately evaluates circle vs rectangle boundary overlaps', () => {
    const rect = { x: 100, y: 100, width: 50, height: 50 };
    assert.equal(checkCircleRectCollision({ x: 125, y: 125, radius: 10 }, rect), true);
    assert.equal(checkCircleRectCollision({ x: 90, y: 125, radius: 10 }, rect), true);
    assert.equal(checkCircleRectCollision({ x: 89.9, y: 125, radius: 10 }, rect), false);
    assert.equal(checkCircleRectCollision({ x: 93, y: 93, radius: 10 }, rect), true);
    assert.equal(checkCircleRectCollision({ x: 90, y: 90, radius: 10 }, rect), false);
  });

  it('prevents high-speed projectile from tunneling through central obstacle in a single frame', () => {
    const fastShot = {
      x: GAME_CONFIG.obstacle.hitbox.x - 40,
      y: GAME_CONFIG.obstacle.hitbox.y + 80,
      vx: 3000,
      vy: 0,
      radius: GAME_CONFIG.weapon.radius,
    };

    const result = evaluateShotStep(
      fastShot,
      0,
      0,
      0.05,
      {
        width: GAME_CONFIG.canvas.width,
        groundY: GAME_CONFIG.canvas.groundY,
        obstacle: GAME_CONFIG.obstacle.hitbox,
        target: GAME_CONFIG.players.p2.hitbox,
      },
      GAME_CONFIG.physics.subStepSec,
    );

    assert.equal(result.outcome, 'hit_obstacle');
    assert.notEqual(result.impactPoint, null);
  });
});

describe('Game state machine & HP deduction', () => {
  it('blocks low-power shots at the central obstacle without damaging P2', () => {
    const state = createInitialGameState(() => 0.5);
    assert.equal(state.windLevel, 0);

    assert.equal(startCharge(state), true);
    updateCharge(state, 0.32 / GAME_CONFIG.physics.chargeRatePerSecond);
    assert.equal(releaseCharge(state), true);

    const outcome = simulateUntilResolved(state, () => 0.75);
    assert.equal(outcome, 'hit_obstacle');
    assert.equal(state.players.p2.hp, GAME_CONFIG.players.p2.maxHp);
    assert.equal(state.phase, 'idle');
    assert.notEqual(state.windLevel, 0);
  });

  it('hits P2 on sweet-spot zero-wind charge, deducts HP, and handles defeat + MVP reset', () => {
    const state = createInitialGameState(() => 0.5);
    const hitsToDefeat = Math.ceil(GAME_CONFIG.players.p2.maxHp / GAME_CONFIG.weapon.baseDamage);

    for (let shot = 1; shot <= hitsToDefeat; shot += 1) {
      state.windLevel = 0;
      assert.equal(startCharge(state), true);
      updateCharge(state, 0.58 / GAME_CONFIG.physics.chargeRatePerSecond);
      assert.equal(releaseCharge(state), true);

      const outcome = simulateUntilResolved(state, () => 0.5);
      assert.equal(outcome, 'hit_target');
      const expectedHp = Math.max(
        0,
        GAME_CONFIG.players.p2.maxHp - shot * GAME_CONFIG.weapon.baseDamage,
      );
      assert.equal(state.players.p2.hp, expectedHp);
    }

    assert.equal(state.players.p2.hp, 0);
    assert.equal(state.targetDefeated, true);
    assert.equal(startCharge(state), false);

    // Extra damage never makes HP negative.
    assert.equal(applyDamage(state.players.p2, 50), 0);

    resetTargetForMvp(state, () => 0.25);
    assert.equal(state.players.p2.hp, GAME_CONFIG.players.p2.maxHp);
    assert.equal(state.targetDefeated, false);
    assert.equal(state.phase, 'idle');
    assert.equal(startCharge(state), true);
  });

  it('resolves minimal power on ground and extreme power out of bounds', () => {
    const groundState = createInitialGameState(() => 0.5);
    startCharge(groundState);
    updateCharge(groundState, 0.05 / GAME_CONFIG.physics.chargeRatePerSecond);
    releaseCharge(groundState);
    assert.equal(simulateUntilResolved(groundState, () => 0.5), 'hit_ground');

    const oobState = createInitialGameState(() => 0.99);
    startCharge(oobState);
    updateCharge(oobState, 5.0);
    assert.equal(oobState.chargePower, 1);
    releaseCharge(oobState);
    assert.equal(simulateUntilResolved(oobState, () => 0.5), 'out_of_bounds');
  });
});

describe('Multi-language i18n key parity & controller', () => {
  it('ensures zh-TW and en dictionaries share exact keys with non-empty values', () => {
    const zhKeys = collectKeyPaths(zhTW as unknown as Record<string, unknown>);
    const enKeys = collectKeyPaths(en as unknown as Record<string, unknown>);

    assert.deepEqual(zhKeys, enKeys);
    assert.ok(zhKeys.length > 0);

    const assertNonEmptyLeaves = (obj: Record<string, unknown>, label: string): void => {
      for (const [key, value] of Object.entries(obj)) {
        if (typeof value === 'object' && value !== null) {
          assertNonEmptyLeaves(value as Record<string, unknown>, `${label}.${key}`);
        } else {
          assert.equal(typeof value, 'string', `${label}.${key} must be a string`);
          assert.ok((value as string).trim().length > 0, `${label}.${key} must be non-empty`);
        }
      }
    };

    assertNonEmptyLeaves(zhTW as unknown as Record<string, unknown>, 'zhTW');
    assertNonEmptyLeaves(en as unknown as Record<string, unknown>, 'en');
  });

  it('defaults to zh-TW and switches locales cleanly via useLanguage().target()', () => {
    const lang = useLanguage();
    lang.setLocale('zh-TW');
    assert.equal(lang.getLocale(), 'zh-TW');
    assert.equal(lang.target().players.capybara, zhTW.players.capybara);

    const observed: string[] = [];
    const unsubscribe = lang.subscribe((next) => observed.push(next));

    lang.setLocale('en');
    assert.equal(lang.getLocale(), 'en');
    assert.equal(lang.target().players.capybara, en.players.capybara);
    assert.deepEqual(observed, ['en']);

    unsubscribe();
    lang.setLocale('zh-TW');
    assert.deepEqual(observed, ['en']);
  });
});
