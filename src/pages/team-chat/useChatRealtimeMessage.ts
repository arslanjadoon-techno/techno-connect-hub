import { useCallback, useRef } from "react";
import {
  getBuddySendId,
  getBuddyName,
  getImageUrl,
  getMessageSenderId,
  getMessageText,
} from "./chatHealper";
import {
  isMessageFromCurrentUser,
  normalizeRealtimeMessage,
  resolveLocalChatKey,
} from "./chatMessageNormalization";
import { getMessageTimestamp, isMessageReadByUser, messageMentionsUser } from "./ChatSystemUtils";
import { areChatMessagesSame, getMessageClientId, mergeChatMessages } from "./chatMessageState";
import { saveCachedChatMessages, updatePendingChatSend } from "./chatMessageIndexedDb";
import { applyRememberedReceiptStatus } from "./chatReceiptStatus";
import { getChatRoute } from "./chatRoutes";
import {
  getRealtimeConversationId,
  getRealtimeMessage,
  getRealtimeMessageId,
} from "./chatRealtimePayload";
import {
  isChatDoNotDisturb,
  isOtpApprovalMessage,
  playMessageNotificationSound,
  showChatNotification,
} from "./chatNotifications";
import { updateConversationPreview } from "./chatConversationKeys";

type ChatRecord = Record<string, any>;

type ChatRealtimeMessageOptions = {
  blockedUserIds: string[];
  buddies: ChatRecord[];
  channels: ChatRecord[];
  currentUser: ChatRecord | null;
  currentUserEmail: string;
  currentUserId: string;
  currentStatus: string;
  messagesByChat: Record<string, ChatRecord[]>;
  mutedChatIds: string[];
  mentionNotifications: boolean;
  handledRealtimeMessageKeysRef?: { current: Set<string> };
  realtimeStartedAtRef: { current: number };
  selectedChat: ChatRecord | null;
  setChannels: (updater: any) => void;
  setBuddies: (updater: any) => void;
  setMessagesByChat: (updater: any) => void;
};

