// Centralized configuration for canvas geometry, physics constants, items, and entities.

export type PlayerId = 'p1' | 'p2';
export type FacingDirection = 1 | -1;
export type WeaponId = 'orange' | 'fish';
export type BuffItemType = 'doubleShot' | 'powerAttack';
export type ItemType = BuffItemType | 'heal';

export interface RectBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface Point2D {
  readonly x: number;
  readonly y: number;
}

export interface CharacterVisualConfig {
  readonly primaryColor: string;
  readonly secondaryColor: string;
  readonly accentColor: string;
  readonly eyeColor: string;
}

export interface CharacterConfig {
  readonly id: PlayerId;
  readonly nameKey: 'capybara' | 'seal';
  readonly weaponId: WeaponId;
  readonly facing: FacingDirection;
  readonly maxHp: number;
  readonly hitbox: RectBounds;
  readonly muzzleOffset: Point2D;
  readonly visual: CharacterVisualConfig;
}

export const ITEM_ORDER: readonly ItemType[] = ['doubleShot', 'powerAttack', 'heal'] as const;

export const GAME_CONFIG = {
  canvas: {
    width: 1280,
    height: 720,
    groundY: 640,
  },
  physics: {
    gravity: 680,
    fixedLaunchAngleDeg: 50,
    minLaunchSpeed: 300,
    maxLaunchSpeed: 1120,
    chargeRatePerSecond: 0.75,
    windMinLevel: -10,
    windMaxLevel: 10,
    windForcePerLevel: 22,
    subStepSec: 1 / 120,
    maxFrameDeltaSec: 0.05,
  },
  weapon: {
    radius: 14,
    baseDamage: 25,
    trailMaxPoints: 28,
    powerAuraColor: 'rgba(251, 146, 60, 0.5)',
    powerAuraCoreColor: 'rgba(254, 240, 138, 0.85)',
    powerTrailColor: 'rgba(251, 191, 36, 0.72)',
    powerAuraRadiusScale: 1.5,
    visuals: {
      orange: {
        fillColor: '#ff8c1a',
        strokeColor: '#b85300',
        leafColor: '#3b8c2a',
      },
      fish: {
        bodyColor: '#60a5fa',
        bellyColor: '#dbeafe',
        finColor: '#2563eb',
        strokeColor: '#1e3a8a',
        eyeColor: '#0f172a',
      },
    },
  },
  items: {
    initialInventory: {
      doubleShot: 1,
      powerAttack: 1,
      heal: 1,
    } satisfies Record<ItemType, number>,
    doubleShot: {
      projectileCount: 2,
      intervalSec: 0.25,
      damageMultiplier: 1.0,
    },
    powerAttack: {
      damageMultiplier: 1.6,
    },
    heal: {
      amount: 30,
    },
  },
  obstacle: {
    hitbox: {
      x: 614,
      y: 470,
      width: 52,
      height: 170,
    } satisfies RectBounds,
    fillColor: '#6d7785',
    highlightColor: '#8d99a8',
    strokeColor: '#3f4752',
  },
  players: {
    p1: {
      id: 'p1',
      nameKey: 'capybara',
      weaponId: 'orange',
      facing: 1,
      maxHp: 100,
      hitbox: { x: 140, y: 560, width: 80, height: 80 },
      muzzleOffset: { x: 76, y: 20 },
      visual: {
        primaryColor: '#8d5b3c',
        secondaryColor: '#c89b6e',
        accentColor: '#5c3822',
        eyeColor: '#1e1610',
      },
    } satisfies CharacterConfig,
    p2: {
      id: 'p2',
      nameKey: 'seal',
      weaponId: 'fish',
      facing: -1,
      maxHp: 100,
      hitbox: { x: 1060, y: 560, width: 80, height: 80 },
      muzzleOffset: { x: 4, y: 20 },
      visual: {
        primaryColor: '#e6edf3',
        secondaryColor: '#c5d1dc',
        accentColor: '#8b99a8',
        eyeColor: '#16202a',
      },
    } satisfies CharacterConfig,
  },
  environment: {
    skyTopColor: '#7ec8e3',
    skyBottomColor: '#d9f0fa',
    groundTopColor: '#76b041',
    groundBodyColor: '#5b8c32',
    groundLineColor: '#426b22',
    feedbackDurationSec: 1.6,
  },
} as const;
