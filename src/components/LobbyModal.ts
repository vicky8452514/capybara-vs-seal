// 3-mode modal dialog for Solo vs CPU (animal choice), Local 2P, and flexible Online P2P rooms.

import './LobbyModal.css';
import type { PlayerId } from '../config/gameConfig.ts';
import { buildInviteUrl, normalizeRoomCode } from '../core/network.ts';
import type { NetworkErrorCode } from '../core/network.ts';
import { formatMessage, useLanguage } from '../i18n/useLanguage.ts';
import type { TranslationSchema } from '../i18n/zh-TW.ts';

export type LobbyModeTab = 'single' | 'local' | 'online';
export type LobbyOnlineTab = 'host' | 'join';
export type LobbyHostStatus = 'idle' | 'creating' | 'waiting';
export type LobbyJoinStatus = 'idle' | 'connecting' | 'syncing';

export interface LobbyModalHandlers {
  readonly onSelectSingle: (playerId: PlayerId) => void;
  readonly onSelectLocal: () => void;
  readonly onCreateRoom: (hostPlayerId: PlayerId) => void;
  readonly onCancelHost: () => void;
  readonly onJoinRoom: (roomCode: string) => void;
  readonly onCancelJoin: () => void;
  readonly onClose: () => void;
  readonly onToggleLanguage: () => void;
}

interface PickerRefs {
  readonly gridEl: HTMLDivElement;
  readonly p1CardEl: HTMLButtonElement;
  readonly p1NameEl: HTMLSpanElement;
  readonly p1BadgeEl: HTMLSpanElement;
  readonly p1DescEl: HTMLSpanElement;
  readonly p2CardEl: HTMLButtonElement;
  readonly p2NameEl: HTMLSpanElement;
  readonly p2BadgeEl: HTMLSpanElement;
  readonly p2DescEl: HTMLSpanElement;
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

  private readonly modeTabEls: Record<LobbyModeTab, HTMLButtonElement>;
  private readonly singleSectionEl: HTMLDivElement;
  private readonly localSectionEl: HTMLDivElement;
  private readonly onlineSectionEl: HTMLDivElement;

  // Solo vs CPU controls.
  private readonly singleHintEl: HTMLParagraphElement;
  private readonly singlePicker: PickerRefs;
  private readonly singleStartBtnEl: HTMLButtonElement;
  private readonly singleClearBtnEl: HTMLButtonElement;

  // Local 2P controls.
  private readonly localTitleEl: HTMLDivElement;
  private readonly localDescEl: HTMLDivElement;
  private readonly localPlayBtnEl: HTMLButtonElement;

  // Online P2P controls.
  private readonly onlineNoteEl: HTMLDivElement;
  private readonly hostTabBtnEl: HTMLButtonElement;
  private readonly joinTabBtnEl: HTMLButtonElement;
  private readonly hostPanelEl: HTMLDivElement;
  private readonly joinPanelEl: HTMLDivElement;

  private readonly hostHintEl: HTMLParagraphElement;
  private readonly hostPicker: PickerRefs;
  private readonly createRoomBtnEl: HTMLButtonElement;
  private readonly hostClearBtnEl: HTMLButtonElement;
  private readonly hostStatusEl: HTMLDivElement;
  private readonly roomBoxEl: HTMLDivElement;
  private readonly roomSideEl: HTMLDivElement;
  private readonly roomCodeLabelEl: HTMLDivElement;
  private readonly roomCodeValueEl: HTMLDivElement;
  private readonly copyCodeBtnEl: HTMLButtonElement;
  private readonly copyLinkBtnEl: HTMLButtonElement;
  private readonly cancelHostBtnEl: HTMLButtonElement;

  private readonly joinHintEl: HTMLParagraphElement;
  private readonly joinInputLabelEl: HTMLLabelElement;
  private readonly codeInputEl: HTMLInputElement;
  private readonly joinRoomBtnEl: HTMLButtonElement;
  private readonly joinStatusEl: HTMLDivElement;
  private readonly cancelJoinBtnEl: HTMLButtonElement;
  private readonly errorBoxEl: HTMLDivElement;

  private modeTab: LobbyModeTab = 'single';
  private onlineTab: LobbyOnlineTab = 'host';
  private selectedSinglePlayer: PlayerId | null = null;
  private selectedHostPlayer: PlayerId | null = null;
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

