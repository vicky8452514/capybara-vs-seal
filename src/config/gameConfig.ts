// Centralized configuration for canvas geometry, physics constants, items, and entities.

export type PlayerId = 'p1' | 'p2';
export type FacingDirection = 1 | -1;
export type WeaponId = 'orange' | 'fish';
export type BuffItemType = 'doubleShot' | 'powerAttack';
export type ItemType = BuffItemType | 'heal';
export type HitZoneKind = 'head' | 'body' | 'limb';
export type SoundEffectId =
  | 'throw'
  | 'hit'
  | 'powerHit'
  | 'blocked'
  | 'heal'
  | 'wind'
  | 'victory';

export const EMOJI_IDS = [
  '1F604',
  '1F923',
  '1F60E',
  '1F61C',
  '1F631',
  '1F62D',
  '1F624',
  '1FAE0',
  '1F914',
  '1F97A',
  '1FAE1',
  '1F44D',
  '1F92C',
  '1F608',
  '1F44B',
  '1F921',
  '1F4A9',
  '1F525',
  '1F389',
  '2764',
] as const;

export type EmojiReactionId = (typeof EMOJI_IDS)[number];

export interface EmojiReactionConfig {
  readonly id: EmojiReactionId;
  readonly fallback: string;
  readonly url: string;
}

export interface RectBounds {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
}

export interface CharacterHitZones {
  readonly head: RectBounds;
  readonly body: RectBounds;
  readonly limb: RectBounds;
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
  readonly hitZones: CharacterHitZones;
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
  sfxThrow: new URL('../assets/audio/throw.wav', import.meta.url).href,
  sfxHit: new URL('../assets/audio/hit.wav', import.meta.url).href,
  sfxPowerHit: new URL('../assets/audio/power_hit.wav', import.meta.url).href,
  sfxBlocked: new URL('../assets/audio/blocked.wav', import.meta.url).href,
  sfxHeal: new URL('../assets/audio/heal.wav', import.meta.url).href,
  sfxWind: new URL('../assets/audio/wind.wav', import.meta.url).href,
  sfxVictory: new URL('../assets/audio/victory.wav', import.meta.url).href,
} as const;

// Static OpenMoji color SVG URLs (CC BY-SA 4.0) for Vite bundling and Node native tests.
const EMOJI_ASSET_URLS: Readonly<Record<EmojiReactionId, string>> = {
  '1F604': new URL('../assets/emojis/1F604.svg', import.meta.url).href,
  '1F923': new URL('../assets/emojis/1F923.svg', import.meta.url).href,
  '1F60E': new URL('../assets/emojis/1F60E.svg', import.meta.url).href,
  '1F61C': new URL('../assets/emojis/1F61C.svg', import.meta.url).href,
  '1F608': new URL('../assets/emojis/1F608.svg', import.meta.url).href,
  '1F631': new URL('../assets/emojis/1F631.svg', import.meta.url).href,
  '1F62D': new URL('../assets/emojis/1F62D.svg', import.meta.url).href,
  '1F624': new URL('../assets/emojis/1F624.svg', import.meta.url).href,
  '1F92C': new URL('../assets/emojis/1F92C.svg', import.meta.url).href,
  '1FAE0': new URL('../assets/emojis/1FAE0.svg', import.meta.url).href,
  '1F914': new URL('../assets/emojis/1F914.svg', import.meta.url).href,
  '1F97A': new URL('../assets/emojis/1F97A.svg', import.meta.url).href,
  '1F921': new URL('../assets/emojis/1F921.svg', import.meta.url).href,
  '1F4A9': new URL('../assets/emojis/1F4A9.svg', import.meta.url).href,
  '1FAE1': new URL('../assets/emojis/1FAE1.svg', import.meta.url).href,
  '1F44D': new URL('../assets/emojis/1F44D.svg', import.meta.url).href,
  '1F44B': new URL('../assets/emojis/1F44B.svg', import.meta.url).href,
  '1F525': new URL('../assets/emojis/1F525.svg', import.meta.url).href,
  '1F389': new URL('../assets/emojis/1F389.svg', import.meta.url).href,
  '2764': new URL('../assets/emojis/2764.svg', import.meta.url).href,
};

