// Transport-agnostic P2P networking, room codes, protocol validation, and deterministic match sync.

import { EMOJI_IDS, GAME_CONFIG } from '../config/gameConfig.ts';
import type { BuffItemType, EmojiReactionId, ItemType, PlayerId } from '../config/gameConfig.ts';
import {
  advanceGame,
  applyRemoteItem,
  applyRemoteStartCharge,
  applyRemoteThrow,
  releaseCharge,
  restartGame,
  startCharge,
  useItem,
} from './gameState.ts';
import type { GameState } from './gameState.ts';
import type { ShotOutcome } from './physics.ts';

export type NetworkRole = 'host' | 'guest';

export type NetworkErrorCode =
  | 'invalid_room_code'
  | 'room_not_found'
  | 'room_id_taken'
  | 'connection_timeout'
  | 'signaling_error'
  | 'peer_disconnected'
  | 'webrtc_unsupported';

export type NetworkMessage =
  | {
      readonly type: 'match_init';
      readonly windSeed: number;
      readonly hostPlayerId: PlayerId;
    }
  | {
      readonly type: 'charge_start';
      readonly playerId: PlayerId;
      readonly roundNumber: number;
    }
  | {
      readonly type: 'item_action';
      readonly playerId: PlayerId;
      readonly roundNumber: number;
      readonly item: ItemType;
    }
  | {
      readonly type: 'throw_action';
      readonly playerId: PlayerId;
      readonly roundNumber: number;
      readonly buff: BuffItemType | null;
      readonly chargePower: number;
    }
  | {
      readonly type: 'restart_match';
      readonly windSeed: number;
      readonly hostPlayerId: PlayerId;
    }
  | {
      readonly type: 'rematch_request';
      readonly playerId: PlayerId;
    }
  | {
      readonly type: 'emoji_reaction';
      readonly playerId: PlayerId;
      readonly emojiId: EmojiReactionId;
    }
  | {
      readonly type: 'chat_message';
      readonly playerId: PlayerId;
      readonly text: string;
    };

export interface NetworkTransportEvents {
  readonly onReady?: (roomCode: string) => void;
  readonly onConnected?: () => void;
  readonly onMessage?: (message: NetworkMessage) => void;
  readonly onDisconnected?: () => void;
  readonly onError?: (code: NetworkErrorCode, detail?: string) => void;
}

export interface NetworkTransport {
  readonly role: NetworkRole;
  readonly roomCode: string;
  readonly isConnected: () => boolean;
  readonly send: (message: NetworkMessage) => boolean;
  readonly close: () => void;
}

const VALID_PLAYERS = new Set<string>(['p1', 'p2']);
const VALID_ITEMS = new Set<string>(['doubleShot', 'powerAttack', 'heal']);
const VALID_BUFFS = new Set<string>(['doubleShot', 'powerAttack']);
const VALID_EMOJI_IDS = new Set<string>(EMOJI_IDS);

/** Generates an unsigned 32-bit random seed suitable for deterministic PRNG sync. */
export function createRandomSeed(): number {
  if (typeof globalThis.crypto?.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    globalThis.crypto.getRandomValues(buffer);
    return buffer[0] >>> 0;
  }
  return Math.floor(Math.random() * 0x100000000) >>> 0;
}

/** Mulberry32 deterministic 32-bit PRNG producing values in [0, 1). */
export function createSeededRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) | 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Strips whitespace and uppercases user-entered pairing codes. */
export function normalizeRoomCode(raw: string): string {
  return raw.replace(/[\s-]+/g, '').toUpperCase();
}

/** Checks that a normalized room code matches exact configured length and alphabet. */
export function isValidRoomCode(raw: string): boolean {
  const code = normalizeRoomCode(raw);
  const { roomCodeLength, roomCodeAlphabet } = GAME_CONFIG.network;
  if (code.length !== roomCodeLength) {
    return false;
  }
  for (let i = 0; i < code.length; i += 1) {
    if (!roomCodeAlphabet.includes(code[i])) {
      return false;
    }
  }
  return true;
}

