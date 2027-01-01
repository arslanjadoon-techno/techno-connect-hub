import {
  memo,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent,
  type RefObject,
} from "react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import {
  extractPastedImageFiles,
  getAvailability,
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  getImageUrl,
} from "../chatHealper";
import { EmptyChatState } from "./ChatWindowStates";
import { PinnedMessageBanner } from "./ChatWindowPanels";
import ChatWindowHeader from "./ChatWindowHeader";
import ChatMessageList, { type ChatMessageListHandle } from "./ChatMessageList";
import ChatComposerPanel from "./ChatComposerPanel";
import { searchChatMessagesService } from "@/services/Team-chat/chat.service";
import { getConversationId, getConversationType } from "../chatConversationKeys";
import { getMessageServerId, mergeChatMessages } from "../chatMessageState";
import { normalizeChatMessages } from "../chatMessageNormalization";
import { mergeChatSearchItems, readChatSearchPage } from "../chatSearchPagination";

type ChatRecord = Record<string, any>;
type MessageRecord = Record<string, any>;

interface ChatWindowProps {
  availableChats?: ChatRecord[];
  availableChatsHasMore?: boolean;
  loadingMoreChats?: boolean;
  onLoadMoreChats?: () => void;
  callStarting?: boolean;
  chatBoxRef?: RefObject<HTMLDivElement | null>;
  callSocketRef?: RefObject<any>;
  currentUser?: ChatRecord;
  currentMessages?: MessageRecord[];
  targetMessageId?: string;
  onRetry?: (id: string) => void;
  editingMessage?: MessageRecord | null;
  handleFileUpload?: (event: ChangeEvent<HTMLInputElement>) => void;
  onPasteFiles?: (files: File[]) => void;
  onVoiceMessage?: (file: File) => void;
  handleCancelComposerMode?: () => void;
  handleEditMessage?: (message: MessageRecord) => void;
  handleForwardMessage?: (message: MessageRecord, target: ChatRecord) => void;
  handlePinMessage?: (message: MessageRecord) => void;
  handleDeleteMessages?: (...args: any[]) => any;
  handleBlockUser?: (...args: any[]) => any;
  onMessageUser?: (user: ChatRecord) => void | Promise<void>;
  blockedUserIds?: string[];
  handleCopyMessage?: (message: MessageRecord) => void;
  handleReaction?: (messageId: string | number, emoji: string) => void;
  handleReplyToMessage?: (message: MessageRecord) => void;
  handleSend?: () => void;
  onVoiceError?: (message: string) => void;
  uploadProgress?: Array<{
    key: string;
    name: string;
    status: "queued" | "uploading" | "completed" | "failed" | "cancelled";
    percent: number;
    error?: string;
  }>;
  cancelUpload?: () => void;
  handleOTPRequest?: (request: {
    type: string;
    amount: number;
    otpCount: number;
    storeId: string;
    storeName: string;
    notes: string;
  }) => void | Promise<void>;
  onLeaveGroup?: (chatId: string | number) => void;
  onDeleteGroup?: (chatId: string | number) => Promise<void>;
  onRenameGroup?: (chatId: string | number, title: string) => Promise<void>;
  onTransferOwnership?: (chatId: string | number, memberId: string | number) => Promise<void>;
  onRemoveGroupMember?: (chatId: string | number, memberId: string | number) => Promise<void>;
  onSetGroupMemberAdmin?: (
    chatId: string | number,
    memberId: string | number,
    isAdmin: boolean,
  ) => Promise<void>;
  onLoadOlderMessages?: () => void;
  hasOlderMessages?: boolean;
  loadingOlderMessages?: boolean;
  inputValue?: string;
  mentionableUsers?: ChatRecord[];
  mutedGroupIds?: string[];
  pendingFiles?: File[];
  removePendingFile?: (index: number) => void;
  selectedChat?: ChatRecord | null;
  sendError?: string;
  editingSaving?: boolean;
  replyToMessage?: MessageRecord | null;
  onStartConversationCall?: (type: "audio" | "video") => void;
  onStartGroupCall?: (type: "audio" | "video") => void;
  onSearchMessages?: () => void;
  onScheduleCall?: () => void;
  onOpenChatMenu?: () => void;
  onOpenMedia?: () => void;
  onOpenAddMembers?: () => void;
  onToggleGroupMute?: (...args: any[]) => any;
  onClearChat?: (...args: any[]) => any;
  onCloseChat?: () => void;
  onTyping?: (typing: boolean) => void;
  typingUser?: boolean | string;
  setInputValue?: (value: string) => void;
  setSelectedChat?: (...args: any[]) => any;
}

// Stable defaults. A new `[]` or `{}` on every render would break memoization of the children.
const EMPTY_LIST: any[] = [];

