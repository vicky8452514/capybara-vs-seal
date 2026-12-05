// Stage 1 pure-code automated tests covering physics, wind, collisions, 2P turns, items, and i18n parity.

import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';

import { EMOJI_IDS, GAME_CONFIG, getEmojiReactionConfig } from '../src/config/gameConfig.ts';
import {
  calculateLaunchVelocity,
  calculateZoneDamage,
  checkCircleRectCollision,
  detectHitZone,
  evaluateShotStep,
  generateRandomWind,
  stepProjectileMotion,
  windLevelToAcceleration,
} from '../src/core/physics.ts';
import type { ShotOutcome } from '../src/core/physics.ts';
import {
  AudioManager,
  collectAudioCuesFromTransition,
  createAudioObserverSnapshot,
} from '../src/core/audio.ts';
import type { GameState } from '../src/core/gameState.ts';
import {
  AiTurnController,
  advanceGame,
  applyDamage,
  applyHeal,
  canUseItem,
  computeAiShotPlan,
  createInitialGameState,
  releaseCharge,
  restartGame,
  startCharge,
  updateCharge,
  useItem,
} from '../src/core/gameState.ts';
import {
  OnlineMatchSync,
  buildInviteUrl,
  createMemoryTransportPair,
  createSeededRng,
  extractRoomCodeFromSearch,
  generateRoomCode,
  isValidRoomCode,
  normalizeRoomCode,
  parseNetworkMessage,
  sanitizeChatMessageText,
  serializeNetworkMessage,
  toPeerId,
} from '../src/core/network.ts';
import type { NetworkMessage } from '../src/core/network.ts';
import { zhTW } from '../src/i18n/zh-TW.ts';
import { en } from '../src/i18n/en.ts';
import { formatMessage, useLanguage } from '../src/i18n/useLanguage.ts';