const EMOJI_FALLBACKS: Readonly<Record<EmojiReactionId, string>> = {
  '1F604': '😄',
  '1F923': '🤣',
  '1F60E': '😎',
  '1F61C': '😜',
  '1F631': '😱',
  '1F62D': '😭',
  '1F624': '😤',
  '1FAE0': '🫠',
  '1F914': '🤔',
  '1F97A': '🥺',
  '1FAE1': '🫡',
  '1F44D': '👍',
  '1F92C': '🤬',
  '1F608': '😈',
  '1F44B': '👋',
  '1F921': '🤡',
  '1F4A9': '💩',
  '1F525': '🔥',
  '1F389': '🎉',
  '2764': '❤️',
};

const EMOJI_REACTIONS: readonly EmojiReactionConfig[] = EMOJI_IDS.map((id) => ({
  id,
  fallback: EMOJI_FALLBACKS[id],
  url: EMOJI_ASSET_URLS[id],
}));

const EMOJI_REACTION_BY_ID: Readonly<Record<EmojiReactionId, EmojiReactionConfig>> =
  Object.fromEntries(EMOJI_REACTIONS.map((item) => [item.id, item])) as Readonly<
    Record<EmojiReactionId, EmojiReactionConfig>
  >;

/** Returns the curated OpenMoji reaction metadata for a validated emoji ID. */
export function getEmojiReactionConfig(id: EmojiReactionId): EmojiReactionConfig {
  return EMOJI_REACTION_BY_ID[id];
}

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
    // Body base damage; head (30) and rear/tail limb (15) override via zoneDamage.
    baseDamage: 20,
    zoneDamage: {
      head: 30,
      body: 20,
      limb: 15,
    } satisfies Record<HitZoneKind, number>,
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
      hitbox: { x: 158, y: 524, width: 104, height: 86 },
      hitZones: {
        // Red zone: head & snout (30 base dmg, 48 with Power Attack).
        head: { x: 218, y: 522, width: 45, height: 48 },
        // Core body & front legs (20 base dmg, 32 with Power Attack).
        body: { x: 184, y: 540, width: 58, height: 70 },
        // Blue zone: rear hindquarters (15 base dmg, 24 with Power Attack).
        limb: { x: 156, y: 540, width: 28, height: 70 },
      },
      muzzleOffset: { x: 88, y: 26 },
      heldWeaponOffset: { x: 100, y: 78 },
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
      hitbox: { x: 1002, y: 548, width: 136, height: 62 },
      hitZones: {
        // Red zone: round head (30 base dmg, 48 with Power Attack).
        head: { x: 1002, y: 547, width: 44, height: 48 },
        // Core torso & flippers (20 base dmg, 32 with Power Attack).
        body: { x: 1046, y: 560, width: 58, height: 50 },
        // Blue zone: tail fluke (15 base dmg, 24 with Power Attack).
        limb: { x: 1104, y: 576, width: 36, height: 34 },
      },
      muzzleOffset: { x: 32, y: 2 },
      heldWeaponOffset: { x: -10, y: 58 },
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
  audio: {
    storageKey: 'capy_seal_muted',
    masterVolume: 0.72,
    windTriggerMinLevel: 2,
    effects: {
      throw: { url: ASSET_URLS.sfxThrow, volume: 0.78 },
      hit: { url: ASSET_URLS.sfxHit, volume: 0.88 },
      powerHit: { url: ASSET_URLS.sfxPowerHit, volume: 0.96 },
      blocked: { url: ASSET_URLS.sfxBlocked, volume: 0.72 },
      heal: { url: ASSET_URLS.sfxHeal, volume: 0.82 },
      wind: { url: ASSET_URLS.sfxWind, volume: 0.65 },
      victory: { url: ASSET_URLS.sfxVictory, volume: 0.88 },
    } satisfies Record<SoundEffectId, { readonly url: string; readonly volume: number }>,
  },
  chat: {
    maxMessageLength: 120,
    maxHistoryMessages: 50,
    sendCooldownMs: 400,
    emojiBubbleDurationSec: 2.8,
    toastDurationSec: 4.0,
    triggerEmojiId: '1F604' satisfies EmojiReactionId,
    emojis: EMOJI_REACTIONS,
  },
} as const;