/** Generates a random pairing code from the unambiguous configured alphabet. */
export function generateRoomCode(rng: () => number = Math.random): string {
  const { roomCodeLength, roomCodeAlphabet } = GAME_CONFIG.network;
  let code = '';
  for (let i = 0; i < roomCodeLength; i += 1) {
    const clamped = Math.min(Math.max(rng(), 0), 0.999999999);
    const index = Math.floor(clamped * roomCodeAlphabet.length);
    code += roomCodeAlphabet[index];
  }
  return code;
}

/** Prefixes short room codes with a namespace to avoid collisions on shared PeerJS signaling. */
export function toPeerId(roomCode: string): string {
  return `${GAME_CONFIG.network.peerIdPrefix}${normalizeRoomCode(roomCode)}`;
}

/** Builds a shareable invite URL containing `?room=XXXXXX` while preserving existing path. */
export function buildInviteUrl(currentHref: string, roomCode: string): string {
  const url = new URL(currentHref);
  url.searchParams.set(GAME_CONFIG.network.roomQueryParam, normalizeRoomCode(roomCode));
  return url.toString();
}

/** Extracts and validates `?room=...` from a URL query string. */
export function extractRoomCodeFromSearch(search: string): string | null {
  const params = new URLSearchParams(search);
  const raw = params.get(GAME_CONFIG.network.roomQueryParam);
  if (!raw) {
    return null;
  }
  const normalized = normalizeRoomCode(raw);
  return isValidRoomCode(normalized) ? normalized : null;
}

function isUint32(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 0 && value <= 0xffffffff;
}

function isPositiveInt(value: unknown): value is number {
  return typeof value === 'number' && Number.isInteger(value) && value >= 1;
}

function isPlayerId(value: unknown): value is PlayerId {
  return typeof value === 'string' && VALID_PLAYERS.has(value);
}

function isItemType(value: unknown): value is ItemType {
  return typeof value === 'string' && VALID_ITEMS.has(value);
}

function isBuffOrNull(value: unknown): value is BuffItemType | null {
  return value === null || (typeof value === 'string' && VALID_BUFFS.has(value));
}

function isEmojiReactionId(value: unknown): value is EmojiReactionId {
  return typeof value === 'string' && VALID_EMOJI_IDS.has(value);
}

/** Strips control characters, collapses line breaks/tabs, and enforces configured chat length bounds. */
export function sanitizeChatMessageText(raw: string): string | null {
  const normalized = raw
    .replace(/[\r\n\t]+/g, ' ')
    .replace(/[\u0000-\u001F\u007F]/g, '')
    .trim();
  if (normalized.length === 0 || normalized.length > GAME_CONFIG.chat.maxMessageLength) {
    return null;
  }
  return normalized;
}

/** Serializes a validated protocol message to a JSON string. */
export function serializeNetworkMessage(message: NetworkMessage): string {
  return JSON.stringify(message);
}

/** Parses and validates an incoming JSON string or object into a typed NetworkMessage. */
export function parseNetworkMessage(raw: unknown): NetworkMessage | null {
  let payload: unknown = raw;
  if (typeof raw === 'string') {
    try {
      payload = JSON.parse(raw) as unknown;
    } catch {
      return null;
    }
  }

  if (typeof payload !== 'object' || payload === null) {
    return null;
  }

  const record = payload as Record<string, unknown>;
  switch (record.type) {
    case 'match_init':
      return isUint32(record.windSeed) && isPlayerId(record.hostPlayerId)
        ? {
            type: 'match_init',
            windSeed: record.windSeed,
            hostPlayerId: record.hostPlayerId,
          }
        : null;

    case 'restart_match':
      return isUint32(record.windSeed) && isPlayerId(record.hostPlayerId)
        ? {
            type: 'restart_match',
            windSeed: record.windSeed,
            hostPlayerId: record.hostPlayerId,
          }
        : null;

    case 'charge_start':
      return isPlayerId(record.playerId) && isPositiveInt(record.roundNumber)
        ? {
            type: 'charge_start',
            playerId: record.playerId,
            roundNumber: record.roundNumber,
          }
        : null;

    case 'item_action':
      return isPlayerId(record.playerId) &&
        isPositiveInt(record.roundNumber) &&
        isItemType(record.item)
        ? {
            type: 'item_action',
            playerId: record.playerId,
            roundNumber: record.roundNumber,
            item: record.item,
          }
        : null;

    case 'throw_action':
      return isPlayerId(record.playerId) &&
        isPositiveInt(record.roundNumber) &&
        isBuffOrNull(record.buff) &&
        typeof record.chargePower === 'number' &&
        Number.isFinite(record.chargePower) &&
        record.chargePower >= 0 &&
        record.chargePower <= 1
        ? {
            type: 'throw_action',
            playerId: record.playerId,
            roundNumber: record.roundNumber,
            buff: record.buff,
            chargePower: record.chargePower,
          }
        : null;

    case 'rematch_request':
      return isPlayerId(record.playerId)
        ? { type: 'rematch_request', playerId: record.playerId }
        : null;

    case 'emoji_reaction':
      return isPlayerId(record.playerId) && isEmojiReactionId(record.emojiId)
        ? {
            type: 'emoji_reaction',
            playerId: record.playerId,
            emojiId: record.emojiId,
          }
        : null;

    case 'chat_message': {
      if (!isPlayerId(record.playerId) || typeof record.text !== 'string') {
        return null;
      }
      const sanitized = sanitizeChatMessageText(record.text);
      return sanitized !== null
        ? {
            type: 'chat_message',
            playerId: record.playerId,
            text: sanitized,
          }
        : null;
    }

    default:
      return null;
  }
}

