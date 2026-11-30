// Audio manager: preloads WAV SFX, unlocks Web Audio safely on gesture, manages mute state, and detects state audio cues.

import { GAME_CONFIG } from '../config/gameConfig.ts';
import type { SoundEffectId } from '../config/gameConfig.ts';
import type { FeedbackState, GameState } from './gameState.ts';

export interface StorageLike {
  getItem(key: string): string | null;
  setItem(key: string, value: string): void;
}

export interface AudioEventCue {
  readonly id: SoundEffectId;
  readonly volumeScale?: number;
}

export interface AudioObserverSnapshot {
  shotCount: number;
  pendingVolleyRemaining: number;
  roundNumber: number;
  windLevel: number;
  lastFeedback: FeedbackState | null;
  winnerId: GameState['winnerId'];
}

/** Captures the initial GameState audio snapshot without emitting startup sounds. */
export function createAudioObserverSnapshot(state: GameState): AudioObserverSnapshot {
  return {
    shotCount: state.shotCount,
    pendingVolleyRemaining: state.pendingVolley?.remainingShots ?? 0,
    roundNumber: state.roundNumber,
    windLevel: state.windLevel,
    lastFeedback: state.lastFeedback,
    winnerId: state.winnerId,
  };
}

/**
 * Pure state-transition detector that returns sound cues for throw, follow-up volley,
 * hit/powerHit/blocked/heal feedback, round wind shifts, and match victory.
 */
export function collectAudioCuesFromTransition(
  prev: AudioObserverSnapshot,
  state: GameState,
): AudioEventCue[] {
  const cues: AudioEventCue[] = [];
  const currentVolleyRemaining = state.pendingVolley?.remainingShots ?? 0;

  // Match restart clears counters cleanly without emitting spurious SFX.
  const wasRestarted =
    state.shotCount < prev.shotCount ||
    (prev.winnerId !== null && state.winnerId === null);

  if (!wasRestarted) {
    if (state.shotCount > prev.shotCount) {
      cues.push({ id: 'throw' });
    } else if (
      currentVolleyRemaining < prev.pendingVolleyRemaining &&
      state.projectiles.length > 0
    ) {
      // Second projectile launched from a Double Shot volley.
      cues.push({ id: 'throw' });
    }

    if (state.lastFeedback !== null && state.lastFeedback !== prev.lastFeedback) {
      const fb = state.lastFeedback;
      if (fb.outcome === 'hit_target') {
        const isHeavy = fb.isPowerShot || fb.hitZone === 'head';
        cues.push({ id: isHeavy ? 'powerHit' : 'hit' });
      } else if (fb.outcome === 'healed') {
        cues.push({ id: 'heal' });
      } else if (fb.outcome === 'hit_obstacle') {
        cues.push({ id: 'blocked', volumeScale: 1.0 });
      } else if (fb.outcome === 'hit_ground') {
        cues.push({ id: 'blocked', volumeScale: 0.65 });
      }
    }

    if (state.winnerId !== null && prev.winnerId === null) {
      cues.push({ id: 'victory' });
    } else if (state.roundNumber > prev.roundNumber) {
      const absWind = Math.abs(state.windLevel);
      if (absWind >= GAME_CONFIG.audio.windTriggerMinLevel) {
        const maxAbs = Math.max(
          Math.abs(GAME_CONFIG.physics.windMinLevel),
          Math.abs(GAME_CONFIG.physics.windMaxLevel),
        );
        const scale = Math.min(1, 0.45 + 0.55 * (absWind / Math.max(1, maxAbs)));
        cues.push({ id: 'wind', volumeScale: scale });
      }
    }
  }

  prev.shotCount = state.shotCount;
  prev.pendingVolleyRemaining = currentVolleyRemaining;
  prev.roundNumber = state.roundNumber;
  prev.windLevel = state.windLevel;
  prev.lastFeedback = state.lastFeedback;
  prev.winnerId = state.winnerId;

  return cues;
}

function getDefaultStorage(): StorageLike | null {
  try {
    if (typeof globalThis.localStorage !== 'undefined') {
      return globalThis.localStorage;
    }
  } catch {
    // Ignore storage access errors in privacy-restricted environments.
  }
  return null;
}

/** Manages sound playback via Web Audio API with silent graceful degradation and mute persistence. */
export class AudioManager {
  private readonly storage: StorageLike | null;
  private muted: boolean;
  private unlocked = false;
  private context: AudioContext | null = null;
  private readonly buffers = new Map<SoundEffectId, AudioBuffer>();
  private readonly loading = new Map<SoundEffectId, Promise<void>>();
  private readonly muteListeners = new Set<(muted: boolean) => void>();