const SEARCH_DEBOUNCE_MS = 300;
const TYPING_IDLE_MS = 2500;
const HIGHLIGHT_MS = 1800;
const ADMIN_ROLES = ["owner", "admin", "administrator"];

function getSearchableMessageText(message: MessageRecord) {
  return String(
    message.text ?? message.content ?? message.message ?? message.body ?? message.messageText ?? "",
  );
}

// Memoized so typing in the composer does not re-render the header and the whole message list.
const MemoHeader = memo(ChatWindowHeader);
const MemoMessageList = memo(ChatMessageList);

function getChatTitle(chat?: ChatRecord | null) {
  if (!chat) return "Conversation";

  if (chat.type === "group") {
    return String(chat.title || "Group chat");
  }

  return getBuddyName(chat.raw || chat);
}

function isSamePerson(first?: ChatRecord, second?: ChatRecord) {
  if (!first || !second) return false;

  const values = (person: ChatRecord) =>
    [
      person.id,
      person.userId,
      person.user_id,
      person.appUserId,
      person.app_user_id,
      person.email,
      person.email_id,
    ]
      .filter((value) => value != null && String(value).trim())
      .map((value) => String(value).trim().toLowerCase());

  const firstValues = values(first);
  return values(second).some((value) => firstValues.includes(value));
}

function voiceFileName(mimeType: string) {
  const ext = mimeType.includes("mp4") ? "m4a" : mimeType.includes("ogg") ? "ogg" : "webm";
  return `voice-${Date.now()}.${ext}`;
}