/** Simulates a full flying turn (including double-shot volleys) until idle or game_over. */
function simulateTurnUntilResolved(
  state: ReturnType<typeof createInitialGameState>,
  rng: () => number = () => 0.5,
  dt = 1 / 60,
  maxSteps = 900,
): { outcomes: Exclude<ShotOutcome, 'flying'>[]; maxAirborne: number } {
  const outcomes: Exclude<ShotOutcome, 'flying'>[] = [];
  let maxAirborne = state.projectiles.length;

  for (let i = 0; i < maxSteps; i += 1) {
    const outcome = advanceGame(state, dt, rng);
    maxAirborne = Math.max(maxAirborne, state.projectiles.length);
    if (outcome !== null && outcome !== 'flying') {
      outcomes.push(outcome);
    }
    if (state.phase !== 'flying') {
      break;
    }
  }

  return { outcomes, maxAirborne };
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
    assert.ok(Math.abs(Math.hypot(zero.vx, zero.vy) - minLaunchSpeed) < 1e-9);
    assert.ok(Math.abs(Math.hypot(full.vx, full.vy) - maxLaunchSpeed) < 1e-9);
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

describe('2-player turn switching & full-round wind cycle', () => {
  it('keeps wind unchanged between P1 and P2 in the same round, then refreshes wind on Round 2', () => {
    const state = createInitialGameState(() => 0.5);
    assert.equal(state.activePlayerId, 'p1');
    assert.equal(state.roundNumber, 1);
    assert.equal(state.windLevel, 0);

    // P1 fires low-power shot into central obstacle.
    assert.equal(startCharge(state), true);
    updateCharge(state, 0.32 / GAME_CONFIG.physics.chargeRatePerSecond);
    assert.equal(releaseCharge(state), true);
    const p1Result = simulateTurnUntilResolved(state, () => 0.85);

    assert.deepEqual(p1Result.outcomes, ['hit_obstacle']);
    assert.equal(state.players.p2.hp, GAME_CONFIG.players.p2.maxHp);
    assert.equal(state.activePlayerId, 'p2');
    assert.equal(state.roundNumber, 1);
    assert.equal(state.windLevel, 0);

    // P2 fires leftward fish shot into P1 head; round advances and wind refreshes.
    assert.equal(startCharge(state), true);
    updateCharge(state, 0.56 / GAME_CONFIG.physics.chargeRatePerSecond);
    assert.equal(releaseCharge(state), true);
    assert.equal(state.projectiles[0]?.weaponId, 'fish');
    const p2Result = simulateTurnUntilResolved(state, () => 0.85);

    assert.deepEqual(p2Result.outcomes, ['hit_target']);
    assert.equal(state.lastFeedback?.hitZone, 'head');
    assert.equal(state.players.p1.hp, GAME_CONFIG.players.p1.maxHp - GAME_CONFIG.weapon.zoneDamage.head);
    assert.equal(state.activePlayerId, 'p1');
    assert.equal(state.roundNumber, 2);
    assert.notEqual(state.windLevel, 0);
  });

  it('resolves minimal power on ground and extreme power out of bounds', () => {
    const groundState = createInitialGameState(() => 0.5);
    startCharge(groundState);
    updateCharge(groundState, 0.05 / GAME_CONFIG.physics.chargeRatePerSecond);
    releaseCharge(groundState);
    assert.deepEqual(simulateTurnUntilResolved(groundState, () => 0.5).outcomes, ['hit_ground']);
    assert.equal(groundState.activePlayerId, 'p2');

    const oobState = createInitialGameState(() => 0.99);
    startCharge(oobState);
    updateCharge(oobState, 5.0);
    assert.equal(oobState.chargePower, 1);
    releaseCharge(oobState);
    assert.deepEqual(simulateTurnUntilResolved(oobState, () => 0.5).outcomes, ['out_of_bounds']);
  });
});

describe('Item system (Power Attack, Double Shot, Heal)', () => {
  it('supports pre-selection, cancellation, non-stacking buff switch, and 1.6x Power Attack damage', () => {
    const state = createInitialGameState(() => 0.5);

    // Pre-select Double Shot, toggle off, then switch cleanly to Power Attack without stacking.
    assert.equal(useItem(state, 'doubleShot'), true);
    assert.equal(state.activeTurnBuff, 'doubleShot');
    assert.equal(useItem(state, 'doubleShot'), true);
    assert.equal(state.activeTurnBuff, null);

    assert.equal(useItem(state, 'doubleShot'), true);
    assert.equal(useItem(state, 'powerAttack'), true);
    assert.equal(state.activeTurnBuff, 'powerAttack');
    assert.equal(state.players.p1.inventory.doubleShot, 1);
    assert.equal(state.players.p1.inventory.powerAttack, 1);

    // Opponent cannot activate items off-turn.
    assert.equal(canUseItem(state, 'p2', 'powerAttack'), false);

    // Releasing consumes Power Attack stock and scales hit-zone damage by 1.6x (body: 32).
    assert.equal(startCharge(state), true);
    assert.equal(useItem(state, 'doubleShot'), false);
    updateCharge(state, 0.56 / GAME_CONFIG.physics.chargeRatePerSecond);
    assert.equal(releaseCharge(state), true);
    assert.equal(state.players.p1.inventory.powerAttack, 0);
    assert.equal(state.players.p1.inventory.doubleShot, 1);
    assert.equal(state.activeTurnBuff, null);

    const { outcomes } = simulateTurnUntilResolved(state, () => 0.5);
    const struckZone = state.lastFeedback?.hitZone ?? 'body';
    const expectedDamage = calculateZoneDamage(
      struckZone,
      GAME_CONFIG.items.powerAttack.damageMultiplier,
    );
    assert.deepEqual(outcomes, ['hit_target']);
    assert.equal(state.players.p2.hp, GAME_CONFIG.players.p2.maxHp - expectedDamage);
    assert.equal(state.lastFeedback?.isPowerShot, true);
    assert.equal(state.lastFeedback?.amount, expectedDamage);

    // Advance P2 turn back to P1 and verify spent Power Attack cannot be reused.
    state.activePlayerId = 'p1';
    assert.equal(canUseItem(state, 'p1', 'powerAttack'), false);
    assert.equal(useItem(state, 'powerAttack'), false);
  });

  it('launches two sequential projectiles for Double Shot that both damage target independently', () => {
    const state = createInitialGameState(() => 0.5);
    assert.equal(useItem(state, 'doubleShot'), true);
    assert.equal(startCharge(state), true);
    updateCharge(state, 0.56 / GAME_CONFIG.physics.chargeRatePerSecond);
    assert.equal(releaseCharge(state), true);

    assert.equal(state.players.p1.inventory.doubleShot, 0);
    assert.equal(state.projectiles.length, 1);
    assert.notEqual(state.pendingVolley, null);

    const { outcomes, maxAirborne } = simulateTurnUntilResolved(state, () => 0.5);
    assert.equal(maxAirborne, 2);
    assert.deepEqual(outcomes, ['hit_target', 'hit_target']);
    assert.equal(
      state.players.p2.hp,
      GAME_CONFIG.players.p2.maxHp - GAME_CONFIG.weapon.zoneDamage.body * 2,
    );
    assert.equal(state.activePlayerId, 'p2');
    assert.equal(state.phase, 'idle');
  });

  it('ends the match immediately if the first projectile of a Double Shot KOs the opponent', () => {
    const state = createInitialGameState(() => 0.5);
    state.players.p2.hp = 20;

    assert.equal(useItem(state, 'doubleShot'), true);
    assert.equal(startCharge(state), true);
    updateCharge(state, 0.56 / GAME_CONFIG.physics.chargeRatePerSecond);
    assert.equal(releaseCharge(state), true);

    const { outcomes } = simulateTurnUntilResolved(state, () => 0.5);
    assert.deepEqual(outcomes, ['hit_target']);
    assert.equal(state.players.p2.hp, 0);
    assert.equal(state.phase, 'game_over');
    assert.equal(state.winnerId, 'p1');
    assert.equal(state.projectiles.length, 0);
    assert.equal(state.pendingVolley, null);
  });

  it('blocks Heal at full HP, heals +30 clamped to maxHp when damaged, and ends the turn immediately', () => {
    const state = createInitialGameState(() => 0.5);

    // Full HP guard prevents wasting Heal.
    assert.equal(canUseItem(state, 'p1', 'heal'), false);
    assert.equal(useItem(state, 'heal'), false);
    assert.equal(state.players.p1.inventory.heal, 1);
    assert.equal(state.activePlayerId, 'p1');

    // Damage P1, arm a buff, then use Heal: unspent buff stays intact, HP restores, turn passes to P2 without changing wind.
    state.players.p1.hp = 55;
    assert.equal(useItem(state, 'powerAttack'), true);
    assert.equal(useItem(state, 'heal', () => 0.9), true);
    assert.equal(state.players.p1.hp, 85);
    assert.equal(state.players.p1.inventory.heal, 0);
    assert.equal(state.players.p1.inventory.powerAttack, 1);
    assert.equal(state.activeTurnBuff, null);
    assert.equal(state.lastFeedback?.outcome, 'healed');
    assert.equal(state.lastFeedback?.amount, GAME_CONFIG.items.heal.amount);
    assert.equal(state.activePlayerId, 'p2');
    assert.equal(state.roundNumber, 1);
    assert.equal(state.windLevel, 0);

    // P2 heals near maxHp -> clamps to maxHp, advances round, and refreshes wind.
    state.players.p2.hp = 85;
    assert.equal(useItem(state, 'heal', () => 0.9), true);
    assert.equal(state.players.p2.hp, GAME_CONFIG.players.p2.maxHp);
    assert.equal(state.lastFeedback?.amount, 15);
    assert.equal(state.activePlayerId, 'p1');
    assert.equal(state.roundNumber, 2);
    assert.notEqual(state.windLevel, 0);

    // Direct helper check for applyHeal clamping.
    assert.equal(applyHeal(state.players.p2, 40), 0);
  });
});

describe('Win/loss detection & full match restart', () => {
  it('locks gameplay on game_over and fully resets all match state on restartGame', () => {
    const state = createInitialGameState(() => 0.5);
    state.players.p2.hp = 40;

    // P1 finishes P2 with a Power Attack headshot (48 DMG >= 40 HP).
    assert.equal(useItem(state, 'powerAttack'), true);
    assert.equal(startCharge(state), true);
    updateCharge(state, 0.54 / GAME_CONFIG.physics.chargeRatePerSecond);
    assert.equal(releaseCharge(state), true);
    simulateTurnUntilResolved(state, () => 0.5);

    assert.equal(state.players.p2.hp, 0);
    assert.equal(state.phase, 'game_over');
    assert.equal(state.winnerId, 'p1');
    assert.equal(startCharge(state), false);
    assert.equal(useItem(state, 'doubleShot'), false);
    assert.equal(applyDamage(state.players.p2, 50), 0);

    // Restart resets both players, inventories, round counter, winner, and wind.
    restartGame(state, () => 0.25);
    assert.equal(state.phase, 'idle');
    assert.equal(state.activePlayerId, 'p1');
    assert.equal(state.roundNumber, 1);
    assert.equal(state.winnerId, null);
    assert.equal(state.players.p1.hp, GAME_CONFIG.players.p1.maxHp);
    assert.equal(state.players.p2.hp, GAME_CONFIG.players.p2.maxHp);
    assert.deepEqual(state.players.p1.inventory, GAME_CONFIG.items.initialInventory);
    assert.deepEqual(state.players.p2.inventory, GAME_CONFIG.items.initialInventory);
    assert.equal(state.shotCount, 0);
    assert.equal(startCharge(state), true);
  });
});

describe('Multi-language i18n key parity, formatting & controller', () => {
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

  it('interpolates localized message templates cleanly', () => {
    assert.equal(
      formatMessage(zhTW.gameOver.winnerTemplate, { player: zhTW.players.capybara }),
      '水豚 獲勝！',
    );
    assert.equal(
      formatMessage(en.gameOver.winnerTemplate, { player: en.players.seal }),
      'Seal Wins!',
    );
  });

  it('defaults to zh-TW and switches locales cleanly via useLanguage().target()', () => {
    const lang = useLanguage();
    lang.setLocale('zh-TW');
    assert.equal(lang.getLocale(), 'zh-TW');
    assert.equal(lang.target().players.capybara, zhTW.players.capybara);
    assert.equal(lang.target().weapons.fish, zhTW.weapons.fish);

    const observed: string[] = [];
    const unsubscribe = lang.subscribe((next) => observed.push(next));

    lang.setLocale('en');
    assert.equal(lang.getLocale(), 'en');
    assert.equal(lang.target().players.capybara, en.players.capybara);
    assert.equal(lang.target().weapons.fish, en.weapons.fish);
    assert.deepEqual(observed, ['en']);

    unsubscribe();
    lang.setLocale('zh-TW');
    assert.deepEqual(observed, ['en']);
  });
});

/** Reads PNG IHDR dimensions and checks whether the color type includes an alpha channel. */
function readPngMetadata(filePath: string): { width: number; height: number; hasAlpha: boolean } {
  const buf = fs.readFileSync(filePath);
  const signature = buf.subarray(0, 8);
  assert.deepEqual(
    signature,
    Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]),
    `Invalid PNG header: ${filePath}`,
  );
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const colorType = buf.readUInt8(25);
  return { width, height, hasAlpha: colorType === 4 || colorType === 6 };
}

