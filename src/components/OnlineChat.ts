// Online P2P OpenMoji reaction picker, collapsible chat drawer, and collapsed message toast.

import './OnlineChat.css';
import { GAME_CONFIG, getEmojiReactionConfig } from '../config/gameConfig.ts';
import type { EmojiReactionId, PlayerId } from '../config/gameConfig.ts';
import type { GameHudSessionInfo } from './GameHUD.ts';
import { formatMessage, useLanguage } from '../i18n/useLanguage.ts';
import type { SupportedLocale } from '../i18n/useLanguage.ts';
import type { TranslationSchema } from '../i18n/zh-TW.ts';

export interface OnlineChatHandlers {
  readonly onSendEmoji: (emojiId: EmojiReactionId) => boolean;
  readonly onSendChat: (text: string) => boolean;
}

type ChatEntry =
  | {
      readonly kind: 'emoji';
      readonly playerId: PlayerId;
      readonly emojiId: EmojiReactionId;
    }
  | {
      readonly kind: 'text';
      readonly playerId: PlayerId;
      readonly text: string;
    };

function createChatBubbleSvg(): SVGSVGElement {
  const svgNs = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNs, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', '16');
  svg.setAttribute('height', '16');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('online-chat-btn-icon');

  const path = document.createElementNS(svgNs, 'path');
  path.setAttribute(
    'd',
    'M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8A2.5 2.5 0 0 1 17.5 16H10l-4.2 3.36A.5.5 0 0 1 5 18.97V16H6.5A2.5 2.5 0 0 1 4 13.5v-8Z',
  );
  path.setAttribute('fill', 'currentColor');
  svg.appendChild(path);
  return svg;
}

export class OnlineChat {
  public readonly element: HTMLDivElement;

  private readonly handlers: OnlineChatHandlers;

  private readonly toastBtnEl: HTMLButtonElement;
  private readonly toastSenderEl: HTMLSpanElement;
  private readonly toastTextEl: HTMLSpanElement;

  private readonly pickerEl: HTMLDivElement;
  private readonly pickerTitleEl: HTMLSpanElement;
  private readonly pickerCloseBtnEl: HTMLButtonElement;
  private readonly pickerCreditEl: HTMLDivElement;
  private readonly emojiOptionBtns = new Map<EmojiReactionId, HTMLButtonElement>();

  private readonly drawerEl: HTMLDivElement;
  private readonly drawerTitleEl: HTMLSpanElement;
  private readonly drawerCloseBtnEl: HTMLButtonElement;
  private readonly messagesEl: HTMLDivElement;
  private readonly emptyStateEl: HTMLDivElement;
  private readonly statusEl: HTMLDivElement;
  private readonly formEl: HTMLFormElement;
  private readonly quickEmojiBtnEl: HTMLButtonElement;
  private readonly inputEl: HTMLInputElement;
  private readonly sendBtnEl: HTMLButtonElement;

  private readonly emojiToggleBtnEl: HTMLButtonElement;
  private readonly chatToggleBtnEl: HTMLButtonElement;
  private readonly chatToggleLabelEl: HTMLSpanElement;
  private readonly unreadBadgeEl: HTMLSpanElement;

