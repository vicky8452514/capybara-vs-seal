// Application entrypoint: initializes language, mounts stage/lobby components, and runs fixed-step simulation.

import { GAME_CONFIG } from './config/gameConfig.ts';
import type { EmojiReactionId, PlayerId } from './config/gameConfig.ts';
import {
  AudioManager,
  collectAudioCuesFromTransition,
  createAudioObserverSnapshot,
} from './core/audio.ts';
import {
  AiTurnController,
  advanceGame,
  createInitialGameState,
  releaseCharge,
  restartGame,
  startCharge,
  useItem,
} from './core/gameState.ts';
import {
  OnlineMatchSync,
  connectPeerJsGuest,
  createPeerJsHost,
  extractRoomCodeFromSearch,
} from './core/network.ts';
import type { NetworkTransport } from './core/network.ts';
import { GameCanvas } from './components/GameCanvas.ts';
import { GameHUD } from './components/GameHUD.ts';
import type { GameHudSessionInfo, GameSessionMode } from './components/GameHUD.ts';
import { LobbyModal } from './components/LobbyModal.ts';
import { OnlineChat } from './components/OnlineChat.ts';
import { useLanguage } from './i18n/useLanguage.ts';

function syncDocumentLanguage(): void {
  const lang = useLanguage();
  document.documentElement.lang = lang.getLocale();
  document.title = lang.target().meta.title;
}

function clearRoomQueryParam(): void {
  const url = new URL(window.location.href);
  if (!url.searchParams.has(GAME_CONFIG.network.roomQueryParam)) {
    return;
  }
  url.searchParams.delete(GAME_CONFIG.network.roomQueryParam);
  window.history.replaceState(null, '', url.toString());
}