/** Creates an in-memory loopback transport pair for pure-code Stage 1 sync verification. */
export function createMemoryTransportPair(
  roomCode: string,
  hostEvents: NetworkTransportEvents,
  guestEvents: NetworkTransportEvents,
): { readonly host: NetworkTransport; readonly guest: NetworkTransport; readonly connect: () => void } {
  const normalizedCode = normalizeRoomCode(roomCode);
  let connected = false;
  let closed = false;

  const host: NetworkTransport = {
    role: 'host',
    roomCode: normalizedCode,
    isConnected: () => connected && !closed,
    send: (message) => {
      if (!connected || closed) {
        return false;
      }
      const parsed = parseNetworkMessage(serializeNetworkMessage(message));
      if (!parsed) {
        return false;
      }
      guestEvents.onMessage?.(parsed);
      return true;
    },
    close: () => {
      if (closed) {
        return;
      }
      const wasConnected = connected;
      closed = true;
      connected = false;
      if (wasConnected) {
        guestEvents.onDisconnected?.();
      }
    },
  };

  const guest: NetworkTransport = {
    role: 'guest',
    roomCode: normalizedCode,
    isConnected: () => connected && !closed,
    send: (message) => {
      if (!connected || closed) {
        return false;
      }
      const parsed = parseNetworkMessage(serializeNetworkMessage(message));
      if (!parsed) {
        return false;
      }
      hostEvents.onMessage?.(parsed);
      return true;
    },
    close: () => {
      if (closed) {
        return;
      }
      const wasConnected = connected;
      closed = true;
      connected = false;
      if (wasConnected) {
        hostEvents.onDisconnected?.();
      }
    },
  };

  return {
    host,
    guest,
    connect: () => {
      if (closed || connected) {
        return;
      }
      hostEvents.onReady?.(normalizedCode);
      guestEvents.onReady?.(normalizedCode);
      connected = true;
      hostEvents.onConnected?.();
      guestEvents.onConnected?.();
    },
  };
}

function mapPeerErrorToCode(errorType: unknown): NetworkErrorCode {
  switch (errorType) {
    case 'browser-incompatible':
      return 'webrtc_unsupported';
    case 'peer-unavailable':
      return 'room_not_found';
    case 'unavailable-id':
      return 'room_id_taken';
    default:
      return 'signaling_error';
  }
}

interface DataConnectionBindingState {
  isClosed: () => boolean;
  isConnected: () => boolean;
  setConnected: (value: boolean) => void;
  clearActiveConn: () => void;
  onBeforeConnectError?: () => void;
  onOpen?: () => void;
  onUnopenedCloseCode: NetworkErrorCode;
  onTransportDisconnect: () => void;
}

const CONTROL_HEARTBEAT = '__hb';
const CONTROL_LEAVE = '__leave';

