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

/** Uniform 4x2 sprite sheet layout shared by characters and weapons. */
export interface SpriteSheetConfig {
  readonly url: string;
  readonly columns: number;
  readonly rows: number;
  readonly frameWidth: number;
  readonly frameHeight: number;
}

export interface CharacterSpriteConfig extends SpriteSheetConfig {
  readonly flipX: boolean;
  readonly drawSize: number;
  readonly offsetY: number;
}

export interface WeaponSpriteConfig extends SpriteSheetConfig {
  readonly flightDrawSize: number;
  readonly heldDrawSize: number;
  readonly powerDrawScale: number;
}

export interface AnimationClipConfig {
  readonly frames: readonly number[];
  readonly fps: number;
  readonly durationSec?: number;
}

export type CharacterClipName = 'idle' | 'charge' | 'throw' | 'hurt' | 'victory';
export type WeaponClipName = 'normal' | 'power';

export interface CharacterConfig {
  readonly id: PlayerId;
  readonly nameKey: 'capybara' | 'seal';
  readonly weaponId: WeaponId;
  readonly facing: FacingDirection;
  readonly maxHp: number;
  readonly hitbox: RectBounds;
  readonly muzzleOffset: Point2D;
  readonly heldWeaponOffset: Point2D;
  readonly visual: CharacterVisualConfig;
  readonly sprite: CharacterSpriteConfig;
}

// Static literal URLs keep Vite asset bundling and Node 24 native tests compatible.
const ASSET_URLS = {
  capybara: new URL('../assets/characters/capybara.png', import.meta.url).href,
  seal: new URL('../assets/characters/seal.png', import.meta.url).href,
  orange: new URL('../assets/weapons/orange.png', import.meta.url).href,
  fish: new URL('../assets/weapons/fish.png', import.meta.url).href,
  sandcastle: new URL('../assets/backgrounds/sandcastle.png', import.meta.url).href,
  arena: new URL('../assets/backgrounds/arena.webp', import.meta.url).href,
} as const;

const CHARACTER_SHEET = { columns: 4, rows: 2, frameWidth: 256, frameHeight: 256 } as const;
const WEAPON_SHEET = { columns: 4, rows: 2, frameWidth: 64, frameHeight: 64 } as const;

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
    fixedStepSec: 1 / 60,
    maxFrameDeltaSec: 0.05,
  },
  ai: {
    thinkDelaySec: 0.7,
    accuracyRate: 0.3,
    healThresholdRatio: 0.55,
    powerAttackChance: 0.4,
    doubleShotChance: 0.35,
    powerSearchSteps: 90,
    maxSimSteps: 260,
    nearMissMinPx: 50,
    nearMissMaxPx: 260,
    missFallbackOffset: 0.09,
    minPower: 0.12,
    maxPower: 0.98,
  },
  weapon: {
    radius: 14,
    baseDamage: 25,
    trailMaxPoints: 28,
    powerAuraColor: 'rgba(251, 146, 60, 0.5)',
    powerAuraCoreColor: 'rgba(254, 240, 138, 0.85)',
    powerTrailColor: 'rgba(251, 191, 36, 0.72)',
    powerAuraRadiusScale: 1.5,
    sprites: {
      orange: {
        url: ASSET_URLS.orange,
        ...WEAPON_SHEET,
        flightDrawSize: 36,
        heldDrawSize: 28,
        powerDrawScale: 1.15,
      } satisfies WeaponSpriteConfig,
      fish: {
        url: ASSET_URLS.fish,
        ...WEAPON_SHEET,
        flightDrawSize: 48,
        heldDrawSize: 36,
        powerDrawScale: 1.1,
      } satisfies WeaponSpriteConfig,
    },
    animations: {
      normal: { frames: [0, 1, 2, 3], fps: 10 },
      power: { frames: [4, 5, 6, 7], fps: 12 },
    } satisfies Record<WeaponClipName, AnimationClipConfig>,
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
    // Hitbox covers the grand sandcastle fortress walls and central keep, centered on x = 640.
    hitbox: {
      x: 575,
      y: 425,
      width: 130,
      height: 215,
    } satisfies RectBounds,
    sprite: {
      url: ASSET_URLS.sandcastle,
      drawSize: 270,
      offsetY: 4,
    },
    sandColor: '#e9c27d',
    sandShadeColor: '#c99a52',
    strokeColor: '#8a6430',
    flagColor: '#ef4444',
  },
  characterAnimations: {
    idle: { frames: [0, 1, 2, 3], fps: 3.5 },
    charge: { frames: [4], fps: 1 },
    throw: { frames: [5], fps: 1, durationSec: 0.35 },
    hurt: { frames: [6], fps: 1, durationSec: 0.45 },
    victory: { frames: [7], fps: 1 },
  } satisfies Record<CharacterClipName, AnimationClipConfig>,
  players: {
    p1: {
      id: 'p1',
      nameKey: 'capybara',
      weaponId: 'orange',
      facing: 1,
      maxHp: 100,
      hitbox: { x: 170, y: 530, width: 80, height: 80 },
      muzzleOffset: { x: 76, y: 20 },
      heldWeaponOffset: { x: 88, y: 72 },
      visual: {
        primaryColor: '#8d5b3c',
        secondaryColor: '#c89b6e',
        accentColor: '#5c3822',
        eyeColor: '#1e1610',
      },
      sprite: {
        url: ASSET_URLS.capybara,
        ...CHARACTER_SHEET,
        flipX: false,
        drawSize: 116,
        offsetY: 2,
      },
    } satisfies CharacterConfig,
    p2: {
      id: 'p2',
      nameKey: 'seal',
      weaponId: 'fish',
      facing: -1,
      maxHp: 100,
      hitbox: { x: 1030, y: 530, width: 80, height: 80 },
      muzzleOffset: { x: 4, y: 20 },
      heldWeaponOffset: { x: -38, y: 76 },
      visual: {
        primaryColor: '#e6edf3',
        secondaryColor: '#c5d1dc',
        accentColor: '#8b99a8',
        eyeColor: '#16202a',
      },
      sprite: {
        url: ASSET_URLS.seal,
        ...CHARACTER_SHEET,
        flipX: false,
        drawSize: 148,
        offsetY: 2,
      },
    } satisfies CharacterConfig,
  },
  environment: {
    backgroundUrl: ASSET_URLS.arena,
    skyTopColor: '#1e88e5',
    skyBottomColor: '#7cc4f5',
    seaColor: '#1565c0',
    boardwalkColor: '#a0784f',
    sandColor: '#f0cf8e',
    groundTopColor: '#e3bb76',
    groundBodyColor: '#d9ad62',
    groundLineColor: '#a37b3b',
    feedbackDurationSec: 1.6,
  },
  network: {
    roomCodeLength: 6,
    // Excludes visually ambiguous characters (0/O, 1/I/L) for cleaner code sharing.
    roomCodeAlphabet: '23456789ABCDEFGHJKLMNPQRSTUVWXYZ',
    peerIdPrefix: 'capy-seal-v1-',
    roomQueryParam: 'room',
    connectTimeoutMs: 15000,
    heartbeatIntervalMs: 2000,
    heartbeatTimeoutMs: 5500,
    maxHostIdRetries: 4,
    iceServers: [
      { urls: 'stun:stun.l.google.com:19302' },
      { urls: 'stun:stun1.l.google.com:19302' },
    ],
  },
} as const;
