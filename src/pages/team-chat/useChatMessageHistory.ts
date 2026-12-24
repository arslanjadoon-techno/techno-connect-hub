import { useCallback } from "react";
import { getChatMessagesService } from "@/services/Team-chat/chat.service";
import { normalizeChatMessages, unwrapChatMessagesResponse } from "./chatMessageNormalization";
import { areChatMessagesSame, mergeChatMessages } from "./chatMessageState";
import { getCachedChatMessages, saveCachedChatMessages } from "./chatMessageIndexedDb";

type ChatMessage = Record<string, any>;
type ChatMessageMap = Record<string, ChatMessage[]>;

type UseChatMessageHistoryProps = {
  selectedChat: ChatMessage | null;
  setMessagesByChat: React.Dispatch<React.SetStateAction<ChatMessageMap>>;
  chatClearVersionsRef: React.RefObject<Map<string, number>>;
};

export function useChatMessageHistory({
  selectedChat,
  setMessagesByChat,
  chatClearVersionsRef,
}: UseChatMessageHistoryProps) {
  const refreshSelectedChatMessages = useCallback(
    async (chatId: string | number): Promise<void> => {
      const chat = selectedChat;

      if (chatId === undefined || chatId === null || String(chatId).trim() === "" || !chat) {
        console.warn("[ChatCache] History skipped: chat ID or selected chat is missing");
        return;
      }

      const primaryChatId = String(chat.id ?? chatId);
      const requestedChatId = String(chatId);
      const clearVersion = chatClearVersionsRef.current.get(primaryChatId) || 0;
      const wasCleared = () =>
        (chatClearVersionsRef.current.get(primaryChatId) || 0) !== clearVersion;
      const isGroupConversation = chat.type === "channel";

      // Group history is participant-scoped on the server. Never reintroduce an
      // older cached page after the API has applied the member's join cutoff.
      if (!isGroupConversation) {
        try {
          const cachedMessages = await getCachedChatMessages(primaryChatId);
          if (wasCleared()) return;

          if (cachedMessages.length > 0) {
            setMessagesByChat((prev) => {
              if (wasCleared()) return prev;
              const existing = mergeChatMessages(
                prev[primaryChatId] ?? [],
                prev[requestedChatId] ?? [],
              );

              const merged = mergeChatMessages(cachedMessages, existing);

              return {
                ...prev,
                [primaryChatId]: merged,
                [requestedChatId]: merged,
              };
            });
          }
        } catch (error) {
          // Cache failure must not prevent server history loading.
          console.error("[ChatCache] Failed to read IndexedDB:", error);
        }
      }

      // 2. Fetch the latest server history.
      try {
        const response = await getChatMessagesService(chatId);
        if (wasCleared()) return;

        const responseData = unwrapChatMessagesResponse(response);

        const normalizedMessages: ChatMessage[] = normalizeChatMessages(responseData, chat);

        // 3. Merge with the latest React state for direct chats only. Group state
        // must be replaced by the participant-filtered server page.
        setMessagesByChat((prev) => {
          if (wasCleared()) return prev;
          const existing = mergeChatMessages(
            prev[primaryChatId] ?? [],
            prev[requestedChatId] ?? [],
          );

          const merged = isGroupConversation
            ? mergeChatMessages(
                normalizedMessages.map((message) => {
                  const existingMessage = existing.find((candidate) =>
                    areChatMessagesSame(candidate, message),
                  );
                  return existingMessage
                    ? mergeChatMessages([existingMessage], [message])[0]
                    : message;
                }),
              )
            : mergeChatMessages(existing, normalizedMessages);

          return {
            ...prev,
            [primaryChatId]: merged,
            [requestedChatId]: merged,
          };
        });

        // 4. Persist the latest history.
        // Do not depend on React's state updater running synchronously.
        if (!isGroupConversation) {
          const latestCachedMessages = await getCachedChatMessages(primaryChatId);
          if (wasCleared()) return;
          const messagesToSave = mergeChatMessages(latestCachedMessages, normalizedMessages);
          const syncCursor = responseData?.pagination?.syncCursor;
          await saveCachedChatMessages(primaryChatId, messagesToSave, syncCursor);
        }
      } catch (error) {
        console.error("[ChatCache] Server history refresh failed:", error);
      }
    },
    [selectedChat, setMessagesByChat, chatClearVersionsRef],
  );

  return {
    refreshSelectedChatMessages,
  };
}
