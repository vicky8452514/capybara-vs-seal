// Modal dialog for switching between Local 2P and free PeerJS online P2P rooms.

import './LobbyModal.css';
import { buildInviteUrl, normalizeRoomCode } from '../core/network.ts';
import type { NetworkErrorCode } from '../core/network.ts';
import { formatMessage, useLanguage } from '../i18n/useLanguage.ts';

export type LobbyTab = 'host' | 'join';
export type LobbyHostStatus = 'idle' | 'creating' | 'waiting';
export type LobbyJoinStatus = 'idle' | 'connecting' | 'syncing';

export interface LobbyModalHandlers {
  readonly onSelectLocal: () => void;
  readonly onCreateRoom: () => void;
  readonly onCancelHost: () => void;
  readonly onJoinRoom: (roomCode: string) => void;
  readonly onCancelJoin: () => void;
  readonly onClose: () => void;
  readonly onToggleLanguage: () => void;
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback below handles restricted contexts where Clipboard API fails.
    }
  }
  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.style.position = 'fixed';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);
    textarea.focus();
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

export class LobbyModal {
  public readonly element: HTMLDivElement;

  private readonly titleEl: HTMLHeadingElement;
  private readonly subtitleEl: HTMLParagraphElement;
  private readonly langBtnEl: HTMLButtonElement;
  private readonly backBtnEl: HTMLButtonElement;

  private readonly disconnectBannerEl: HTMLDivElement;
  private readonly disconnectTitleEl: HTMLDivElement;
  private readonly disconnectDescEl: HTMLDivElement;

  private readonly localTitleEl: HTMLDivElement;
  private readonly localDescEl: HTMLDivElement;
  private readonly localPlayBtnEl: HTMLButtonElement;
  private readonly dividerEl: HTMLDivElement;

  private readonly hostTabBtnEl: HTMLButtonElement;
  private readonly joinTabBtnEl: HTMLButtonElement;
  private readonly hostPanelEl: HTMLDivElement;
  private readonly joinPanelEl: HTMLDivElement;

  private readonly hostHintEl: HTMLParagraphElement;
  private readonly createRoomBtnEl: HTMLButtonElement;
  private readonly hostStatusEl: HTMLDivElement;
  private readonly roomBoxEl: HTMLDivElement;
  private readonly roomCodeLabelEl: HTMLDivElement;
  private readonly roomCodeValueEl: HTMLDivElement;
  private readonly copyCodeBtnEl: HTMLButtonElement;
  private readonly copyLinkBtnEl: HTMLButtonElement;
  private readonly cancelHostBtnEl: HTMLButtonElement;

  private readonly joinInputLabelEl: HTMLLabelElement;
  private readonly codeInputEl: HTMLInputElement;
  private readonly joinRoomBtnEl: HTMLButtonElement;
  private readonly joinStatusEl: HTMLDivElement;
  private readonly cancelJoinBtnEl: HTMLButtonElement;
  private readonly errorBoxEl: HTMLDivElement;