    // Top 3-mode selector bar.
    const modeTabsBar = document.createElement('div');
    modeTabsBar.className = 'lobby-mode-tabs';

    const makeModeTab = (tab: LobbyModeTab, testId: string): HTMLButtonElement => {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'lobby-mode-tab';
      btn.dataset.testid = testId;
      btn.addEventListener('click', () => {
        this.setModeTab(tab);
      });
      return btn;
    };

    this.modeTabEls = {
      single: makeModeTab('single', 'lobby-mode-single'),
      local: makeModeTab('local', 'lobby-mode-local'),
      online: makeModeTab('online', 'lobby-mode-online'),
    };
    modeTabsBar.append(this.modeTabEls.single, this.modeTabEls.local, this.modeTabEls.online);

    // Section 1: Solo vs CPU.
    this.singleSectionEl = document.createElement('div');
    this.singleSectionEl.className = 'lobby-section';

    this.singleHintEl = document.createElement('p');
    this.singleHintEl.className = 'lobby-hint';

    this.singlePicker = this.createAnimalPicker('lobby-single-pick', (picked) => {
      this.selectedSinglePlayer = this.selectedSinglePlayer === picked ? null : picked;
      this.refreshUI();
    });

    const singleActionRow = document.createElement('div');
    singleActionRow.className = 'lobby-action-row';

    this.singleStartBtnEl = document.createElement('button');
    this.singleStartBtnEl.type = 'button';
    this.singleStartBtnEl.className = 'lobby-primary-btn';
    this.singleStartBtnEl.dataset.testid = 'lobby-single-start-btn';
    this.singleStartBtnEl.addEventListener('click', () => {
      if (!this.selectedSinglePlayer) {
        return;
      }
      this.singleStartBtnEl.blur();
      handlers.onSelectSingle(this.selectedSinglePlayer);
    });

    this.singleClearBtnEl = document.createElement('button');
    this.singleClearBtnEl.type = 'button';
    this.singleClearBtnEl.className = 'lobby-secondary-btn';
    this.singleClearBtnEl.dataset.testid = 'lobby-single-clear-btn';
    this.singleClearBtnEl.addEventListener('click', () => {
      this.selectedSinglePlayer = null;
      this.refreshUI();
    });

    singleActionRow.append(this.singleStartBtnEl, this.singleClearBtnEl);
    this.singleSectionEl.append(this.singleHintEl, this.singlePicker.gridEl, singleActionRow);

    // Section 2: Local 2P.
    this.localSectionEl = document.createElement('div');
    this.localSectionEl.className = 'lobby-section';

    const localSummary = document.createElement('div');
    localSummary.className = 'lobby-local-summary';
    this.localTitleEl = document.createElement('div');
    this.localTitleEl.className = 'lobby-local-title';
    this.localDescEl = document.createElement('p');
    this.localDescEl.className = 'lobby-hint';
    localSummary.append(this.localTitleEl, this.localDescEl);

    const localActionRow = document.createElement('div');
    localActionRow.className = 'lobby-action-row';
    this.localPlayBtnEl = document.createElement('button');
    this.localPlayBtnEl.type = 'button';
    this.localPlayBtnEl.className = 'lobby-primary-btn';
    this.localPlayBtnEl.dataset.testid = 'lobby-local-btn';
    this.localPlayBtnEl.addEventListener('click', () => {
      this.localPlayBtnEl.blur();
      handlers.onSelectLocal();
    });
    localActionRow.appendChild(this.localPlayBtnEl);
    this.localSectionEl.append(localSummary, localActionRow);

    // Section 3: Online P2P.
    this.onlineSectionEl = document.createElement('div');
    this.onlineSectionEl.className = 'lobby-section';

    this.onlineNoteEl = document.createElement('div');
    this.onlineNoteEl.className = 'lobby-note-pill';
    this.onlineNoteEl.dataset.testid = 'lobby-online-note';

    const onlineTabs = document.createElement('div');
    onlineTabs.className = 'lobby-tabs';

    this.hostTabBtnEl = document.createElement('button');
    this.hostTabBtnEl.type = 'button';
    this.hostTabBtnEl.className = 'lobby-tab-btn';
    this.hostTabBtnEl.dataset.testid = 'lobby-host-tab';
    this.hostTabBtnEl.addEventListener('click', () => {
      this.setOnlineTab('host');
    });

