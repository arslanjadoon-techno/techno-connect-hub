import {
  forwardRef,
  useCallback,
  useEffect,
  useImperativeHandle,
  useLayoutEffect,
  useMemo,
  useRef,
} from "react";
import { Button } from "@/components/ui/button";
import {
  formatMessageDateLabel,
  getBuddyName,
  getBuddySendId,
  getImageUrl,
  getMessageDayKey,
} from "../chatHealper";
import { ReadyToSendState } from "./ChatWindowStates";
import MessageRow from "./MessageRow";

type ChatMessage = Record<string, any>;

export type ChatMessageListHandle = {
  scrollToMessage: (messageId: string) => boolean;
};

function messageIdOf(message: ChatMessage | undefined): string {
  return String(
    message?.id ??
      message?.messageId ??
      message?.message_id ??
      message?.clientMessageId ??
      message?.client_message_id ??
      "",
  );
}

function distanceFromBottom(container: HTMLElement): number {
  return container.scrollHeight - container.scrollTop - container.clientHeight;
}

function maxScrollTop(container: HTMLElement): number {
  return Math.max(0, container.scrollHeight - container.clientHeight);
}

function usableAuthorName(value: unknown): string {
  const name = String(value || "").trim();
  if (!name || /^(chat\s*user|chatuser)$/i.test(name) || /^\d+$/.test(name)) return "";
  return name;
}