export function useChatRealtimeMessage({
  blockedUserIds,
  buddies,
  channels,
  currentUser,
  currentUserEmail,
  currentUserId,
  currentStatus,
  messagesByChat,
  mutedChatIds,
  mentionNotifications,
  handledRealtimeMessageKeysRef,
  realtimeStartedAtRef,
  selectedChat,
  setChannels,
  setBuddies,
  setMessagesByChat,
}: ChatRealtimeMessageOptions) {
  const fallbackHandledMessageKeysRef = useRef(new Set<string>());
  const messageKeysRef = handledRealtimeMessageKeysRef || fallbackHandledMessageKeysRef;

  const handleRealtimeMessage = useCallback(
    (payload: ChatRecord = {}) => {
      // Accept both the wrapped notification shape and a raw message DTO so
      // clients remain compatible with every chat notification producer.
      const message = getRealtimeMessage(payload);
      const chatId = getRealtimeConversationId(payload, message);

      if (!chatId || !message) return;

      const senderId = getMessageSenderId(message);
      const isOwnMessage = isMessageFromCurrentUser(
        message,
        currentUser,
        currentUserId,
        currentUserEmail,
      );

      if (!isOwnMessage && blockedUserIds.includes(String(senderId))) {
        return;
      }

      const messageId =
        getRealtimeMessageId(payload, message) || message?.createdAt || message?.timestamp || "";

      const hasMessageId =
        messageId !== undefined && messageId !== null && String(messageId).trim().length > 0;

      const realtimeMessageKey = `${String(chatId)}:${String(messageId)}`;
      const hasReplyQuote = Boolean(
        message?.repliedMessage || message?.replyToMessage || message?.RepliedMessage,
      );

      // The immediate message event and durable outbox event can share an ID.
      // Keep ordinary duplicates suppressed, but allow a later event carrying
      // the reply quote to enrich an earlier low-latency snapshot.
      if (hasMessageId && messageKeysRef.current.has(realtimeMessageKey) && !hasReplyQuote) {
        return;
      }

      const localKey = resolveLocalChatKey({
        chatId,
        channels,
        buddies,
        currentUserId,
      });

      const baseNormalizedMessage = normalizeRealtimeMessage(message, {
        ...(selectedChat || {}),
        id: localKey || selectedChat?.id,
        currentUser,
        currentUserId,
        currentUserEmail,
      });
      const normalizedMessage = baseNormalizedMessage
        ? applyRememberedReceiptStatus(baseNormalizedMessage)
        : null;

      if (!normalizedMessage) {
        return;
      }

      if (blockedUserIds.includes(String(normalizedMessage.authorId))) {
        return;
      }

      const normalizedClientMessageId = getMessageClientId(normalizedMessage);
      if (isOwnMessage && normalizedClientMessageId) {
        void updatePendingChatSend(normalizedClientMessageId, {
          status: "accepted",
          ...(normalizedMessage.id ? { serverMessageId: String(normalizedMessage.id) } : {}),
          error: undefined,
          unknownOutcome: false,
          nextRetryAt: undefined,
        }).catch(() => {
          // Realtime delivery remains authoritative even if local storage is unavailable.
        });
      }

      // Record the event only after validation so invalid messages can be retried.
      if (hasMessageId) {
        messageKeysRef.current.add(realtimeMessageKey);
      }

      const selectedChatIds = [
        selectedChat?.id,
        selectedChat?.chatId,
        selectedChat?.raw?.id,
        selectedChat?.raw?.chat_id,
        selectedChat?.raw?.chatId,
        selectedChat?.raw?.conversationId,
        selectedChat?.raw?.conversation_id,
      ]
        .filter((value) => value !== undefined && value !== null && String(value).length > 0)
        .map(String);

      const isActiveChat = selectedChatIds.includes(String(chatId));

      const chatKeys = Array.from(
        new Set(
          [localKey, ...(isActiveChat ? [selectedChat?.id, selectedChat?.chatId] : [])]
            .filter((value) => value !== undefined && value !== null && String(value).length > 0)
            .map(String),
        ),
      );

      const existingMessages = chatKeys.reduce<ChatRecord[]>((allMessages, key) => {
        return [...allMessages, ...(messagesByChat[key] || [])];
      }, []);

      const normalizedMessageId =
        normalizedMessage.id ?? normalizedMessage.message_id ?? normalizedMessage.messageId;

      const hasNormalizedMessageId =
        normalizedMessageId !== undefined &&
        normalizedMessageId !== null &&
        String(normalizedMessageId).length > 0;

      const isAlreadyLoaded =
        hasNormalizedMessageId &&
        existingMessages.some((item) => areChatMessagesSame(item, normalizedMessage));

      const messageTimestamp = getMessageTimestamp(message);
      const isNewSinceRealtimeStarted =
        !messageTimestamp || messageTimestamp >= realtimeStartedAtRef.current;

      const isReadByCurrentUser = isMessageReadByUser(message, currentUserId, currentUserEmail);
      const isMentioned = messageMentionsUser(message, currentUserId, currentUserEmail);
      const shouldTreatAsRead = isActiveChat && !document.hidden;

      // Insert the incoming message, or reconcile its optimistic version.
      if (chatKeys.length > 0) {
        setMessagesByChat((prev: Record<string, ChatRecord[]>) => {
          const next = { ...prev };

          chatKeys.forEach((key) => {
            const existing = next[key] || [];
            const reconciled = mergeChatMessages(existing, [normalizedMessage]);
            next[key] = reconciled.map((item) =>
              areChatMessagesSame(item, normalizedMessage)
                ? {
                    ...item,
                    sendState: "accepted",
                    deliveryStatus: ["pending", "sending"].includes(
                      String(item.deliveryStatus || "").toLowerCase(),
                    )
                      ? "sent"
                      : item.deliveryStatus || "sent",
                  }
                : item,
            );
          });

          return next;
        });

        // Cache realtime messages in the same canonical order as React state.
        // The cache writer merges with the latest stored row, so concurrent
        // history/realtime writes cannot drop messages from one another.
        void Promise.all(
          chatKeys.map((key) => saveCachedChatMessages(key, [normalizedMessage])),
        ).catch((error) => {
          console.warn("Could not cache realtime chat message", error);
        });
      }

      const conversationType = String(
        payload?.conversationType ||
          payload?.conversation_type ||
          message?.conversationType ||
          message?.conversation_type ||
          "direct",
      ).toLowerCase();
      const isGroupConversation = conversationType === "group" || conversationType === "channel";

      // Update the conversation preview and unread count.
      setChannels((prev: ChatRecord[]) =>
        updateConversationPreview(prev, {
          chatId,
          message,
          unreadIncrement: !isOwnMessage && !shouldTreatAsRead ? 1 : 0,
          createConversation: () => {
            // Create a conversation preview when this chat is not currently in the list.
            const sender =
              message?.sender && typeof message.sender === "object" ? message.sender : {};

            const matchingBuddy = buddies.find(
              (buddy) => String(getBuddySendId(buddy)) === String(senderId),
            );

            const senderUser = {
              ...sender,
              id: senderId,
              user_id: senderId,
              name:
                [getBuddyName(sender), getBuddyName(matchingBuddy)].find(
                  (name) => name && !/^(chat\s*user|chatuser)$/i.test(name),
                ) || "Chat user",
              email: sender?.email || sender?.email_id || matchingBuddy?.email || "",
            };

            const initialUnreadCount = !isOwnMessage && !shouldTreatAsRead ? 1 : 0;

            return {
              id: String(chatId),
              chat_id: String(chatId),
              type: isGroupConversation ? "group" : "direct",
              conversationType,
              isDirect: !isGroupConversation,
              title: isGroupConversation
                ? payload?.conversationTitle || payload?.conversation_title || "Group"
                : senderUser.name,
              participants: [senderUser, currentUser].filter(Boolean),
              unreadCount: initialUnreadCount,
              unread_count: initialUnreadCount,
              lastMessage: message,
              last_message: message,
              lastMessageAt:
                message?.createdAt ||
                message?.created_at ||
                message?.sentAt ||
                message?.sent_at ||
                new Date().toISOString(),
              last_message_at:
                message?.createdAt ||
                message?.created_at ||
                message?.sentAt ||
                message?.sent_at ||
                new Date().toISOString(),
            };
          },
        }),
      );
      if (localKey) {
        setBuddies((prev: ChatRecord[]) =>
          updateConversationPreview(prev, {
            chatId: localKey,
            message,
            unreadIncrement: !isOwnMessage && !shouldTreatAsRead ? 1 : 0,
          }),
        );
      }

      const isDoNotDisturb = isChatDoNotDisturb() || currentStatus === "do_not_disturb";

      const shouldNotify =
        !isOtpApprovalMessage(message) &&
        !isOwnMessage &&
        !shouldTreatAsRead &&
        !isDoNotDisturb &&
        !isAlreadyLoaded &&
        isNewSinceRealtimeStarted &&
        !isReadByCurrentUser;

      const shouldNotifyMention = shouldNotify && isMentioned && mentionNotifications;

      if (shouldNotify) {
        const isMuted = mutedChatIds.includes(String(chatId)) && !shouldNotifyMention;

        if (!isMuted) {
          const matchingBuddy = buddies.find(
            (buddy) => String(getBuddySendId(buddy)) === String(senderId),
          );

          const senderName =
            [getBuddyName(message?.sender), getBuddyName(matchingBuddy)].find(
              (name) => name && !/^(chat\s*user|chatuser)$/i.test(name),
            ) || "Someone";

          const shown = showChatNotification({
            title: shouldNotifyMention ? `${senderName} mentioned you` : senderName,
            body: shouldNotifyMention
              ? `${senderName}: ${getMessageText(message)}`
              : getMessageText(message),
            icon: getImageUrl(message?.sender),
            // Edge groups/replaces notifications that share a tag. Keep the
            // tag unique per message so one event cannot hide another.
            tag: `chat-${chatId}-${String(normalizedMessageId || messageId)}`,
            dedupeKey: `chat-message:${String(normalizedMessageId || messageId)}`,
            // localKey is a participant/user key used by the local message
            // store. Desktop notification links must use the persisted
            // conversation ID from the realtime event.
            url: getChatRoute(chatId, normalizedMessageId || messageId),
          });

          if (shown) playMessageNotificationSound();
        }
      }

      return {
        acknowledgeDelivery: !isOwnMessage && hasMessageId,
      };
    },
    [
      blockedUserIds,
      buddies,
      channels,
      currentUser,
      currentUserEmail,
      currentUserId,
      currentStatus,
      messagesByChat,
      mutedChatIds,
      mentionNotifications,
      messageKeysRef,
      realtimeStartedAtRef,
      selectedChat,
      setChannels,
      setBuddies,
      setMessagesByChat,
    ],
  );

  return handleRealtimeMessage;
}
