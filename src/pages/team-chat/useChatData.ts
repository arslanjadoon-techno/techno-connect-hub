import { useCallback, useEffect, useRef, useState } from "react";
import {
  getArrayPayload,
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  getChannelId,
  getChannelName,
  getImageUrl,
  normalizeChatError,
  normalizePresence,
} from "./chatHealper";
import { getCachedChatMessages, saveCachedChatMessages } from "./chatMessageIndexedDb";
import { setChatNotificationsEnabled } from "./chatNotifications";
import { normalizeChatMessages, unwrapChatMessagesResponse } from "./chatMessageNormalization";
import { mergeChatMessages } from "./chatMessageState";
import { dedupeConversationRecords, getConversationKey } from "./chatConversationKeys";
import {
  getChatConversationsService,
  getChatMessagesService,
  getChatSettingsService,
  getChatStatusService,
  getChatUsersService,
  type ChatPagination,
} from "@/services/Team-chat/chat.service";
import { getStoredUser } from "@/lib/api/client";

type ChatRecord = Record<string, any>;

const nextConversationCursor = (pagination: ChatPagination) =>
  pagination.hasMore ? pagination.nextCursor : null;

type ChatDataOptions = {
  chatClearVersionsRef: { current: Map<string, number> };
  clearUnreadForChat: (chat: ChatRecord) => void;
  currentUserEmail?: string;
  currentUserId: string;
  id?: string;
  isCurrentUserRecord: (user: ChatRecord) => boolean;
  isSelfConversation: (conversation: ChatRecord) => boolean;
  loadedChatHistoryRef: { current: Set<string> };
  loadingChatHistoryRef: { current: Set<string> };
  messagesByChat: Record<string, ChatRecord[]>;
  selectedChat: ChatRecord | null;
  setBlockedUserIds: (value: any) => void;
  setBuddies: (value: any) => void;
  setChannels: (value: any) => void;
  setCurrentStatus: (value: any) => void;
  setLoadError: (value: any) => void;
  setLoading: (value: any) => void;
  setMentionNotifications: (value: any) => void;
  setMessagePaginationByChat: (value: any) => void;
  setMessagesByChat: (value: any) => void;
  setMutedChatIds: (value: any) => void;
  setProfileUser: (value: any) => void;
  setSelectedChat: (value: any) => void;
  setSendError: (value: any) => void;
  setTab: (value: any) => void;
};

/**
 * Unwrap the chat-settings response regardless of envelope shape.
 * Accepts { data: { data: {...} } }, { data: {...} }, or the object itself.
 */
function unwrapEnvelope<T = any>(response: any): T {
  if (!response) return {} as T;
  return (response?.data?.data ?? response?.data ?? response) as T;
}