    this.joinTabBtnEl = document.createElement('button');
    this.joinTabBtnEl.type = 'button';
    this.joinTabBtnEl.className = 'lobby-tab-btn';
    this.joinTabBtnEl.dataset.testid = 'lobby-join-tab';
    this.joinTabBtnEl.addEventListener('click', () => {
      this.setOnlineTab('join');
    });

    onlineTabs.append(this.hostTabBtnEl, this.joinTabBtnEl);

    // Host panel (choose either Capybara P1 or Harp Seal P2, or deselect).
    this.hostPanelEl = document.createElement('div');
    this.hostPanelEl.className = 'lobby-panel';

    this.hostHintEl = document.createElement('p');
    this.hostHintEl.className = 'lobby-hint';

    this.hostPicker = this.createAnimalPicker('lobby-host-pick', (picked) => {
      this.selectedHostPlayer = this.selectedHostPlayer === picked ? null : picked;
      this.refreshUI();
    });

    const hostActionRow = document.createElement('div');
    hostActionRow.className = 'lobby-action-row';

    this.createRoomBtnEl = document.createElement('button');
    this.createRoomBtnEl.type = 'button';
    this.createRoomBtnEl.className = 'lobby-primary-btn lobby-primary-btn--sky';
    this.createRoomBtnEl.dataset.testid = 'lobby-create-btn';
    this.createRoomBtnEl.addEventListener('click', () => {
      if (!this.selectedHostPlayer) {
        return;
      }
      this.createRoomBtnEl.blur();
      this.errorCode = null;
      this.isDisconnectedNotice = false;
      handlers.onCreateRoom(this.selectedHostPlayer);
    });

    this.hostClearBtnEl = document.createElement('button');
    this.hostClearBtnEl.type = 'button';
    this.hostClearBtnEl.className = 'lobby-secondary-btn';
    this.hostClearBtnEl.dataset.testid = 'lobby-host-clear-btn';
    this.hostClearBtnEl.addEventListener('click', () => {
      this.selectedHostPlayer = null;
      this.refreshUI();
    });

    hostActionRow.append(this.createRoomBtnEl, this.hostClearBtnEl);

    this.roomBoxEl = document.createElement('div');
    this.roomBoxEl.className = 'lobby-room-box';
    this.roomBoxEl.hidden = true;

    this.roomSideEl = document.createElement('div');
    this.roomSideEl.className = 'lobby-room-side';
    this.roomSideEl.dataset.testid = 'lobby-host-side';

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