  constructor(storage: StorageLike | null = getDefaultStorage()) {
    this.storage = storage;
    this.muted = this.readInitialMutedState();
  }

  private readInitialMutedState(): boolean {
    if (!this.storage) {
      return false;
    }
    try {
      return this.storage.getItem(GAME_CONFIG.audio.storageKey) === '1';
    } catch {
      return false;
    }
  }

  public isMuted(): boolean {
    return this.muted;
  }

  public setMuted(muted: boolean): void {
    if (this.muted === muted) {
      return;
    }
    this.muted = muted;
    try {
      this.storage?.setItem(GAME_CONFIG.audio.storageKey, muted ? '1' : '0');
    } catch {
      // Ignore persistence errors when storage quota is unavailable.
    }
    for (const listener of this.muteListeners) {
      listener(this.muted);
    }
  }

  public toggleMute(): boolean {
    this.setMuted(!this.muted);
    if (!this.muted) {
      this.unlock();
    }
    return this.muted;
  }

  public subscribeMute(listener: (muted: boolean) => void): () => void {
    this.muteListeners.add(listener);
    return () => {
      this.muteListeners.delete(listener);
    };
  }

  /** Must be called inside a user gesture handler to satisfy browser autoplay rules. */
  public unlock(): void {
    this.unlocked = true;
    const ctx = this.ensureAudioContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore resume rejection if gesture context expired.
      });
    }
    this.preloadAll();
  }

  public preloadAll(): void {
    const ctx = this.ensureAudioContext();
    if (!ctx) {
      return;
    }
    const ids = Object.keys(GAME_CONFIG.audio.effects) as SoundEffectId[];
    for (const id of ids) {
      void this.ensureLoaded(id, ctx);
    }
  }

  public play(id: SoundEffectId, volumeScale = 1): void {
    if (this.muted || !this.unlocked) {
      return;
    }
    const ctx = this.ensureAudioContext();
    if (!ctx) {
      return;
    }
    if (ctx.state === 'suspended') {
      void ctx.resume().catch(() => {
        // Ignore resume failure silently.
      });
    }

    const buffer = this.buffers.get(id);
    if (buffer) {
      this.playBuffer(ctx, buffer, id, volumeScale);
      return;
    }

    void this.ensureLoaded(id, ctx).then(() => {
      if (this.muted) {
        return;
      }
      const loaded = this.buffers.get(id);
      if (loaded) {
        this.playBuffer(ctx, loaded, id, volumeScale);
      }
    });
  }

  private ensureAudioContext(): AudioContext | null {
    if (this.context) {
      return this.context;
    }
    const globalWithWebkit = globalThis as unknown as {
      AudioContext?: typeof AudioContext;
      webkitAudioContext?: typeof AudioContext;
    };
    const AudioCtx = globalWithWebkit.AudioContext ?? globalWithWebkit.webkitAudioContext;
    if (!AudioCtx) {
      return null;
    }
    try {
      this.context = new AudioCtx();
      return this.context;
    } catch {
      return null;
    }
  }

  private ensureLoaded(id: SoundEffectId, ctx: AudioContext): Promise<void> {
    if (this.buffers.has(id)) {
      return Promise.resolve();
    }
    const existing = this.loading.get(id);
    if (existing) {
      return existing;
    }
    const url = GAME_CONFIG.audio.effects[id].url;
    const task = fetch(url)
      .then((response) => {
        if (!response.ok) {
          return null;
        }
        return response.arrayBuffer();
      })
      .then((arrayBuffer) => {
        if (!arrayBuffer) {
          return null;
        }
        return ctx.decodeAudioData(arrayBuffer);
      })
      .then((decoded) => {
        if (decoded) {
          this.buffers.set(id, decoded);
        }
      })
      .catch(() => {
        // Silent graceful degradation if asset loading or decoding fails.
      })
      .finally(() => {
        this.loading.delete(id);
      });

    this.loading.set(id, task);
    return task;
  }

  private playBuffer(
    ctx: AudioContext,
    buffer: AudioBuffer,
    id: SoundEffectId,
    volumeScale: number,
  ): void {
    try {
      const source = ctx.createBufferSource();
      source.buffer = buffer;
      const gainNode = ctx.createGain();
      const baseVol = GAME_CONFIG.audio.effects[id].volume;
      gainNode.gain.value = Math.max(
        0,
        Math.min(1, GAME_CONFIG.audio.masterVolume * baseVol * volumeScale),
      );
      source.connect(gainNode);
      gainNode.connect(ctx.destination);
      source.start(0);
    } catch {
      // Ignore playback errors in restricted or headless environments.
    }
  }
}