export function useChatData({
  chatClearVersionsRef,
  clearUnreadForChat,
  currentUserEmail = "",
  currentUserId,
  id,
  isCurrentUserRecord,
  isSelfConversation,
  loadedChatHistoryRef,
  loadingChatHistoryRef,
  messagesByChat,
  selectedChat,
  setBlockedUserIds,
  setBuddies,
  setChannels,
  setCurrentStatus,
  setLoadError,
  setLoading,
  setMentionNotifications,
  setMessagePaginationByChat,
  setMessagesByChat,
  setMutedChatIds,
  setProfileUser,
  setSelectedChat,
  setSendError,
  setTab,
}: ChatDataOptions) {
  // Owned by the hook; passed down to <ChatSidebar /> as a prop so it doesn't
  // fetch settings a second time.
  const [desktopNotifications, setDesktopNotifications] = useState<boolean | undefined>();
  const [userSearchLoading, setUserSearchLoading] = useState(false);
  const [conversationCursor, setConversationCursor] = useState<string | null>(null);
  const [conversationsLoading, setConversationsLoading] = useState(false);
  const conversationRefreshRef = useRef(0);
  const conversationsLoadingRef = useRef(false);
  const messagesByChatRef = useRef(messagesByChat);
  const initialChatUsersRef = useRef<ChatRecord[]>([]);
  const latestUserSearchRef = useRef("");
  const userSearchRequestRef = useRef(0);
  messagesByChatRef.current = messagesByChat;

  useEffect(() => {
    const isCurrentUser = (record: ChatRecord | null | undefined, profile: ChatRecord) => {
      if (!record) return false;
      const recordIds = [
        record.id,
        record.userId,
        record.user_id,
        record.appUserId,
        record.app_user_id,
      ]
        .filter((value) => value != null && String(value).trim() !== "")
        .map(String);
      const profileIds = [profile.id, profile.userId, profile.appUserId]
        .filter((value) => value != null && String(value).trim() !== "")
        .map(String);
      const recordEmail = String(record.email || record.providerEmail || "")
        .trim()
        .toLowerCase();
      const profileEmail = String(profile.email || profile.providerEmail || "")
        .trim()
        .toLowerCase();
      return (
        recordIds.some((value) => profileIds.includes(value)) ||
        Boolean(recordEmail && profileEmail && recordEmail === profileEmail)
      );
    };

    const applyProfile = (profile: ChatRecord | null | undefined) => {
      if (!profile) return;

      const imageUrl = getImageUrl(profile);
      const profileFields = {
        ...profile,
        profileImage: imageUrl || profile.profileImage || null,
        imageUrl,
      };

      setProfileUser((previous: ChatRecord | null) => ({
        ...(previous || {}),
        ...profileFields,
      }));
      setBuddies((previous: ChatRecord[]) =>
        previous.map((record) =>
          isCurrentUser(record, profile) ? { ...record, ...profileFields } : record,
        ),
      );
      setChannels((previous: ChatRecord[]) =>
        previous.map((conversation) => ({
          ...conversation,
          ...(Array.isArray(conversation.participants)
            ? {
                participants: conversation.participants.map((participant: ChatRecord) =>
                  isCurrentUser(participant, profile)
                    ? { ...participant, ...profileFields }
                    : participant,
                ),
              }
            : {}),
          ...(conversation.lastMessage?.sender &&
          isCurrentUser(conversation.lastMessage.sender, profile)
            ? {
                lastMessage: {
                  ...conversation.lastMessage,
                  sender: { ...conversation.lastMessage.sender, ...profileFields },
                },
              }
            : {}),
        })),
      );
      setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
        const next = { ...previous };
        Object.entries(previous).forEach(([chatKey, messages]) => {
          next[chatKey] = messages.map((message) => {
            const senderMatches =
              isCurrentUser(message.sender, profile) ||
              isCurrentUser(
                {
                  id:
                    message.authorId || message.author_id || message.senderId || message.sender_id,
                  email: message.authorEmail || message.author_email,
                },
                profile,
              );
            return senderMatches
              ? {
                  ...message,
                  authorProfileImage: imageUrl,
                  sender: { ...(message.sender || {}), ...profileFields },
                }
              : message;
          });
        });
        return next;
      });
    };

    const onProfileUpdated = (event: Event) =>
      applyProfile((event as CustomEvent<ChatRecord>).detail);
    const onStorage = (event: StorageEvent) => {
      if (event.key !== "user" || !event.newValue) return;
      try {
        applyProfile(JSON.parse(event.newValue) as ChatRecord);
      } catch {
        // Ignore malformed local storage values.
      }
    };

    window.addEventListener("user:profile-updated", onProfileUpdated);
    window.addEventListener("storage", onStorage);
    return () => {
      window.removeEventListener("user:profile-updated", onProfileUpdated);
      window.removeEventListener("storage", onStorage);
    };
  }, [setBuddies, setChannels, setMessagesByChat, setProfileUser]);

  const loadDirectChatHistory = useCallback(
    async (chat: ChatRecord) => {
      if (!chat || chat.type !== "person" || !chat.id) return;

      const chatKey = String(chat.id);

      if (loadingChatHistoryRef.current.has(chatKey)) return;

      loadingChatHistoryRef.current.add(chatKey);

      const requestClearVersion = chatClearVersionsRef.current.get(chatKey) || 0;

      clearUnreadForChat({
        chatId: chat.chatId,
        userId: chat.id,
        email: chat.subtitle || getBuddyEmail(chat.raw),
      });

      try {
        const chatId = chat.chatId || null;
        // A new direct chat has no conversation ID until its first message.
        // Do not mark it as loaded or a later history retry will be skipped.
        if (!chatId) return;

        loadedChatHistoryRef.current.add(chatKey);

        setSelectedChat((prev: ChatRecord | null) => {
          if (prev?.id !== chat.id) return prev;
          if (String(prev.chatId ?? "") === String(chatId)) return prev;
          return { ...prev, chatId };
        });

        // 1. Read cache using the same key used by the chat UI.
        const cachedMessages = await getCachedChatMessages(chat.id);

        if ((chatClearVersionsRef.current.get(chatKey) || 0) !== requestClearVersion) {
          return;
        }

        if (cachedMessages.length > 0) {
          setMessagesByChat((prev: Record<string, ChatRecord[]>) => {
            const merged = mergeChatMessages(
              cachedMessages,
              prev[chat.id] || [],
              prev[chatId] || [],
            );
            return { ...prev, [chat.id]: merged, [chatId]: merged };
          });
        }

        // 2. Fetch fresh history.
        const messagesResponse = await getChatMessagesService(chatId);

        if ((chatClearVersionsRef.current.get(chatKey) || 0) !== requestClearVersion) {
          return;
        }

        const historyPayload = unwrapChatMessagesResponse(messagesResponse);

        const normalizedMessages = normalizeChatMessages(historyPayload, { ...chat, chatId });

        // Preserve the unread boundary returned by the API long enough for the
        // chat view to open on the first unread message. The read call may run
        // immediately after opening, so deriving this later from unreadCount
        // would lose the position.
        const unreadCount = Math.max(0, Number(historyPayload?.unreadCount) || 0);
        const unreadIncoming = normalizedMessages.filter(
          (message: ChatRecord) => message.direction !== "outbound",
        );
        const unreadIds = new Set(
          (unreadCount > 0
            ? unreadIncoming.slice(Math.max(0, unreadIncoming.length - unreadCount))
            : []
          ).map((message) => String(message.id)),
        );
        const messagesWithUnreadState: ChatRecord[] = normalizedMessages.map(
          (message: ChatRecord) => ({
            ...message,
            isUnread: unreadIds.has(String(message.id)),
          }),
        );
        const firstUnreadMessageId = messagesWithUnreadState.find(
          (message) => message.isUnread,
        )?.id;

        // 3. Merge server history, cache, and any SignalR messages that arrived
        // while the request was in flight. The server wins for the same ID, but
        // a genuinely newer realtime message is never discarded.
        const currentMessages = mergeChatMessages(
          messagesByChatRef.current[chat.id] || [],
          messagesByChatRef.current[chatId] || [],
        );
        const mergedMessages = mergeChatMessages(
          cachedMessages,
          currentMessages,
          messagesWithUnreadState,
        );

        setMessagesByChat((prev: Record<string, ChatRecord[]>) => {
          const latest = mergeChatMessages(mergedMessages, prev[chat.id] || [], prev[chatId] || []);
          return { ...prev, [chat.id]: latest, [chatId]: latest };
        });

        const nextFirstUnreadMessageId = firstUnreadMessageId || null;
        setSelectedChat((prev: ChatRecord | null) => {
          if (prev?.id !== chat.id) return prev;
          if (prev.firstUnreadMessageId === nextFirstUnreadMessageId) return prev;
          return { ...prev, firstUnreadMessageId: nextFirstUnreadMessageId };
        });

        // 4. Persist merged messages for the next visit.
        const syncCursor = historyPayload?.pagination?.syncCursor;
        await saveCachedChatMessages(chat.id, mergedMessages, syncCursor);

        setMessagePaginationByChat((prev: Record<string, ChatRecord>) => ({
          ...prev,
          [chat.id]: historyPayload?.pagination || { hasMore: false },
          [chatId]: historyPayload?.pagination || { hasMore: false },
        }));

      } catch (error) {
        loadedChatHistoryRef.current.delete(chatKey);
        setSendError(normalizeChatError(error));
        console.error("[ChatCache] Direct history failed:", error);
      } finally {
        loadingChatHistoryRef.current.delete(chatKey);
      }
    },
    [
      clearUnreadForChat,
      chatClearVersionsRef,
      loadedChatHistoryRef,
      loadingChatHistoryRef,
      setMessagePaginationByChat,
      setMessagesByChat,
      setSelectedChat,
      setSendError,
    ],
  );

  const loadChannelHistory = useCallback(
    async (chat: ChatRecord) => {
      if (!chat || chat.type !== "channel" || !chat.id) return;

      const chatKey = String(chat.id);
      const requestClearVersion = chatClearVersionsRef.current.get(chatKey) || 0;

      loadedChatHistoryRef.current.add(chatKey);

      try {
        const messagesResponse = await getChatMessagesService(chat.id);
        if ((chatClearVersionsRef.current.get(chatKey) || 0) !== requestClearVersion) return;

        const historyPayload = unwrapChatMessagesResponse(messagesResponse);
        const normalizedMessages = normalizeChatMessages(historyPayload, {
          ...chat,
          chatId: chat.id,
        });
        const unreadCount = Math.max(0, Number(historyPayload?.unreadCount) || 0);
        const unreadIncoming = normalizedMessages.filter(
          (message: ChatRecord) => message.direction !== "outbound",
        );
        const unreadIds = new Set(
          (unreadCount > 0
            ? unreadIncoming.slice(Math.max(0, unreadIncoming.length - unreadCount))
            : []
          ).map((message) => String(message.id)),
        );
        const messagesWithUnreadState: ChatRecord[] = normalizedMessages.map(
          (message: ChatRecord) => ({
            ...message,
            isUnread: unreadIds.has(String(message.id)),
          }),
        );

        const currentMessages = mergeChatMessages(messagesByChatRef.current[chat.id] || []);
        const mergedMessages = mergeChatMessages(currentMessages, messagesWithUnreadState);

        setMessagesByChat((prev: Record<string, ChatRecord[]>) => {
          const latest = mergeChatMessages(mergedMessages, prev[chat.id] || []);
          return { ...prev, [chat.id]: latest };
        });
        const nextFirstUnreadMessageId =
          mergedMessages.find((message) => message.isUnread)?.id || null;
        setSelectedChat((prev: ChatRecord | null) => {
          if (prev?.id !== chat.id) return prev;
          if (prev.firstUnreadMessageId === nextFirstUnreadMessageId) return prev;
          return { ...prev, firstUnreadMessageId: nextFirstUnreadMessageId };
        });
        const syncCursor = historyPayload?.pagination?.syncCursor;
        await saveCachedChatMessages(chat.id, mergedMessages, syncCursor);
        setMessagePaginationByChat((prev: Record<string, ChatRecord>) => ({
          ...prev,
          [chat.id]: historyPayload?.pagination || { hasMore: false },
        }));
      } catch (error) {
        loadedChatHistoryRef.current.delete(chatKey);
        setSendError(normalizeChatError(error));
      }
    },
    [
      chatClearVersionsRef,
      loadedChatHistoryRef,
      setMessagePaginationByChat,
      setMessagesByChat,
      setSelectedChat,
      setSendError,
    ],
  );

  const fetchChatData = useCallback(async () => {
    // A refresh supersedes any page still loading for the previous list.
    const refreshId = ++conversationRefreshRef.current;
    conversationsLoadingRef.current = true;
    setConversationsLoading(false);
    setLoading(true);
    setLoadError("");

    try {
      const [buddyResult, channelResult, statusResult, settingsResult] = await Promise.allSettled([
        getChatUsersService({ excludeSelf: true }),
        getChatConversationsService(),
        getChatStatusService().catch((err) => {
          console.warn("[chat] status load failed", err);
          return null;
        }),
        getChatSettingsService().catch((err) => {
          console.warn("[chat] settings load failed", err);
          return null;
        }),
      ]);

      if (refreshId !== conversationRefreshRef.current) return;
      if (channelResult.status === "rejected") throw channelResult.reason;

      const buddyResponse = buddyResult.status === "fulfilled" ? buddyResult.value : null;
      const channelResponse = channelResult.value;
      const statusResponse = statusResult.status === "fulfilled" ? statusResult.value : null;
      const settingsResponse =
        settingsResult.status === "fulfilled" ? settingsResult.value : null;

      if (buddyResult.status === "rejected") {
        // User Management is a separate database from ChatDb. Existing
        // conversations can still be rendered from the conversation response
        // when the directory database is temporarily unavailable.
        console.warn("[chat] user directory load failed; continuing with conversations", buddyResult.reason);
      }

      const persistedSettings = unwrapEnvelope<Record<string, any>>(settingsResponse);

      // desktopNotifications is owned by this hook now, not ChatSidebar.
      if (typeof persistedSettings.desktopNotifications === "boolean") {
        setDesktopNotifications(persistedSettings.desktopNotifications);
        setChatNotificationsEnabled(persistedSettings.desktopNotifications);
      }

      if (typeof persistedSettings.mentionNotifications === "boolean") {
        setMentionNotifications(persistedSettings.mentionNotifications);
        localStorage.setItem(
          "chat_mention_notifications",
          String(persistedSettings.mentionNotifications),
        );
      }

      if (Array.isArray(persistedSettings.mutedChatIds)) {
        setMutedChatIds(persistedSettings.mutedChatIds.map(String));
      }

      const blockedUsers = Array.isArray(persistedSettings.blockedUsers)
        ? persistedSettings.blockedUsers
        : [];
      const blockedIdsFromUsers = blockedUsers
        .map((user: ChatRecord) => String(getBuddySendId(user) || user?.id || "").trim())
        .filter(Boolean);
      if (blockedIdsFromUsers.length > 0 || Array.isArray(persistedSettings.blockedUserIds)) {
        setBlockedUserIds(
          blockedIdsFromUsers.length > 0
            ? blockedIdsFromUsers
            : persistedSettings.blockedUserIds.map(String),
        );
      }

      const chatConversations: ChatRecord[] = dedupeConversationRecords(channelResponse.data);
      setConversationCursor(nextConversationCursor(channelResponse.pagination));

      const otherConversations = chatConversations.filter(
        (conversation) => !isSelfConversation(conversation),
      );

      const chatUsers: ChatRecord[] = buddyResponse
        ? (getArrayPayload(buddyResponse) as ChatRecord[])
        : [];

      if (buddyResponse) {
        initialChatUsersRef.current = chatUsers;
        if (!latestUserSearchRef.current) setBuddies(chatUsers);
      }
      // The initial conversation request can have started before a first
      // direct message is accepted. Do not let that stale response remove the
      // locally reconciled conversation from the sidebar. Once the server
      // returns the same persisted key, the local marker is cleared.
      const serverConversationKeys = new Set(
        chatConversations.map(getConversationKey).filter(Boolean),
      );
      setChannels((previous: ChatRecord[]) => {
        const localPendingConversations = previous.filter((conversation) => {
          if (conversation?.__localOnly !== true) return false;
          const key = getConversationKey(conversation);
          return Boolean(key) && !serverConversationKeys.has(key);
        });

        return dedupeConversationRecords([
          ...chatConversations,
          ...localPendingConversations,
        ]).map((conversation) => {
          if (!serverConversationKeys.has(getConversationKey(conversation))) {
            return conversation;
          }

          const hydratedConversation = { ...conversation };
          delete hydratedConversation.__localOnly;
          return hydratedConversation;
        });
      });

      const statusPayload = unwrapEnvelope<Record<string, any>>(statusResponse);
      const backendUser = statusPayload.user || statusPayload;

      const serverPresence = normalizePresence(backendUser?.presence || backendUser?.status);
      const serverPreference = normalizePresence(
        backendUser?.preferredStatus || backendUser?.preferred_status || serverPresence,
      );
      // The server owns the persisted preference. While the socket is offline,
      // show that preference; once connected, show the actual live presence.
      const restoredPresence = serverPresence === "offline" ? serverPreference : serverPresence;

      setCurrentStatus(restoredPresence);
      // Keep the root MIS notification listener on the same presence policy
      // when the user leaves the Chat page. The chat page still owns the
      // authoritative API update; this value is only the local policy cache.
      localStorage.setItem("chat_presence", restoredPresence);

      if (backendUser) {
        setProfileUser((prev: ChatRecord | null) => {
          const backendImage = getImageUrl(backendUser);
          const previousImage = getImageUrl(prev);
          const storedImage = getImageUrl(getStoredUser() as ChatRecord | null);
          // User Management is authoritative. If the chat identity has not been
          // refreshed yet, do not overwrite a valid persisted profile with null.
          const resolvedImage = backendImage || previousImage || storedImage;
          const nextUser = {
            ...(getStoredUser() || {}),
            ...(prev || {}),
            ...backendUser,
            profileImage: resolvedImage || null,
            imageUrl: resolvedImage,
          };
          localStorage.setItem("user", JSON.stringify(nextUser));
          return nextUser;
        });
      } else {
        const tokenUser = getStoredUser();
        if (tokenUser) {
          localStorage.setItem("user", JSON.stringify(tokenUser));
          setProfileUser(tokenUser);
        }
      }

      if (id) {
        const decodedId = decodeURIComponent(id);
        const directConversation = otherConversations.find(
          (conversation) =>
            String(conversation?.chat_id || conversation?.chatId || conversation?.id || "") ===
              decodedId &&
            (conversation?.isDirect ||
              conversation?.type === "direct" ||
              conversation?.conversationType === "direct"),
        );
        const conversationPeer = directConversation?.participants?.find(
          (participant: ChatRecord) => !isCurrentUserRecord(participant),
        );
        const buddyFromConversation = chatUsers.find(
          (item) =>
            conversationPeer &&
            [
              item?.id,
              item?.userId,
              item?.user_id,
              item?.appUserId,
              item?.app_user_id,
              item?.username,
              item?.email,
              item?.email_id,
            ]
              .filter(Boolean)
              .some((value) =>
                [
                  conversationPeer?.id,
                  conversationPeer?.userId,
                  conversationPeer?.user_id,
                  conversationPeer?.appUserId,
                  conversationPeer?.app_user_id,
                  conversationPeer?.username,
                  conversationPeer?.email,
                  conversationPeer?.email_id,
                ]
                  .filter(Boolean)
                  .some((peerValue) => String(value) === String(peerValue)),
              ),
        );

        const buddy =
          chatUsers.find((item) =>
            [getBuddySendId(item), getBuddyEmail(item)].some(
              (value) => String(value) === decodedId,
            ),
          ) ||
          buddyFromConversation ||
          conversationPeer;

        const channel = otherConversations.find((item) => getChannelId(item) === decodedId);

        if (buddy) {
          const matchedConversation =
            directConversation ||
            otherConversations.find(
              (conversation) =>
                Array.isArray(conversation?.participants) &&
                conversation.participants.some(
                  (participant) =>
                    String(getBuddySendId(participant)) === String(getBuddySendId(buddy)) ||
                    String(getBuddyEmail(participant)).toLowerCase() ===
                      String(getBuddyEmail(buddy)).toLowerCase(),
                ),
            );

          const conversationParticipant = matchedConversation?.participants?.find(
            (participant: ChatRecord) => !isCurrentUserRecord(participant),
          );
          const conversationSender =
            matchedConversation?.lastMessage?.sender || matchedConversation?.last_message?.sender;

          const resolvedName = [
            conversationParticipant,
            conversationSender,
            buddyFromConversation,
            buddy,
          ]
            .map((candidate) => getBuddyName(candidate))
            .find((name) => name && !/^(chat\s*user|chatuser)$/i.test(name));

          const resolvedBuddy = resolvedName
            ? { ...buddy, name: resolvedName, display_name: resolvedName }
            : buddy;

          setSelectedChat({
            type: "person",
            source: "local",
            id: getBuddySendId(resolvedBuddy),
            peerUserId: getBuddySendId(resolvedBuddy),
            chatId:
              buddy?.directConversationId ||
              buddy?.chat_id ||
              buddy?.chatId ||
              matchedConversation?.chat_id ||
              matchedConversation?.chatId ||
              matchedConversation?.id ||
              null,
            title: getBuddyName(resolvedBuddy),
            subtitle: getBuddyEmail(resolvedBuddy),
            imageUrl: getImageUrl(resolvedBuddy),
            currentUserId,
            currentUserEmail,
            raw: resolvedBuddy,
          });
          setTab("conversations");
        } else if (channel) {
          const restoredChannelId = getChannelId(channel);

          setSelectedChat({
            type: "channel",
            source: "local",
            id: restoredChannelId,
            title: getChannelName(channel),
            subtitle: restoredChannelId,
            imageUrl: getImageUrl(channel),
            currentUserId,
            currentUserEmail,
            raw: channel,
          });

          setChannels((previousChannels: ChatRecord[]) =>
            previousChannels.map((conversation: ChatRecord) =>
              String(getChannelId(conversation)) === String(restoredChannelId)
                ? { ...conversation, unreadCount: 0, unread_count: 0 }
                : conversation,
            ),
          );
          setTab("conversations");
        }
      }
    } catch (error) {
      if (refreshId === conversationRefreshRef.current) setLoadError(normalizeChatError(error));
    } finally {
      if (refreshId === conversationRefreshRef.current) {
        conversationsLoadingRef.current = false;
        setLoading(false);
      }
    }
  }, [
    currentUserEmail,
    currentUserId,
    id,
    isCurrentUserRecord,
    isSelfConversation,
    setBlockedUserIds,
    setBuddies,
    setChannels,
    setCurrentStatus,
    setLoadError,
    setLoading,
    setMentionNotifications,
    setMutedChatIds,
    setProfileUser,
    setSelectedChat,
    setTab,
  ]);

  const loadMoreConversations = useCallback(async () => {
    if (conversationsLoadingRef.current || !conversationCursor) return;

    const refreshId = conversationRefreshRef.current;
    conversationsLoadingRef.current = true;
    setConversationsLoading(true);
    setLoadError("");

    try {
      const response = await getChatConversationsService({ before: conversationCursor });
      if (refreshId !== conversationRefreshRef.current) return;

      setChannels((previous: ChatRecord[]) =>
        dedupeConversationRecords([...previous, ...response.data]),
      );
      setConversationCursor(nextConversationCursor(response.pagination));
    } catch (error) {
      if (refreshId === conversationRefreshRef.current) setLoadError(normalizeChatError(error));
    } finally {
      if (refreshId === conversationRefreshRef.current) {
        conversationsLoadingRef.current = false;
        setConversationsLoading(false);
      }
    }
  }, [conversationCursor, setChannels, setLoadError]);

  const searchChatUsers = useCallback(
    async (search: string) => {
      const query = search.trim();
      const requestId = ++userSearchRequestRef.current;
      latestUserSearchRef.current = query;

      if (!query) {
        setUserSearchLoading(false);
        setBuddies(initialChatUsersRef.current);
        return;
      }

      setUserSearchLoading(true);
      try {
        const response: any = await getChatUsersService({
          excludeSelf: true,
          search: query,
          limit: 50,
        });
        const chatUsers: ChatRecord[] = getArrayPayload(response) as ChatRecord[];

        // A slower response for an older term must never replace the current
        // search results.
        if (requestId !== userSearchRequestRef.current || latestUserSearchRef.current !== query) {
          return;
        }

        setBuddies(chatUsers);
      } finally {
        if (requestId === userSearchRequestRef.current) setUserSearchLoading(false);
      }
    },
    [setBuddies],
  );

  return {
    fetchChatData,
    loadMoreConversations,
    searchChatUsers,
    loadDirectChatHistory,
    loadChannelHistory,
    conversationsHasMore: Boolean(conversationCursor),
    conversationsLoading,
    desktopNotifications,
    setDesktopNotifications,
    userSearchLoading,
  };
}
