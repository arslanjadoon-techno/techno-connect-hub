import { useEffect, useMemo, useRef } from "react";
import {
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  getChannelId,
  getChannelName,
  getImageUrl,
} from "./chatHealper";
import { getConversationRecordId } from "./chatConversationKeys";

type ChatRecord = Record<string, any>;

type ChatLifecycleOptions = {
  conversationItems: ChatRecord[];
  currentUserEmail: string;
  currentUserId: string;
  fetchChatData: () => Promise<unknown>;
  searchChatUsers: (search: string) => Promise<unknown>;
  initialFetchStartedRef: { current: boolean };
  loadChannelHistory: (chat: ChatRecord) => Promise<unknown>;
  loadDirectChatHistory: (chat: ChatRecord) => Promise<unknown>;
  loadedChatHistoryRef: { current: Set<string> };
  routeChatId?: string;
  searchTerm: string;
  selectedChat: ChatRecord | null;
  setEditingMessage: (value: ChatRecord | null) => void;
  setPendingFiles: (value: File[]) => void;
  setReplyToMessage: (value: ChatRecord | null) => void;
  setSelectedChat: (value: ChatRecord) => void;
};

export function useChatLifecycle({
  conversationItems,
  currentUserEmail,
  currentUserId,
  fetchChatData,
  searchChatUsers,
  initialFetchStartedRef,
  loadChannelHistory,
  loadDirectChatHistory,
  loadedChatHistoryRef,
  routeChatId,
  searchTerm,
  selectedChat,
  setEditingMessage,
  setPendingFiles,
  setReplyToMessage,
  setSelectedChat,
}: ChatLifecycleOptions) {
  const previousRouteChatIdRef = useRef<string | undefined>(undefined);
  const historySelectedChatRef = useRef(selectedChat);
  historySelectedChatRef.current = selectedChat;
  const historyChatId = String(selectedChat?.id ?? "");
  const historyConversationId = String(selectedChat?.chatId ?? "");
  const historyChatType = String(selectedChat?.type ?? "");

  useEffect(() => {
    const normalizedRouteChatId = routeChatId ? String(routeChatId) : "";
    const previousRouteChatId = previousRouteChatIdRef.current;
    previousRouteChatIdRef.current = normalizedRouteChatId;

    if (initialFetchStartedRef.current) {
      if (previousRouteChatId === normalizedRouteChatId || !normalizedRouteChatId) return;

      // Selecting a row already updates selectedChat before navigation. In
      // that case the route is only reflecting the current in-memory chat;
      // refetching every sidebar, status, and settings endpoint makes the
      // conversation appear to refresh on each click.
      const selectedRouteChatId =
        selectedChat?.type === "person"
          ? selectedChat.chatId || selectedChat.raw?.chatId || selectedChat.raw?.chat_id
          : selectedChat?.id || selectedChat?.chatId;
      if (
        selectedRouteChatId &&
        String(selectedRouteChatId) === normalizedRouteChatId
      ) {
        return;
      }

      // Notification deep links can select a conversation already loaded for
      // the sidebar without refreshing the complete conversation list.
      const existingConversation =
        conversationItems.find(
          (item) => getConversationRecordId(item) === normalizedRouteChatId,
        ) ||
        conversationItems.find(
          (item) =>
            item.__conversationType === "person" &&
            String(getBuddySendId(item)) === normalizedRouteChatId,
        );

      if (existingConversation?.__conversationType === "person") {
        const peerId = getBuddySendId(existingConversation);
        if (peerId) {
          loadedChatHistoryRef.current.delete(String(peerId));
          setSelectedChat({
            type: "person",
            source: "local",
            id: peerId,
            peerUserId: peerId,
            chatId: getConversationRecordId(existingConversation) || null,
            title: getBuddyName(existingConversation),
            subtitle: getBuddyEmail(existingConversation),
            imageUrl: getImageUrl(existingConversation),
            currentUserId,
            currentUserEmail,
            raw: existingConversation,
          });
          return;
        }
      }

      if (existingConversation?.__conversationType === "channel") {
        const channelId = getChannelId(existingConversation);
        if (channelId) {
          loadedChatHistoryRef.current.delete(String(channelId));
          setSelectedChat({
            type: "channel",
            source: "local",
            id: channelId,
            title: getChannelName(existingConversation),
            subtitle: channelId,
            lastMessage: existingConversation.lastMessage || existingConversation.last_message,
            participants: existingConversation.participants || existingConversation.members || [],
            imageUrl: getImageUrl(existingConversation),
            currentUserId,
            currentUserEmail,
            raw: existingConversation,
          });
          return;
        }
      }

      void fetchChatData();
      return;
    }

    initialFetchStartedRef.current = true;
    void fetchChatData();
  }, [
    conversationItems,
    currentUserEmail,
    currentUserId,
    fetchChatData,
    initialFetchStartedRef,
    loadedChatHistoryRef,
    routeChatId,
    selectedChat,
    setSelectedChat,
  ]);

  useEffect(() => {
    const query = searchTerm.trim();
    const timer = window.setTimeout(
      () => {
        searchChatUsers(query).catch(() => {
          // Keep the previous list visible when a search request fails.
        });
      },
      query ? 250 : 0,
    );

    return () => window.clearTimeout(timer);
  }, [searchChatUsers, searchTerm]);

  useEffect(() => {
    const chat = historySelectedChatRef.current;
    if (!chat) return;
    if (
      historyChatType === "person" &&
      historyChatId &&
      !loadedChatHistoryRef.current.has(historyChatId)
    ) {
      loadDirectChatHistory(chat);
    }
  }, [
    historyChatId,
    historyChatType,
    historyConversationId,
    loadDirectChatHistory,
    loadedChatHistoryRef,
  ]);

  useEffect(() => {
    const chat = historySelectedChatRef.current;
    if (!chat) return;
    if (
      historyChatType === "channel" &&
      historyChatId &&
      !loadedChatHistoryRef.current.has(historyChatId)
    ) {
      loadChannelHistory(chat);
    }
  }, [historyChatId, historyChatType, loadChannelHistory, loadedChatHistoryRef]);

  useEffect(() => {
    setPendingFiles([]);
    setReplyToMessage(null);
    setEditingMessage(null);
  }, [selectedChat?.id, setEditingMessage, setPendingFiles, setReplyToMessage]);

  const filteredItems = useMemo(() => {
    const term = searchTerm.trim().toLowerCase();

    return conversationItems.filter((item) => {
      const isChannel = item.__conversationType === "channel";
      const name = String(isChannel ? getChannelName(item) : getBuddyName(item));
      const secondary = String(isChannel ? getChannelId(item) : getBuddyEmail(item));
      return !term || name.toLowerCase().includes(term) || secondary.toLowerCase().includes(term);
    });
  }, [conversationItems, searchTerm]);

  return { filteredItems };
}
