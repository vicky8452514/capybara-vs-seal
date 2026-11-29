// Centralized configuration for canvas geometry, physics constants, and entities.

export type PlayerId = 'p1' | 'p2';
export type FacingDirection = 1 | -1;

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
  readonly facing: FacingDirection;
  readonly maxHp: number;
  readonly hitbox: RectBounds;
  readonly muzzleOffset: Point2D;
  readonly visual: CharacterVisualConfig;
}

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
    fillColor: '#ff8c1a',
    strokeColor: '#b85300',
    trailMaxPoints: 28,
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