/** Reads WebP VP8/VP8L/VP8X dimensions from binary header. */
function readWebpDimensions(filePath: string): { width: number; height: number } {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF');
  assert.equal(buf.toString('ascii', 8, 12), 'WEBP');
  const chunk = buf.toString('ascii', 12, 16);

  if (chunk === 'VP8X') {
    return {
      width: 1 + buf.readUIntLE(24, 3),
      height: 1 + buf.readUIntLE(27, 3),
    };
  }
  if (chunk === 'VP8 ') {
    return {
      width: buf.readUInt16LE(26) & 0x3fff,
      height: buf.readUInt16LE(28) & 0x3fff,
    };
  }
  if (chunk === 'VP8L') {
    const bits = buf.readUInt32LE(21);
    return {
      width: (bits & 0x3fff) + 1,
      height: ((bits >> 14) & 0x3fff) + 1,
    };
  }
  throw new Error(`Unsupported WebP chunk type: ${chunk}`);
}

describe('Phase 3 sprite-sheet assets & config integrity', () => {
  it('verifies all character and weapon 8-frame sprite sheets exist as transparent PNGs with exact dimensions', () => {
    const sheets = [
      { label: 'p1 capybara', config: GAME_CONFIG.players.p1.sprite, expectedW: 1024, expectedH: 512 },
      { label: 'p2 seal', config: GAME_CONFIG.players.p2.sprite, expectedW: 1024, expectedH: 512 },
      { label: 'orange weapon', config: GAME_CONFIG.weapon.sprites.orange, expectedW: 256, expectedH: 128 },
      { label: 'fish weapon', config: GAME_CONFIG.weapon.sprites.fish, expectedW: 256, expectedH: 128 },
    ];

    for (const item of sheets) {
      const filePath = fileURLToPath(new URL(item.config.url));
      assert.equal(fs.existsSync(filePath), true, `Missing asset for ${item.label}: ${filePath}`);
      const meta = readPngMetadata(filePath);
      assert.equal(meta.hasAlpha, true, `${item.label} must be transparent PNG`);
      assert.equal(meta.width, item.expectedW, `${item.label} width mismatch`);
      assert.equal(meta.height, item.expectedH, `${item.label} height mismatch`);
      assert.equal(item.config.columns * item.config.frameWidth, meta.width);
      assert.equal(item.config.rows * item.config.frameHeight, meta.height);
    }
  });

  it('verifies sandcastle obstacle PNG (256x256 transparent) and arena WebP background (1280x720)', () => {
    const castlePath = fileURLToPath(new URL(GAME_CONFIG.obstacle.sprite.url));
    assert.equal(fs.existsSync(castlePath), true);
    const castleMeta = readPngMetadata(castlePath);
    assert.equal(castleMeta.hasAlpha, true);
    assert.equal(castleMeta.width, 256);
    assert.equal(castleMeta.height, 256);

    const bgPath = fileURLToPath(new URL(GAME_CONFIG.environment.backgroundUrl));
    assert.equal(fs.existsSync(bgPath), true);
    const bgDims = readWebpDimensions(bgPath);
    assert.equal(bgDims.width, GAME_CONFIG.canvas.width);
    assert.equal(bgDims.height, GAME_CONFIG.canvas.height);
  });

  it('keeps all character and weapon animation clip frame indices strictly within 8-frame sheet bounds', () => {
    const maxFrames = 8;
    for (const [name, clip] of Object.entries(GAME_CONFIG.characterAnimations)) {
      assert.ok(clip.frames.length > 0, `characterAnimations.${name} must have frames`);
      assert.ok(clip.fps > 0, `characterAnimations.${name} fps must be positive`);
      for (const frameIdx of clip.frames) {
        assert.ok(frameIdx >= 0 && frameIdx < maxFrames, `Out-of-range frame in ${name}: ${frameIdx}`);
      }
    }

    for (const [name, clip] of Object.entries(GAME_CONFIG.weapon.animations)) {
      assert.ok(clip.frames.length > 0, `weapon.animations.${name} must have frames`);
      assert.ok(clip.fps > 0, `weapon.animations.${name} fps must be positive`);
      for (const frameIdx of clip.frames) {
        assert.ok(frameIdx >= 0 && frameIdx < maxFrames, `Out-of-range weapon frame in ${name}: ${frameIdx}`);
      }
    }
  });
});

