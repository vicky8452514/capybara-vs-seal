// Application entrypoint: initializes language, mounts stage/lobby components, and runs fixed-step simulation.

import { GAME_CONFIG } from './config/gameConfig.ts';
import {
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
import type { GameHudSessionInfo } from './components/GameHUD.ts';
import { LobbyModal } from './components/LobbyModal.ts';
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

  let mode: 'local' | 'online' = 'local';
  let transport: NetworkTransport | null = null;
  let onlineSync: OnlineMatchSync | null = null;
  let hasStartedAnyMatch = false;
  let isRoomWaiting = false;
  let isDisconnected = false;
  let rematchRequested = false;
  let physicsAccumulatorSec = 0;

  let lobbyModal!: LobbyModal;

  const canLocalControl = (): boolean => {
    if (lobbyModal.isVisible()) {
      return false;
    }
    if (mode === 'online') {
      return Boolean(onlineSync?.canLocalAct());
    }
    return state.phase !== 'game_over';
  };

  const toggleLanguage = (): void => {
    const lang = useLanguage();
    lang.setLocale(lang.getLocale() === 'zh-TW' ? 'en' : 'zh-TW');
  };

  const getSessionInfo = (): GameHudSessionInfo => {
    if (mode !== 'online') {
      return {
        mode: 'local',
        connectionState: 'local',
        localPlayerId: null,
        roomCode: null,
        matchReady: true,
        rematchRequested: false,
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
      roomCode: transport?.roomCode ?? null,
      matchReady: Boolean(onlineSync?.isReady()),
      rematchRequested,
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
      releaseCharge(state);
    },
  });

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
  };

  const startLocalMode = (): void => {
    const wasOnlineOrDisconnected = mode === 'online' || isDisconnected;
    teardownOnlineSession();
    mode = 'local';
    if (wasOnlineOrDisconnected) {
      restartGame(state);
    }
    hasStartedAnyMatch = true;
    clearRoomQueryParam();
    lobbyModal.setHostState('idle');
    lobbyModal.setJoinState('idle');
    lobbyModal.close();
  };

  const createOnlineRoom = (): void => {
    teardownOnlineSession();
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
        hostSync.initializeHostMatch();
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

    hostSync = new OnlineMatchSync(state, 'host', hostTransport, {
      onMatchRestarted: () => {
        rematchRequested = false;
        physicsAccumulatorSec = 0;
        gameCanvas.resetInputState();
      },
    });

    transport = hostTransport;
    onlineSync = hostSync;
  };

  const joinOnlineRoom = (rawRoomCode: string): void => {
    teardownOnlineSession();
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
        gameCanvas.resetInputState();
        lobbyModal.setJoinState('idle');
        lobbyModal.close();
      },
      onMatchRestarted: () => {
        rematchRequested = false;
        physicsAccumulatorSec = 0;
        gameCanvas.resetInputState();
      },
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
      restartGame(state);
    },
    onToggleLanguage: toggleLanguage,
    onOpenLobby: () => {
      gameCanvas.resetInputState();
      const canResume = hasStartedAnyMatch && !isDisconnected;
      lobbyModal.open({ canResume, disconnected: isDisconnected });
    },
  });

  gameCanvas.stageElement.append(gameHud.element, lobbyModal.element);
  root.appendChild(gameCanvas.stageElement);

  const handleUnload = (): void => {
    transport?.close();
  };
  window.addEventListener('pagehide', handleUnload);
  window.addEventListener('beforeunload', handleUnload);

  const initialInviteCode = extractRoomCodeFromSearch(window.location.search);
  if (initialInviteCode) {
    lobbyModal.open({ tab: 'join', prefillCode: initialInviteCode, canResume: false });
    joinOnlineRoom(initialInviteCode);
  } else {
    lobbyModal.open({ tab: 'host', canResume: false });
  }

  gameCanvas.render(state);
  gameHud.update(state, getSessionInfo());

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
        advanceGame(state, fixedDt);
      }
      physicsAccumulatorSec -= fixedDt;
    }

    gameCanvas.render(state, clampedDt);
    gameHud.update(state, getSessionInfo());

    requestAnimationFrame(frame);
  };

  requestAnimationFrame(frame);
}

bootstrap();
