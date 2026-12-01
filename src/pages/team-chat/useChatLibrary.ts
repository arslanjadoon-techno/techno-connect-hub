import { useEffect } from "react";
import {
  getChatMessagesService,
  searchChatMessagesService,
} from "@/services/Team-chat/chat.service";
import {
  normalizeChatMessages,
  unwrapChatMessagesResponse,
} from "./chatMessageNormalization";
import { getConversationRecordId } from "./chatConversationKeys";

type ChatRecord = Record<string, any>;

const isCallHistoryMessage = (message: ChatRecord) =>
  message.metadata?.kind === "call_history" || Boolean(message.callHistory);

const loadConversationCallHistory = async (
  conversations: ChatRecord[],
  currentUserId: string,
): Promise<ChatRecord[]> => {
  const conversationIds = Array.from(
    new Set(
      conversations
        .map((conversation) => getConversationRecordId(conversation))
        .filter(Boolean)
        .map(String),
    ),
  );
  const messages: ChatRecord[] = [];
  let nextIndex = 0;

  const worker = async () => {
    while (nextIndex < conversationIds.length) {
      const conversationId = conversationIds[nextIndex++];
      if (!conversationId) continue;

      try {
        const response = await getChatMessagesService(conversationId, { limit: 100 });
        const normalized = normalizeChatMessages(unwrapChatMessagesResponse(response), {
          currentUserId,
        });

        normalized
          .filter(isCallHistoryMessage)
          .forEach((message) => {
            messages.push({
              ...message,
              // The conversation was the source of truth for this request. Keep
              // it as a fallback even when an older payload omits ConversationId.
              chatId: message.chatId || conversationId,
              chat_id: message.chat_id || conversationId,
            });
          });
      } catch (error) {
        // A stale conversation must not hide call history from every other
        // conversation the current user can still access.
        console.warn("[Chat library] Unable to load call history", {
          conversationId,
          error,
        });
      }
    }
  };

  await Promise.all(
    Array.from({ length: Math.min(4, conversationIds.length) }, () => worker()),
  );

  return messages;
};

export function useChatLibrary({
  bodyView,
  conversations = [],
  conversationsError = "",
  conversationsLoading = false,
  currentUserId,
  setLibraryLoading,
  setLibraryError,
  setLibraryMessages,
}: any) {
  useEffect(() => {
    if (bodyView !== "calls" && bodyView !== "media") return undefined;
    let cancelled = false;
    setLibraryLoading(true);
    setLibraryError("");

    if (bodyView === "calls") {
      if (!conversations.length) {
        if (conversationsError) {
          setLibraryError(conversationsError);
          setLibraryLoading(false);
        } else if (!conversationsLoading) {
          setLibraryMessages([]);
          setLibraryLoading(false);
        }
        return undefined;
      }

      const loadCalls = async () => {
        try {
          const callMessages = await loadConversationCallHistory(
            conversations,
            String(currentUserId || ""),
          );
          if (!cancelled) setLibraryMessages(callMessages);
        } catch (error) {
          if (!cancelled) {
            setLibraryError(
              error instanceof Error ? error.message : "Unable to load call history.",
            );
          }
        } finally {
          if (!cancelled) setLibraryLoading(false);
        }
      };

      void loadCalls();

      return () => {
        cancelled = true;
      };
    }

    // Load all messages for the media page. The backend's `type=media`
    // filter returns only messages with attachments, which excludes messages
    // containing plain URLs from the Links tab.
    const params = bodyView === "media" ? { limit: 100 } : { type: bodyView, limit: 100 };
    searchChatMessagesService(params)
      .then((response: any) => {
        if (cancelled) return;
        const messages = unwrapChatMessagesResponse(response);
        setLibraryMessages(normalizeChatMessages(messages, { currentUserId }));
      })
      .catch((error) => {
        if (!cancelled)
          setLibraryError(error instanceof Error ? error.message : "Unable to load chat library.");
      })
      .finally(() => {
        if (!cancelled) setLibraryLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [
    bodyView,
    conversations,
    conversationsError,
    conversationsLoading,
    currentUserId,
    setLibraryError,
    setLibraryLoading,
    setLibraryMessages,
  ]);
}