function isInternalControlFrame(raw: unknown): string | null {
  if (typeof raw !== 'object' || raw === null) {
    return null;
  }
  const ctrl = (raw as Record<string, unknown>).__ctrl;
  return ctrl === CONTROL_HEARTBEAT || ctrl === CONTROL_LEAVE ? ctrl : null;
}

/** Binds DataConnection lifecycle, heartbeat, and ICE failure detection uniformly for Host and Guest. */
function bindDataConnection(
  conn: import('peerjs').DataConnection,
  events: NetworkTransportEvents,
  state: DataConnectionBindingState,
): () => void {
  let heartbeatTimer: ReturnType<typeof setInterval> | null = null;
  let lastSeenAt = Date.now();
  let iceDisconnectedAt: number | null = null;

  const stopTimers = (): void => {
    if (heartbeatTimer !== null) {
      clearInterval(heartbeatTimer);
      heartbeatTimer = null;
    }
  };

  const triggerDisconnect = (): void => {
    stopTimers();
    if (state.isClosed()) {
      return;
    }
    const wasConnected = state.isConnected();
    state.setConnected(false);
    state.clearActiveConn();
    state.onBeforeConnectError?.();
    if (wasConnected) {
      state.onTransportDisconnect();
      events.onDisconnected?.();
    } else {
      events.onError?.(state.onUnopenedCloseCode);
    }
  };

  const startHeartbeat = (): void => {
    stopTimers();
    lastSeenAt = Date.now();
    heartbeatTimer = setInterval(() => {
      if (state.isClosed() || !state.isConnected()) {
        stopTimers();
        return;
      }
      const now = Date.now();
      const iceTimedOut =
        iceDisconnectedAt !== null &&
        now - iceDisconnectedAt >= GAME_CONFIG.network.heartbeatTimeoutMs;
      if (now - lastSeenAt >= GAME_CONFIG.network.heartbeatTimeoutMs || iceTimedOut) {
        try {
          conn.close();
        } catch {
          // Ignore close errors during timeout teardown.
        }
        triggerDisconnect();
        return;
      }
      if (conn.open) {
        try {
          conn.send({ __ctrl: CONTROL_HEARTBEAT });
        } catch {
          // Next timeout tick handles broken channel teardown.
        }
      }
    }, GAME_CONFIG.network.heartbeatIntervalMs);
  };

  const handleOpen = (): void => {
    if (state.isClosed() || state.isConnected()) {
      return;
    }
    state.onOpen?.();
    state.setConnected(true);
    startHeartbeat();
    events.onConnected?.();
  };

  conn.on('data', (raw) => {
    if (state.isClosed()) {
      return;
    }
    lastSeenAt = Date.now();
    iceDisconnectedAt = null;
    const ctrl = isInternalControlFrame(raw);
    if (ctrl === CONTROL_HEARTBEAT) {
      return;
    }
    if (ctrl === CONTROL_LEAVE) {
      triggerDisconnect();
      return;
    }
    const parsed = parseNetworkMessage(raw);
    if (parsed) {
      events.onMessage?.(parsed);
    }
  });

  conn.on('iceStateChanged', (iceState) => {
    if (state.isClosed()) {
      return;
    }
    if (iceState === 'failed' || iceState === 'closed') {
      triggerDisconnect();
      return;
    }
    if (iceState === 'disconnected') {
      iceDisconnectedAt = iceDisconnectedAt ?? Date.now();
      return;
    }
    iceDisconnectedAt = null;
  });

  conn.on('close', triggerDisconnect);

  conn.on('error', (err) => {
    stopTimers();
    if (state.isClosed()) {
      return;
    }
    const wasConnected = state.isConnected();
    state.setConnected(false);
    state.clearActiveConn();
    state.onBeforeConnectError?.();
    if (wasConnected) {
      state.onTransportDisconnect();
      events.onDisconnected?.();
    } else {
      events.onError?.('signaling_error', err.message);
    }
  });

  if (conn.open) {
    handleOpen();
  } else {
    conn.on('open', handleOpen);
  }

  return stopTimers;
}