  private activeTab: LobbyTab = 'host';
  private hostStatus: LobbyHostStatus = 'idle';
  private joinStatus: LobbyJoinStatus = 'idle';
  private hostedRoomCode = '';
  private joiningRoomCode = '';
  private errorCode: NetworkErrorCode | null = null;
  private isDisconnectedNotice = false;
  private canResume = false;
  private copiedTarget: 'code' | 'link' | null = null;
  private copyResetTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(handlers: LobbyModalHandlers) {
    this.element = document.createElement('div');
    this.element.className = 'lobby-overlay';
    this.element.dataset.testid = 'lobby-overlay';
    this.element.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });

    const card = document.createElement('div');
    card.className = 'lobby-card';

    // Header: title + language + optional return-to-match button.
    const header = document.createElement('div');
    header.className = 'lobby-header';

    const headingGroup = document.createElement('div');
    headingGroup.className = 'lobby-heading-group';
    this.titleEl = document.createElement('h2');
    this.titleEl.className = 'lobby-title';
    this.subtitleEl = document.createElement('p');
    this.subtitleEl.className = 'lobby-subtitle';
    headingGroup.append(this.titleEl, this.subtitleEl);

    const headerActions = document.createElement('div');
    headerActions.className = 'lobby-header-actions';

    this.langBtnEl = document.createElement('button');
    this.langBtnEl.type = 'button';
    this.langBtnEl.className = 'lobby-chip-btn';
    this.langBtnEl.dataset.testid = 'lobby-lang-btn';
    this.langBtnEl.addEventListener('click', () => {
      this.langBtnEl.blur();
      handlers.onToggleLanguage();
    });

    this.backBtnEl = document.createElement('button');
    this.backBtnEl.type = 'button';
    this.backBtnEl.className = 'lobby-chip-btn';
    this.backBtnEl.dataset.testid = 'lobby-back-btn';
    this.backBtnEl.hidden = true;
    this.backBtnEl.addEventListener('click', () => {
      this.backBtnEl.blur();
      handlers.onClose();
    });

    headerActions.append(this.langBtnEl, this.backBtnEl);
    header.append(headingGroup, headerActions);

    // Optional disconnect banner.
    this.disconnectBannerEl = document.createElement('div');
    this.disconnectBannerEl.className = 'lobby-disconnect-banner';
    this.disconnectBannerEl.dataset.testid = 'lobby-disconnect-banner';
    this.disconnectBannerEl.hidden = true;
    this.disconnectTitleEl = document.createElement('div');
    this.disconnectTitleEl.className = 'lobby-disconnect-title';
    this.disconnectDescEl = document.createElement('div');
    this.disconnectDescEl.className = 'lobby-disconnect-desc';
    this.disconnectBannerEl.append(this.disconnectTitleEl, this.disconnectDescEl);

    // Local 2P card.
    const localCard = document.createElement('div');
    localCard.className = 'lobby-local-card';
    const localText = document.createElement('div');
    localText.className = 'lobby-local-text';
    this.localTitleEl = document.createElement('div');
    this.localTitleEl.className = 'lobby-local-title';
    this.localDescEl = document.createElement('div');
    this.localDescEl.className = 'lobby-local-desc';
    localText.append(this.localTitleEl, this.localDescEl);

    this.localPlayBtnEl = document.createElement('button');
    this.localPlayBtnEl.type = 'button';
    this.localPlayBtnEl.className = 'lobby-primary-btn';
    this.localPlayBtnEl.dataset.testid = 'lobby-local-btn';
    this.localPlayBtnEl.addEventListener('click', () => {
      this.localPlayBtnEl.blur();
      handlers.onSelectLocal();
    });
    localCard.append(localText, this.localPlayBtnEl);

    this.dividerEl = document.createElement('div');
    this.dividerEl.className = 'lobby-divider';

    // Online P2P section.
    const onlineBox = document.createElement('div');
    onlineBox.className = 'lobby-online-box';

    const tabs = document.createElement('div');
    tabs.className = 'lobby-tabs';

    this.hostTabBtnEl = document.createElement('button');
    this.hostTabBtnEl.type = 'button';
    this.hostTabBtnEl.className = 'lobby-tab-btn';
    this.hostTabBtnEl.dataset.testid = 'lobby-host-tab';
    this.hostTabBtnEl.addEventListener('click', () => {
      this.setTab('host');
    });

    this.joinTabBtnEl = document.createElement('button');
    this.joinTabBtnEl.type = 'button';
    this.joinTabBtnEl.className = 'lobby-tab-btn';
    this.joinTabBtnEl.dataset.testid = 'lobby-join-tab';
    this.joinTabBtnEl.addEventListener('click', () => {
      this.setTab('join');
    });

    tabs.append(this.hostTabBtnEl, this.joinTabBtnEl);

    // Host panel.
    this.hostPanelEl = document.createElement('div');
    this.hostPanelEl.className = 'lobby-panel';

    this.hostHintEl = document.createElement('p');
    this.hostHintEl.className = 'lobby-hint';

    const hostActionCenter = document.createElement('div');
    hostActionCenter.className = 'lobby-action-row';
    this.createRoomBtnEl = document.createElement('button');
    this.createRoomBtnEl.type = 'button';
    this.createRoomBtnEl.className = 'lobby-primary-btn lobby-primary-btn--sky';
    this.createRoomBtnEl.dataset.testid = 'lobby-create-btn';
    this.createRoomBtnEl.addEventListener('click', () => {
      this.createRoomBtnEl.blur();
      this.errorCode = null;
      this.isDisconnectedNotice = false;
      handlers.onCreateRoom();
    });
    hostActionCenter.appendChild(this.createRoomBtnEl);

    this.roomBoxEl = document.createElement('div');
    this.roomBoxEl.className = 'lobby-room-box';
    this.roomBoxEl.hidden = true;

    this.roomCodeLabelEl = document.createElement('div');
    this.roomCodeLabelEl.className = 'lobby-room-label';
    this.roomCodeValueEl = document.createElement('div');
    this.roomCodeValueEl.className = 'lobby-room-code';
    this.roomCodeValueEl.dataset.testid = 'lobby-room-code';

    const copyRow = document.createElement('div');
    copyRow.className = 'lobby-action-row';

    this.copyCodeBtnEl = document.createElement('button');
    this.copyCodeBtnEl.type = 'button';
    this.copyCodeBtnEl.className = 'lobby-secondary-btn';
    this.copyCodeBtnEl.dataset.testid = 'lobby-copy-code-btn';
    this.copyCodeBtnEl.addEventListener('click', () => {
      if (!this.hostedRoomCode) {
        return;
      }
      void copyTextToClipboard(this.hostedRoomCode).then((ok) => {
        if (ok) {
          this.markCopied('code');
        }
      });
    });

    this.copyLinkBtnEl = document.createElement('button');
    this.copyLinkBtnEl.type = 'button';
    this.copyLinkBtnEl.className = 'lobby-secondary-btn';
    this.copyLinkBtnEl.dataset.testid = 'lobby-copy-link-btn';
    this.copyLinkBtnEl.addEventListener('click', () => {
      if (!this.hostedRoomCode) {
        return;
      }
      const inviteUrl = buildInviteUrl(window.location.href, this.hostedRoomCode);
      void copyTextToClipboard(inviteUrl).then((ok) => {
        if (ok) {
          this.markCopied('link');
        }
      });
    });

    this.cancelHostBtnEl = document.createElement('button');
    this.cancelHostBtnEl.type = 'button';
    this.cancelHostBtnEl.className = 'lobby-secondary-btn';
    this.cancelHostBtnEl.dataset.testid = 'lobby-cancel-host-btn';
    this.cancelHostBtnEl.addEventListener('click', () => {
      this.cancelHostBtnEl.blur();
      handlers.onCancelHost();
    });

    copyRow.append(this.copyCodeBtnEl, this.copyLinkBtnEl);
    this.roomBoxEl.append(this.roomCodeLabelEl, this.roomCodeValueEl, copyRow);

    this.hostStatusEl = document.createElement('div');
    this.hostStatusEl.className = 'lobby-status-line';
    this.hostStatusEl.dataset.testid = 'lobby-host-status';
    this.hostStatusEl.hidden = true;

    this.cancelHostBtnEl = document.createElement('button');
    this.cancelHostBtnEl.type = 'button';
    this.cancelHostBtnEl.className = 'lobby-secondary-btn';
    this.cancelHostBtnEl.dataset.testid = 'lobby-cancel-host-btn';
    this.cancelHostBtnEl.hidden = true;
    this.cancelHostBtnEl.addEventListener('click', () => {
      this.cancelHostBtnEl.blur();
      handlers.onCancelHost();
    });

    const hostCancelRow = document.createElement('div');
    hostCancelRow.className = 'lobby-action-row';
    hostCancelRow.appendChild(this.cancelHostBtnEl);

    this.hostPanelEl.append(
      this.hostHintEl,
      hostActionCenter,
      this.roomBoxEl,
      this.hostStatusEl,
      hostCancelRow,
    );

    // Join panel.
    this.joinPanelEl = document.createElement('div');
    this.joinPanelEl.className = 'lobby-panel';
    this.joinPanelEl.hidden = true;

    const joinForm = document.createElement('form');
    joinForm.className = 'lobby-join-form';
    joinForm.addEventListener('submit', (event) => {
      event.preventDefault();
      this.errorCode = null;
      this.isDisconnectedNotice = false;
      handlers.onJoinRoom(this.codeInputEl.value);
    });

    this.joinInputLabelEl = document.createElement('label');
    this.joinInputLabelEl.className = 'lobby-input-label';
    this.joinInputLabelEl.htmlFor = 'lobby-room-code-input';

    const inputRow = document.createElement('div');
    inputRow.className = 'lobby-input-row';

    this.codeInputEl = document.createElement('input');
    this.codeInputEl.id = 'lobby-room-code-input';
    this.codeInputEl.type = 'text';
    this.codeInputEl.className = 'lobby-code-input';
    this.codeInputEl.maxLength = 8;
    this.codeInputEl.autocomplete = 'off';
    this.codeInputEl.spellcheck = false;
    this.codeInputEl.dataset.testid = 'lobby-code-input';
    this.codeInputEl.addEventListener('input', () => {
      this.codeInputEl.value = normalizeRoomCode(this.codeInputEl.value);
    });
    this.codeInputEl.addEventListener('keydown', (event) => {
      event.stopPropagation();
    });

    this.joinRoomBtnEl = document.createElement('button');
    this.joinRoomBtnEl.type = 'submit';
    this.joinRoomBtnEl.className = 'lobby-primary-btn lobby-primary-btn--sky';
    this.joinRoomBtnEl.dataset.testid = 'lobby-join-btn';

    this.cancelJoinBtnEl = document.createElement('button');
    this.cancelJoinBtnEl.type = 'button';
    this.cancelJoinBtnEl.className = 'lobby-secondary-btn';
    this.cancelJoinBtnEl.dataset.testid = 'lobby-cancel-join-btn';
    this.cancelJoinBtnEl.hidden = true;
    this.cancelJoinBtnEl.addEventListener('click', () => {
      this.cancelJoinBtnEl.blur();
      handlers.onCancelJoin();
    });

    inputRow.append(this.codeInputEl, this.joinRoomBtnEl, this.cancelJoinBtnEl);
    joinForm.append(this.joinInputLabelEl, inputRow);

    this.joinStatusEl = document.createElement('div');
    this.joinStatusEl.className = 'lobby-status-line';
    this.joinStatusEl.dataset.testid = 'lobby-join-status';
    this.joinStatusEl.hidden = true;

    this.joinPanelEl.append(joinForm, this.joinStatusEl);

    onlineBox.append(tabs, this.hostPanelEl, this.joinPanelEl);

    this.errorBoxEl = document.createElement('div');
    this.errorBoxEl.className = 'lobby-error-box';
    this.errorBoxEl.dataset.testid = 'lobby-error-text';
    this.errorBoxEl.hidden = true;

    card.append(
      header,
      this.disconnectBannerEl,
      localCard,
      this.dividerEl,
      onlineBox,
      this.errorBoxEl,
    );
    this.element.appendChild(card);

    useLanguage().subscribe(() => {
      this.refreshUI();
    });
    this.refreshUI();
  }

  public isVisible(): boolean {
    return !this.element.hidden;
  }

  public open(options?: {
    readonly tab?: LobbyTab;
    readonly prefillCode?: string;
    readonly canResume?: boolean;
    readonly disconnected?: boolean;
  }): void {
    if (options?.tab) {
      this.activeTab = options.tab;
    }
    if (options?.prefillCode) {
      this.codeInputEl.value = normalizeRoomCode(options.prefillCode);
    }
    if (options?.canResume !== undefined) {
      this.canResume = options.canResume;
    }
    this.isDisconnectedNotice = options?.disconnected ?? false;
    if (!options?.disconnected) {
      this.errorCode = null;
    }
    this.element.hidden = false;
    this.refreshUI();
  }

  public close(): void {
    this.element.hidden = true;
    this.errorCode = null;
    this.isDisconnectedNotice = false;
  }

  public setCanResume(canResume: boolean): void {
    this.canResume = canResume;
    this.refreshUI();
  }

  public setTab(tab: LobbyTab): void {
    this.activeTab = tab;
    this.errorCode = null;
    this.refreshUI();
  }

  public setHostState(status: LobbyHostStatus, roomCode = ''): void {
    this.hostStatus = status;
    this.hostedRoomCode = roomCode;
    if (status !== 'idle') {
      this.activeTab = 'host';
    }
    this.refreshUI();
  }

  public setJoinState(status: LobbyJoinStatus, roomCode = ''): void {
    this.joinStatus = status;
    this.joiningRoomCode = normalizeRoomCode(roomCode);
    if (status !== 'idle') {
      this.activeTab = 'join';
    }
    this.refreshUI();
  }

  public setError(code: NetworkErrorCode): void {
    this.errorCode = code;
    this.refreshUI();
  }

  public showDisconnected(canResume = false): void {
    this.hostStatus = 'idle';
    this.joinStatus = 'idle';
    this.hostedRoomCode = '';
    this.joiningRoomCode = '';
    this.open({ canResume, disconnected: true });
  }

  private markCopied(target: 'code' | 'link'): void {
    this.copiedTarget = target;
    if (this.copyResetTimer !== null) {
      clearTimeout(this.copyResetTimer);
    }
    this.copyResetTimer = setTimeout(() => {
      this.copiedTarget = null;
      this.copyResetTimer = null;
      this.refreshUI();
    }, 2000);
    this.refreshUI();
  }

  public refreshUI(): void {
    const copy = useLanguage().target();

    this.titleEl.textContent = copy.lobby.title;
    this.subtitleEl.textContent = copy.lobby.subtitle;
    this.langBtnEl.textContent = copy.hud.switchLanguage;
    this.langBtnEl.setAttribute('aria-label', copy.hud.switchLanguageAria);
    this.backBtnEl.textContent = copy.lobby.backToGameButton;
    this.backBtnEl.hidden = !this.canResume;

    this.disconnectBannerEl.hidden = !this.isDisconnectedNotice;
    this.disconnectTitleEl.textContent = copy.lobby.disconnectedTitle;
    this.disconnectDescEl.textContent = copy.lobby.disconnectedDesc;

    this.localTitleEl.textContent = copy.lobby.localCardTitle;
    this.localDescEl.textContent = copy.lobby.localCardDesc;
    this.localPlayBtnEl.textContent = copy.lobby.localPlayButton;
    this.dividerEl.textContent = copy.lobby.onlineDivider;

    this.hostTabBtnEl.textContent = copy.lobby.hostTab;
    this.joinTabBtnEl.textContent = copy.lobby.joinTab;
    this.hostTabBtnEl.classList.toggle('lobby-tab-btn--active', this.activeTab === 'host');
    this.joinTabBtnEl.classList.toggle('lobby-tab-btn--active', this.activeTab === 'join');
    this.hostPanelEl.hidden = this.activeTab !== 'host';
    this.joinPanelEl.hidden = this.activeTab !== 'join';

    // Host panel state.
    this.hostHintEl.textContent = copy.lobby.hostHint;
    this.createRoomBtnEl.textContent = copy.lobby.createRoomButton;
    this.createRoomBtnEl.hidden = this.hostStatus !== 'idle';
    this.roomBoxEl.hidden = this.hostStatus !== 'waiting';
    this.roomCodeLabelEl.textContent = copy.lobby.roomCodeLabel;
    this.roomCodeValueEl.textContent = this.hostedRoomCode;
    this.copyCodeBtnEl.textContent =
      this.copiedTarget === 'code' ? copy.lobby.copiedFeedback : copy.lobby.copyCodeButton;
    this.copyLinkBtnEl.textContent =
      this.copiedTarget === 'link' ? copy.lobby.copiedFeedback : copy.lobby.copyLinkButton;
    this.cancelHostBtnEl.textContent = copy.lobby.cancelWaitingButton;
    this.cancelHostBtnEl.hidden = this.hostStatus === 'idle';

    if (this.hostStatus === 'creating') {
      this.hostStatusEl.hidden = false;
      this.hostStatusEl.textContent = copy.lobby.creatingRoom;
    } else if (this.hostStatus === 'waiting') {
      this.hostStatusEl.hidden = false;
      this.hostStatusEl.textContent = copy.lobby.waitingForFriend;
    } else {
      this.hostStatusEl.hidden = true;
    }

    // Join panel state.
    this.joinInputLabelEl.textContent = copy.lobby.joinInputLabel;
    this.codeInputEl.placeholder = copy.lobby.joinInputPlaceholder;
    this.joinRoomBtnEl.textContent = copy.lobby.joinRoomButton;
    this.cancelJoinBtnEl.textContent = copy.lobby.cancelJoinButton;

    const isJoining = this.joinStatus !== 'idle';
    this.codeInputEl.disabled = isJoining;
    this.joinRoomBtnEl.disabled = isJoining;
    this.joinRoomBtnEl.hidden = isJoining;
    this.cancelJoinBtnEl.hidden = !isJoining;

    if (this.joinStatus === 'connecting') {
      this.joinStatusEl.hidden = false;
      this.joinStatusEl.textContent = formatMessage(copy.lobby.joiningRoomTemplate, {
        code: this.joiningRoomCode,
      });
    } else if (this.joinStatus === 'syncing') {
      this.joinStatusEl.hidden = false;
      this.joinStatusEl.textContent = copy.lobby.syncingRoom;
    } else {
      this.joinStatusEl.hidden = true;
    }

    // Error box.
    if (this.errorCode) {
      this.errorBoxEl.hidden = false;
      this.errorBoxEl.textContent = copy.lobby.errors[this.errorCode];
    } else {
      this.errorBoxEl.hidden = true;
    }
  }
}
