import { API_BASE_URL } from "@/lib/config";
import { getToken } from "@/lib/api/client";
import { useCallback, useEffect, useRef } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/data-store";
import type { AppNotification } from "@/lib/types";
import { useChatRealtime } from "../team-chat/useChatRealtime";
import {
  getChatConversationsService,
  getChatSettingsService,
  getChatStatusService,
} from "@/services/Team-chat/chat.service";
import {
  CHAT_MESSAGE_DELETED_EVENT,
  CHAT_MUTE_UPDATED_EVENT,
  CHAT_NOTIFICATIONS_CHANGED_EVENT,
  CHAT_PRESENCE_UPDATED_EVENT,
  getImageUrl,
  getBuddyName,
  getBuddySendId,
  getMessageSenderId,
  getMessageText,
  getMessageTime,
  normalizePresence,
  parseChatDate,
} from "../team-chat/chatHealper";
import { CHAT_APP_BASE_PATH, getChatRoute } from "../team-chat/chatRoutes";
import {
  getChatReactionDedupeKey,
  isOtpApprovalMessage,
  playMessageNotificationSound,
  showChatNotification,
} from "../team-chat/chatNotifications";
import { getNotificationLink, notificationKey } from "./notificationUtils";
import { useChatRealtimeReaction } from "../team-chat/useChatRealtimeReaction";
import {
  getRealtimeConversationId,
  getRealtimeMessage,
  getRealtimeMessageId,
} from "../team-chat/chatRealtimePayload";

const EMPTY_CHAT_RECORDS: Record<string, any>[] = [];
const EMPTY_MUTED_CHAT_IDS: string[] = [];
const MAX_DEFERRED_CHAT_NOTIFICATIONS = 100;