function sendLeaveAndClose(
  activeConn: import('peerjs').DataConnection | null,
  activePeer: import('peerjs').Peer | null,
  stopTimers: (() => void) | null,
): void {
  stopTimers?.();
  try {
    if (activeConn?.open) {
      activeConn.send({ __ctrl: CONTROL_LEAVE });
    }
  } catch {
    // Ignore send errors while unloading or closing.
  }
  try {
    activeConn?.close();
  } catch {
    // Ignore teardown errors during close.
  }
  try {
    activePeer?.destroy();
  } catch {
    // Ignore teardown errors during destroy.
  }
}

/** Creates a PeerJS WebRTC host transport using the free public signaling server. */
export function createPeerJsHost(events: NetworkTransportEvents): NetworkTransport {
  let closed = false;
  let connected = false;
  let currentRoomCode = generateRoomCode();
  let activePeer: import('peerjs').Peer | null = null;
  let activeConn: import('peerjs').DataConnection | null = null;
  let stopConnTimers: (() => void) | null = null;
  let retriesLeft = GAME_CONFIG.network.maxHostIdRetries;

  const transport: NetworkTransport = {
    role: 'host',
    get roomCode() {
      return currentRoomCode;
    },
    isConnected: () => connected && !closed,
    send: (message) => {
      if (!connected || closed || !activeConn || !activeConn.open) {
        return false;
      }
      activeConn.send(message);
      return true;
    },
    close: () => {
      if (closed) {
        return;
      }
      closed = true;
      connected = false;
      sendLeaveAndClose(activeConn, activePeer, stopConnTimers);
      stopConnTimers = null;
      activeConn = null;
      activePeer = null;
    },
  };

  if (typeof globalThis.RTCPeerConnection === 'undefined') {
    queueMicrotask(() => {
      if (!closed) {
        events.onError?.('webrtc_unsupported');
      }
    });
    return transport;
  }

  const startHostAttempt = async (): Promise<void> => {
    try {
      const { Peer } = await import('peerjs');
      if (closed) {
        return;
      }

      let peerOpened = false;
      const peer = new Peer(toPeerId(currentRoomCode), {
        config: { iceServers: [...GAME_CONFIG.network.iceServers] },
      });
      activePeer = peer;

      peer.on('open', () => {
        if (closed || activePeer !== peer) {
          return;
        }
        peerOpened = true;
        events.onReady?.(currentRoomCode);
      });

      peer.on('connection', (conn) => {
        if (closed || activePeer !== peer || activeConn !== null) {
          conn.close();
          return;
        }
        activeConn = conn;
        stopConnTimers = bindDataConnection(conn, events, {
          isClosed: () => closed || activeConn !== conn,
          isConnected: () => connected,
          setConnected: (value) => {
            connected = value;
          },
          clearActiveConn: () => {
            activeConn = null;
          },
          onUnopenedCloseCode: 'signaling_error',
          onTransportDisconnect: () => {
            closed = true;
            try {
              activePeer?.destroy();
            } catch {
              // Ignore cleanup errors on disconnect.
            }
            activePeer = null;
          },
        });
      });

      peer.on('error', (err) => {
        if (closed || activePeer !== peer) {
          return;
        }
        const errorType = (err as { type?: unknown }).type;
        if (!peerOpened && errorType === 'unavailable-id' && retriesLeft > 0) {
          retriesLeft -= 1;
          currentRoomCode = generateRoomCode();
          try {
            peer.destroy();
          } catch {
            // Ignore cleanup error before retrying another code.
          }
          void startHostAttempt();
          return;
        }
        // Ignore transient signaling errors once P2P DataChannel is already open.
        if (connected) {
          return;
        }
        events.onError?.(mapPeerErrorToCode(errorType), err.message);
      });
    } catch (error) {
      if (!closed) {
        const message = error instanceof Error ? error.message : String(error);
        events.onError?.('signaling_error', message);
      }
    }
  };

  void startHostAttempt();
  return transport;
}