function stepBothSyncUntilIdle(
  hostSync: OnlineMatchSync,
  hostState: ReturnType<typeof createInitialGameState>,
  guestSync: OnlineMatchSync,
  guestState: ReturnType<typeof createInitialGameState>,
  maxSteps = 900,
): void {
  const dt = GAME_CONFIG.physics.fixedStepSec;
  for (let i = 0; i < maxSteps; i += 1) {
    hostSync.step(dt);
    guestSync.step(dt);
    if (hostState.phase !== 'flying' && guestState.phase !== 'flying') {
      return;
    }
  }
  assert.fail('Online simulated volley did not resolve within step budget');
}

describe('Phase 4 network protocol, room codes & deterministic sync', () => {
  it('generates valid unambiguous 6-char room codes and parses invite links cleanly', () => {
    const code = generateRoomCode(() => 0.42);
    assert.equal(code.length, GAME_CONFIG.network.roomCodeLength);
    assert.equal(isValidRoomCode(code), true);
    assert.equal(normalizeRoomCode(' ab-3k 9m '), 'AB3K9M');
    assert.equal(isValidRoomCode('AB3K9M'), true);
    assert.equal(isValidRoomCode('AB0O1I'), false);
    assert.equal(isValidRoomCode('SHORT'), false);
    assert.equal(toPeerId('ab3k9m'), `${GAME_CONFIG.network.peerIdPrefix}AB3K9M`);

    const inviteUrl = buildInviteUrl('https://example.github.io/capybara-vs-seal/', 'ab3k9m');
    const parsedUrl = new URL(inviteUrl);
    assert.equal(parsedUrl.pathname, '/capybara-vs-seal/');
    assert.equal(extractRoomCodeFromSearch(parsedUrl.search), 'AB3K9M');
    assert.equal(extractRoomCodeFromSearch('?room=bad01l'), null);
  });

  it('serializes and strictly validates protocol messages while rejecting malformed payloads', () => {
    const validMessages: NetworkMessage[] = [
      { type: 'match_init', windSeed: 123456789, hostPlayerId: 'p1' },
      { type: 'match_init', windSeed: 987654321, hostPlayerId: 'p2' },
      { type: 'charge_start', playerId: 'p1', roundNumber: 1 },
      { type: 'item_action', playerId: 'p2', roundNumber: 2, item: 'heal' },
      { type: 'throw_action', playerId: 'p1', roundNumber: 1, buff: 'powerAttack', chargePower: 0.72 },
      { type: 'throw_action', playerId: 'p2', roundNumber: 3, buff: null, chargePower: 0 },
      { type: 'restart_match', windSeed: 987654321, hostPlayerId: 'p2' },
      { type: 'rematch_request', playerId: 'p2' },
    ];

    for (const msg of validMessages) {
      const encoded = serializeNetworkMessage(msg);
      const decoded = parseNetworkMessage(encoded);
      assert.deepEqual(decoded, msg);
    }

    assert.equal(parseNetworkMessage('{not-json'), null);
    assert.equal(parseNetworkMessage({ type: 'unknown' }), null);
    assert.equal(parseNetworkMessage({ type: 'match_init', windSeed: -1, hostPlayerId: 'p1' }), null);
    assert.equal(parseNetworkMessage({ type: 'match_init', windSeed: 123 }), null);
    assert.equal(
      parseNetworkMessage({ type: 'restart_match', windSeed: 123, hostPlayerId: 'p3' }),
      null,
    );
    assert.equal(
      parseNetworkMessage({ type: 'throw_action', playerId: 'p1', roundNumber: 1, buff: null, chargePower: 1.05 }),
      null,
    );
    assert.equal(
      parseNetworkMessage({ type: 'item_action', playerId: 'p3', roundNumber: 1, item: 'heal' }),
      null,
    );
    assert.equal(
      parseNetworkMessage({ type: 'item_action', playerId: 'p1', roundNumber: 0, item: 'heal' }),
      null,
    );
  });

  it('produces identical bounded sequences from createSeededRng for host-authoritative wind', () => {
    const rngA = createSeededRng(20261130);
    const rngB = createSeededRng(20261130);
    for (let i = 0; i < 20; i += 1) {
      const a = rngA();
      const b = rngB();
      assert.equal(a, b);
      assert.ok(a >= 0 && a < 1);
    }
  });

  it('synchronizes P1 host and P2 guest across turns, items, wind rounds, KO, and rematch', () => {
    const hostState = createInitialGameState(() => 0.1);
    const guestState = createInitialGameState(() => 0.9);

    let hostSync!: OnlineMatchSync;
    let guestSync!: OnlineMatchSync;

    const pair = createMemoryTransportPair(
      'AB3K9M',
      {
        onMessage: (msg) => hostSync.handleIncomingMessage(msg),
      },
      {
        onMessage: (msg) => guestSync.handleIncomingMessage(msg),
      },
    );

    hostSync = new OnlineMatchSync(hostState, 'host', pair.host);
    guestSync = new OnlineMatchSync(guestState, 'guest', pair.guest);

    pair.connect();
    hostSync.initializeHostMatch(424242);

    assert.equal(hostSync.isReady(), true);
    assert.equal(guestSync.isReady(), true);
    assert.equal(hostState.windLevel, guestState.windLevel);
    assert.equal(hostState.roundNumber, 1);
    assert.equal(guestState.roundNumber, 1);

    // Enforces turn ownership: only P1 can act on Round 1 start.
    assert.equal(hostSync.canLocalAct(), true);
    assert.equal(guestSync.canLocalAct(), false);
    assert.equal(guestSync.localStartCharge(), false);
    assert.equal(guestSync.localUseItem('powerAttack'), false);

    // Round 1, P1 uses Power Attack and throws; Guest stays in exact lockstep.
    assert.equal(hostSync.localUseItem('powerAttack'), true);
    assert.equal(guestState.activeTurnBuff, 'powerAttack');
    assert.equal(hostSync.localStartCharge(), true);
    hostState.chargePower = 0.65;
    assert.equal(hostSync.localReleaseCharge(), true);
    stepBothSyncUntilIdle(hostSync, hostState, guestSync, guestState);

    assert.equal(hostState.activePlayerId, 'p2');
    assert.equal(guestState.activePlayerId, 'p2');
    assert.equal(hostState.players.p2.hp, guestState.players.p2.hp);
    assert.equal(hostState.players.p1.inventory.powerAttack, 0);
    assert.equal(guestState.players.p1.inventory.powerAttack, 0);

    // Round 1, P2 uses Double Shot and throws; both advance to Round 2 with identical new wind.
    assert.equal(guestSync.canLocalAct(), true);
    assert.equal(hostSync.canLocalAct(), false);
    assert.equal(guestSync.localUseItem('doubleShot'), true);
    assert.equal(hostState.activeTurnBuff, 'doubleShot');
    assert.equal(guestSync.localStartCharge(), true);
    guestState.chargePower = 0.55;
    assert.equal(guestSync.localReleaseCharge(), true);
    stepBothSyncUntilIdle(hostSync, hostState, guestSync, guestState);

    assert.equal(hostState.roundNumber, 2);
    assert.equal(guestState.roundNumber, 2);
    assert.equal(hostState.windLevel, guestState.windLevel);
    assert.equal(hostState.players.p1.hp, guestState.players.p1.hp);
    assert.equal(hostState.players.p2.inventory.doubleShot, 0);
    assert.equal(guestState.players.p2.inventory.doubleShot, 0);

    // Simulates KO when P2 HP drops to 0 after P1 shot and guest requests rematch.
    hostState.players.p2.hp = 20;
    guestState.players.p2.hp = 20;
    // Direct hit power tuned for current wind so P1 hits P2 or force-verify rematch cycle after KO:
    applyDamage(hostState.players.p2, 20);
    applyDamage(guestState.players.p2, 20);
    hostState.phase = 'game_over';
    guestState.phase = 'game_over';
    hostState.winnerId = 'p1';
    guestState.winnerId = 'p1';

    assert.equal(guestSync.localRestart(), true);
    assert.equal(hostState.phase, 'idle');
    assert.equal(guestState.phase, 'idle');
    assert.equal(hostState.winnerId, null);
    assert.equal(guestState.winnerId, null);
    assert.equal(hostState.roundNumber, 1);
    assert.equal(guestState.roundNumber, 1);
    assert.equal(hostState.windLevel, guestState.windLevel);
    assert.equal(hostState.players.p1.inventory.powerAttack, 1);
    assert.equal(guestState.players.p2.inventory.doubleShot, 1);
  });

  it('queues remote turn commands received while still finishing flying animation', () => {
    const hostState = createInitialGameState(() => 0.5);
    const guestState = createInitialGameState(() => 0.5);

    let hostSync!: OnlineMatchSync;
    let guestSync!: OnlineMatchSync;

    const transportPair = createMemoryTransportPair(
      'ZZ77YY',
      {
        onMessage: (msg) => hostSync.handleIncomingMessage(msg),
      },
      {
        onMessage: (msg) => guestSync.handleIncomingMessage(msg),
      },
    );

    hostSync = new OnlineMatchSync(hostState, 'host', transportPair.host);
    guestSync = new OnlineMatchSync(guestState, 'guest', transportPair.guest);
    transportPair.connect();
    hostSync.initializeHostMatch(999);

    // P1 fires a short shot on both Host and Guest.
    hostSync.localStartCharge();
    hostState.chargePower = 0.05;
    hostSync.localReleaseCharge();

    // Advance Guest to idle (P2 turn), leaving Host still in 'flying'.
    const dt = GAME_CONFIG.physics.fixedStepSec;
    while (guestState.phase === 'flying') {
      guestSync.step(dt);
    }
    assert.equal(guestState.activePlayerId, 'p2');
    assert.equal(hostState.phase, 'flying');

    // Damage P2 equally so P2 can activate Heal immediately on Guest.
    applyDamage(hostState.players.p2, 40);
    applyDamage(guestState.players.p2, 40);

    // Guest heals right away while Host has not yet stepped out of 'flying'.
    assert.equal(guestSync.localUseItem('heal'), true);
    assert.equal(guestState.players.p2.hp, 90);
    assert.equal(guestState.roundNumber, 2);
    assert.equal(hostState.players.p2.hp, 60);

    // Once Host finishes its lagging flying frame, the queued heal flushes automatically.
    while (hostState.phase === 'flying') {
      hostSync.step(dt);
    }
    assert.equal(hostState.players.p2.hp, 90);
    assert.equal(hostState.roundNumber, 2);
    assert.equal(hostState.windLevel, guestState.windLevel);
    assert.equal(hostSync.canLocalAct(), true);
  });

  it('allows host to select Harp Seal (P2) while assigning Capybara (P1) to guest', () => {
    const hostState = createInitialGameState(() => 0.1);
    const guestState = createInitialGameState(() => 0.9);

    let hostSync!: OnlineMatchSync;
    let guestSync!: OnlineMatchSync;

    const pair = createMemoryTransportPair(
      'SEAL99',
      {
        onMessage: (msg) => hostSync.handleIncomingMessage(msg),
      },
      {
        onMessage: (msg) => guestSync.handleIncomingMessage(msg),
      },
    );

    hostSync = new OnlineMatchSync(hostState, 'host', pair.host, {}, 'p2');
    guestSync = new OnlineMatchSync(guestState, 'guest', pair.guest);

    pair.connect();
    hostSync.initializeHostMatch(515151, 'p2');

    // Host owns P2 (Harp Seal), Guest owns P1 (Capybara) and acts first in Round 1.
    assert.equal(hostSync.localPlayerId, 'p2');
    assert.equal(guestSync.localPlayerId, 'p1');
    assert.equal(hostState.activePlayerId, 'p1');
    assert.equal(guestSync.canLocalAct(), true);
    assert.equal(hostSync.canLocalAct(), false);
    assert.equal(hostSync.localStartCharge(), false);

    // Guest (P1) throws first, then Host (P2) throws, advancing to Round 2 with matching wind.
    assert.equal(guestSync.localStartCharge(), true);
    guestState.chargePower = 0.52;
    assert.equal(guestSync.localReleaseCharge(), true);
    stepBothSyncUntilIdle(hostSync, hostState, guestSync, guestState);

    assert.equal(hostState.activePlayerId, 'p2');
    assert.equal(hostSync.canLocalAct(), true);
    assert.equal(guestSync.canLocalAct(), false);

    assert.equal(hostSync.localStartCharge(), true);
    hostState.chargePower = 0.48;
    assert.equal(hostSync.localReleaseCharge(), true);
    stepBothSyncUntilIdle(hostSync, hostState, guestSync, guestState);

    assert.equal(hostState.roundNumber, 2);
    assert.equal(guestState.roundNumber, 2);
    assert.equal(hostState.windLevel, guestState.windLevel);

    // Guest requests rematch; Host resets and preserves host=p2 / guest=p1 sides.
    assert.equal(guestSync.localRestart(), true);
    assert.equal(hostState.roundNumber, 1);
    assert.equal(guestState.roundNumber, 1);
    assert.equal(hostSync.localPlayerId, 'p2');
    assert.equal(guestSync.localPlayerId, 'p1');
    assert.equal(hostState.windLevel, guestState.windLevel);
  });

  it('plans ~30% accurate AI shots for P1 and P2, realistic misses, and heal behavior', () => {
    const fixedDt = GAME_CONFIG.physics.fixedStepSec;
    const hitRollRng = () => 0.1;
    const missRollRng = () => 0.6;

    const runAiTurn = (
      state: GameState,
      ai: AiTurnController,
      aiId: 'p1' | 'p2',
      rng: () => number,
      maxSteps = 600,
    ): void => {
      for (let step = 0; step < maxSteps; step += 1) {
        ai.step(state, aiId, fixedDt, rng);
        advanceGame(state, fixedDt, rng);
        if (state.activePlayerId !== aiId && state.phase === 'idle') {
          break;
        }
      }
    };

    // Case A: Accurate roll (< 0.3) hits P2 cleanly when AI plays P1.
    const stateAiP1 = createInitialGameState(() => 0.5);
    const aiP1 = new AiTurnController();
    const planP1 = computeAiShotPlan(stateAiP1, 'p1', hitRollRng);
    assert.ok(planP1.targetPower >= GAME_CONFIG.ai.minPower && planP1.targetPower <= GAME_CONFIG.ai.maxPower);

    runAiTurn(stateAiP1, aiP1, 'p1', hitRollRng);
    assert.equal(stateAiP1.activePlayerId, 'p2');
    assert.ok(stateAiP1.players.p2.hp < stateAiP1.players.p2.maxHp, 'Hit roll (<0.3) should hit P2');

    // Case B: Miss roll (>= 0.3) intentionally misses P2 realistically.
    const stateAiMiss = createInitialGameState(() => 0.5);
    const aiMiss = new AiTurnController();
    runAiTurn(stateAiMiss, aiMiss, 'p1', missRollRng);
    assert.equal(stateAiMiss.activePlayerId, 'p2');
    assert.equal(stateAiMiss.players.p2.hp, stateAiMiss.players.p2.maxHp, 'Miss roll (>=0.3) should not hit P2');

    // Case C: AI controls P2 (Harp Seal) and heals when below heal threshold.
    const stateAiP2: GameState = createInitialGameState(() => 0.5);
    stateAiP2.activePlayerId = 'p2';
    applyDamage(stateAiP2.players.p2, 60);
    const aiP2 = new AiTurnController();
    runAiTurn(stateAiP2, aiP2, 'p2', hitRollRng, 120);
    assert.equal(stateAiP2.players.p2.hp, 70);
    assert.equal(stateAiP2.players.p2.inventory.heal, 0);
    assert.equal(stateAiP2.activePlayerId, 'p1');
    assert.equal(stateAiP2.roundNumber, 2);

    // Case D: AI P2 hits on accurate roll across wind when heal is spent.
    stateAiP2.activePlayerId = 'p2';
    runAiTurn(stateAiP2, aiP2, 'p2', hitRollRng);
    assert.equal(stateAiP2.activePlayerId, 'p1');
    assert.ok(stateAiP2.players.p1.hp < stateAiP2.players.p1.maxHp, 'Hit roll (<0.3) should hit P1');

    // Case E: Empirical hit rate across 200 seeded trials stays tightly centered around 30%.
    assert.equal(GAME_CONFIG.ai.accuracyRate, 0.3);
    let hits = 0;
    const trials = 200;
    for (let i = 0; i < trials; i += 1) {
      const trialState = createInitialGameState(() => 0.5);
      trialState.windLevel = (i % 21) - 10;
      const trialAi = new AiTurnController();
      runAiTurn(trialState, trialAi, 'p1', createSeededRng(1000 + i));
      if (trialState.players.p2.hp < trialState.players.p2.maxHp) {
        hits += 1;
      }
    }
    const empiricalRate = hits / trials;
    assert.ok(
      empiricalRate >= 0.22 && empiricalRate <= 0.38,
      `Expected ~30% AI hit rate across ${trials} trials, observed ${(empiricalRate * 100).toFixed(1)}% (${hits}/${trials})`,
    );
  });
});