    copyRow.append(this.copyCodeBtnEl, this.copyLinkBtnEl);
    this.roomBoxEl.append(
      this.roomSideEl,
      this.roomCodeLabelEl,
      this.roomCodeValueEl,
      copyRow,
    );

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
      this.hostPicker.gridEl,
      hostActionRow,
      this.roomBoxEl,
      this.hostStatusEl,
      hostCancelRow,
    );

    // Join panel.
    this.joinPanelEl = document.createElement('div');
    this.joinPanelEl.className = 'lobby-panel';
    this.joinPanelEl.hidden = true;

    this.joinHintEl = document.createElement('p');
    this.joinHintEl.className = 'lobby-hint';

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

    this.joinPanelEl.append(this.joinHintEl, joinForm, this.joinStatusEl);

    this.onlineSectionEl.append(
      this.onlineNoteEl,
      onlineTabs,
      this.hostPanelEl,
      this.joinPanelEl,
    );

    this.errorBoxEl = document.createElement('div');
    this.errorBoxEl.className = 'lobby-error-box';
    this.errorBoxEl.dataset.testid = 'lobby-error-text';
    this.errorBoxEl.hidden = true;

    card.append(
      header,
      this.disconnectBannerEl,
      modeTabsBar,
      this.singleSectionEl,
      this.localSectionEl,
      this.onlineSectionEl,
      this.errorBoxEl,
    );
    this.element.appendChild(card);

    useLanguage().subscribe(() => {
      this.refreshUI();
    });
    this.refreshUI();
  }

  private createAnimalPicker(
    testIdPrefix: string,
    onPick: (playerId: PlayerId) => void,
  ): PickerRefs {
    const gridEl = document.createElement('div');
    gridEl.className = 'lobby-picker-grid';

    const makeCard = (
      playerId: PlayerId,
    ): {
      cardEl: HTMLButtonElement;
      nameEl: HTMLSpanElement;
      badgeEl: HTMLSpanElement;
      descEl: HTMLSpanElement;
    } => {
      const cardEl = document.createElement('button');
      cardEl.type = 'button';
      cardEl.className = `lobby-picker-card lobby-picker-card--${playerId}`;
      cardEl.dataset.testid = `${testIdPrefix}-${playerId}`;
      cardEl.addEventListener('click', () => {
        cardEl.blur();
        onPick(playerId);
      });

      const topEl = document.createElement('div');
      topEl.className = 'lobby-picker-top';

      const nameEl = document.createElement('span');
      nameEl.className = 'lobby-picker-name';

      const badgeEl = document.createElement('span');
      badgeEl.className = 'lobby-picker-badge';

      topEl.append(nameEl, badgeEl);

      const descEl = document.createElement('span');
      descEl.className = 'lobby-picker-desc';

      cardEl.append(topEl, descEl);
      return { cardEl, nameEl, badgeEl, descEl };
    };

    const p1 = makeCard('p1');
    const p2 = makeCard('p2');
    gridEl.append(p1.cardEl, p2.cardEl);

    return {
      gridEl,
      p1CardEl: p1.cardEl,
      p1NameEl: p1.nameEl,
      p1BadgeEl: p1.badgeEl,
      p1DescEl: p1.descEl,
      p2CardEl: p2.cardEl,
      p2NameEl: p2.nameEl,
      p2BadgeEl: p2.badgeEl,
      p2DescEl: p2.descEl,
    };
  }

  private updatePickerUI(
    picker: PickerRefs,
    selected: PlayerId | null,
    copy: TranslationSchema,
    disabled = false,
  ): void {
    picker.p1NameEl.textContent = copy.players.capybara;
    picker.p1DescEl.textContent = copy.lobby.pickCapybaraDesc;
    picker.p1BadgeEl.textContent =
      selected === 'p1' ? copy.lobby.pickSelectedTag : copy.hud.p1Badge;
    picker.p1CardEl.classList.toggle('lobby-picker-card--selected', selected === 'p1');
    picker.p1CardEl.setAttribute('aria-pressed', String(selected === 'p1'));
    picker.p1CardEl.disabled = disabled;

    picker.p2NameEl.textContent = copy.players.seal;
    picker.p2DescEl.textContent = copy.lobby.pickSealDesc;
    picker.p2BadgeEl.textContent =
      selected === 'p2' ? copy.lobby.pickSelectedTag : copy.hud.p2Badge;
    picker.p2CardEl.classList.toggle('lobby-picker-card--selected', selected === 'p2');
    picker.p2CardEl.setAttribute('aria-pressed', String(selected === 'p2'));
    picker.p2CardEl.disabled = disabled;
  }

  public isVisible(): boolean {
    return !this.element.hidden;
  }

  public open(options?: {
    readonly modeTab?: LobbyModeTab;
    readonly onlineTab?: LobbyOnlineTab;
    readonly prefillCode?: string;
    readonly canResume?: boolean;
    readonly disconnected?: boolean;
  }): void {
    if (options?.modeTab) {
      this.modeTab = options.modeTab;
    }
    if (options?.onlineTab) {
      this.onlineTab = options.onlineTab;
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

  public setModeTab(tab: LobbyModeTab): void {
    this.modeTab = tab;
    this.errorCode = null;
    this.refreshUI();
  }

  public setOnlineTab(tab: LobbyOnlineTab): void {
    this.modeTab = 'online';
    this.onlineTab = tab;
    this.errorCode = null;
    this.refreshUI();
  }

  public setHostState(status: LobbyHostStatus, roomCode = ''): void {
    this.hostStatus = status;
    this.hostedRoomCode = roomCode;
    if (status !== 'idle') {
      this.modeTab = 'online';
      this.onlineTab = 'host';
    }
    this.refreshUI();
  }

  public setJoinState(status: LobbyJoinStatus, roomCode = ''): void {
    this.joinStatus = status;
    this.joiningRoomCode = normalizeRoomCode(roomCode);
    if (status !== 'idle') {
      this.modeTab = 'online';
      this.onlineTab = 'join';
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
    this.open({ modeTab: 'online', canResume, disconnected: true });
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

    this.modeTabEls.single.textContent = copy.lobby.singleModeTab;
    this.modeTabEls.local.textContent = copy.lobby.localModeTab;
    this.modeTabEls.online.textContent = copy.lobby.onlineModeTab;
    for (const tab of ['single', 'local', 'online'] as const) {
      this.modeTabEls[tab].classList.toggle('lobby-mode-tab--active', this.modeTab === tab);
    }

    this.singleSectionEl.hidden = this.modeTab !== 'single';
    this.localSectionEl.hidden = this.modeTab !== 'local';
    this.onlineSectionEl.hidden = this.modeTab !== 'online';

    // Solo vs CPU UI.
    this.singleHintEl.textContent = copy.lobby.singlePickHint;
    this.updatePickerUI(this.singlePicker, this.selectedSinglePlayer, copy);
    this.singleStartBtnEl.disabled = this.selectedSinglePlayer === null;
    this.singleStartBtnEl.textContent = this.selectedSinglePlayer
      ? copy.lobby.singleStartButton
      : copy.lobby.pickRequiredButton;
    this.singleClearBtnEl.textContent = copy.lobby.clearPickButton;
    this.singleClearBtnEl.hidden = this.selectedSinglePlayer === null;

    // Local 2P UI.
    this.localTitleEl.textContent = copy.lobby.localCardTitle;
    this.localDescEl.textContent = copy.lobby.localCardDesc;
    this.localPlayBtnEl.textContent = copy.lobby.localPlayButton;

    // Online P2P UI.
    this.onlineNoteEl.textContent = copy.lobby.onlineCapacityNote;
    this.hostTabBtnEl.textContent = copy.lobby.hostTab;
    this.joinTabBtnEl.textContent = copy.lobby.joinTab;
    this.hostTabBtnEl.classList.toggle('lobby-tab-btn--active', this.onlineTab === 'host');
    this.joinTabBtnEl.classList.toggle('lobby-tab-btn--active', this.onlineTab === 'join');
    this.hostPanelEl.hidden = this.onlineTab !== 'host';
    this.joinPanelEl.hidden = this.onlineTab !== 'join';

    // Host panel state.
    const isHostIdle = this.hostStatus === 'idle';
    this.hostHintEl.textContent = copy.lobby.hostPickHint;
    this.hostHintEl.hidden = !isHostIdle;
    this.hostPicker.gridEl.hidden = !isHostIdle;
    this.updatePickerUI(this.hostPicker, this.selectedHostPlayer, copy, !isHostIdle);

    this.createRoomBtnEl.hidden = !isHostIdle;
    this.createRoomBtnEl.disabled = this.selectedHostPlayer === null;
    this.createRoomBtnEl.textContent = this.selectedHostPlayer
      ? copy.lobby.createRoomButton
      : copy.lobby.pickRequiredButton;
    this.hostClearBtnEl.textContent = copy.lobby.clearPickButton;
    this.hostClearBtnEl.hidden = !isHostIdle || this.selectedHostPlayer === null;

    this.roomBoxEl.hidden = this.hostStatus !== 'waiting';
    const hostPlayerId = this.selectedHostPlayer ?? 'p1';
    this.roomSideEl.textContent = formatMessage(copy.lobby.hostSideSummaryTemplate, {
      badge: hostPlayerId === 'p1' ? copy.hud.p1Badge : copy.hud.p2Badge,
      player: hostPlayerId === 'p1' ? copy.players.capybara : copy.players.seal,
    });
    this.roomCodeLabelEl.textContent = copy.lobby.roomCodeLabel;
    this.roomCodeValueEl.textContent = this.hostedRoomCode;
    this.copyCodeBtnEl.textContent =
      this.copiedTarget === 'code' ? copy.lobby.copiedFeedback : copy.lobby.copyCodeButton;
    this.copyLinkBtnEl.textContent =
      this.copiedTarget === 'link' ? copy.lobby.copiedFeedback : copy.lobby.copyLinkButton;
    this.cancelHostBtnEl.textContent = copy.lobby.cancelWaitingButton;
    this.cancelHostBtnEl.hidden = isHostIdle;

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
    this.joinHintEl.textContent = copy.lobby.joinHint;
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