/** Connects to a hosted PeerJS room by 6-char pairing code. */
export function connectPeerJsGuest(
  rawRoomCode: string,
  events: NetworkTransportEvents,
): NetworkTransport {
  const normalizedCode = normalizeRoomCode(rawRoomCode);
  let closed = false;
  let connected = false;
  let activePeer: import('peerjs').Peer | null = null;
  let activeConn: import('peerjs').DataConnection | null = null;
  let stopConnTimers: (() => void) | null = null;
  let connectTimer: ReturnType<typeof setTimeout> | null = null;

  const clearTimer = (): void => {
    if (connectTimer !== null) {
      clearTimeout(connectTimer);
      connectTimer = null;
    }
  };

  const transport: NetworkTransport = {
    role: 'guest',
    roomCode: normalizedCode,
    isConnected: () => connected && !closed,
    send: (message) => {
      if (!connected || closed || !activeConn || !activeConn.open) {
        return false;
      }
      activeConn.send(message);
      return true;
    },
    close: () => {
      if (closed) {
        return;
      }
      closed = true;
      connected = false;
      clearTimer();
      sendLeaveAndClose(activeConn, activePeer, stopConnTimers);
      stopConnTimers = null;
      activeConn = null;
      activePeer = null;
    },
  };

  if (!isValidRoomCode(normalizedCode)) {
    queueMicrotask(() => {
      if (!closed) {
        events.onError?.('invalid_room_code');
      }
    });
    return transport;
  }

  if (typeof globalThis.RTCPeerConnection === 'undefined') {
    queueMicrotask(() => {
      if (!closed) {
        events.onError?.('webrtc_unsupported');
      }
    });
    return transport;
  }

  connectTimer = setTimeout(() => {
    if (closed || connected) {
      return;
    }
    transport.close();
    events.onError?.('connection_timeout');
  }, GAME_CONFIG.network.connectTimeoutMs);

  const startGuestConnection = async (): Promise<void> => {
    try {
      const { Peer } = await import('peerjs');
      if (closed) {
        return;
      }

      const peer = new Peer({
        config: { iceServers: [...GAME_CONFIG.network.iceServers] },
      });
      activePeer = peer;

      peer.on('open', () => {
        if (closed || activePeer !== peer) {
          return;
        }
        events.onReady?.(normalizedCode);

        const conn = peer.connect(toPeerId(normalizedCode), {
          reliable: true,
          serialization: 'json',
        });
        activeConn = conn;
        stopConnTimers = bindDataConnection(conn, events, {
          isClosed: () => closed || activeConn !== conn,
          isConnected: () => connected,
          setConnected: (value) => {
            connected = value;
          },
          clearActiveConn: () => {
            activeConn = null;
          },
          onBeforeConnectError: clearTimer,
          onOpen: clearTimer,
          onUnopenedCloseCode: 'room_not_found',
          onTransportDisconnect: () => {
            closed = true;
            try {
              activePeer?.destroy();
            } catch {
              // Ignore cleanup errors on disconnect.
            }
            activePeer = null;
          },
        });
      });

      peer.on('error', (err) => {
        if (closed || activePeer !== peer || connected) {
          return;
        }
        clearTimer();
        const errorType = (err as { type?: unknown }).type;
        events.onError?.(mapPeerErrorToCode(errorType), err.message);
      });
    } catch (error) {
      if (!closed) {
        clearTimer();
        const message = error instanceof Error ? error.message : String(error);
        events.onError?.('signaling_error', message);
      }
    }
  };

  void startGuestConnection();
  return transport;
}

export interface OnlineSyncCallbacks {
  readonly onMatchReady?: () => void;
  readonly onMatchRestarted?: () => void;
  readonly onEmojiReaction?: (playerId: PlayerId, emojiId: EmojiReactionId) => void;
  readonly onChatMessage?: (playerId: PlayerId, text: string) => void;
}

/**
 * Coordinates deterministic GameState synchronization over an abstract NetworkTransport.
 * Host owns P1 and authoritative wind seeds; Guest owns P2 and replays exact commands.
 */
export class OnlineMatchSync {
  public readonly role: NetworkRole;
  public hostPlayerId: PlayerId;
  public localPlayerId: PlayerId;
  public remotePlayerId: PlayerId;

  private readonly state: GameState;
  private readonly transport: NetworkTransport;
  private readonly callbacks: OnlineSyncCallbacks;
  private readonly pendingRemoteQueue: NetworkMessage[] = [];
  private rng: () => number;
  private matchReady = false;
  private lastSocialSentAtMs = Number.NEGATIVE_INFINITY;