const ChatMessageList = forwardRef<ChatMessageListHandle, Record<string, any>>(function ChatMessageList(
  props,
  ref,
) {
  const {
    blockedUserIds = [],
    chatBoxRef,
    chatId,
    currentMessages = [],
    currentUser,
    handleBlockUser,
    handleCopyMessage,
    handleDeleteMessages,
    handleEditMessage,
    // handleForwardMessage,
    handlePinMessage,
    handleReaction,
    handleReplyToMessage,
    onViewUser,
    hasOlderMessages = false,
    highlightedMessageId,
    loadingOlderMessages = false,
    mentionableUsers = [],
    onRetry,
    onLoadOlderMessages,
    selectedChat,
    selectedMessageIds = [],
    setActionsMessage,
    setEmojiAnchor,
    setEmojiTarget,
    setHighlightedMessageId,
    setSelectedMessageIds,
  } = props;

  const olderMessagesSentinelRef = useRef<HTMLDivElement | null>(null);
  const contentRef = useRef<HTMLDivElement | null>(null);
  const bottomAnchorFrameRef = useRef<number | null>(null);
  const loadingOlderRef = useRef(false);
  const highlightTimeoutRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const atBottomRef = useRef(true);
  const scrollSnapshotRef = useRef({
    chatKey: "",
    count: 0,
    firstId: "",
    lastId: "",
    scrollHeight: 0,
  });

  // Keep the loading guard synchronized with the parent loading state.
  useEffect(() => {
    loadingOlderRef.current = loadingOlderMessages;
  }, [loadingOlderMessages]);

  const messageKeys = useMemo(
    () =>
      (currentMessages as ChatMessage[]).map(
        (message, index) => messageIdOf(message) || `virtual-message-${index}`,
      ),
    [currentMessages],
  );

  // Load older messages when the top sentinel becomes visible.
  useEffect(() => {
    const sentinel = olderMessagesSentinelRef.current;

    if (
      !sentinel ||
      !hasOlderMessages ||
      !onLoadOlderMessages ||
      typeof IntersectionObserver === "undefined"
    ) {
      return;
    }

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry?.isIntersecting && !loadingOlderRef.current && hasOlderMessages) {
          // Set the guard before calling the parent to prevent duplicate calls.
          loadingOlderRef.current = true;
          onLoadOlderMessages();
        }
      },
      {
        root: chatBoxRef?.current || null,
        rootMargin: "240px 0px 0px",
        threshold: 0.01,
      },
    );

    observer.observe(sentinel);

    return () => observer.disconnect();
  }, [chatBoxRef, hasOlderMessages, loadingOlderMessages, onLoadOlderMessages]);

  // Clear the highlight timeout when this component unmounts.
  useEffect(() => {
    return () => {
      if (highlightTimeoutRef.current !== null) {
        clearTimeout(highlightTimeoutRef.current);
      }
    };
  }, []);

  // Track whether the reader is at the latest message so delayed layout
  // changes, such as images loading, can keep the latest view anchored.
  useEffect(() => {
    const container = chatBoxRef?.current;
    if (!container) return;

    const handleScroll = () => {
      atBottomRef.current = distanceFromBottom(container) <= 32;
    };

    handleScroll();
    container.addEventListener("scroll", handleScroll, { passive: true });
    return () => container.removeEventListener("scroll", handleScroll);
  }, [chatBoxRef]);

  // Scroll only after the message DOM has been committed. Initial loads,
  // chat switches, and new-message appends go to the latest message;
  // prepends preserve the visible message while older history loads.
  useLayoutEffect(() => {
    const container = chatBoxRef?.current;
    if (!container) return;

    const chatKey = String(chatId ?? selectedChat?.id ?? "");
    const firstId = messageIdOf(currentMessages[0]);
    const lastId = messageIdOf(currentMessages[currentMessages.length - 1]);
    const previous = scrollSnapshotRef.current;
    const chatChanged = previous.chatKey !== chatKey;
    const initialMessagesLoaded =
      !chatChanged && previous.count === 0 && currentMessages.length > 0;
    const addedMessages = currentMessages.length > previous.count;
    const prependedMessages = !chatChanged && addedMessages && firstId !== previous.firstId;
    const appendedMessages =
      !chatChanged && addedMessages && !prependedMessages && lastId !== previous.lastId;

    if (chatChanged || initialMessagesLoaded) {
      const nextScrollTop = maxScrollTop(container);
      if (container.scrollTop !== nextScrollTop) container.scrollTop = nextScrollTop;
      atBottomRef.current = true;
    } else if (prependedMessages) {
      container.scrollTop += container.scrollHeight - previous.scrollHeight;
    } else if (appendedMessages) {
      const nextScrollTop = maxScrollTop(container);
      if (container.scrollTop !== nextScrollTop) container.scrollTop = nextScrollTop;
      atBottomRef.current = true;
    }

    scrollSnapshotRef.current = {
      chatKey,
      count: currentMessages.length,
      firstId,
      lastId,
      scrollHeight: container.scrollHeight,
    };
  }, [chatBoxRef, chatId, currentMessages, selectedChat?.id]);

  // Attachments and avatar images can change the content height after the
  // message render. Keep a reader who was already at the bottom anchored there
  // without disturbing someone browsing older messages.
  useEffect(() => {
    const container = chatBoxRef?.current;
    const content = contentRef.current;
    if (!container || !content || typeof ResizeObserver === "undefined") return;

    const observer = new ResizeObserver(() => {
      scrollSnapshotRef.current.scrollHeight = container.scrollHeight;

      if (!atBottomRef.current || bottomAnchorFrameRef.current !== null) return;
      bottomAnchorFrameRef.current = requestAnimationFrame(() => {
        bottomAnchorFrameRef.current = null;
        if (!atBottomRef.current) return;
        const nextScrollTop = maxScrollTop(container);
        if (Math.abs(container.scrollTop - nextScrollTop) > 1) {
          container.scrollTop = nextScrollTop;
        }
      });
    });
    observer.observe(content);
    return () => {
      observer.disconnect();
      if (bottomAnchorFrameRef.current !== null) {
        cancelAnimationFrame(bottomAnchorFrameRef.current);
        bottomAnchorFrameRef.current = null;
      }
    };
  }, [chatBoxRef]);

  // Build a lookup map for replies instead of repeatedly scanning all messages.
  const messageById = useMemo(() => {
    const map = new Map<string, ChatMessage>();

    for (const message of currentMessages as ChatMessage[]) {
      const id = messageIdOf(message);
      if (id) map.set(id, message);
    }

    return map;
  }, [currentMessages]);

  const recentEditableMessageIds = useMemo(() => {
    const visibleMessages = (currentMessages as ChatMessage[]).filter(
      (message) => !message.deletedAt && !message.deleted_at,
    );
    return new Set(visibleMessages.slice(-5).map(messageIdOf).filter(Boolean));
  }, [currentMessages]);

  const getMessageDate = (message: ChatMessage) =>
    message.sentAt ||
    message.sent_at ||
    message.createdAt ||
    message.created_at ||
    message.timestamp ||
    null;

  const participantsById = useMemo(() => {
    const participants: ChatMessage[] = selectedChat?.participants || selectedChat?.raw?.participants || [];
    return new Map(participants.map((participant) => [String(getBuddySendId(participant)), participant]));
  }, [selectedChat?.participants, selectedChat?.raw?.participants]);

  const scrollToMessage = useCallback((messageId: string): boolean => {
    const container = chatBoxRef?.current;

    if (!container) return false;

    const normalizedMessageId = String(messageId);
    const elements = container.querySelectorAll("[data-message-id]") as NodeListOf<HTMLElement>;
    const target = Array.from(elements).find(
      (element) => element.dataset.messageId === normalizedMessageId,
    );

    if (!target) {
      console.warn("Message is not loaded in this conversation:", normalizedMessageId);
      return false;
    }

    target.scrollIntoView({ behavior: "smooth", block: "center" });

    setHighlightedMessageId?.(normalizedMessageId);

    if (highlightTimeoutRef.current !== null) {
      clearTimeout(highlightTimeoutRef.current);
    }

    highlightTimeoutRef.current = setTimeout(() => {
      setHighlightedMessageId?.(null);
      highlightTimeoutRef.current = null;
    }, 1400);

    return true;
  }, [chatBoxRef, setHighlightedMessageId]);

  useImperativeHandle(ref, () => ({ scrollToMessage }), [scrollToMessage]);

  return (
    <div
      ref={chatBoxRef}
      className="min-h-0 flex-1 overflow-y-auto overscroll-contain bg-gradient-to-b from-muted/10 via-background to-background px-0 pb-0 pt-1.5 sm:px-2 sm:pt-3"
    >
      <div ref={contentRef}>
        <div ref={olderMessagesSentinelRef} aria-hidden="true" className="h-px w-full" />

        {selectedMessageIds.length > 0 && (
          <div className="sticky top-0 z-10 mb-2 flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs shadow-sm">
            <span>{selectedMessageIds.length} message(s) selected</span>

            <div className="flex gap-2">
              <Button
                size="sm"
                variant="destructive"
                onClick={() => {
                  const selectedMessages = (currentMessages as ChatMessage[]).filter((message) =>
                    selectedMessageIds.includes(String(message.id)),
                  );

                  handleDeleteMessages?.(selectedMessages);
                  setSelectedMessageIds([]);
                }}
              >
                Delete
              </Button>

              <Button size="sm" variant="ghost" onClick={() => setSelectedMessageIds([])}>
                Cancel
              </Button>
            </div>
          </div>
        )}

        {currentMessages.length === 0 ? (
          <ReadyToSendState selectedChat={selectedChat} />
        ) : (
          (currentMessages as ChatMessage[]).map((message, index) => {
            const messageId = messageIdOf(message);

            const replyId = message.replyToMessageId ?? message.replyTo ?? message.reply_to;

            const repliedMessage =
              message.repliedMessage || (replyId != null ? messageById.get(String(replyId)) : null);

            const messageDate = getMessageDate(message);
            const dayKey = messageDate ? getMessageDayKey(messageDate) : "unknown-date";

            const previous = currentMessages[index - 1] as ChatMessage | undefined;

            const previousDate = previous ? getMessageDate(previous) : null;

            const previousDayKey = previousDate ? getMessageDayKey(previousDate) : "";

            const previousAuthor = previous?.authorId ?? previous?.sender?.id ?? previous?.senderId;

            const currentAuthor = message.authorId ?? message.sender?.id ?? message.senderId;

            const previousDirection = String(previous?.direction || "inbound").toLowerCase();
            const currentDirection = String(message.direction || "inbound").toLowerCase();

            const isGroupChat = selectedChat?.type === "channel" || selectedChat?.type === "group";
            const showGroupAvatar =
              !isGroupChat ||
              index === 0 ||
              previousDayKey !== dayKey ||
              String(previousAuthor ?? "") !== String(currentAuthor ?? "") ||
              previousDirection !== currentDirection;

            const senderProfile =
              participantsById.get(String(currentAuthor ?? "")) ||
              (selectedChat?.type === "person" ? selectedChat?.raw || selectedChat : undefined);

            // Older/live message payloads can contain a generic authorName even
            // though the selected conversation already has the real User
            // Management profile. Prefer the profile before showing "Chat User".
            const authorName =
              [message.authorName, getBuddyName(message.sender), getBuddyName(senderProfile)]
                .map(usableAuthorName)
                .find(Boolean) || "Chat user";

            return (
              <div
                key={messageKeys[index]}
                data-message-id={messageId || undefined}
                data-read-chat={message.direction === "inbound" && !message.deletedAt &&
                  !message.metadata?.callHistory && !messageId.startsWith("call:")
                    ? String(chatId || message.conversationId || message.chatId || "")
                    : undefined}
                data-unread-message={message.isUnread ? "true" : undefined}
                className={
                  highlightedMessageId === messageId && messageId
                    ? "rounded-lg bg-primary/10 ring-2 ring-primary/40 transition-colors"
                    : "transition-colors"
                }
              >
                {dayKey !== previousDayKey && messageDate && (
                  <div className="my-5 flex items-center gap-3 px-3 text-[10px] font-semibold uppercase tracking-[0.12em] text-muted-foreground/80">
                    <span className="h-px flex-1 bg-border/70" />
                    <span className="shrink-0 rounded-full border border-border/70 bg-background/80 px-2.5 py-1 shadow-sm">
                      {formatMessageDateLabel(messageDate)}
                    </span>
                    <span className="h-px flex-1 bg-border/70" />
                  </div>
                )}

                <MessageRow
                  authorName={authorName}
                  chatId={chatId}
                  currentUser={currentUser}
                  message={{
                    ...message,
                    isInLastFive: recentEditableMessageIds.has(messageId),
                    authorProfileImage: getImageUrl(senderProfile) || getImageUrl(message.sender),
                    repliedMessage: repliedMessage || message.repliedMessage,
                  }}
                  mentionableUsers={
                    selectedChat?.type === "channel" || selectedChat?.type === "group"
                      ? mentionableUsers
                      : []
                  }
                  showAvatar={showGroupAvatar}
                  onRetry={onRetry}
                  onCopy={handleCopyMessage}
                  onDelete={handleDeleteMessages}
                  onEdit={handleEditMessage}
                  onForward={(item: ChatMessage) => setActionsMessage(item)}
                  onBlock={handleBlockUser}
                  onPin={handlePinMessage}
                  onReact={(item: ChatMessage, emoji: string) => handleReaction?.(item.id, emoji)}
                  onReply={handleReplyToMessage}
                  onViewUser={onViewUser}
                  selectionMode={selectedMessageIds.length > 0}
                  selected={selectedMessageIds.includes(messageId)}
                  onSelect={(selectedMessage: ChatMessage) => {
                    const id = String(selectedMessage.id);

                    setSelectedMessageIds((previousIds: string[]) =>
                      previousIds.includes(id)
                        ? previousIds.filter((item) => item !== id)
                        : [...previousIds, id],
                    );
                  }}
                  onJumpToMessage={(targetMessageId: string) => {
                    scrollToMessage(String(targetMessageId));
                  }}
                  blocked={blockedUserIds.includes(String(message.authorId ?? ""))}
                  onOpenReactionPicker={(item: ChatMessage, element: HTMLElement) => {
                    setEmojiTarget(item);
                    setEmojiAnchor(element);
                  }}
                />
              </div>
            );
          })
        )}
      </div>
    </div>
  );
});

ChatMessageList.displayName = "ChatMessageList";

export default ChatMessageList;
