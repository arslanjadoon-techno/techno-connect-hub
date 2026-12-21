import { useCallback, useEffect, useRef } from "react";
import { getBuddyEmail, getBuddySendId, getChannelId } from "./chatHealper";
import { useChatConversationView } from "./useChatConversationView";
import { useChatRealtime } from "./useChatRealtime";
import { useChatRealtimeAvatar } from "./useChatRealtimeAvatar";
import { useChatRealtimeMessage } from "./useChatRealtimeMessage";
import { useChatRealtimeMessageUpdate } from "./useChatRealtimeMessageUpdate";
import { receiptStatusRank, rememberReceiptStatus } from "./chatReceiptStatus";
import { useChatRealtimeMessageStatus } from "./useChatRealtimeMessageStatus";
import { useChatRealtimeMemberRemoved } from "./useChatRealtimeMemberRemoved";
import { useChatRealtimePresence } from "./useChatRealtimePresence";
import { useChatRealtimeReaction } from "./useChatRealtimeReaction";
import { useChatClear } from "./useChatClear";
import { useChatMarkRead } from "./useChatMarkRead";
import { useChatMute } from "./useChatMute";
import { useChatOlderMessages } from "./useChatOlderMessages";
import {
  getChatMessageInfoService,
  getChatMessagesService,
} from "@/services/Team-chat/chat.service";
import { getStoredUser } from "@/lib/api/client";
import { normalizeChatMessages, unwrapChatMessagesResponse } from "./chatMessageNormalization";
import { getMessageClientId, getMessageServerId, mergeChatMessages } from "./chatMessageState";
import { getRealtimeConversationId, getRealtimeMessage } from "./chatRealtimePayload";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";
import {
  getChatStateKeys,
  getConversationRecordId,
  hasDeletedMessagePreview,
  upsertConversationRecord,
} from "./chatConversationKeys";
import {
  getCachedChatMessages,
  getPendingChatSends,
  getCachedChatState,
  saveCachedChatMessages,
  saveCachedChatMessagesAndCursor,
  updatePendingChatSend,
} from "./chatMessageIndexedDb";
import {
  isPendingChatSendActive,
  pendingChatSendMessageKeys,
  pendingChatSendToChat,
  pendingChatSendToOptimisticMessage,
} from "./pendingChatSendUtils";

type ChatRecord = Record<string, any>;
type ChatRuntimeOptions = Record<string, any>;