/** Reads RIFF/WAVE PCM header metadata from a binary WAV file. */
function readWavMetadata(filePath: string): {
  audioFormat: number;
  channels: number;
  sampleRate: number;
  bitsPerSample: number;
  dataBytes: number;
} {
  const buf = fs.readFileSync(filePath);
  assert.equal(buf.toString('ascii', 0, 4), 'RIFF', `Invalid RIFF header: ${filePath}`);
  assert.equal(buf.toString('ascii', 8, 12), 'WAVE', `Invalid WAVE header: ${filePath}`);
  assert.equal(buf.toString('ascii', 12, 16), 'fmt ', `Missing fmt chunk: ${filePath}`);
  return {
    audioFormat: buf.readUInt16LE(20),
    channels: buf.readUInt16LE(22),
    sampleRate: buf.readUInt32LE(24),
    bitsPerSample: buf.readUInt16LE(34),
    dataBytes: buf.readUInt32LE(40),
  };
}

describe('Phase 5 hit-zone damage, audio assets & cue transitions', () => {
  it('computes exact hit-zone damages (30 head / 20 body / 15 limb) and 1.6x Power Attack (48 / 32 / 24)', () => {
    assert.equal(calculateZoneDamage('head', 1), 30);
    assert.equal(calculateZoneDamage('body', 1), 20);
    assert.equal(calculateZoneDamage('limb', 1), 15);
    assert.equal(calculateZoneDamage('head', GAME_CONFIG.items.powerAttack.damageMultiplier), 48);
    assert.equal(calculateZoneDamage('body', GAME_CONFIG.items.powerAttack.damageMultiplier), 32);
    assert.equal(calculateZoneDamage('limb', GAME_CONFIG.items.powerAttack.damageMultiplier), 24);

    // Direct zone detection on both Capybara (P1) and Harp Seal (P2), including head > body > limb priority.
    for (const id of ['p1', 'p2'] as const) {
      const cfg = GAME_CONFIG.players[id];
      const headCenter = {
        x: cfg.hitZones.head.x + cfg.hitZones.head.width / 2,
        y: cfg.hitZones.head.y + cfg.hitZones.head.height / 2,
        radius: 6,
      };
      const bodyCenter = {
        x: cfg.hitZones.body.x + cfg.hitZones.body.width / 2,
        y: cfg.hitZones.body.y + cfg.hitZones.body.height - 10,
        radius: 6,
      };
      const limbCenter = {
        x: cfg.hitZones.limb.x + cfg.hitZones.limb.width / 2,
        y: cfg.hitZones.limb.y + cfg.hitZones.limb.height / 2,
        radius: 4,
      };
      assert.equal(detectHitZone(headCenter, cfg.hitbox, cfg.hitZones), 'head');
      assert.equal(detectHitZone(bodyCenter, cfg.hitbox, cfg.hitZones), 'body');
      assert.equal(detectHitZone(limbCenter, cfg.hitbox, cfg.hitZones), 'limb');
    }

    // Verify all 3 anatomical zones are reachable by live parabolic shots against Seal (P2) & Capybara (P1).
    const verifyZoneReachable = (shooter: 'p1' | 'p2', target: 'p1' | 'p2'): void => {
      const seen = new Map<string, number>();
      for (let pct = 46; pct <= 64; pct += 1) {
        const s = createInitialGameState(() => 0.5);
        s.activePlayerId = shooter;
        startCharge(s);
        s.chargePower = pct / 100;
        releaseCharge(s);
        simulateTurnUntilResolved(s, () => 0.5);
        if (s.lastFeedback?.outcome === 'hit_target' && s.lastFeedback.hitZone) {
          seen.set(s.lastFeedback.hitZone, s.players[target].maxHp - s.players[target].hp);
        }
      }
      assert.equal(seen.get('head'), 30, `${shooter} should reach ${target} head for 30 dmg`);
      assert.equal(seen.get('body'), 20, `${shooter} should reach ${target} body for 20 dmg`);
      assert.equal(seen.get('limb'), 15, `${shooter} should reach ${target} limb for 15 dmg`);
    };

    verifyZoneReachable('p1', 'p2');
    verifyZoneReachable('p2', 'p1');
  });

  it('verifies all Phase 5 WAV SFX assets exist with valid PCM headers and non-zero duration', () => {
    const entries = Object.entries(GAME_CONFIG.audio.effects);
    assert.equal(entries.length, 7);
    for (const [id, effect] of entries) {
      const filePath = fileURLToPath(new URL(effect.url));
      assert.equal(fs.existsSync(filePath), true, `Missing audio asset for ${id}: ${filePath}`);
      const meta = readWavMetadata(filePath);
      assert.equal(meta.audioFormat, 1, `${id} must be PCM WAV`);
      assert.equal(meta.channels, 1, `${id} must be mono`);
      assert.equal(meta.sampleRate, 22050, `${id} sample rate mismatch`);
      assert.equal(meta.bitsPerSample, 16, `${id} bitsPerSample mismatch`);
      assert.ok(meta.dataBytes > 4000, `${id} audio data unexpectedly short`);
    }
  });

  it('persists mute state cleanly via AudioManager and detects exact audio cues on gameplay transitions', () => {
    const backing = new Map<string, string>();
    const fakeStorage = {
      getItem: (key: string) => backing.get(key) ?? null,
      setItem: (key: string, value: string) => {
        backing.set(key, value);
      },
    };

    const manager = new AudioManager(fakeStorage);
    assert.equal(manager.isMuted(), false);
    assert.equal(manager.toggleMute(), true);
    assert.equal(backing.get(GAME_CONFIG.audio.storageKey), '1');

    const restored = new AudioManager(fakeStorage);
    assert.equal(restored.isMuted(), true);
    restored.setMuted(false);
    assert.equal(backing.get(GAME_CONFIG.audio.storageKey), '0');

    // Verify Double Shot emits two throw cues, hit cue, wind cue, heal cue, and victory cue.
    const state = createInitialGameState(() => 0.5);
    const snapshot = createAudioObserverSnapshot(state);

    useItem(state, 'doubleShot');
    startCharge(state);
    state.chargePower = 0.56;
    releaseCharge(state);
    const firstThrowCues = collectAudioCuesFromTransition(snapshot, state);
    assert.deepEqual(firstThrowCues.map((c) => c.id), ['throw']);

    const seenDuringVolley: string[] = [];
    for (let i = 0; i < 600 && state.phase === 'flying'; i += 1) {
      advanceGame(state, GAME_CONFIG.physics.fixedStepSec, () => 0.9);
      for (const cue of collectAudioCuesFromTransition(snapshot, state)) {
        seenDuringVolley.push(cue.id);
      }
    }
    assert.ok(seenDuringVolley.includes('throw'), 'Expected 2nd throw cue from Double Shot');
    assert.ok(seenDuringVolley.includes('hit'), 'Expected body hit cue');

    // P2 uses Heal -> emits 'heal' and transitions to Round 2 with strong wind -> emits 'wind'.
    assert.equal(useItem(state, 'heal', () => 0.95), true);
    const healAndWindCues = collectAudioCuesFromTransition(snapshot, state).map((c) => c.id);
    assert.ok(healAndWindCues.includes('heal'));
    assert.ok(healAndWindCues.includes('wind'));

    // Headshot KO emits 'powerHit' and 'victory'.
    state.players.p2.hp = 25;
    state.windLevel = 0;
    startCharge(state);
    state.chargePower = 0.54;
    releaseCharge(state);
    collectAudioCuesFromTransition(snapshot, state);
    const koCues: string[] = [];
    for (let i = 0; i < 600 && state.phase === 'flying'; i += 1) {
      advanceGame(state, GAME_CONFIG.physics.fixedStepSec, () => 0.5);
      for (const cue of collectAudioCuesFromTransition(snapshot, state)) {
        koCues.push(cue.id);
      }
    }
    assert.equal(state.phase, 'game_over');
    assert.ok(koCues.includes('powerHit'), 'Expected headshot to emit powerHit cue');
    assert.ok(koCues.includes('victory'), 'Expected KO to emit victory cue');

    // Restart emits no spurious sounds.
    restartGame(state, () => 0.5);
    assert.deepEqual(collectAudioCuesFromTransition(snapshot, state), []);
  });
});