const getNotificationTimestamp = (value: string | number | Date | null | undefined): number => {
  const timestamp = parseChatDate(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const sortNotifications = (items: AppNotification[]): AppNotification[] =>
  [...items].sort(
    (left, right) =>
      getNotificationTimestamp(right.createdAt) - getNotificationTimestamp(left.createdAt) ||
      String(right.id).localeCompare(String(left.id)),
  );

const unwrapChatResponse = (response: any): Record<string, any> => {
  const value = response?.data?.data ?? response?.data ?? response;
  return value && typeof value === "object" ? value : {};
};

const getActiveChatId = (pathname: string): string => {
  if (!pathname.startsWith(`${CHAT_APP_BASE_PATH}/`)) return "";

  try {
    return decodeURIComponent(pathname.slice(`${CHAT_APP_BASE_PATH}/`.length).split("/")[0]);
  } catch {
    return "";
  }
};

/** Keeps chat notifications alive while the user is working elsewhere in MIS. */
export default function GlobalChatNotifications() {
  const { user } = useAuth();
  const { data, set } = useData();
  const location = useLocation();
  const navigate = useNavigate();
  const notificationsRef = useRef(data.notifications);
  const knownSenderProfilesRef = useRef(new Map<string, Record<string, any>>());
  const knownConversationMessagesRef = useRef(new Map<string, string>());
  const conversationSnapshotInitializedRef = useRef(false);
  const mutedChatIdsRef = useRef(new Set<string>());
  const notificationPreferencesReadyRef = useRef(false);
  const isDoNotDisturbRef = useRef(false);
  const deferredChatNotificationsRef = useRef(new Map<string, any>());
  const addPersistentNotificationRef = useRef<(payload: any) => void>(() => {});
  notificationsRef.current = data.notifications;
  const onReaction = useChatRealtimeReaction({
    channels: EMPTY_CHAT_RECORDS,
    buddies: EMPTY_CHAT_RECORDS,
    currentUserEmail: user?.email || "",
    currentUserId: user?.id || "",
    mutedChatIds: EMPTY_MUTED_CHAT_IDS,
  });

  const onAllowedReaction = useCallback(
    (payload: Record<string, any> = {}) => {
      const message = getRealtimeMessage(payload);
      const chatId = getRealtimeConversationId(payload, message);
      if (
        !chatId ||
        !notificationPreferencesReadyRef.current ||
        mutedChatIdsRef.current.has(String(chatId)) ||
        isDoNotDisturbRef.current
      ) {
        return;
      }

      onReaction(payload);
    },
    [onReaction],
  );

  const refreshNotificationPreferences = useCallback(async () => {
    if (!user?.id) {
      notificationPreferencesReadyRef.current = false;
      return false;
    }

    const [settingsResult, statusResult] = await Promise.allSettled([
      getChatSettingsService(),
      getChatStatusService(),
    ]);

    if (settingsResult.status !== "fulfilled" || statusResult.status !== "fulfilled") {
      notificationPreferencesReadyRef.current = false;
      return false;
    }

    const settings = unwrapChatResponse(settingsResult.value);
    const status = unwrapChatResponse(statusResult.value);
    const mutedChatIds = Array.isArray(settings.mutedChatIds)
      ? settings.mutedChatIds.map(String)
      : [];
    const presence = normalizePresence(status.presence || status.status);
    const preferredStatus = normalizePresence(
      status.preferredStatus || status.preferred_status || presence,
    );
    const effectivePresence = presence === "offline" ? preferredStatus : presence;

    mutedChatIdsRef.current = new Set(mutedChatIds);
    isDoNotDisturbRef.current = effectivePresence === "do_not_disturb";
    notificationPreferencesReadyRef.current = true;

    try {
      localStorage.setItem("chat_presence", effectivePresence);
    } catch {
      // The in-memory policy remains authoritative for this listener.
    }

    return true;
  }, [user?.id]);

  useEffect(() => {
    mutedChatIdsRef.current = new Set();
    notificationPreferencesReadyRef.current = false;
    isDoNotDisturbRef.current = false;
    deferredChatNotificationsRef.current.clear();
    if (!user?.id) return;

    let disposed = false;
    const sync = async () => {
      if (disposed) return;
      const ready = await refreshNotificationPreferences();
      if (!ready || disposed) return;
      const pending = Array.from(deferredChatNotificationsRef.current.values());
      deferredChatNotificationsRef.current.clear();
      pending.forEach((payload) => addPersistentNotificationRef.current(payload));
    };

    void sync();
    const interval = window.setInterval(() => void sync(), 30000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
    };
  }, [refreshNotificationPreferences, user?.id]);

  useEffect(() => {
    const handleMuteUpdated = (event: Event) => {
      const detail = (event as CustomEvent<{ chatId?: unknown; muted?: unknown }>).detail;
      const chatId = String(detail?.chatId ?? "").trim();
      if (!chatId || typeof detail?.muted !== "boolean") return;

      if (detail.muted) mutedChatIdsRef.current.add(chatId);
      else mutedChatIdsRef.current.delete(chatId);
    };

    const handlePresenceUpdated = (event: Event) => {
      const presence = normalizePresence(
        (event as CustomEvent<{ presence?: unknown }>).detail?.presence,
      );
      isDoNotDisturbRef.current = presence === "do_not_disturb";
    };

    const handleStorage = (event: StorageEvent) => {
      if (event.key !== "chat_presence") return;
      isDoNotDisturbRef.current = normalizePresence(event.newValue) === "do_not_disturb";
    };

    window.addEventListener(CHAT_MUTE_UPDATED_EVENT, handleMuteUpdated);
    window.addEventListener(CHAT_PRESENCE_UPDATED_EVENT, handlePresenceUpdated);
    window.addEventListener("storage", handleStorage);

    return () => {
      window.removeEventListener(CHAT_MUTE_UPDATED_EVENT, handleMuteUpdated);
      window.removeEventListener(CHAT_PRESENCE_UPDATED_EVENT, handlePresenceUpdated);
      window.removeEventListener("storage", handleStorage);
    };
  }, []);

  const addPersistentNotification = useCallback(
    (payload: any = {}) => {
      const item =
        payload?.notification ||
        payload?.data?.notification ||
        (payload?.data && typeof payload.data === "object" ? payload.data : payload);
      if (!item) return;

      const chatNotificationId = String(
        item.chatNotificationId ?? item.chat_notification_id ?? "",
      ).trim();
      const chatId = String(item.chatId ?? item.chat_id ?? "").trim();
      const incomingNotificationType = String(item.type || "").toLowerCase();
      const messageId = String(item.messageId ?? item.message_id ?? "").trim();
      const isChatMessageNotification =
        incomingNotificationType === "chat_message" ||
        incomingNotificationType.startsWith("chat_message:");
      const isChatNotification =
        Boolean(chatNotificationId) ||
        isChatMessageNotification ||
        incomingNotificationType.startsWith("chat_reaction") ||
        incomingNotificationType.startsWith("otp");
      if (isChatNotification && !notificationPreferencesReadyRef.current) {
        const deferredId = String(
          chatNotificationId ||
            item.chatEventKey ||
            item.chat_event_key ||
            item.id ||
            `${incomingNotificationType}:${chatId}:${messageId}`,
        ).trim();
        if (deferredId) {
          const pending = deferredChatNotificationsRef.current;
          pending.set(deferredId, payload);
          while (pending.size > MAX_DEFERRED_CHAT_NOTIFICATIONS) {
            const oldest = pending.keys().next().value;
            if (oldest === undefined) break;
            pending.delete(oldest);
          }
        }
        return;
      }
      if (
        isChatNotification &&
        (isDoNotDisturbRef.current || (chatId && mutedChatIdsRef.current.has(chatId)))
      ) {
        return;
      }

      const rawId = item.id ?? chatNotificationId;
      if (rawId === undefined || rawId === null || String(rawId).trim() === "") return;

      const id = chatNotificationId ? `chat:${chatNotificationId}` : String(rawId);
      const notification: AppNotification = {
        id,
        chatNotificationId: chatNotificationId || undefined,
        chatEventKey: item.chatEventKey ?? item.chat_event_key ?? undefined,
        userId: item.userId == null ? String(user?.id || "") : String(item.userId),
        requestId: item.requestId,
        chatId: chatId || item.chatId || item.chat_id,
        messageId: messageId || undefined,
        type: item.type,
        title: item.title || "Notification",
        body: item.message ?? item.body ?? "",
        link:
          getNotificationLink(
            item.type,
            item.requestId,
            item.chatId ?? item.chat_id,
            messageId || undefined,
          ) || item.link,
        createdAt:
          item.createdAt || item.created_at || (isChatNotification ? "" : new Date().toISOString()),
        read: Boolean(item.isRead ?? item.read),
      };

      const key = notificationKey(notification);
      const matchingNotificationIndex = notificationsRef.current.findIndex(
        (existing) => notificationKey(existing) === key,
      );
      const matchingNotification =
        matchingNotificationIndex >= 0
          ? notificationsRef.current[matchingNotificationIndex]
          : undefined;
      const replacedSyntheticMessage = Boolean(
        matchingNotification?.id.startsWith("chat-message-"),
      );
      if (matchingNotification && !replacedSyntheticMessage) return;

      if (replacedSyntheticMessage) {
        const next = [...notificationsRef.current];
        if (matchingNotification?.read && !notification.read && chatNotificationId) {
          notification.read = true;
          const token = getToken();
          if (token) void fetch(
            `${API_BASE_URL}/api/v1/notifications/chat/${encodeURIComponent(chatNotificationId)}/read`,
            { method: "POST", headers: { Authorization: "Bearer " + token } },
          ).catch(() => undefined);
        }
        next[matchingNotificationIndex] = notification;
        notificationsRef.current = sortNotifications(next).slice(0, 100);
      } else {
        notificationsRef.current = sortNotifications([
          notification,
          ...notificationsRef.current,
        ]).slice(0, 100);
      }
      set("notifications", notificationsRef.current);

      // Chat messages normally arrive through message:new. The shared
      // notification:new event below is also allowed to alert, so a missed or
      // delayed message:new does not leave users in another MIS module silent.
      const notificationType = String(notification.type || "").toLowerCase();
      const isChatReactionNotification =
        notificationType === "chat_reaction" || notificationType.startsWith("chat_reaction:");
      const linkedChatId = notificationType.startsWith("otp:")
        ? notificationType.slice("otp:".length)
        : "";
      const isInsideChatModule =
        location.pathname === CHAT_APP_BASE_PATH ||
        location.pathname.startsWith(`${CHAT_APP_BASE_PATH}/`);
      const activeChatId = getActiveChatId(location.pathname);
      const isActiveChatNotification =
        Boolean(notification.chatId) && String(notification.chatId) === activeChatId;
      const isActiveChatMessageOrSystemNotification =
        isActiveChatNotification && !isChatReactionNotification;
      if (notification.read || (!document.hidden && document.hasFocus() && (
        (isInsideChatModule && (!notification.chatId || isActiveChatMessageOrSystemNotification)) ||
        (linkedChatId && activeChatId === linkedChatId)
      ))) {
        return;
      }

      // A chat message can arrive through both notification:new and message:new.
      // If message:new already created the temporary item and desktop alert,
      // notification:new only replaces that item with the server notification.
      if (isChatMessageNotification && replacedSyntheticMessage) return;

      const reactionActorName = notification.title;
      const reactionDedupeKey = isChatReactionNotification
        ? getChatReactionDedupeKey({
            eventKey: notification.chatEventKey,
            chatId: String(notification.chatId || ""),
            messageId: String(notification.messageId || ""),
            actorName: reactionActorName,
          })
        : undefined;

      const shown = showChatNotification({
        title: notification.title,
        body: notification.body,
        tag:
          reactionDedupeKey ||
          (isChatMessageNotification && notification.messageId
            ? `chat-${String(notification.chatId || "")}-${notification.messageId}`
            : notification.chatNotificationId
              ? `chat-notification-${notification.chatNotificationId}`
              : `app-notification-${id}`),
        dedupeKey:
          reactionDedupeKey ||
          (isChatMessageNotification && notification.messageId
            ? `chat-message:${notification.messageId}`
            : notification.chatNotificationId
              ? `chat-notification:${notification.chatNotificationId}`
              : `notification:${id}`),
        url: notification.link || getChatRoute(notification.chatId, notification.messageId),
      });
      if (shown) playMessageNotificationSound();
    },
    [location.pathname, set, user?.id],
  );
  addPersistentNotificationRef.current = addPersistentNotification;

  const onMessage = useCallback(
    (payload: Record<string, any> = {}) => {
      const message = getRealtimeMessage(payload);
      const chatId = getRealtimeConversationId(payload, message);
      const messageId = getRealtimeMessageId(payload, message);
      const senderId = getMessageSenderId(message);

      if (!chatId || !messageId || !senderId || String(senderId) === String(user?.id)) return;
      if (isOtpApprovalMessage(message)) return;

      if (
        !notificationPreferencesReadyRef.current ||
        mutedChatIdsRef.current.has(String(chatId)) ||
        isDoNotDisturbRef.current
      ) {
        return;
      }

      // ChatSystem has the active-conversation state and applies mute, DND,
      // visibility, and read-status rules. The root connection remains alive,
      // but it must not produce a second browser alert for the conversation
      // currently visible in Chat.
      const activeChatId = getActiveChatId(location.pathname);
      if (activeChatId && String(chatId) === activeChatId) return;

      const notificationId = `chat-message-${String(messageId)}`;
      if (
        notificationsRef.current.some(
          (item) =>
            item.id === notificationId ||
            (item.type?.startsWith("chat_message") && item.messageId &&
              String(item.messageId) === String(messageId) &&
              (!item.chatId || String(item.chatId) === String(chatId))),
        )
      ) {
        return;
      }

      const sender: Record<string, unknown> = message.sender && typeof message.sender === "object" ? { ...message.sender } : {};
      const senderIdKey = String(senderId || "").trim();
      const cachedSender = senderIdKey
        ? knownSenderProfilesRef.current.get(senderIdKey)
        : undefined;
      const senderIcon = getImageUrl(sender) || getImageUrl(cachedSender);
      const senderName =
        [getBuddyName(sender), sender?.email, sender?.email_id]
          .filter((name): name is string => typeof name === "string")
          .find((name) => name.trim() && !/^(chat\s*user|chatuser)$/i.test(name.trim()))
          ?.trim() || "New message";
      const body = getMessageText(message) || "You received a new chat message.";
      const link = getChatRoute(chatId);

      const notification: AppNotification = {
        id: notificationId,
        userId: String(user?.id || ""),
        chatId: String(chatId),
        messageId: String(messageId),
        title: senderName,
        body,
        link,
        type: "chat_message",
        // Realtime arrival time is not message order. The API persists the
        // canonical UTC message timestamp while holding the conversation lock.
        createdAt: getMessageTime(message),
        read: false,
      };

      notificationsRef.current = sortNotifications([
        notification,
        ...notificationsRef.current,
      ]).slice(0, 100);
      set("notifications", notificationsRef.current);

      const shown = showChatNotification({
        title: senderName,
        body,
        icon: senderIcon,
        // Keep each message visible in browsers that replace notifications
        // with the same tag, including Edge.
        tag: `chat-${String(chatId)}-${String(messageId)}`,
        dedupeKey: `chat-message:${String(messageId)}`,
        url: link,
      });
      if (shown) playMessageNotificationSound();
    },
    [location.pathname, set, user?.id],
  );

  const removeDeletedMessageNotification = useCallback(
    (payload: any = {}) => {
      const message = getRealtimeMessage(payload);
      const chatId = getRealtimeConversationId(payload, message);
      const messageId = getRealtimeMessageId(payload, message);
      const deletedAt = message?.deletedAt ?? message?.deleted_at;
      if (!messageId || !deletedAt) return;

      const next = notificationsRef.current.filter((notification) => {
        if (String(notification.messageId || "") !== String(messageId)) return true;
        if (!chatId || !notification.chatId) return false;
        return String(notification.chatId) !== String(chatId);
      });

      notificationsRef.current = next;
      set("notifications", next);
      window.dispatchEvent(
        new CustomEvent(CHAT_NOTIFICATIONS_CHANGED_EVENT, {
          detail: { chatId, messageId },
        }),
      );
    },
    [set],
  );

  useEffect(() => {
    const handleDeletedMessage = (event: Event) => {
      removeDeletedMessageNotification((event as CustomEvent).detail);
    };

    window.addEventListener(CHAT_MESSAGE_DELETED_EVENT, handleDeletedMessage);
    return () => window.removeEventListener(CHAT_MESSAGE_DELETED_EVENT, handleDeletedMessage);
  }, [removeDeletedMessageNotification]);

  // SignalR is the primary notification path. This is a bounded recovery read
  // used only when the socket first connects or reconnects; it is deliberately
  // not a polling loop.
  const recoverMissedConversationNotifications = useCallback(async () => {
    if (!user) return;

    try {
      await refreshNotificationPreferences();
      const response = await getChatConversationsService();
      const rows = response.data;
      const nextKnownMessages = new Map<string, string>();
      const isInitialSnapshot = !conversationSnapshotInitializedRef.current;

      rows.forEach((conversation: Record<string, any>) => {
        const participants = [
          ...(Array.isArray(conversation?.participants) ? conversation.participants : []),
          conversation?.user,
          conversation?.participant,
        ].filter((participant): participant is Record<string, any> =>
          Boolean(participant && typeof participant === "object"),
        );
        participants.forEach((participant) => {
          const participantId = String(getBuddySendId(participant) || "").trim();
          if (participantId) knownSenderProfilesRef.current.set(participantId, participant);
        });

        const chatId = String(
          conversation?.id ||
            conversation?.chatId ||
            conversation?.chat_id ||
            conversation?.conversationId ||
            conversation?.conversation_id ||
            "",
        ).trim();
        if (!chatId) return;

        const lastMessage = conversation?.lastMessage || conversation?.last_message;
        const messageId = getRealtimeMessageId({}, lastMessage);
        if (messageId) nextKnownMessages.set(chatId, String(messageId));

        if (isInitialSnapshot || !lastMessage || !messageId) return;

        const previousMessageId = knownConversationMessagesRef.current.get(chatId);
        const unreadCount = Number(conversation?.unreadCount ?? conversation?.unread_count ?? 0);
        const senderId = getMessageSenderId(lastMessage);
        const isOwnMessage = senderId && String(senderId) === String(user.id);

        if (
          previousMessageId !== String(messageId) &&
          unreadCount > 0 &&
          !isOwnMessage
        ) {
          onMessage({
            chatId,
            conversationId: chatId,
            conversationType: conversation?.type || conversation?.conversationType || "direct",
            message: lastMessage,
          });
        }
      });

      knownConversationMessagesRef.current = nextKnownMessages;
      conversationSnapshotInitializedRef.current = true;
    } catch {
      // Realtime remains the primary path; a temporary recovery request failure
      // must not interrupt the SignalR connection or the rest of the shell.
    }
  }, [onMessage, refreshNotificationPreferences, user]);

  useEffect(() => {
    const handleWindowNotification = (event: Event) => {
      addPersistentNotification((event as CustomEvent).detail);
    };

    const navigateToNotification = (value: unknown) => {
      if (typeof value !== "string" || !value.trim()) return;

      try {
        const target = new URL(value, window.location.origin);
        if (target.origin !== window.location.origin) return;

        navigate(`${target.pathname}${target.search}${target.hash}`);
      } catch {
        // Ignore malformed notification URLs instead of leaving the app shell.
      }
    };

    const handleServiceWorkerMessage = (event: MessageEvent) => {
      if (event.data?.type !== "chat-notification-click") return;
      navigateToNotification(event.data.url);
    };

    const handlePageNotificationClick = (event: Event) => {
      navigateToNotification((event as CustomEvent<{ url?: unknown }>).detail?.url);
    };

    window.addEventListener("app:notification", handleWindowNotification);
    window.addEventListener("chat-notification-click", handlePageNotificationClick);
    navigator.serviceWorker?.addEventListener("message", handleServiceWorkerMessage);

    return () => {
      window.removeEventListener("app:notification", handleWindowNotification);
      window.removeEventListener("chat-notification-click", handlePageNotificationClick);
      navigator.serviceWorker?.removeEventListener("message", handleServiceWorkerMessage);
    };
  }, [addPersistentNotification, navigate]);

  useChatRealtime({
    // The Chat page has its own stateful realtime connection. Keep this shell
    // listener for the other MIS modules so we do not maintain two SignalR
    // connections or process the same event twice while Chat is open.
    ownerId: String(user?.id ?? ""),
    enabled: Boolean(user) && !location.pathname.startsWith(CHAT_APP_BASE_PATH),
    onMessage,
    onMessageUpdated: removeDeletedMessageNotification,
    onReactionAdded: onAllowedReaction,
    onNotification: addPersistentNotification,
    onConnected: recoverMissedConversationNotifications,
    onReconnected: recoverMissedConversationNotifications,
  });

  return null;
}