export function useChatRuntime(options: ChatRuntimeOptions) {
  const {
    blockedUserIds,
    buddies,
    channels,
    chatClearVersionsRef,
    chatBoxRef,
    currentStatus,
    currentUser,
    currentUserEmail,
    currentUserId,
    handledRealtimeMessageKeysRef,
    mentionNotifications,
    messagesByChat,
    mutedChatIds,
    managedUsers,
    navigate,
    requestConfirmation,
    refreshSelectedChatMessages,
    selectedChat,
    setBuddies,
    setChannels,
    setCurrentStatus,
    setLoadError,
    setMessagesByChat,
    setMutedChatIds,
    setProfileUser,
    setSelectedChat,
    setSendError,
    setTypingUsersByChat,
    setMessagePaginationByChat,
    setLoadingOlderMessages,
    filterBlockedMessages,
    loadingOlderMessages,
    messagePaginationByChat,
    searchTerm,
    onNotification,
    pendingSendRetryRef,
  } = options;
  const reconnectSyncInFlightRef = useRef<Promise<void> | null>(null);
  const notificationRecoveryTimersRef = useRef<Map<string, number>>(new Map());
  const liveHistoryRepairTimerRef = useRef<number | null>(null);
  const liveHistoryRepairInFlightRef = useRef<Promise<void> | null>(null);
  const latestMessages = useRef(messagesByChat);
  latestMessages.current = messagesByChat;

  const persistReceiptStatus = useCallback(
    (
      chatIdValue: unknown,
      identifiers: Array<string | number | null | undefined>,
      statusValue: unknown,
    ) => {
      const chatId = String(chatIdValue ?? "").trim();
      const ids = new Set(identifiers.map((id) => String(id ?? "").trim()).filter(Boolean));
      const status = String(statusValue ?? "").trim().toLowerCase();
      if (!chatId || !ids.size || receiptStatusRank(status) < 2) return;

      rememberReceiptStatus(Array.from(ids), status);

      // Direct conversations can be cached by either their local peer key or
      // the persisted conversation ID. Update both so a refresh keeps the last
      // server-confirmed tick before receipt sync completes.
      const cacheKeys = new Set<string>([chatId]);
      for (const chat of [selectedChat, ...(channels ?? [])]) {
        if (!chat) continue;
        const stateKeys = getChatStateKeys(chat);
        if (
          stateKeys.includes(chatId) ||
          String(getConversationRecordId(chat)) === chatId
        ) {
          stateKeys.forEach((key) => cacheKeys.add(key));
        }
      }

      const persistedStatus = status === "seen" ? "read" : status;
      cacheKeys.forEach((key) => {
        void getCachedChatMessages(key)
          .then((cached) => {
            let changed = false;
            const updated = cached.map((message: ChatRecord) => {
              if (
                String(message.direction ?? "").toLowerCase() !== "outbound" ||
                ![
                  getMessageServerId(message),
                  getMessageClientId(message),
                ].some((id) => id && ids.has(String(id)))
              ) {
                return message;
              }

              const currentStatus = String(
                message.deliveryStatus ?? message.delivery_status ?? message.sendState ?? "",
              );
              if (receiptStatusRank(persistedStatus) <= receiptStatusRank(currentStatus)) {
                return message;
              }

              changed = true;
              return { ...message, deliveryStatus: persistedStatus };
            });

            if (changed) return saveCachedChatMessages(key, updated);
            return undefined;
          })
          .catch(() => {
            // Receipt persistence is best-effort and must never delay realtime
            // handling or message sends.
          });
      });
    },
    [channels, selectedChat],
  );

  const realtimeBootstrapUserRef = useRef("");
  const handleRealtimeMessageUpdated = useChatRealtimeMessageUpdate({
    channels,
    buddies,
    currentUserId,
    selectedChat,
    setMessagesByChat,
    setChannels,
    setBuddies,
  });
  const { handleMessageAccepted, handleMessageFailed } = useChatRealtimeMessageStatus({
    setSendError,
  });
  const handleRealtimeReactionAdded = useChatRealtimeReaction({
    channels,
    buddies,
    currentUserEmail,
    currentUserId,
    mutedChatIds,
    selectedChat,
    setMessagesByChat,
  });
  const handleRealtimePresence = useChatRealtimePresence({
    currentUserId,
    setCurrentStatus,
    setProfileUser,
    setBuddies,
    setChannels,
    setSelectedChat,
  });
  const handleRealtimeAvatar = useChatRealtimeAvatar({
    currentUserId,
    setBuddies,
    setChannels,
    setMessagesByChat,
    setProfileUser,
    setSelectedChat,
  });
  const loadOlderMessages = useChatOlderMessages({
    selectedChat,
    loadingOlderMessages,
    messagePaginationByChat,
    filterBlockedMessages,
    setLoadingOlderMessages,
    setMessagesByChat,
    setMessagePaginationByChat,
    setSendError,
  });
  const {
    allVisibleBuddies,
    activeConversationId,
    conversationItems,
    isCurrentUserRecord,
    isSelfConversation,
    uniqueUsersByIdentity,
    visibleBuddies,
    visibleChannels,
    visibleDirectChannels,
    visibleGroupChannels,
  } = useChatConversationView({
    buddies,
    channels,
    currentUser,
    currentUserEmail,
    currentUserId,
    managedUsers,
    messagesByChat,
    searchTerm,
    selectedChat,
  });

  const handleRealtimeMessage = useChatRealtimeMessage({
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
    selectedChat,
    setBuddies,
    setChannels,
    setMessagesByChat,
  });

  // SignalR is the low-latency path, while the API history is the durable
  // source of truth. A connection can receive message 8 after missing message
  // 7 without raising a transport error, so reconcile the active conversation
  // after a short burst of live events. Debouncing keeps rapid sends to one
  // history request instead of one request per message.
  const scheduleLiveHistoryRepair = useCallback(
    (payload: ChatRecord = {}) => {
      if (typeof refreshSelectedChatMessages !== "function") return;

      const message = getRealtimeMessage(payload);
      const conversationId = getRealtimeConversationId(payload, message);
      const activeId = String(activeConversationId || "").trim();
      if (!conversationId || !activeId || conversationId !== activeId) return;

      if (liveHistoryRepairTimerRef.current !== null) {
        window.clearTimeout(liveHistoryRepairTimerRef.current);
      }

      liveHistoryRepairTimerRef.current = window.setTimeout(() => {
        liveHistoryRepairTimerRef.current = null;
        const repair = Promise.resolve(refreshSelectedChatMessages(conversationId))
          .catch((error) => {
            console.warn("[ChatSync] Live history repair failed", { conversationId, error });
          })
          .finally(() => {
            if (liveHistoryRepairInFlightRef.current === repair) {
              liveHistoryRepairInFlightRef.current = null;
            }
          });
        liveHistoryRepairInFlightRef.current = repair;
      }, 600);
    },
    [activeConversationId, refreshSelectedChatMessages],
  );

  const handleRealtimeMessageWithRepair = useCallback(
    (payload: ChatRecord = {}) => {
      const result = handleRealtimeMessage(payload);
      if (!result && !getRealtimeMessage(payload).id) scheduleLiveHistoryRepair(payload);
      return result;
    },
    [handleRealtimeMessage, scheduleLiveHistoryRepair],
  );

  const resumePendingSends = useCallback(async () => {
    if (!currentUserId) return;

    try {
      const pendingSends = await getPendingChatSends(currentUserId);
      for (const pending of pendingSends) {
        if (pending.status === "cancelled") continue;

        const optimisticMessage = pendingChatSendToOptimisticMessage(pending, currentUser);
        const keys = pendingChatSendMessageKeys(pending, selectedChat);
        setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
          const next = { ...previous };
          keys.forEach((key) => {
            next[key] = mergeChatMessages(previous[key] || [], [optimisticMessage]);
          });
          return next;
        });

        if (isPendingChatSendActive(pending.status)) {
          if (pending.nextRetryAt && pending.nextRetryAt > Date.now()) continue;
          let foundInHistory = false;
          if (pending.chatId) {
            try {
              const response = await getChatMessagesService(pending.chatId);
              const history = normalizeChatMessages(unwrapChatMessagesResponse(response), {
                ...(selectedChat || pendingChatSendToChat(pending)),
                chatId: pending.chatId,
                currentUserId,
              });
              const confirmed = history.find(
                (message) => getMessageClientId(message) === pending.clientMessageId,
              );
              if (confirmed) {
                foundInHistory = true;
                const keys = pendingChatSendMessageKeys(pending, selectedChat);
                setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
                  const next = { ...previous };
                  keys.forEach((key) => {
                    next[key] = mergeChatMessages(previous[key] || [], [
                      { ...confirmed, sendState: "accepted", deliveryStatus: "sent" },
                    ]);
                  });
                  return next;
                });
                await Promise.all(keys.map((key) => saveCachedChatMessages(key, [confirmed])));
                await updatePendingChatSend(pending.clientMessageId, {
                  status: "accepted",
                  ...(confirmed.id ? { serverMessageId: String(confirmed.id) } : {}),
                  error: undefined,
                  unknownOutcome: false,
                  nextRetryAt: undefined,
                });
              }
            } catch {
              // A history read failure is not evidence that the message failed.
              // The idempotent retry below remains the recovery path.
            }
          }

          if (!foundInHistory) {
            // Retry with the exact persisted clientMessageId. The backend's
            // idempotency check returns the original message if it committed.
            void pendingSendRetryRef?.current?.(pending.clientMessageId);
          }
        }
      }
    } catch (error) {
      // Chat remains usable when IndexedDB is unavailable or blocked. The
      // current session's send path still works without durable recovery.
      console.warn("Could not resume pending chat sends", error);
    }
  }, [currentUser, currentUserId, pendingSendRetryRef, selectedChat, setMessagesByChat]);

  useEffect(() => {
    void resumePendingSends();
  }, [resumePendingSends]);

  const handleRealtimeReconnected = useCallback(async () => {
    const existingSync = reconnectSyncInFlightRef.current;
    if (existingSync) return existingSync;

    const sync = (async () => {
      const socket = callSocketRef.current;
      const sent = new Set<string>();
      for (const row of channels ?? []) {
        const last = row?.lastMessage ?? row?.last_message;
        if (last?.id && last.deliveryStatus) sent.add(String(last.id));
      }
      for (const messages of Object.values(latestMessages.current) as ChatRecord[][]) {
        for (const message of messages) {
          const id = getMessageServerId(message);
          if (message.direction === "outbound" && id && !id.startsWith("client-") &&
              !message.deletedAt && !message.metadata?.callHistory) sent.add(id);
        }
      }
      const ids = Array.from(sent);
      const syncReceipts = async () => {
        for (let offset = 0; offset < ids.length && socket?.connected; offset += 200) {
          const result = await socket.emit("message:receipts:sync", { messageIds: ids.slice(offset, offset + 200) });
          const batches = new Map<string, { chatId: string; status: string; ids: Set<string> }>();
          for (const row of result?.receipts ?? []) {
            const chatId = String(row.chatId ?? "").trim();
            const status = String(row.status ?? "").trim().toLowerCase();
            if (!chatId || receiptStatusRank(status) < 2) continue;

            const key = `${chatId}\u0000${status}`;
            const batch = batches.get(key) ?? { chatId, status, ids: new Set<string>() };
            [row.messageId, row.clientMessageId]
              .map((id: unknown) => String(id ?? "").trim())
              .filter(Boolean)
              .forEach((id: string) => batch.ids.add(id));
            batches.set(key, batch);
          }
          for (const batch of batches.values()) {
            persistReceiptStatus(batch.chatId, Array.from(batch.ids), batch.status);
          }
        }
      };
      const receiptSync = syncReceipts();
      void resumePendingSends();

      const getPersistedConversationId = (chat: ChatRecord | null | undefined) => {
        if (!chat) return "";

        const explicitId = [
          chat.chatId,
          chat.chat_id,
          chat.conversationId,
          chat.conversation_id,
          chat.directConversationId,
        ]
          .filter(Boolean)
          .map(String)[0];
        if (explicitId) return explicitId;

        const type = String(chat.type || chat.conversationType || "").toLowerCase();
        const isPersistedConversation =
          chat.isDirect === true || type === "direct" || type === "group" || type === "channel";

        // A local person row uses id for the peer/user id until its first
        // message creates a server conversation. Never send that user id to
        // the history endpoint as if it were a conversation id.
        return isPersistedConversation ? String(getConversationRecordId(chat) || "") : "";
      };

      const candidates = [selectedChat, ...(Array.isArray(channels) ? channels : [])].filter(
        Boolean,
      ) as ChatRecord[];
      const conversationsById = new Map<string, ChatRecord>();
      candidates.forEach((chat) => {
        const chatId = getPersistedConversationId(chat);
        if (chatId && !conversationsById.has(chatId)) conversationsById.set(chatId, chat);
      });

      const syncConversation = async (conversation: ChatRecord) => {
        const chatId = getPersistedConversationId(conversation);
        if (!chatId) return;

        const primaryChatKey = String(conversation.id || chatId);
        const keys = Array.from(new Set([...getChatStateKeys(conversation), chatId]));
        const cachedState = await getCachedChatState(primaryChatKey);
        let cursor = cachedState.syncCursor;
        let isInitialRecoveryRequest = !cursor;
        let hasMore = false;

        do {
          const response = await getChatMessagesService(chatId, cursor ? { after: cursor } : {});
          const payload = unwrapChatMessagesResponse(response);
          const recoveredPage = normalizeChatMessages(payload, {
            ...conversation,
            chatId,
            currentUserId,
          });
          for (const message of recoveredPage) {
            if (message.direction === "inbound" && !message.deletedAt && !message.metadata?.callHistory)
              socket?.received(chatId, String(message.id));
          }
          const pagination = payload?.pagination || {};
          const nextCursor = String(pagination.nextCursor || pagination.syncCursor || "").trim();
          const pageCursor = isInitialRecoveryRequest
            ? String(pagination.syncCursor || "").trim()
            : nextCursor;

          // Advance the cursor only after the page and watermark are persisted
          // together. A failed page is retried from the last durable cursor.
          if (pageCursor) {
            await saveCachedChatMessagesAndCursor(primaryChatKey, recoveredPage, pageCursor);
          } else {
            await saveCachedChatMessages(primaryChatKey, recoveredPage);
          }

          setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
            const next = { ...previous };
            keys.forEach((key) => {
              const current = mergeChatMessages(previous[key] || [], recoveredPage);
              const pending = (previous[key] || []).filter(
                (message) =>
                  message.sendState === "pending" ||
                  message.sendState === "sending" ||
                  message.sendState === "retrying" ||
                  message.sendState === "failed",
              );
              const loadedIds = new Set(
                current.flatMap((message) =>
                  [getMessageServerId(message), getMessageClientId(message)]
                    .filter(Boolean)
                    .map(String),
                ),
              );
              next[key] = mergeChatMessages(
                current,
                pending.filter(
                  (message) =>
                    !loadedIds.has(getMessageServerId(message)) &&
                    !loadedIds.has(getMessageClientId(message)),
                ),
              );
            });
            return next;
          });

          if (isInitialRecoveryRequest) {
            cursor = pageCursor || cursor;
            // Without a cursor, hasMore describes older history, not missed
            // newer messages. Do not walk the entire history on reconnect.
            hasMore = false;
            isInitialRecoveryRequest = false;
          } else if (!recoveredPage.length || !nextCursor || nextCursor === cursor) {
            hasMore = false;
          } else {
            cursor = nextCursor;
            hasMore = Boolean(pagination.hasMore);
          }
        } while (hasMore);
      };

      const pendingConversations = [...conversationsById.values()];
      let nextConversationIndex = 0;
      const syncWorker = async () => {
        while (nextConversationIndex < pendingConversations.length) {
          const conversation = pendingConversations[nextConversationIndex++];
          try {
            await syncConversation(conversation);
          } catch (error) {
            // One inaccessible/deleted conversation must not prevent the rest
            // of the sidebar from recovering after a reconnect.
            console.warn("[ChatSync] Conversation recovery failed", error);
          }
        }
      };

      await Promise.all(
        [receiptSync, ...Array.from({ length: Math.min(3, pendingConversations.length) }, () => syncWorker())],
      );
    })();

    reconnectSyncInFlightRef.current = sync;
    try {
      await sync;
    } catch (error) {
      // The durable cursor was not advanced when a page failed. The next
      // reconnect retries from the last successfully persisted page.
      console.warn("[ChatSync] Reconnect history synchronization failed", error);
    } finally {
      if (reconnectSyncInFlightRef.current === sync) {
        reconnectSyncInFlightRef.current = null;
      }
    }
  }, [
    currentUserId,
    channels,
    resumePendingSends,
    selectedChat,
    setMessagesByChat,
    persistReceiptStatus,
  ]);

  const handleRealtimeMemberRemoved = useChatRealtimeMemberRemoved({
    currentUserId,
    selectedChat,
    navigate,
    setChannels,
    setMessagesByChat,
    setSelectedChat,
  });

  const handleRealtimeNotification = useCallback(
    (payload: ChatRecord = {}) => {
      onNotification?.(payload);

      const notification =
        payload?.notification ||
        payload?.data?.notification ||
        (payload?.data && typeof payload.data === "object" ? payload.data : payload);
      const type = String(notification?.type || "").trim().toLowerCase();
      const chatId = String(notification?.chatId || notification?.chat_id || "").trim();
      const messageId = String(notification?.messageId || notification?.message_id || "").trim();

      if (
        !chatId ||
        !messageId ||
        (type !== "chat_message" && !type.startsWith("chat_message:"))
      ) {
        return;
      }

      const recoveryKey = `${chatId}:${messageId}`;
      if (handledRealtimeMessageKeysRef?.current?.has(recoveryKey)) return;
      if (notificationRecoveryTimersRef.current.has(recoveryKey)) return;

      const timer = window.setTimeout(() => {
        notificationRecoveryTimersRef.current.delete(recoveryKey);

        if (handledRealtimeMessageKeysRef?.current?.has(recoveryKey)) return;

        void (async () => {
          try {
            // notification:new is durable and contains the canonical message ID.
            // If message:new was delayed or lost, retrieve only that message and
            // send the same delivery ACK the normal realtime path would send.
            const response: any = await getChatMessageInfoService(chatId, messageId);
            const responseData = response?.data?.data ?? response?.data ?? response;
            const recoveredMessage =
              responseData?.message || responseData?.Message || responseData;
            if (!recoveredMessage || typeof recoveredMessage !== "object") return;

            const recoveredMessageId = String(
              recoveredMessage.id ||
                recoveredMessage.messageId ||
                recoveredMessage.message_id ||
                "",
            ).trim();
            if (!recoveredMessageId) return;

            const result = handleRealtimeMessageWithRepair({
              chatId,
              conversationId: chatId,
              message: recoveredMessage,
            });

            if (result?.acknowledgeDelivery) {
              callSocketRef.current?.received(chatId, recoveredMessageId);
            }
          } catch (error) {
            // The normal message:new event or reconnect recovery can still repair
            // the message. Do not interrupt the live SignalR connection here.
            console.warn("[Chat realtime] Notification message recovery failed", {
              chatId,
              messageId,
              error,
            });
          }
        })();
      }, 350);

      notificationRecoveryTimersRef.current.set(recoveryKey, timer);
    },
    [
      handledRealtimeMessageKeysRef,
      handleRealtimeMessage,
      handleRealtimeMessageWithRepair,
      onNotification,
    ],
  );

  useEffect(
    () => () => {
      notificationRecoveryTimersRef.current.forEach((timer) => window.clearTimeout(timer));
      notificationRecoveryTimersRef.current.clear();
      if (liveHistoryRepairTimerRef.current !== null) {
        window.clearTimeout(liveHistoryRepairTimerRef.current);
        liveHistoryRepairTimerRef.current = null;
      }
    },
    [],
  );

  const handleRealtimeConversationUpdated = useCallback(
    (payload: any = {}) => {
      const chatId = String(payload?.chatId || payload?.conversationId || "");
      const conversation = payload?.conversation;
      if (!chatId || !conversation) return;
      const isMessageDeletion = payload?.metadata?.messageDeleted === true;

      const normalizedConversation = {
        ...conversation,
        id: conversation.id || conversation.conversationId || conversation.chatId || chatId,
      };
      const currentUserKey = String(currentUserId || "").trim().toLowerCase();
      if (currentUserKey && Array.isArray(normalizedConversation.participants)) {
        normalizedConversation.participants = normalizedConversation.participants.map(
          (participant: ChatRecord) => {
            const participantKeys = [
              participant?.id,
              participant?.appUserId,
              participant?.app_user_id,
              participant?.userId,
              participant?.user_id,
            ]
              .filter(Boolean)
              .map((value) => String(value).trim().toLowerCase());
            const isCurrentUser = participantKeys.includes(currentUserKey);
            return {
              ...participant,
              isCurrentUser,
              is_current_user: isCurrentUser,
            };
          },
        );
      }

      setChannels((previous: ChatRecord[]) => {
        const deletedMessageId = String(
          payload?.metadata?.deletedMessageId || payload?.metadata?.deleted_message_id || "",
        ).trim();
        if (
          isMessageDeletion &&
          deletedMessageId &&
          previous.some(
            (item) =>
              getConversationRecordId(item).toLowerCase() === chatId.toLowerCase() &&
              hasDeletedMessagePreview(item, deletedMessageId),
          )
        ) {
          return previous;
        }

        if (!isMessageDeletion) {
          return upsertConversationRecord(previous, normalizedConversation);
        }

        const index = previous.findIndex((item) => getConversationRecordId(item) === chatId);
        if (index < 0) return upsertConversationRecord(previous, normalizedConversation);

        const existing = previous[index];
        const replacement = {
          ...existing,
          ...normalizedConversation,
          type: existing.type,
          raw: { ...(existing.raw || {}), ...normalizedConversation },
        };
        return [replacement, ...previous.filter((_, itemIndex) => itemIndex !== index)];
      });

      // A message deletion already updates the open conversation through the
      // message:updated event. The companion conversation:updated event is
      // only for sidebar ordering/preview. Replacing selectedChat here causes
      // the chat window to recalculate its active state and visibly blink.
      if (isMessageDeletion) return;

      setSelectedChat((previous: ChatRecord | null) => {
        if (!previous) return previous;
        const ids = [previous.id, previous.chatId].filter(Boolean).map(String);
        if (!ids.includes(chatId)) return previous;
        const isDirectChat =
          previous.type === "person" ||
          previous.isDirect === true ||
          String(previous.conversationType || "").toLowerCase() === "direct";
        const peerId = isDirectChat
          ? String(
              previous.peerUserId ||
                previous.peer_user_id ||
              previous.userId ||
                previous.user_id ||
                previous.appUserId ||
                previous.app_user_id ||
                previous.raw?.userId ||
                previous.raw?.user_id ||
                previous.raw?.appUserId ||
                previous.raw?.app_user_id ||
                previous.id ||
                "",
            )
          : "";
        return {
          ...previous,
          // The API uses type="group" while the existing UI uses type="channel" for
          // both group and channel conversations. Preserve the UI discriminator.
          ...normalizedConversation,
          ...(isDirectChat && peerId
            ? {
                id: peerId,
                peerUserId: peerId,
                userId: peerId,
                user_id: peerId,
              }
            : {}),
          type: previous.type,
          title: normalizedConversation.title || previous.title,
          participants: normalizedConversation.participants || previous.participants,
          raw: {
            ...(previous.raw || {}),
            ...normalizedConversation,
            ...(isDirectChat && peerId
              ? {
                  id: peerId,
                  peerUserId: peerId,
                  userId: peerId,
                  user_id: peerId,
                }
              : {}),
          },
        };
      });
    },
    [currentUserId, setChannels, setSelectedChat],
  );

  const handleRealtimeConversationDeleted = useCallback(
    (payload: any = {}) => {
      const chatId = String(payload?.chatId || payload?.conversationId || "");
      if (!chatId) return;
      setChannels((previous: ChatRecord[]) =>
        previous.filter((item) => getConversationRecordId(item) !== chatId),
      );
      setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
        const next = { ...previous };
        delete next[chatId];
        return next;
      });
      if ([selectedChat?.id, selectedChat?.chatId].filter(Boolean).map(String).includes(chatId)) {
        setSelectedChat(null);
        navigate(CHAT_APP_BASE_PATH);
      }
    },
    [
      navigate,
      selectedChat?.chatId,
      selectedChat?.id,
      setChannels,
      setMessagesByChat,
      setSelectedChat,
    ],
  );

  const handlePersistedMessageDelivered = useCallback(
    (payload: ChatRecord = {}) => {
      const event = payload.data ?? payload;
      const eventStatus = String(event.status ?? "").toLowerCase();
      if (
        !(event.chatId ?? event.chat_id ?? event.conversationId ?? event.conversation_id) ||
        event.allDelivered === false ||
        (eventStatus && eventStatus !== "delivered")
      ) {
        return;
      }

      persistReceiptStatus(
        event.chatId ?? event.chat_id ?? event.conversationId ?? event.conversation_id,
        [
          event.messageId ?? event.message_id ?? event.id,
          event.clientMessageId ?? event.client_message_id,
        ],
        "delivered",
      );
    },
    [persistReceiptStatus],
  );

  const handlePersistedMessagesRead = useCallback(
    (payload: ChatRecord = {}) => {
      const event = payload.data ?? payload;
      const eventStatus = String(event.status ?? "").toLowerCase();
      const messageIds = event.messageIds ?? event.message_ids;
      if (
        !(event.chatId ?? event.chat_id ?? event.conversationId ?? event.conversation_id) ||
        !Array.isArray(messageIds) ||
        !(event.readAt || event.read_at || eventStatus === "read")
      ) {
        return;
      }

      persistReceiptStatus(
        event.chatId ?? event.chat_id ?? event.conversationId ?? event.conversation_id,
        messageIds,
        "read",
      );
    },
    [persistReceiptStatus],
  );

  const callSocketRef = useChatRealtime({
    enabled: Boolean(currentUserId),
    ownerId: String(currentUserId),
    activeConversationId,
    onMessage: handleRealtimeMessageWithRepair,
    onMessageAccepted: handleMessageAccepted,
    onMessageFailed: handleMessageFailed,
    onConnected: handleRealtimeReconnected,
    onReconnected: handleRealtimeReconnected,
    onMessageUpdated: handleRealtimeMessageUpdated,
    onMessageDelivered: handlePersistedMessageDelivered,
    onTyping: useCallback(({ chatId, userId, name, typing }: any) => {
      setTypingUsersByChat((prev: Record<string, ChatRecord | null>) => ({
        ...prev,
        [String(chatId)]: typing ? { userId: String(userId), name } : null,
      }));
    }, []),
    onMessageRead: handlePersistedMessagesRead,
    onMemberRemoved: handleRealtimeMemberRemoved,
    onConversationUpdated: handleRealtimeConversationUpdated,
    onConversationDeleted: handleRealtimeConversationDeleted,
    onReactionAdded: handleRealtimeReactionAdded,
    onPresence: handleRealtimePresence,
    onAvatar: handleRealtimeAvatar,
    onNotification: handleRealtimeNotification,
  });


  useEffect(() => {
    if (
      !currentUserId ||
      !Array.isArray(channels) ||
      channels.length === 0 ||
      realtimeBootstrapUserRef.current === String(currentUserId) ||
      !callSocketRef.current?.connected
    ) {
      return;
    }

    realtimeBootstrapUserRef.current = String(currentUserId);
    void handleRealtimeReconnected();
  }, [callSocketRef, channels.length, currentUserId, handleRealtimeReconnected]);

  const clearUnreadForChat = useCallback(
    ({ chatId, userId, email }: ChatRecord = {}) => {
      const conversationId = chatId ? String(chatId) : "";
      const participantId = userId ? String(userId) : "";
      const participantEmail = String(email || "").toLowerCase();

      setChannels((previous: ChatRecord[]) =>
        previous.map((channel: ChatRecord) => {
          const channelIds = [channel?.id, channel?.chatId, channel?.chat_id, getChannelId(channel)]
            .filter(Boolean)
            .map(String);
          return conversationId && channelIds.includes(conversationId)
            ? { ...channel, unreadCount: 0, unread_count: 0 }
            : channel;
        }),
      );
      if (!participantId && !participantEmail) return;

      setBuddies((previous: ChatRecord[]) =>
        previous.map((buddy: ChatRecord) => {
          const buddyId = String(getBuddySendId(buddy) || "");
          const buddyEmail = String(getBuddyEmail(buddy) || "").toLowerCase();
          return buddyId === participantId || (participantEmail && buddyEmail === participantEmail)
            ? { ...buddy, unreadCount: 0, unread_count: 0 }
            : buddy;
        }),
      );
    },
    [setBuddies, setChannels],
  );
  const { handleToggleChatMute } = useChatMute({
    mutedChatIds,
    setMutedChatIds,
    setSendError,
  });
  const { handleClearChat } = useChatClear({
    selectedChat,
    requestConfirmation,
    chatClearVersionsRef,
    setMessagesByChat,
    setMessagePaginationByChat,
    clearUnreadForChat,
    setChannels,
    setBuddies,
    setSendError,
  });

  useChatMarkRead({
    activeConversationId,
    callSocketRef,
    chatBoxRef,
    currentUserId,
    selectedChat,
    setChannels,
    setBuddies,
  });

  return {
    allVisibleBuddies,
    activeConversationId,
    conversationItems,
    isCurrentUserRecord,
    isSelfConversation,
    uniqueUsersByIdentity,
    visibleBuddies,
    visibleChannels,
    visibleDirectChannels,
    visibleGroupChannels,
    handleRealtimeMessageUpdated,
    handleRealtimeReactionAdded,
    handleRealtimePresence,
    handleRealtimeAvatar,
    handleRealtimeMemberRemoved,
    loadOlderMessages,
    callSocketRef,
    handleToggleChatMute,
    handleClearChat,
  };
}