  constructor(
    state: GameState,
    role: NetworkRole,
    transport: NetworkTransport,
    callbacks: OnlineSyncCallbacks = {},
    hostPlayerId: PlayerId = 'p1',
  ) {
    this.state = state;
    this.role = role;
    this.hostPlayerId = hostPlayerId;
    this.localPlayerId = role === 'host' ? hostPlayerId : hostPlayerId === 'p1' ? 'p2' : 'p1';
    this.remotePlayerId = this.localPlayerId === 'p1' ? 'p2' : 'p1';
    this.transport = transport;
    this.callbacks = callbacks;
    this.rng = createSeededRng(0);
  }

  private applyPlayerRoles(hostPlayerId: PlayerId): void {
    this.hostPlayerId = hostPlayerId;
    this.localPlayerId =
      this.role === 'host' ? hostPlayerId : hostPlayerId === 'p1' ? 'p2' : 'p1';
    this.remotePlayerId = this.localPlayerId === 'p1' ? 'p2' : 'p1';
  }

  public isReady(): boolean {
    return this.matchReady && this.transport.isConnected();
  }

  public canLocalAct(): boolean {
    return (
      this.isReady() &&
      this.state.winnerId === null &&
      this.state.activePlayerId === this.localPlayerId &&
      (this.state.phase === 'idle' || this.state.phase === 'charging')
    );
  }

  /** Called by Host once the P2P DataChannel opens to broadcast initial seed and assigned sides. */
  public initializeHostMatch(
    seed: number = createRandomSeed(),
    hostPlayerId: PlayerId = this.hostPlayerId,
  ): void {
    if (this.role !== 'host') {
      return;
    }
    this.applyPlayerRoles(hostPlayerId);
    this.rng = createSeededRng(seed);
    this.pendingRemoteQueue.length = 0;
    restartGame(this.state, this.rng);
    this.matchReady = true;
    this.transport.send({
      type: 'match_init',
      windSeed: seed,
      hostPlayerId: this.hostPlayerId,
    });
    this.callbacks.onMatchReady?.();
  }

  public localStartCharge(): boolean {
    if (!this.canLocalAct() || this.state.phase !== 'idle') {
      return false;
    }
    const started = startCharge(this.state);
    if (started) {
      this.transport.send({
        type: 'charge_start',
        playerId: this.localPlayerId,
        roundNumber: this.state.roundNumber,
      });
    }
    return started;
  }

  public localUseItem(item: ItemType): boolean {
    if (!this.canLocalAct() || this.state.phase !== 'idle') {
      return false;
    }
    const roundNumber = this.state.roundNumber;
    const applied = useItem(this.state, item, this.rng);
    if (applied) {
      this.transport.send({
        type: 'item_action',
        playerId: this.localPlayerId,
        roundNumber,
        item,
      });
    }
    return applied;
  }

  public localReleaseCharge(): boolean {
    if (
      !this.isReady() ||
      this.state.phase !== 'charging' ||
      this.state.activePlayerId !== this.localPlayerId
    ) {
      return false;
    }
    const roundNumber = this.state.roundNumber;
    const buff = this.state.activeTurnBuff;
    const chargePower = this.state.chargePower;
    const released = releaseCharge(this.state);
    if (released) {
      this.transport.send({
        type: 'throw_action',
        playerId: this.localPlayerId,
        roundNumber,
        buff,
        chargePower,
      });
    }
    return released;
  }

  public localRestart(seed: number = createRandomSeed()): boolean {
    if (!this.isReady()) {
      return false;
    }
    if (this.role === 'host') {
      this.rng = createSeededRng(seed);
      this.pendingRemoteQueue.length = 0;
      restartGame(this.state, this.rng);
      this.transport.send({
        type: 'restart_match',
        windSeed: seed,
        hostPlayerId: this.hostPlayerId,
      });
      this.callbacks.onMatchRestarted?.();
      return true;
    }
    return this.transport.send({
      type: 'rematch_request',
      playerId: this.localPlayerId,
    });
  }