  private readonly entries: ChatEntry[] = [];
  private isVisible = false;
  private isPickerOpen = false;
  private isDrawerOpen = false;
  private localPlayerId: PlayerId | null = null;
  private unreadCount = 0;
  private cachedLocale: SupportedLocale | null = null;
  private cachedSessionKey = '';
  private toastTimer: ReturnType<typeof setTimeout> | null = null;
  private statusTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(handlers: OnlineChatHandlers) {
    this.handlers = handlers;

    this.element = document.createElement('div');
    this.element.className = 'online-chat';
    this.element.dataset.testid = 'online-chat';
    this.element.hidden = true;

    // Collapsed incoming-message preview toast.
    this.toastBtnEl = document.createElement('button');
    this.toastBtnEl.type = 'button';
    this.toastBtnEl.className = 'online-chat-toast';
    this.toastBtnEl.dataset.testid = 'chat-toast';
    this.toastBtnEl.hidden = true;
    this.stopPointerPropagation(this.toastBtnEl);
    this.toastBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.toastBtnEl.blur();
      this.openDrawer();
    });

    this.toastSenderEl = document.createElement('span');
    this.toastSenderEl.className = 'online-chat-sender-pill';

    this.toastTextEl = document.createElement('span');
    this.toastTextEl.className = 'online-chat-toast-text';

    this.toastBtnEl.append(this.toastSenderEl, this.toastTextEl);

    // OpenMoji reaction picker popover.
    this.pickerEl = document.createElement('div');
    this.pickerEl.className = 'online-chat-picker';
    this.pickerEl.dataset.testid = 'emoji-picker-popover';
    this.pickerEl.hidden = true;
    this.stopPointerPropagation(this.pickerEl);

    const pickerHeader = document.createElement('div');
    pickerHeader.className = 'online-chat-panel-header';

    this.pickerTitleEl = document.createElement('span');
    this.pickerTitleEl.className = 'online-chat-panel-title';

    this.pickerCloseBtnEl = document.createElement('button');
    this.pickerCloseBtnEl.type = 'button';
    this.pickerCloseBtnEl.className = 'online-chat-close-btn';
    this.pickerCloseBtnEl.textContent = '×';
    this.pickerCloseBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.pickerCloseBtnEl.blur();
      this.closePicker();
    });

    pickerHeader.append(this.pickerTitleEl, this.pickerCloseBtnEl);

    const emojiGrid = document.createElement('div');
    emojiGrid.className = 'online-chat-emoji-grid';

    for (const emoji of GAME_CONFIG.chat.emojis) {
      const optionBtn = document.createElement('button');
      optionBtn.type = 'button';
      optionBtn.className = 'online-chat-emoji-btn';
      optionBtn.dataset.testid = `emoji-option-${emoji.id}`;
      optionBtn.appendChild(this.createEmojiVisual(emoji.id, 'online-chat-emoji-img'));
      optionBtn.addEventListener('click', (event) => {
        event.stopPropagation();
        optionBtn.blur();
        const sent = this.handlers.onSendEmoji(emoji.id);
        if (sent) {
          this.closePicker();
        } else {
          this.showCooldownHint();
        }
      });
      this.emojiOptionBtns.set(emoji.id, optionBtn);
      emojiGrid.appendChild(optionBtn);
    }

    this.pickerCreditEl = document.createElement('div');
    this.pickerCreditEl.className = 'online-chat-credit';

    this.pickerEl.append(pickerHeader, emojiGrid, this.pickerCreditEl);

    // Collapsible chat drawer.
    this.drawerEl = document.createElement('div');
    this.drawerEl.className = 'online-chat-drawer';
    this.drawerEl.dataset.testid = 'chat-drawer';
    this.drawerEl.hidden = true;
    this.stopPointerPropagation(this.drawerEl);

    const drawerHeader = document.createElement('div');
    drawerHeader.className = 'online-chat-panel-header';

    this.drawerTitleEl = document.createElement('span');
    this.drawerTitleEl.className = 'online-chat-panel-title';

    this.drawerCloseBtnEl = document.createElement('button');
    this.drawerCloseBtnEl.type = 'button';
    this.drawerCloseBtnEl.className = 'online-chat-close-btn';
    this.drawerCloseBtnEl.dataset.testid = 'chat-drawer-close';
    this.drawerCloseBtnEl.textContent = '×';
    this.drawerCloseBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.drawerCloseBtnEl.blur();
      this.closeDrawer();
    });

    drawerHeader.append(this.drawerTitleEl, this.drawerCloseBtnEl);

    this.messagesEl = document.createElement('div');
    this.messagesEl.className = 'online-chat-messages';
    this.messagesEl.dataset.testid = 'chat-message-list';

    this.emptyStateEl = document.createElement('div');
    this.emptyStateEl.className = 'online-chat-empty';
    this.emptyStateEl.dataset.testid = 'chat-empty-state';
    this.messagesEl.appendChild(this.emptyStateEl);

    this.statusEl = document.createElement('div');
    this.statusEl.className = 'online-chat-status';
    this.statusEl.hidden = true;

    this.formEl = document.createElement('form');
    this.formEl.className = 'online-chat-form';
    this.formEl.addEventListener('submit', (event) => {
      event.preventDefault();
      event.stopPropagation();
      const raw = this.inputEl.value;
      if (!raw.trim()) {
        return;
      }
      const sent = this.handlers.onSendChat(raw);
      if (sent) {
        this.inputEl.value = '';
        this.clearStatusHint();
      } else {
        this.showCooldownHint();
      }
    });

    this.quickEmojiBtnEl = document.createElement('button');
    this.quickEmojiBtnEl.type = 'button';
    this.quickEmojiBtnEl.className = 'online-chat-inline-emoji-btn';
    this.quickEmojiBtnEl.dataset.testid = 'chat-inline-emoji-btn';
    this.quickEmojiBtnEl.appendChild(
      this.createEmojiVisual(GAME_CONFIG.chat.triggerEmojiId, 'online-chat-fab-emoji-img'),
    );
    this.quickEmojiBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.quickEmojiBtnEl.blur();
      this.togglePicker();
    });

    this.inputEl = document.createElement('input');
    this.inputEl.type = 'text';
    this.inputEl.className = 'online-chat-input';
    this.inputEl.dataset.testid = 'chat-input';
    this.inputEl.autocomplete = 'off';
    this.inputEl.maxLength = GAME_CONFIG.chat.maxMessageLength;

    this.sendBtnEl = document.createElement('button');
    this.sendBtnEl.type = 'submit';
    this.sendBtnEl.className = 'online-chat-send-btn';
    this.sendBtnEl.dataset.testid = 'chat-send-btn';

    this.formEl.append(this.quickEmojiBtnEl, this.inputEl, this.sendBtnEl);
    this.drawerEl.append(drawerHeader, this.messagesEl, this.statusEl, this.formEl);

    // Floating action bar: OpenMoji trigger + Chat drawer toggle.
    const fabRow = document.createElement('div');
    fabRow.className = 'online-chat-fab-row';
    this.stopPointerPropagation(fabRow);

    this.emojiToggleBtnEl = document.createElement('button');
    this.emojiToggleBtnEl.type = 'button';
    this.emojiToggleBtnEl.className = 'online-chat-fab online-chat-fab--emoji';
    this.emojiToggleBtnEl.dataset.testid = 'emoji-picker-toggle';
    this.emojiToggleBtnEl.setAttribute('aria-expanded', 'false');
    this.emojiToggleBtnEl.appendChild(
      this.createEmojiVisual(GAME_CONFIG.chat.triggerEmojiId, 'online-chat-fab-emoji-img'),
    );
    this.emojiToggleBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.emojiToggleBtnEl.blur();
      this.togglePicker();
    });

    this.chatToggleBtnEl = document.createElement('button');
    this.chatToggleBtnEl.type = 'button';
    this.chatToggleBtnEl.className = 'online-chat-fab online-chat-fab--chat';
    this.chatToggleBtnEl.dataset.testid = 'chat-drawer-toggle';
    this.chatToggleBtnEl.setAttribute('aria-expanded', 'false');

    this.chatToggleLabelEl = document.createElement('span');
    this.chatToggleLabelEl.className = 'online-chat-fab-label';

    this.unreadBadgeEl = document.createElement('span');
    this.unreadBadgeEl.className = 'online-chat-unread';
    this.unreadBadgeEl.dataset.testid = 'chat-unread-badge';
    this.unreadBadgeEl.hidden = true;

    this.chatToggleBtnEl.append(
      createChatBubbleSvg(),
      this.chatToggleLabelEl,
      this.unreadBadgeEl,
    );
    this.chatToggleBtnEl.addEventListener('click', (event) => {
      event.stopPropagation();
      this.chatToggleBtnEl.blur();
      this.toggleDrawer();
    });

    fabRow.append(this.emojiToggleBtnEl, this.chatToggleBtnEl);
    this.element.append(this.toastBtnEl, this.pickerEl, this.drawerEl, fabRow);

    this.bindGlobalDismissHandlers();
    this.syncLocaleCopy();
  }

  /** Updates visibility and player identity when session or locale changes. */
  public updateSession(session: GameHudSessionInfo): void {
    const lang = useLanguage();
    const locale = lang.getLocale();
    if (locale !== this.cachedLocale) {
      this.syncLocaleCopy();
    }

    const shouldShow =
      session.mode === 'online' &&
      session.matchReady &&
      session.connectionState === 'connected';
    const sessionKey = `${shouldShow ? 1 : 0}|${session.localPlayerId ?? ''}`;
    if (sessionKey === this.cachedSessionKey) {
      return;
    }

    this.cachedSessionKey = sessionKey;
    this.localPlayerId = session.localPlayerId;
    this.isVisible = shouldShow;
    this.element.hidden = !shouldShow;

    if (!shouldShow) {
      this.closePicker();
      this.closeDrawer();
      this.hideToast();
    }
  }

  /** Appends a sent or received OpenMoji reaction to the match chat history. */
  public appendEmojiMessage(playerId: PlayerId, emojiId: EmojiReactionId): void {
    this.pushEntry({ kind: 'emoji', playerId, emojiId });
  }

  /** Appends a sent or received text chat message and shows a toast/unread badge when collapsed. */
  public appendTextMessage(playerId: PlayerId, text: string): void {
    this.pushEntry({ kind: 'text', playerId, text });

    if (!this.isDrawerOpen && playerId !== this.localPlayerId) {
      this.unreadCount += 1;
      this.updateUnreadBadge();
      this.showToast(playerId, text);
    }
  }

  /** Clears chat history and resets transient overlay state when tearing down an online session. */
  public reset(): void {
    this.entries.length = 0;
    this.unreadCount = 0;
    this.inputEl.value = '';
    this.closePicker();
    this.closeDrawer();
    this.hideToast();
    this.clearStatusHint();
    this.updateUnreadBadge();
    this.renderMessages();
  }

  private pushEntry(entry: ChatEntry): void {
    this.entries.push(entry);
    if (this.entries.length > GAME_CONFIG.chat.maxHistoryMessages) {
      this.entries.splice(0, this.entries.length - GAME_CONFIG.chat.maxHistoryMessages);
    }
    this.renderMessages();
  }

  private togglePicker(): void {
    if (this.isPickerOpen) {
      this.closePicker();
    } else {
      this.openPicker();
    }
  }

  private openPicker(): void {
    this.closeDrawer();
    this.hideToast();
    this.isPickerOpen = true;
    this.pickerEl.hidden = false;
    this.emojiToggleBtnEl.setAttribute('aria-expanded', 'true');
    this.emojiToggleBtnEl.classList.add('online-chat-fab--active');
  }

  private closePicker(): void {
    if (!this.isPickerOpen) {
      return;
    }
    this.isPickerOpen = false;
    this.pickerEl.hidden = true;
    this.emojiToggleBtnEl.setAttribute('aria-expanded', 'false');
    this.emojiToggleBtnEl.classList.remove('online-chat-fab--active');
  }

  private toggleDrawer(): void {
    if (this.isDrawerOpen) {
      this.closeDrawer();
    } else {
      this.openDrawer();
    }
  }

  private openDrawer(): void {
    this.closePicker();
    this.hideToast();
    this.isDrawerOpen = true;
    this.drawerEl.hidden = false;
    this.chatToggleBtnEl.setAttribute('aria-expanded', 'true');
    this.chatToggleBtnEl.classList.add('online-chat-fab--active');
    if (this.unreadCount > 0) {
      this.unreadCount = 0;
      this.updateUnreadBadge();
    }
    this.scrollMessagesToBottom();

    // Focus input immediately on pointer-fine (desktop) devices; avoid forcing mobile virtual keyboards.
    const isCoarsePointer =
      typeof window !== 'undefined' &&
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(pointer: coarse)').matches;
    if (!isCoarsePointer) {
      this.inputEl.focus();
    }
  }

  private closeDrawer(): void {
    if (!this.isDrawerOpen) {
      return;
    }
    this.isDrawerOpen = false;
    this.drawerEl.hidden = true;
    this.chatToggleBtnEl.setAttribute('aria-expanded', 'false');
    this.chatToggleBtnEl.classList.remove('online-chat-fab--active');
    if (document.activeElement === this.inputEl) {
      this.inputEl.blur();
    }
  }

  private showToast(playerId: PlayerId, text: string): void {
    const copy = useLanguage().target();
    this.toastSenderEl.textContent = this.formatPlayerTag(playerId, copy);
    this.toastSenderEl.className = `online-chat-sender-pill online-chat-sender-pill--${playerId}`;
    this.toastTextEl.textContent = text;
    this.toastBtnEl.hidden = false;

    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
    }
    this.toastTimer = setTimeout(() => {
      this.toastTimer = null;
      this.toastBtnEl.hidden = true;
    }, GAME_CONFIG.chat.toastDurationSec * 1000);
  }

  private hideToast(): void {
    if (this.toastTimer !== null) {
      clearTimeout(this.toastTimer);
      this.toastTimer = null;
    }
    this.toastBtnEl.hidden = true;
  }

  private showCooldownHint(): void {
    const copy = useLanguage().target();
    this.statusEl.textContent = copy.chat.cooldownHint;
    this.statusEl.hidden = false;
    if (this.statusTimer !== null) {
      clearTimeout(this.statusTimer);
    }
    this.statusTimer = setTimeout(() => {
      this.statusTimer = null;
      this.statusEl.hidden = true;
    }, 1200);
  }

  private clearStatusHint(): void {
    if (this.statusTimer !== null) {
      clearTimeout(this.statusTimer);
      this.statusTimer = null;
    }
    this.statusEl.hidden = true;
  }

  private updateUnreadBadge(): void {
    if (this.unreadCount <= 0) {
      this.unreadBadgeEl.hidden = true;
      this.unreadBadgeEl.textContent = '';
      this.unreadBadgeEl.removeAttribute('aria-label');
      return;
    }
    const copy = useLanguage().target();
    this.unreadBadgeEl.hidden = false;
    this.unreadBadgeEl.textContent = this.unreadCount > 9 ? '9+' : String(this.unreadCount);
    this.unreadBadgeEl.setAttribute(
      'aria-label',
      formatMessage(copy.chat.unreadAriaTemplate, { count: this.unreadCount }),
    );
  }

  private syncLocaleCopy(): void {
    const lang = useLanguage();
    this.cachedLocale = lang.getLocale();
    const copy = lang.target();

    this.emojiToggleBtnEl.setAttribute('aria-label', copy.chat.emojiBtnAria);
    this.emojiToggleBtnEl.title = copy.chat.emojiBtnAria;
    this.quickEmojiBtnEl.setAttribute('aria-label', copy.chat.emojiBtnAria);
    this.quickEmojiBtnEl.title = copy.chat.emojiBtnAria;

    this.chatToggleLabelEl.textContent = copy.chat.chatBtnLabel;
    this.chatToggleBtnEl.setAttribute('aria-label', copy.chat.chatBtnAria);
    this.chatToggleBtnEl.title = copy.chat.chatBtnAria;

    this.pickerTitleEl.textContent = copy.chat.pickerTitle;
    this.pickerCloseBtnEl.setAttribute('aria-label', copy.chat.closePickerAria);
    this.pickerCreditEl.textContent = copy.chat.openMojiCredit;

    for (const emoji of GAME_CONFIG.chat.emojis) {
      const btn = this.emojiOptionBtns.get(emoji.id);
      if (btn) {
        const label = copy.chat.emojis[emoji.id];
        btn.title = label;
        btn.setAttribute('aria-label', label);
      }
    }

    this.drawerTitleEl.textContent = copy.chat.drawerTitle;
    this.drawerCloseBtnEl.setAttribute('aria-label', copy.chat.closeChatAria);
    this.emptyStateEl.textContent = copy.chat.emptyState;
    this.inputEl.placeholder = copy.chat.inputPlaceholder;
    this.inputEl.setAttribute('aria-label', copy.chat.inputAria);
    this.sendBtnEl.textContent = copy.chat.sendButton;

    this.updateUnreadBadge();
    this.renderMessages();
  }

  private formatPlayerTag(playerId: PlayerId, copy: TranslationSchema): string {
    const badge = playerId === 'p1' ? copy.hud.p1Badge : copy.hud.p2Badge;
    const nameKey = GAME_CONFIG.players[playerId].nameKey;
    return `${badge} ${copy.players[nameKey]}`;
  }

  private renderMessages(): void {
    const copy = useLanguage().target();
    this.messagesEl.replaceChildren();

    if (this.entries.length === 0) {
      this.messagesEl.appendChild(this.emptyStateEl);
      return;
    }

    for (const entry of this.entries) {
      const row = document.createElement('div');
      row.className = `online-chat-msg online-chat-msg--${entry.playerId}`;
      if (entry.playerId === this.localPlayerId) {
        row.classList.add('online-chat-msg--self');
      }

      const senderEl = document.createElement('span');
      senderEl.className = `online-chat-sender-pill online-chat-sender-pill--${entry.playerId}`;
      senderEl.textContent = this.formatPlayerTag(entry.playerId, copy);

      row.appendChild(senderEl);

      if (entry.kind === 'emoji') {
        const emojiWrap = this.createEmojiVisual(entry.emojiId, 'online-chat-msg-emoji');
        const label = copy.chat.emojis[entry.emojiId];
        emojiWrap.title = label;
        emojiWrap.setAttribute(
          'aria-label',
          formatMessage(copy.chat.reactedAriaTemplate, {
            player: this.formatPlayerTag(entry.playerId, copy),
            emoji: label,
          }),
        );
        row.appendChild(emojiWrap);
      } else {
        const textEl = document.createElement('span');
        textEl.className = 'online-chat-msg-text';
        textEl.textContent = entry.text;
        row.appendChild(textEl);
      }

      this.messagesEl.appendChild(row);
    }

    this.scrollMessagesToBottom();
  }

  private scrollMessagesToBottom(): void {
    this.messagesEl.scrollTop = this.messagesEl.scrollHeight;
  }

  private createEmojiVisual(emojiId: EmojiReactionId, className: string): HTMLSpanElement {
    const cfg = getEmojiReactionConfig(emojiId);
    const wrap = document.createElement('span');
    wrap.className = `${className}-wrap`;

    const img = document.createElement('img');
    img.className = className;
    img.src = cfg.url;
    img.alt = cfg.fallback;
    img.draggable = false;

    const fallback = document.createElement('span');
    fallback.className = `${className}-fallback`;
    fallback.textContent = cfg.fallback;
    fallback.hidden = true;

    img.addEventListener('error', () => {
      img.hidden = true;
      fallback.hidden = false;
    });

    wrap.append(img, fallback);
    return wrap;
  }

  private stopPointerPropagation(el: HTMLElement): void {
    el.addEventListener('pointerdown', (event) => {
      event.stopPropagation();
    });
  }

  private bindGlobalDismissHandlers(): void {
    window.addEventListener('pointerdown', (event) => {
      if (!this.isVisible || !this.isPickerOpen) {
        return;
      }
      if (event.target instanceof Node && !this.element.contains(event.target)) {
        this.closePicker();
      }
    });

    window.addEventListener('keydown', (event) => {
      if (!this.isVisible || event.key !== 'Escape') {
        return;
      }
      if (this.isPickerOpen) {
        event.preventDefault();
        this.closePicker();
        return;
      }
      if (this.isDrawerOpen) {
        event.preventDefault();
        this.closeDrawer();
      }
    });
  }
}