export default function ChatWindow({
  availableChats = EMPTY_LIST,
  availableChatsHasMore = false,
  loadingMoreChats = false,
  onLoadMoreChats,
  callStarting = false,
  chatBoxRef,
  currentUser,
  currentMessages = EMPTY_LIST,
  targetMessageId,
  onRetry,
  editingMessage,
  handleFileUpload,
  onPasteFiles,
  onVoiceMessage,
  handleCancelComposerMode,
  handleEditMessage,
  handleForwardMessage,
  handlePinMessage,
  handleDeleteMessages,
  handleBlockUser,
  onMessageUser,
  blockedUserIds = EMPTY_LIST,
  handleCopyMessage,
  handleReaction,
  handleReplyToMessage,
  handleSend,
  onVoiceError,
  uploadProgress = EMPTY_LIST,
  cancelUpload,
  handleOTPRequest,
  onStartConversationCall,
  onStartGroupCall,
  onLeaveGroup,
  onDeleteGroup,
  onRenameGroup,
  onTransferOwnership,
  onRemoveGroupMember,
  onSetGroupMemberAdmin,
  onLoadOlderMessages,
  hasOlderMessages = false,
  loadingOlderMessages = false,
  inputValue = "",
  mentionableUsers = EMPTY_LIST,
  mutedGroupIds = EMPTY_LIST,
  pendingFiles = EMPTY_LIST,
  removePendingFile,
  selectedChat,
  sendError,
  editingSaving = false,
  replyToMessage,
  onSearchMessages,
  onScheduleCall,
  onOpenChatMenu,
  onToggleGroupMute,
  onClearChat,
  onCloseChat,
  onOpenAddMembers,
  onTyping,
  typingUser,
  setInputValue,
  setSelectedChat,
}: ChatWindowProps) {
  const [highlightedMessageId, setHighlightedMessageId] = useState<string | null>(null);
  const [actionsMessage, setActionsMessage] = useState<MessageRecord | null>(null);
  const [emojiAnchor, setEmojiAnchor] = useState<HTMLElement | null>(null);
  const [emojiTarget, setEmojiTarget] = useState<MessageRecord | null>(null);
  const [recording, setRecording] = useState(false);
  const [chatMenuOpen, setChatMenuOpen] = useState(false);
  const [mediaDialogOpen, setMediaDialogOpen] = useState(false);
  const [scheduleCallOpen, setScheduleCallOpen] = useState(false);
  const [messageSearchOpen, setMessageSearchOpen] = useState(false);
  const [messageSearchTerm, setMessageSearchTerm] = useState("");
  const [searchJump, setSearchJump] = useState<{
    chatId: string;
    messageId: string;
    message: MessageRecord;
    requestId: number;
  } | null>(null);
  const [mentionQuery, setMentionQuery] = useState<string | null>(null);
  const [groupMenuAnchor, setGroupMenuAnchor] = useState<HTMLElement | null>(null);
  const [groupInfoOpen, setGroupInfoOpen] = useState(false);
  const [leaveConfirmOpen, setLeaveConfirmOpen] = useState(false);
  const [selectedMessageIds, setSelectedMessageIds] = useState<string[]>([]);
  const [searchResults, setSearchResults] = useState<MessageRecord[]>([]);
  const [searchLoading, setSearchLoading] = useState(false);
  const [searchError, setSearchError] = useState("");
  const [searchHasMore, setSearchHasMore] = useState(false);
  const [searchLoadMoreError, setSearchLoadMoreError] = useState("");
  const [viewedUser, setViewedUser] = useState<ChatRecord | null>(null);
  const [userActionTarget, setUserActionTarget] = useState<ChatRecord | null>(null);
  const [profileImageOpen, setProfileImageOpen] = useState(false);

  const chatMenuRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  const composerInputRef = useRef<HTMLTextAreaElement>(null);
  const messageListRef = useRef<ChatMessageListHandle>(null);
  const searchRequestId = useRef(0);
  const searchCursorRef = useRef<string | null>(null);
  const searchLoadMoreRef = useRef(false);
  const highlightTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const typingActive = useRef(false);
  const typingTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const discardRecording = useRef(false);
  const searchJumpRequestIdRef = useRef(0);
  const messageJumpKeyRef = useRef<string | null>(null);
  const messageJumpLoadMessageCountRef = useRef<number | null>(null);

  const chatId = getConversationId(selectedChat);
  const selectedType = String(selectedChat?.type ?? selectedChat?.raw?.type ?? "")
    .trim()
    .toLowerCase();
  const conversationType = getConversationType(selectedChat);
  const isGroup = selectedType === "group";
  const sendMessageIsSuccess = Boolean(
    sendError && /copied|unblocked|removed|saved|updated|success/i.test(sendError),
  );
  const selectedUserBlocked = Boolean(
    selectedChat?.type === "person" && blockedUserIds.includes(String(selectedChat.id)),
  );

  /* ---------------------------- derived data ---------------------------- */

  const rawParticipants = selectedChat?.participants;
  const rawMembers = selectedChat?.members;
  const rawRawParticipants = selectedChat?.raw?.participants;
  const groupMembers = useMemo<ChatRecord[]>(() => {
    const raw: ChatRecord[] = rawParticipants ?? rawMembers ?? rawRawParticipants ?? EMPTY_LIST;
    return Array.from(
      new Map<string, ChatRecord>(
        raw.map((member) => {
          const identity = String(
            getBuddyEmail(member) || getBuddySendId(member) || getBuddyName(member),
          ).toLowerCase();
          return [identity, member];
        }),
      ).values(),
    );
  }, [rawParticipants, rawMembers, rawRawParticipants]);

  const handleUserInteraction = useCallback(
    (user: ChatRecord) => {
      if (!user) return;
      if (!isGroup || isSamePerson(user, currentUser)) {
        setViewedUser(user);
        return;
      }
      setUserActionTarget(user);
    },
    [currentUser, isGroup],
  );

  const chatRole = selectedChat?.role ?? selectedChat?.raw?.role;
  const isGroupAdmin = useMemo(() => {
    if (!isGroup) return false;
    const participant = groupMembers.find((member) => isSamePerson(member, currentUser));
    const role = String(
      chatRole ??
        participant?.conversationRole ??
        participant?.conversation_role ??
        participant?.memberRole ??
        participant?.member_role ??
        participant?.role ??
        "",
    )
      .trim()
      .toLowerCase();
    return ADMIN_ROLES.includes(role);
  }, [isGroup, groupMembers, currentUser, chatRole]);

  const isGroupOwner = useMemo(() => {
    if (!isGroup) return false;
    const participant = groupMembers.find((member) => isSamePerson(member, currentUser));
    const role = String(
      chatRole ??
        participant?.conversationRole ??
        participant?.conversation_role ??
        participant?.memberRole ??
        participant?.member_role ??
        participant?.role ??
        "",
    )
      .trim()
      .toLowerCase();
    return role === "owner";
  }, [isGroup, groupMembers, currentUser, chatRole]);

  // Direct chats use the other user's id as `selectedChat.id`, but mute
  // preferences are stored by conversation id. A new direct chat may not
  // have a conversation id yet, so it must not fall back to the user id.
  const muteConversationId =
    selectedChat?.type === "person"
      ? selectedChat?.chatId || selectedChat?.raw?.chatId || selectedChat?.raw?.conversationId
      : selectedChat?.chatId || selectedChat?.id;
  const isGroupMuted = Boolean(
    muteConversationId && mutedGroupIds.includes(String(muteConversationId)),
  );

  const { latestPinnedMessage, pinnedCount } = useMemo(() => {
    let latest: MessageRecord | null = null;
    let count = 0;
    for (const message of currentMessages) {
      const deleted = Boolean(message.deletedAt || message.deleted_at);
      const pinned = Boolean(
        message.metadata?.pinned || message.isPinned || message.is_pinned,
      );
      if (!deleted && pinned) {
        latest = message;
        count += 1;
      }
    }
    return { latestPinnedMessage: latest, pinnedCount: count };
  }, [currentMessages]);

  const messagesWithSearchJump = useMemo(() => {
    if (!searchJump || searchJump.chatId !== String(chatId || "")) return currentMessages;
    if (
      currentMessages.some(
        (message) => getMessageServerId(message) === searchJump.messageId,
      )
    ) {
      return currentMessages;
    }

    const normalizedMessage = normalizeChatMessages(
      { messages: [searchJump.message] },
      selectedChat,
    );
    return normalizedMessage.length
      ? mergeChatMessages(currentMessages, normalizedMessage)
      : currentMessages;
  }, [chatId, currentMessages, searchJump, selectedChat]);

  /* ------------------------------ helpers ------------------------------- */

  const scrollToMessage = useCallback(
    (messageId: string) => {
      if (messageListRef.current?.scrollToMessage(messageId)) {
        return true;
      }

      const target = chatBoxRef?.current?.querySelector<HTMLElement>(
        `[data-message-id="${CSS.escape(messageId)}"]`,
      );
      if (!target) return false;
      target.scrollIntoView({ behavior: "smooth", block: "center" });
      setHighlightedMessageId(messageId);
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
      highlightTimer.current = setTimeout(() => setHighlightedMessageId(null), HIGHLIGHT_MS);
      return true;
    },
    [chatBoxRef],
  );

  const jumpToMessage = useCallback(
    (message: MessageRecord) => {
      const messageId = getMessageServerId(message);
      if (!messageId) return;
      setMessageSearchOpen(false);
      searchJumpRequestIdRef.current += 1;
      messageJumpKeyRef.current = null;
      messageJumpLoadMessageCountRef.current = null;
      setSearchJump({
        chatId: String(chatId || ""),
        messageId,
        message,
        requestId: searchJumpRequestIdRef.current,
      });
    },
    [chatId],
  );

  useEffect(() => {
    messageJumpKeyRef.current = null;
    messageJumpLoadMessageCountRef.current = null;
    setSearchJump(null);
  }, [chatId, targetMessageId]);

  useEffect(() => {
    const normalizedChatId = String(chatId || "").trim();
    const activeSearchJump = searchJump?.chatId === normalizedChatId ? searchJump : null;
    const normalizedTargetMessageId = String(activeSearchJump?.messageId || targetMessageId || "").trim();
    if (!normalizedTargetMessageId || !normalizedChatId) return;

    const jumpKey = `${normalizedChatId}:${activeSearchJump ? `search:${activeSearchJump.requestId}` : "route"}:${normalizedTargetMessageId}`;
    const hasTargetMessage = currentMessages.some(
      (message) => getMessageServerId(message) === normalizedTargetMessageId,
    );
    if (messageJumpKeyRef.current === jumpKey) {
      if (activeSearchJump && hasTargetMessage) setSearchJump(null);
      return;
    }

    const targetIsInRenderedMessages = messagesWithSearchJump.some(
      (message) => getMessageServerId(message) === normalizedTargetMessageId,
    );

    if (!targetIsInRenderedMessages) {
      const canLoadOlderMessages =
        currentMessages.length > 0 &&
        hasOlderMessages &&
        !loadingOlderMessages &&
        Boolean(onLoadOlderMessages) &&
        messageJumpLoadMessageCountRef.current !== currentMessages.length;

      if (canLoadOlderMessages) {
        messageJumpLoadMessageCountRef.current = currentMessages.length;
        onLoadOlderMessages?.();
      }
      return;
    }

    let cancelled = false;
    let timeoutId: number | undefined;
    let attempts = 0;
    const tryScrollToMessage = () => {
      if (cancelled) return;
      if (scrollToMessage(normalizedTargetMessageId)) {
        messageJumpKeyRef.current = jumpKey;
        if (activeSearchJump && hasTargetMessage) setSearchJump(null);
        return;
      }
      if (attempts >= 5) return;
      attempts += 1;
      timeoutId = window.setTimeout(tryScrollToMessage, 50);
    };
    const frameId = requestAnimationFrame(tryScrollToMessage);

    return () => {
      cancelled = true;
      cancelAnimationFrame(frameId);
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    };
  }, [
    chatId,
    currentMessages,
    hasOlderMessages,
    loadingOlderMessages,
    messagesWithSearchJump,
    onLoadOlderMessages,
    searchJump,
    scrollToMessage,
    targetMessageId,
  ]);

  // Send "typing" once when the user starts, and "stopped" after a pause. Not on every keystroke.
  const signalTyping = useCallback(
    (typing: boolean) => {
      if (typingTimer.current) clearTimeout(typingTimer.current);
      typingTimer.current = null;
      if (typing) {
        if (!typingActive.current) {
          typingActive.current = true;
          onTyping?.(true);
        }
        typingTimer.current = setTimeout(() => {
          typingActive.current = false;
          onTyping?.(false);
        }, TYPING_IDLE_MS);
      } else if (typingActive.current) {
        typingActive.current = false;
        onTyping?.(false);
      }
    },
    [onTyping],
  );

  const stopRecording = useCallback((discard = false) => {
    discardRecording.current = discard;
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      recorder.stop();
    } else {
      recorderRef.current = null;
      setRecording(false);
    }
  }, []);

  /* ------------------------------ effects ------------------------------- */

  // Switching chats starts fresh: no leftover search, menus, selection, mention list or recording.
  useEffect(() => {
    setMessageSearchOpen(false);
    setMessageSearchTerm("");
    setMentionQuery(null);
    setSelectedMessageIds([]);
    setGroupMenuAnchor(null);
    setGroupInfoOpen(false);
    setLeaveConfirmOpen(false);
    setChatMenuOpen(false);
    setEmojiAnchor(null);
    setEmojiTarget(null);
    setActionsMessage(null);
    setHighlightedMessageId(null);
    stopRecording(true);
    signalTyping(false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [chatId]);

  // Clear timers and release the microphone when the window unmounts.
  useEffect(
    () => () => {
      if (highlightTimer.current) clearTimeout(highlightTimer.current);
      if (typingTimer.current) clearTimeout(typingTimer.current);
      discardRecording.current = true;
      const recorder = recorderRef.current;
      if (recorder && recorder.state !== "inactive") recorder.stop();
    },
    [],
  );

  // The composer was cleared (message sent), so the typing indicator should stop.
  useEffect(() => {
    if (!inputValue) signalTyping(false);
  }, [inputValue, signalTyping]);

  // Debounced message search for the active chat. Older responses are ignored.
  useEffect(() => {
    const term = messageSearchTerm.trim();
    const requestId = ++searchRequestId.current;

    if (!messageSearchOpen || !term || !chatId) {
      setSearchResults((previous) => (previous.length ? [] : previous));
      setSearchLoading(false);
      setSearchError("");
      setSearchHasMore(false);
      setSearchLoadMoreError("");
      searchCursorRef.current = null;
      return;
    }

    setSearchResults((previous) => (previous.length ? [] : previous));
    setSearchError("");
    setSearchHasMore(false);
    setSearchLoadMoreError("");
    searchCursorRef.current = null;

    const timer = window.setTimeout(async () => {
      if (requestId !== searchRequestId.current) return;
      setSearchLoading(true);

      try {
        const response: any = await searchChatMessagesService({
          q: term,
          chatId: String(chatId),
          limit: 25,
        });
        if (requestId !== searchRequestId.current) return;
        const page = readChatSearchPage<MessageRecord>(response);
        setSearchResults(page.items);
        searchCursorRef.current = page.nextCursor;
        setSearchHasMore(page.hasMore && Boolean(page.nextCursor));
      } catch {
        if (requestId === searchRequestId.current) {
          // Keep search useful while an older/degraded backend cannot execute
          // its FULLTEXT query. The server remains the source of truth; this
          // searches the messages already loaded in the active conversation.
          const normalizedTerm = term.toLocaleLowerCase();
          const localResults = currentMessages.filter((message) =>
            getSearchableMessageText(message).toLocaleLowerCase().includes(normalizedTerm),
          );
          setSearchResults(localResults.slice(0, 25));
          setSearchError(
            localResults.length
              ? "Showing messages already loaded in this chat."
              : "Unable to search messages. Please try again.",
          );
        }
      } finally {
        if (requestId === searchRequestId.current) setSearchLoading(false);
      }
    }, SEARCH_DEBOUNCE_MS);

    return () => window.clearTimeout(timer);
  }, [messageSearchTerm, messageSearchOpen, chatId, currentMessages]);

  const loadMoreSearchResults = useCallback(async () => {
    const term = messageSearchTerm.trim();
    const cursor = searchCursorRef.current;
    if (
      !messageSearchOpen ||
      !term ||
      !chatId ||
      !searchHasMore ||
      !cursor ||
      searchLoading ||
      searchLoadMoreRef.current
    ) {
      return;
    }

    const requestId = searchRequestId.current;
    searchLoadMoreRef.current = true;
    setSearchLoading(true);
    setSearchLoadMoreError("");

    try {
      const response: any = await searchChatMessagesService({
        q: term,
        chatId: String(chatId),
        limit: 25,
        before: cursor,
      });
      if (requestId !== searchRequestId.current) return;

      const page = readChatSearchPage<MessageRecord>(response);
      setSearchResults((previous) =>
        mergeChatSearchItems(previous, page.items, (message) =>
          String(message.id ?? message.messageId ?? message.message_id ?? ""),
        ),
      );
      searchCursorRef.current = page.nextCursor;
      setSearchHasMore(page.hasMore && Boolean(page.nextCursor));
    } catch (error) {
      if (requestId === searchRequestId.current) {
        setSearchLoadMoreError(
          error instanceof Error ? error.message : "Unable to load more matching messages.",
        );
      }
    } finally {
      searchLoadMoreRef.current = false;
      if (requestId === searchRequestId.current) setSearchLoading(false);
    }
  }, [chatId, messageSearchOpen, messageSearchTerm, searchHasMore, searchLoading]);

  // Close the chat options menu on Escape or an outside click.
  useEffect(() => {
    if (!chatMenuOpen) return;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setChatMenuOpen(false);
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target as Element | null;
      if (target?.closest("[data-chat-menu-trigger]")) return;
      if (!chatMenuRef.current?.contains(target as Node)) setChatMenuOpen(false);
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [chatMenuOpen]);

  /* ----------------------------- composer ------------------------------- */

  // Reply/edit actions can originate from a menu or a touch gesture. Focus the
  // controlled textarea after the mode banner has rendered and place the caret
  // at the end of the current draft.
  useEffect(() => {
    if (!replyToMessage && !editingMessage) return;

    const frame = requestAnimationFrame(() => {
      const input = composerInputRef.current;
      if (!input || input.disabled) return;
      input.focus();
      const cursor = input.value.length;
      input.setSelectionRange(cursor, cursor);
    });

    return () => cancelAnimationFrame(frame);
  }, [editingMessage, replyToMessage]);

  // Allow Ctrl+V image pasting in the active group or direct chat even when the
  // composer textarea is not yet focused, unless another input or modal is active.
  useEffect(() => {
    if (!selectedChat || !onPasteFiles) return;

    const handleWindowPaste = (event: ClipboardEvent) => {
      if (event.defaultPrevented) return;
      if (document.querySelector('[role="dialog"]')) return;

      const target = event.target as HTMLElement | null;
      if (
        target &&
        target !== composerInputRef.current &&
        (target.closest("input, textarea, select") || target.isContentEditable)
      ) {
        return;
      }

      const pastedImages = extractPastedImageFiles(event.clipboardData);
      if (!pastedImages.length) return;

      event.preventDefault();
      onPasteFiles(pastedImages);
      composerInputRef.current?.focus();
    };

    document.addEventListener("paste", handleWindowPaste);
    return () => document.removeEventListener("paste", handleWindowPaste);
  }, [onPasteFiles, selectedChat]);

  const setText = (value: string) => {
    setInputValue?.(value);
    signalTyping(value.length > 0);
  };

  const handleComposerChange = (value: string, cursor: number) => {
    setText(value);

    if (!isGroup) {
      setMentionQuery(null);
      return;
    }

    const beforeCursor = value.slice(0, cursor);
    const match = beforeCursor.match(/(?:^|\s)@([^@\n]*)$/);
    setMentionQuery(match ? match[1] : null);
  };

  const insertMention = (member: ChatRecord) => {
    const input = composerInputRef.current;
    const value = String(inputValue || "");
    const cursor = input?.selectionStart ?? value.length;
    const beforeCursor = value.slice(0, cursor);
    const mentionStart = beforeCursor.lastIndexOf("@");
    const name = getBuddyName(member);
    setText(`${value.slice(0, mentionStart)}@${name} ${value.slice(cursor)}`);
    setMentionQuery(null);
    requestAnimationFrame(() => {
      input?.focus();
      const nextCursor = mentionStart + name.length + 2;
      input?.setSelectionRange(nextCursor, nextCursor);
    });
  };

  const insertEmoji = (emoji: string) => {
    const input = composerInputRef.current;
    const value = String(inputValue || "");
    const cursor = input?.selectionStart ?? value.length;
    setText(`${value.slice(0, cursor)}${emoji}${value.slice(cursor)}`);
    requestAnimationFrame(() => {
      input?.focus();
      const next = cursor + emoji.length;
      input?.setSelectionRange(next, next);
    });
  };

  // Enter sends and Shift+Enter adds a new line. Both are handled in ChatComposerPanel;
  // this only closes the mention list on Escape.
  const onComposerKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === "Escape" && mentionQuery !== null) {
      event.preventDefault();
      setMentionQuery(null);
    }
  };

  const toggleRecording = async () => {
    if (recording) {
      stopRecording(false);
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || !window.MediaRecorder) {
      onVoiceError?.("Voice messages are not supported by this browser.");
      return;
    }

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({ audio: true });
    } catch (error) {
      const errorName = error instanceof DOMException ? error.name : "";
      onVoiceError?.(
        errorName === "NotAllowedError" || errorName === "SecurityError"
          ? "Microphone permission is required for voice messages."
          : "The microphone could not be started.",
      );
      setRecording(false);
      return;
    }

    const supportedMimeType = [
      "audio/webm;codecs=opus",
      "audio/webm",
      "audio/mp4",
      "audio/ogg;codecs=opus",
    ].find((mimeType) => MediaRecorder.isTypeSupported(mimeType));
    const recorder = supportedMimeType
      ? new MediaRecorder(stream, { mimeType: supportedMimeType })
      : new MediaRecorder(stream);
    const chunks: Blob[] = [];
    discardRecording.current = false;
    recorder.ondataavailable = (event) => event.data.size && chunks.push(event.data);
    recorder.onstop = () => {
      stream.getTracks().forEach((track) => track.stop());
      if (!discardRecording.current && chunks.length > 0) {
        const type = recorder.mimeType || "audio/webm";
        const blob = new Blob(chunks, { type });
        onVoiceMessage?.(new File([blob], voiceFileName(type), { type }));
      } else if (!discardRecording.current) {
        onVoiceError?.("No voice audio was recorded.");
      }
      recorderRef.current = null;
      setRecording(false);
    };
    recorder.start();
    recorderRef.current = recorder;
    setRecording(true);
  };

  if (!selectedChat) return <EmptyChatState />;

  const title = getChatTitle(selectedChat);
  const viewedUserName = viewedUser ? getBuddyName(viewedUser) : "Chat user";
  const viewedUserEmail = viewedUser
    ? viewedUser.authorEmail || viewedUser.author_email || getBuddyEmail(viewedUser)
    : "";
  const viewedUserImage = getImageUrl(viewedUser);
  const selectedUserRecord = selectedChat?.raw || selectedChat;
  const viewedUserPresenceSource =
    viewedUser && selectedUserRecord && isSamePerson(viewedUser, selectedUserRecord)
      ? {
          ...selectedUserRecord,
          ...viewedUser,
          presence: viewedUser.presence ?? selectedUserRecord.presence,
          preferredStatus: viewedUser.preferredStatus ?? selectedUserRecord.preferredStatus,
        }
      : viewedUser;
  const viewedUserAvailability = getAvailability(viewedUserPresenceSource);

  return (
    <section className="flex h-full min-h-0 w-full min-w-0 flex-1 flex-col overflow-hidden bg-background text-foreground">
      <MemoHeader
        {...{
          chatMenuOpen,
          chatMenuRef,
          onJumpToMessage: jumpToMessage,
          currentUser,
          groupInfoOpen,
          groupMembers,
          groupMenuAnchor,
          handleBlockUser,
          isGroup,
          isGroupAdmin,
          isGroupMuted,
          isSamePerson,
          leaveConfirmOpen,
          messageSearchOpen,
          messageSearchTerm,
          filteredSearchMessages: searchResults,
          searchLoading,
          searchError,
          searchHasMore,
          searchLoadMoreError,
          onLoadMoreSearchResults: loadMoreSearchResults,
          onClearChat,
          onCloseChat,
          onOpenAddMembers,
          onOpenChatMenu,
          onLeaveGroup,
          onDeleteGroup,
          onRenameGroup,
          onRemoveGroupMember,
          onSetGroupMemberAdmin,
          isGroupOwner,
          onScheduleCall,
          onStartConversationCall,
          onStartGroupCall: conversationType === "group" ? onStartGroupCall : undefined,
          callStarting,
          onSearchMessages,
          onToggleGroupMute,
          muteConversationId,
          onTransferOwnership,
          onMessageUser,
          onViewUser: handleUserInteraction,
          selectedChat,
          selectedUserBlocked,
          setChatMenuOpen,
          setGroupInfoOpen,
          setGroupMenuAnchor,
          setLeaveConfirmOpen,
          setMediaDialogOpen,
          setMessageSearchOpen,
          setMessageSearchTerm,
          setScheduleCallOpen,
          setSelectedChat,
          title,
          typingUser,
        }}
      />
      <PinnedMessageBanner
        latestPinnedMessage={latestPinnedMessage}
        pinnedCount={pinnedCount}
        onClick={() => {
          if (latestPinnedMessage?.id) scrollToMessage(String(latestPinnedMessage.id));
        }}
      />
      <MemoMessageList
        ref={messageListRef}
        {...{
          blockedUserIds,
          chatBoxRef,
          chatId,
          currentMessages: messagesWithSearchJump,
          currentUser,
          handleBlockUser,
          handleCopyMessage,
          handleDeleteMessages,
          handleEditMessage,
          handleForwardMessage,
          handlePinMessage,
          handleReaction,
          handleReplyToMessage,
          onViewUser: handleUserInteraction,
          hasOlderMessages,
          highlightedMessageId,
          loadingOlderMessages,
          mentionableUsers,
          onRetry,
          messageSearchOpen,
          messageSearchTerm,
          onLoadOlderMessages,
          selectedChat,
          selectedMessageIds,
          setActionsMessage,
          setEmojiAnchor,
          setEmojiTarget,
          setHighlightedMessageId,
          setMessageSearchOpen,
          setSelectedMessageIds,
        }}
      />
      <Dialog
        open={Boolean(userActionTarget)}
        onOpenChange={(open) => !open && setUserActionTarget(null)}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>{getBuddyName(userActionTarget) || "Chat user"}</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">What would you like to do?</p>
          <div className="flex justify-end gap-2">
            <Button
              variant="outline"
              onClick={() => {
                const user = userActionTarget;
                setUserActionTarget(null);
                if (user) setViewedUser(user);
              }}
            >
              View profile
            </Button>
            <Button
              onClick={() => {
                const user = userActionTarget;
                setUserActionTarget(null);
                if (user) void onMessageUser?.(user);
              }}
            >
              Message
            </Button>
          </div>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(viewedUser)}
        onOpenChange={(open) => {
          if (!open) {
            setViewedUser(null);
            setProfileImageOpen(false);
          }
        }}
      >
        <DialogContent className="max-w-sm">
          <DialogHeader>
            <DialogTitle>User profile</DialogTitle>
          </DialogHeader>
          <div className="flex flex-col items-center text-center">
            <button
              type="button"
              disabled={!viewedUserImage}
              aria-label={`Open ${viewedUserName}'s profile picture`}
              title={viewedUserImage ? "Open profile picture" : undefined}
              onClick={() => setProfileImageOpen(true)}
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-default"
            >
              <Avatar className="h-24 w-24 bg-primary/10 text-primary">
                <AvatarImage src={viewedUserImage} />
                <AvatarFallback className="text-2xl">
                  {viewedUserName.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </button>
            <p className="mt-3 text-lg font-semibold">{viewedUserName}</p>
            {viewedUserEmail && <p className="text-sm text-muted-foreground">{viewedUserEmail}</p>}
            <p className="mt-2 inline-flex items-center gap-2 text-sm">
              <span
                aria-hidden="true"
                className="inline-block h-2.5 w-2.5 rounded-full"
                style={{ backgroundColor: viewedUserAvailability.color }}
              />
              {viewedUserAvailability.label}
            </p>
            {viewedUser?.designation && (
              <p className="mt-1 text-sm text-muted-foreground">{viewedUser.designation}</p>
            )}
          </div>
        </DialogContent>
      </Dialog>
      <Dialog open={profileImageOpen} onOpenChange={setProfileImageOpen}>
        <DialogContent className="max-w-[min(94vw,960px)] border-0 bg-transparent p-2 shadow-none">
          <DialogHeader>
            <DialogTitle className="sr-only">{viewedUserName}&apos;s profile picture</DialogTitle>
          </DialogHeader>
          <div className="flex max-h-[85vh] justify-center overflow-hidden rounded-lg bg-black/80 p-2">
            <img
              src={viewedUserImage}
              alt={`${viewedUserName}'s profile picture`}
              className="max-h-[82vh] max-w-full object-contain"
            />
          </div>
        </DialogContent>
      </Dialog>
      <div className="mt-1 shrink-0 sm:mt-3">
        <ChatComposerPanel
          {...{
            actionsMessage,
            availableChats,
            availableChatsHasMore,
            loadingMoreChats,
            onLoadMoreChats,
            composerInputRef,
            currentMessages,
            currentUser,
            editingMessage,
            emojiAnchor,
            emojiTarget,
            fileInputRef,
            groupMembers,
            handleComposerChange,
            handleFileUpload,
            onPasteFiles,
            handleForwardMessage,
            handleReaction,
            handleSend,
            uploadProgress,
            cancelUpload,
            handleOTPRequest,
            inputValue,
            insertEmoji,
            insertMention,
            mentionQuery,
            onComposerKeyDown,
            onTyping: signalTyping,
            pendingFiles,
            recording,
            removePendingFile,
            replyToMessage,
            selectedChat,
            sendError,
            sendMessageIsSuccess,
            editingSaving,
            setActionsMessage,
            setEmojiAnchor,
            setEmojiTarget,
            setMediaDialogOpen,
            setScheduleCallOpen,
            scheduleCallOpen,
            mediaDialogOpen,
            toggleRecording,
            handleCancelComposerMode,
          }}
        />
      </div>
    </section>
  );
}