  /** Sends a validated OpenMoji reaction immediately regardless of turn or flight phase. */
  public localSendEmoji(emojiId: EmojiReactionId, nowMs = Date.now()): boolean {
    if (!this.isReady() || !isEmojiReactionId(emojiId)) {
      return false;
    }
    if (nowMs - this.lastSocialSentAtMs < GAME_CONFIG.chat.sendCooldownMs) {
      return false;
    }
    const sent = this.transport.send({
      type: 'emoji_reaction',
      playerId: this.localPlayerId,
      emojiId,
    });
    if (sent) {
      this.lastSocialSentAtMs = nowMs;
      this.callbacks.onEmojiReaction?.(this.localPlayerId, emojiId);
    }
    return sent;
  }

  /** Sanitizes and sends a chat message immediately regardless of turn or flight phase. */
  public localSendChat(rawText: string, nowMs = Date.now()): string | null {
    if (!this.isReady()) {
      return null;
    }
    if (nowMs - this.lastSocialSentAtMs < GAME_CONFIG.chat.sendCooldownMs) {
      return null;
    }
    const sanitized = sanitizeChatMessageText(rawText);
    if (sanitized === null) {
      return null;
    }
    const sent = this.transport.send({
      type: 'chat_message',
      playerId: this.localPlayerId,
      text: sanitized,
    });
    if (sent) {
      this.lastSocialSentAtMs = nowMs;
      this.callbacks.onChatMessage?.(this.localPlayerId, sanitized);
      return sanitized;
    }
    return null;
  }

  /** Steps deterministic simulation and flushes any queued remote commands once idle. */
  public step(dt: number): ShotOutcome | null {
    this.flushRemoteQueue();
    const outcome = advanceGame(this.state, dt, this.rng);
    this.flushRemoteQueue();
    return outcome;
  }

  public handleIncomingMessage(message: NetworkMessage): void {
    switch (message.type) {
      case 'match_init':
        if (this.role !== 'guest') {
          return;
        }
        this.applyPlayerRoles(message.hostPlayerId);
        this.rng = createSeededRng(message.windSeed);
        this.pendingRemoteQueue.length = 0;
        restartGame(this.state, this.rng);
        this.matchReady = true;
        this.callbacks.onMatchReady?.();
        return;

      case 'restart_match':
        if (this.role !== 'guest') {
          return;
        }
        this.applyPlayerRoles(message.hostPlayerId);
        this.rng = createSeededRng(message.windSeed);
        this.pendingRemoteQueue.length = 0;
        restartGame(this.state, this.rng);
        this.callbacks.onMatchRestarted?.();
        return;

      case 'rematch_request':
        if (this.role !== 'host' || message.playerId !== this.remotePlayerId) {
          return;
        }
        this.localRestart();
        return;

      case 'emoji_reaction':
        if (!this.matchReady || message.playerId !== this.remotePlayerId) {
          return;
        }
        this.callbacks.onEmojiReaction?.(message.playerId, message.emojiId);
        return;

      case 'chat_message':
        if (!this.matchReady || message.playerId !== this.remotePlayerId) {
          return;
        }
        this.callbacks.onChatMessage?.(message.playerId, message.text);
        return;

      case 'charge_start':
      case 'item_action':
      case 'throw_action':
        if (message.playerId !== this.remotePlayerId) {
          return;
        }
        if (this.state.phase === 'flying') {
          this.pendingRemoteQueue.push(message);
          return;
        }
        this.applyQueuedRemoteAction(message);
    }
  }

  private flushRemoteQueue(): void {
    while (this.pendingRemoteQueue.length > 0 && this.state.phase !== 'flying') {
      const next = this.pendingRemoteQueue.shift();
      if (next) {
        this.applyQueuedRemoteAction(next);
      }
    }
  }

  private applyQueuedRemoteAction(message: NetworkMessage): void {
    switch (message.type) {
      case 'charge_start':
        applyRemoteStartCharge(this.state, message.playerId, message.roundNumber);
        return;
      case 'item_action':
        applyRemoteItem(this.state, message.playerId, message.roundNumber, message.item, this.rng);
        return;
      case 'throw_action':
        applyRemoteThrow(this.state, {
          playerId: message.playerId,
          roundNumber: message.roundNumber,
          buff: message.buff,
          chargePower: message.chargePower,
        });
        return;
      default:
        return;
    }
  }
}