function bootstrap(): void {
  const root = document.getElementById('app');
  if (!root) {
    throw new Error('Root container #app not found.');
  }

  syncDocumentLanguage();
  useLanguage().subscribe(syncDocumentLanguage);

  const state = createInitialGameState();
  const aiController = new AiTurnController();
  const audioManager = new AudioManager();
  let audioSnapshot = createAudioObserverSnapshot(state);

  const syncAudioSnapshot = (): void => {
    audioSnapshot = createAudioObserverSnapshot(state);
  };

  const emitStateAudioCues = (): void => {
    const cues = collectAudioCuesFromTransition(audioSnapshot, state);
    for (const cue of cues) {
      audioManager.play(cue.id, cue.volumeScale);
    }
  };

  const unlockAudioOnFirstGesture = (): void => {
    audioManager.unlock();
  };
  window.addEventListener('pointerdown', unlockAudioOnFirstGesture, { once: true, capture: true });
  window.addEventListener('keydown', unlockAudioOnFirstGesture, { once: true, capture: true });

  let mode: GameSessionMode = 'local';
  let singleHumanPlayerId: PlayerId = 'p1';
  let transport: NetworkTransport | null = null;
  let onlineSync: OnlineMatchSync | null = null;
  let hasStartedAnyMatch = false;
  let isRoomWaiting = false;
  let isDisconnected = false;
  let rematchRequested = false;
  let physicsAccumulatorSec = 0;

  let lobbyModal!: LobbyModal;

  const getAiPlayerId = (): PlayerId => (singleHumanPlayerId === 'p1' ? 'p2' : 'p1');

  const canLocalControl = (): boolean => {
    if (lobbyModal.isVisible()) {
      return false;
    }
    if (mode === 'online') {
      return Boolean(onlineSync?.canLocalAct());
    }
    if (mode === 'single') {
      return (
        state.winnerId === null &&
        state.activePlayerId === singleHumanPlayerId &&
        (state.phase === 'idle' || state.phase === 'charging')
      );
    }
    return state.phase !== 'game_over';
  };

  const toggleLanguage = (): void => {
    const lang = useLanguage();
    lang.setLocale(lang.getLocale() === 'zh-TW' ? 'en' : 'zh-TW');
  };

  const getSessionInfo = (): GameHudSessionInfo => {
    if (mode === 'single') {
      return {
        mode: 'single',
        connectionState: 'local',
        localPlayerId: singleHumanPlayerId,
        aiPlayerId: getAiPlayerId(),
        isRoomHost: false,
        roomCode: null,
        matchReady: true,
        rematchRequested: false,
        muted: audioManager.isMuted(),
      };
    }

    if (mode !== 'online') {
      return {
        mode: 'local',
        connectionState: 'local',
        localPlayerId: null,
        aiPlayerId: null,
        isRoomHost: false,
        roomCode: null,
        matchReady: true,
        rematchRequested: false,
        muted: audioManager.isMuted(),
      };
    }

    let connectionState: GameHudSessionInfo['connectionState'] = 'connecting';
    if (isDisconnected) {
      connectionState = 'disconnected';
    } else if (transport?.isConnected()) {
      connectionState = 'connected';
    } else if (isRoomWaiting) {
      connectionState = 'waiting';
    }

    return {
      mode: 'online',
      connectionState,
      localPlayerId: onlineSync?.localPlayerId ?? null,
      aiPlayerId: null,
      isRoomHost: onlineSync?.role === 'host',
      roomCode: transport?.roomCode ?? null,
      matchReady: Boolean(onlineSync?.isReady()),
      rematchRequested,
      muted: audioManager.isMuted(),
    };
  };

  const gameCanvas = new GameCanvas({
    canControl: canLocalControl,
    onStartCharge: () => {
      if (!canLocalControl()) {
        return;
      }
      if (mode === 'online') {
        onlineSync?.localStartCharge();
        return;
      }
      startCharge(state);
    },
    onReleaseCharge: () => {
      if (mode === 'online') {
        onlineSync?.localReleaseCharge();
        return;
      }
      if (mode === 'single' && state.activePlayerId !== singleHumanPlayerId) {
        return;
      }
      releaseCharge(state);
    },
  });

  const onlineChat = new OnlineChat({
    onSendEmoji: (emojiId) => {
      if (mode !== 'online' || !onlineSync) {
        return false;
      }
      return onlineSync.localSendEmoji(emojiId);
    },
    onSendChat: (text) => {
      if (mode !== 'online' || !onlineSync) {
        return false;
      }
      return onlineSync.localSendChat(text) !== null;
    },
  });

  const handleEmojiReaction = (playerId: PlayerId, emojiId: EmojiReactionId): void => {
    gameCanvas.showEmojiReaction(playerId, emojiId);
    onlineChat.appendEmojiMessage(playerId, emojiId);
  };

  const handleChatMessage = (playerId: PlayerId, text: string): void => {
    onlineChat.appendTextMessage(playerId, text);
  };

  const teardownOnlineSession = (): void => {
    if (transport) {
      transport.close();
      transport = null;
    }
    onlineSync = null;
    isRoomWaiting = false;
    isDisconnected = false;
    rematchRequested = false;
    physicsAccumulatorSec = 0;
    gameCanvas.resetInputState();
    gameCanvas.clearEmojiReactions();
    onlineChat.reset();
  };

  const startSingleMode = (humanPlayerId: PlayerId): void => {
    teardownOnlineSession();
    mode = 'single';
    singleHumanPlayerId = humanPlayerId;
    aiController.reset();
    restartGame(state);
    syncAudioSnapshot();
    hasStartedAnyMatch = true;
    clearRoomQueryParam();
    lobbyModal.setHostState('idle');
    lobbyModal.setJoinState('idle');
    lobbyModal.close();
  };

  const startLocalMode = (): void => {
    const shouldReset = mode !== 'local' || isDisconnected;
    teardownOnlineSession();
    aiController.reset();
    mode = 'local';
    if (shouldReset) {
      restartGame(state);
      syncAudioSnapshot();
    }
    hasStartedAnyMatch = true;
    clearRoomQueryParam();
    lobbyModal.setHostState('idle');
    lobbyModal.setJoinState('idle');
    lobbyModal.close();
  };

  const createOnlineRoom = (hostPlayerId: PlayerId): void => {
    teardownOnlineSession();
    aiController.reset();
    hasStartedAnyMatch = false;
    mode = 'online';
    clearRoomQueryParam();
    lobbyModal.setCanResume(false);
    lobbyModal.setHostState('creating');

    let hostTransport: NetworkTransport;
    let hostSync: OnlineMatchSync;

    hostTransport = createPeerJsHost({
      onReady: (roomCode) => {
        if (transport !== hostTransport) {
          return;
        }
        isRoomWaiting = true;
        lobbyModal.setHostState('waiting', roomCode);
      },
      onConnected: () => {
        if (transport !== hostTransport) {
          return;
        }
        isRoomWaiting = false;
        isDisconnected = false;
        rematchRequested = false;
        hasStartedAnyMatch = true;
        physicsAccumulatorSec = 0;
        hostSync.initializeHostMatch(undefined, hostPlayerId);
        syncAudioSnapshot();
        lobbyModal.setHostState('idle');
        lobbyModal.close();
      },
      onMessage: (message) => {
        if (transport !== hostTransport) {
          return;
        }
        hostSync.handleIncomingMessage(message);
      },
      onDisconnected: () => {
        if (transport !== hostTransport) {
          return;
        }
        isRoomWaiting = false;
        isDisconnected = true;
        rematchRequested = false;
        gameCanvas.resetInputState();
        lobbyModal.showDisconnected(false);
      },
      onError: (code) => {
        if (transport !== hostTransport) {
          return;
        }
        teardownOnlineSession();
        mode = 'local';
        lobbyModal.setHostState('idle');
        lobbyModal.setError(code);
      },
    });

    hostSync = new OnlineMatchSync(
      state,
      'host',
      hostTransport,
      {
        onMatchRestarted: () => {
          rematchRequested = false;
          physicsAccumulatorSec = 0;
          syncAudioSnapshot();
          gameCanvas.resetInputState();
        },
        onEmojiReaction: handleEmojiReaction,
        onChatMessage: handleChatMessage,
      },
      hostPlayerId,
    );

    transport = hostTransport;
    onlineSync = hostSync;
  };

  const joinOnlineRoom = (rawRoomCode: string): void => {
    teardownOnlineSession();
    aiController.reset();
    hasStartedAnyMatch = false;
    mode = 'online';
    lobbyModal.setCanResume(false);
    lobbyModal.setJoinState('connecting', rawRoomCode);

    let guestTransport: NetworkTransport;
    let guestSync: OnlineMatchSync;

    guestTransport = connectPeerJsGuest(rawRoomCode, {
      onConnected: () => {
        if (transport !== guestTransport) {
          return;
        }
        isDisconnected = false;
        rematchRequested = false;
        lobbyModal.setJoinState('syncing', guestTransport.roomCode);
      },
      onMessage: (message) => {
        if (transport !== guestTransport) {
          return;
        }
        guestSync.handleIncomingMessage(message);
      },
      onDisconnected: () => {
        if (transport !== guestTransport) {
          return;
        }
        isDisconnected = true;
        rematchRequested = false;
        gameCanvas.resetInputState();
        lobbyModal.showDisconnected(false);
      },
      onError: (code) => {
        if (transport !== guestTransport) {
          return;
        }
        teardownOnlineSession();
        mode = 'local';
        lobbyModal.setJoinState('idle');
        lobbyModal.setError(code);
      },
    });

    guestSync = new OnlineMatchSync(state, 'guest', guestTransport, {
      onMatchReady: () => {
        hasStartedAnyMatch = true;
        rematchRequested = false;
        physicsAccumulatorSec = 0;
        syncAudioSnapshot();
        gameCanvas.resetInputState();
        lobbyModal.setJoinState('idle');
        lobbyModal.close();
      },
      onMatchRestarted: () => {
        rematchRequested = false;
        physicsAccumulatorSec = 0;
        syncAudioSnapshot();
        gameCanvas.resetInputState();
      },
      onEmojiReaction: handleEmojiReaction,
      onChatMessage: handleChatMessage,
    });

    transport = guestTransport;
    onlineSync = guestSync;
  };

  const cancelPendingConnection = (): void => {
    teardownOnlineSession();
    mode = 'local';
    clearRoomQueryParam();
    lobbyModal.setHostState('idle');
    lobbyModal.setJoinState('idle');
  };

  lobbyModal = new LobbyModal({
    onSelectSingle: startSingleMode,
    onSelectLocal: startLocalMode,
    onCreateRoom: createOnlineRoom,
    onCancelHost: cancelPendingConnection,
    onJoinRoom: joinOnlineRoom,
    onCancelJoin: cancelPendingConnection,
    onClose: () => {
      lobbyModal.close();
    },
    onToggleLanguage: toggleLanguage,
  });

  const gameHud = new GameHUD({
    onUseItem: (item) => {
      if (mode === 'online') {
        onlineSync?.localUseItem(item);
        return;
      }
      if (mode === 'single' && state.activePlayerId !== singleHumanPlayerId) {
        return;
      }
      useItem(state, item);
    },
    onRestart: () => {
      if (mode === 'online') {
        if (onlineSync?.localRestart()) {
          if (onlineSync.role === 'guest') {
            rematchRequested = true;
          }
        }
        return;
      }
      aiController.reset();
      restartGame(state);
      syncAudioSnapshot();
    },
    onToggleLanguage: toggleLanguage,
    onToggleMute: () => {
      audioManager.toggleMute();
    },
    onOpenLobby: () => {
      gameCanvas.resetInputState();
      const canResume = hasStartedAnyMatch && !isDisconnected;
      lobbyModal.open({ canResume, disconnected: isDisconnected });
    },
  });

  gameCanvas.stageElement.append(gameHud.element, onlineChat.element, lobbyModal.element);
  root.appendChild(gameCanvas.stageElement);

  const handleUnload = (): void => {
    transport?.close();
  };
  window.addEventListener('pagehide', handleUnload);
  window.addEventListener('beforeunload', handleUnload);

  const initialInviteCode = extractRoomCodeFromSearch(window.location.search);
  if (initialInviteCode) {
    lobbyModal.open({
      modeTab: 'online',
      onlineTab: 'join',
      prefillCode: initialInviteCode,
      canResume: false,
    });
    joinOnlineRoom(initialInviteCode);
  } else {
    lobbyModal.open({ modeTab: 'single', canResume: false });
  }

  const initialSession = getSessionInfo();
  gameCanvas.render(state);
  gameHud.update(state, initialSession);
  onlineChat.updateSession(initialSession);

  let lastTimestamp = performance.now();

  const frame = (timestamp: number): void => {
    const rawDeltaSec = Math.max(0, (timestamp - lastTimestamp) / 1000);
    lastTimestamp = timestamp;
    const clampedDt = Math.min(rawDeltaSec, GAME_CONFIG.physics.maxFrameDeltaSec);
    const fixedDt = GAME_CONFIG.physics.fixedStepSec;

    physicsAccumulatorSec += clampedDt;
    while (physicsAccumulatorSec >= fixedDt) {
      if (mode === 'online' && onlineSync) {
        onlineSync.step(fixedDt);
      } else if (!lobbyModal.isVisible()) {
        if (mode === 'single') {
          aiController.step(state, getAiPlayerId(), fixedDt);
        }
        advanceGame(state, fixedDt);
      }
      emitStateAudioCues();
      physicsAccumulatorSec -= fixedDt;
    }

    const sessionInfo = getSessionInfo();
    emitStateAudioCues();
    gameCanvas.render(state, clampedDt);
    gameHud.update(state, sessionInfo);
    onlineChat.updateSession(sessionInfo);

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