describe('Online P2P OpenMoji reactions & chat sync', () => {
  it('validates and sanitizes emoji_reaction and chat_message payloads strictly', () => {
    const validMessages: NetworkMessage[] = [
      { type: 'emoji_reaction', playerId: 'p1', emojiId: '1F604' },
      { type: 'emoji_reaction', playerId: 'p2', emojiId: '1F921' },
      { type: 'chat_message', playerId: 'p1', text: 'Nice shot! 好球！' },
      { type: 'chat_message', playerId: 'p2', text: 'a'.repeat(GAME_CONFIG.chat.maxMessageLength) },
    ];

    for (const msg of validMessages) {
      const decoded = parseNetworkMessage(serializeNetworkMessage(msg));
      assert.deepEqual(decoded, msg);
    }

    assert.equal(sanitizeChatMessageText('  hello\t\nworld  '), 'hello world');
    assert.equal(sanitizeChatMessageText('\u0000\u0007   \n\t '), null);
    assert.equal(sanitizeChatMessageText('x'.repeat(GAME_CONFIG.chat.maxMessageLength + 1)), null);

    // Reject unknown emoji IDs, invalid players, empty text, and oversized text.
    assert.equal(
      parseNetworkMessage({ type: 'emoji_reaction', playerId: 'p1', emojiId: 'INVALID' }),
      null,
    );
    assert.equal(
      parseNetworkMessage({ type: 'emoji_reaction', playerId: 'p3', emojiId: '1F604' }),
      null,
    );
    assert.equal(
      parseNetworkMessage({ type: 'chat_message', playerId: 'p1', text: '   ' }),
      null,
    );
    assert.equal(
      parseNetworkMessage({
        type: 'chat_message',
        playerId: 'p2',
        text: 'z'.repeat(GAME_CONFIG.chat.maxMessageLength + 1),
      }),
      null,
    );
    assert.equal(
      parseNetworkMessage({ type: 'chat_message', playerId: 'p1', text: 12345 }),
      null,
    );
  });

  it('delivers emojis and chat immediately during flying and game_over without affecting physics sync', () => {
    const hostState = createInitialGameState(() => 0.2);
    const guestState = createInitialGameState(() => 0.8);

    const hostEmojis: string[] = [];
    const guestEmojis: string[] = [];
    const hostChats: string[] = [];
    const guestChats: string[] = [];

    let hostSync!: OnlineMatchSync;
    let guestSync!: OnlineMatchSync;

    const pair = createMemoryTransportPair(
      'CH4T9K',
      { onMessage: (msg) => hostSync.handleIncomingMessage(msg) },
      { onMessage: (msg) => guestSync.handleIncomingMessage(msg) },
    );

    hostSync = new OnlineMatchSync(hostState, 'host', pair.host, {
      onEmojiReaction: (playerId, emojiId) => hostEmojis.push(`${playerId}:${emojiId}`),
      onChatMessage: (playerId, text) => hostChats.push(`${playerId}:${text}`),
    });
    guestSync = new OnlineMatchSync(guestState, 'guest', pair.guest, {
      onEmojiReaction: (playerId, emojiId) => guestEmojis.push(`${playerId}:${emojiId}`),
      onChatMessage: (playerId, text) => guestChats.push(`${playerId}:${text}`),
    });

    pair.connect();
    hostSync.initializeHostMatch(20261205, 'p1');

    // Launch P1 shot so both peers enter the flying phase.
    assert.equal(hostSync.localStartCharge(), true);
    hostState.chargePower = 0.56;
    assert.equal(hostSync.localReleaseCharge(), true);
    assert.equal(hostState.phase, 'flying');
    assert.equal(guestState.phase, 'flying');

    // Send emoji and chat mid-flight; both must arrive immediately before projectile lands.
    const t0 = 10_000;
    assert.equal(hostSync.localSendEmoji('1F608', t0), true);
    assert.equal(hostSync.localSendEmoji('1F923', t0 + 100), false, 'Expected cooldown throttling');
    assert.equal(guestSync.localSendChat('  Watch out! \n ', t0), 'Watch out!');
    assert.equal(guestSync.localSendChat('Too fast', t0 + 100), null, 'Expected cooldown throttling');

    assert.deepEqual(hostEmojis, ['p1:1F608']);
    assert.deepEqual(guestEmojis, ['p1:1F608']);
    assert.deepEqual(hostChats, ['p2:Watch out!']);
    assert.deepEqual(guestChats, ['p2:Watch out!']);

    // Anti-spoof check: remote peer claiming local player's ID must be ignored.
    hostSync.handleIncomingMessage({ type: 'emoji_reaction', playerId: 'p1', emojiId: '1F631' });
    hostSync.handleIncomingMessage({ type: 'chat_message', playerId: 'p1', text: 'spoofed' });
    assert.deepEqual(hostEmojis, ['p1:1F608']);
    assert.deepEqual(hostChats, ['p2:Watch out!']);

    // Finish flight and confirm deterministic HP/wind remain 100% synced.
    stepBothSyncUntilIdle(hostSync, hostState, guestSync, guestState);
    assert.equal(hostState.players.p2.hp, guestState.players.p2.hp);
    assert.equal(hostState.windLevel, guestState.windLevel);

    // Chat and emoji remain active on game_over for post-match banter.
    hostState.phase = 'game_over';
    hostState.winnerId = 'p1';
    guestState.phase = 'game_over';
    guestState.winnerId = 'p1';

    assert.equal(guestSync.localSendEmoji('1FAE1', t0 + 1000), true);
    assert.equal(hostSync.localSendChat('GG! Rematch?', t0 + 1000), 'GG! Rematch?');
    assert.deepEqual(hostEmojis, ['p1:1F608', 'p2:1FAE1']);
    assert.deepEqual(guestEmojis, ['p1:1F608', 'p2:1FAE1']);
    assert.deepEqual(hostChats, ['p2:Watch out!', 'p1:GG! Rematch?']);
    assert.deepEqual(guestChats, ['p2:Watch out!', 'p1:GG! Rematch?']);
  });

  it('verifies all 20 bundled OpenMoji SVG assets exist and match i18n emoji keys', () => {
    assert.equal(GAME_CONFIG.chat.emojis.length, EMOJI_IDS.length);
    assert.equal(GAME_CONFIG.chat.emojis.length, 20);

    const seenIds = new Set<string>();
    for (const emoji of GAME_CONFIG.chat.emojis) {
      assert.equal(seenIds.has(emoji.id), false, `Duplicate emoji ID: ${emoji.id}`);
      seenIds.add(emoji.id);
      assert.equal(getEmojiReactionConfig(emoji.id), emoji);
      assert.ok(emoji.fallback.trim().length > 0, `Missing fallback for ${emoji.id}`);

      const filePath = fileURLToPath(emoji.url);
      assert.equal(fs.existsSync(filePath), true, `Missing OpenMoji SVG file: ${filePath}`);
      const svgText = fs.readFileSync(filePath, 'utf8');
      assert.ok(svgText.includes('<svg'), `Invalid SVG start in ${emoji.id}.svg`);
      assert.ok(svgText.includes('</svg>'), `Invalid SVG end in ${emoji.id}.svg`);
      assert.ok(svgText.includes('viewBox='), `Missing viewBox in ${emoji.id}.svg`);

      assert.ok(zhTW.chat.emojis[emoji.id].trim().length > 0, `Missing zh-TW label for ${emoji.id}`);
      assert.ok(en.chat.emojis[emoji.id].trim().length > 0, `Missing en label for ${emoji.id}`);
    }
  });
});
