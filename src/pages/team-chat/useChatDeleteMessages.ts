import { deleteConversationMessageService } from "@/services/Team-chat/chat.service";
import { normalizeChatError } from "./chatHealper";
import { normalizeRealtimeMessage } from "./chatMessageNormalization";
import {
  cancelPendingChatSend,
  deleteCachedChatMessage,
  markCachedChatMessageDeleted,
} from "./chatMessageIndexedDb";

type ChatRecord = Record<string, any>;

type ChatDeleteOptions = {
  currentUserId: string;
  messagesByChat: Record<string, ChatRecord[]>;
  requestConfirmation: (options: ChatRecord) => Promise<boolean>;
  selectedChat: ChatRecord | null;
  cancelPendingSend?: (clientMessageId: string) => Promise<void>;
  setMessagesByChat: (updater: any) => void;
  setSendError: (value: string) => void;
};

export function useChatDeleteMessages({
  currentUserId,
  messagesByChat,
  requestConfirmation,
  selectedChat,
  cancelPendingSend,
  setMessagesByChat,
  setSendError,
}: ChatDeleteOptions) {
  const handleDeleteMessages = async (messages: ChatRecord[] | ChatRecord = []) => {
    const messageList = Array.isArray(messages)
      ? messages
      : messages && typeof messages === "object"
        ? [messages]
        : [];
    if (!selectedChat || messageList.length === 0) return false;

    const chatId = selectedChat.type === "channel" ? selectedChat.id : selectedChat.chatId;
    const getPendingClientMessageId = (message: ChatRecord): string => {
      const clientMessageId = String(
        message?.clientMessageId ?? message?.client_message_id ?? "",
      ).trim();
      if (clientMessageId) return clientMessageId;

      const id = String(message?.id ?? "").trim();
      return id.toLowerCase().startsWith("client-") ? id : "";
    };
    const isPendingMessage = (message: ChatRecord): boolean => {
      const messageId = String(message?.id ?? "").toLowerCase();
      const hasServerMessageId = Boolean(messageId) && !messageId.startsWith("client-");
      const state = String(
        message?.deliveryStatus ??
          message?.delivery_status ??
          message?.sendState ??
          message?.send_state ??
          "",
      ).toLowerCase();
      return (
        !hasServerMessageId &&
        (Boolean(getPendingClientMessageId(message)) ||
          ["pending", "sending", "retrying", "failed", "cancelled"].includes(state) ||
          messageId.startsWith("client-"))
      );
    };
    const pendingClientMessageIds = messageList
      .filter(isPendingMessage)
      .map(getPendingClientMessageId)
      .filter(Boolean);
    const messageIds = messageList
      .filter((message) => !isPendingMessage(message))
      .map((message) => message?.id)
      .filter((messageId) => messageId !== null && messageId !== undefined && messageId !== "")
      .map(String);
    if (pendingClientMessageIds.length === 0 && (!chatId || messageIds.length === 0)) return false;

    const confirmed = await requestConfirmation({
      title: messageList.length === 1 ? "Delete message?" : "Delete messages?",
      message: `Delete ${messageList.length === 1 ? "this message" : `${messageList.length} messages`}? This cannot be undone.`,
      confirmLabel: "Delete",
    });
    if (!confirmed) return false;

    const keys = Array.from(
      new Set([selectedChat.id, selectedChat.chatId, chatId].filter(Boolean).map(String)),
    );
    const pendingIds = new Set(pendingClientMessageIds);

    if (pendingClientMessageIds.length > 0) {
      try {
        await Promise.all(
          pendingClientMessageIds.map((clientMessageId) =>
            cancelPendingSend
              ? cancelPendingSend(clientMessageId)
              : cancelPendingChatSend(clientMessageId),
          ),
        );
      } catch (error) {
        setSendError(normalizeChatError(error));
        return false;
      }

      setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
        const next = { ...previous };
        keys.forEach((key) => {
          next[key] = (previous[key] || []).filter((message) => {
            const id = String(message?.id ?? "");
            const clientMessageId = String(
              message?.clientMessageId ?? message?.client_message_id ?? "",
            );
            return !pendingIds.has(id) && !pendingIds.has(clientMessageId);
          });
        });
        return next;
      });

      await Promise.allSettled(
        keys.flatMap((key) =>
          pendingClientMessageIds.map((clientMessageId) =>
            deleteCachedChatMessage(key, clientMessageId),
          ),
        ),
      );
    }

    if (messageIds.length === 0) return true;

    if (!chatId) {
      setSendError("This sent message has no conversation ID.");
      return false;
    }
    const snapshots = new Map<string, ChatRecord[]>(
      keys.map((key) => [
        key,
        (messagesByChat[key] || []).filter((message) => {
          const id = String(message?.id ?? "");
          const clientMessageId = String(
            message?.clientMessageId ?? message?.client_message_id ?? "",
          );
          return !pendingIds.has(id) && !pendingIds.has(clientMessageId);
        }),
      ]),
    );
    setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
      const next = { ...previous };
      keys.forEach((key) => {
        const current = previous[key] || [];
        next[key] = current.map((message) =>
          messageIds.includes(String(message.id))
            ? {
                ...message,
                text: "This message was deleted",
                deletedAt: new Date().toISOString(),
                edited: false,
                sendState: "sent",
              }
            : message,
        );
      });
      return next;
    });

    try {
      const results = await Promise.allSettled(
        messageIds.map((messageId) => deleteConversationMessageService(chatId, messageId)),
      );
      const successfulIds = new Set<string>();
      const deletedById = new Map<string, ChatRecord>();
      const failedIds = new Set<string>();

      results.forEach((result, index) => {
        const messageId = messageIds[index];
        if (result.status === "rejected") {
          failedIds.add(messageId);
          return;
        }
        successfulIds.add(messageId);
        const response: any = result.value;
        const payload = response?.data?.data || response?.data || response;
        const deletedMessage = normalizeRealtimeMessage(payload, {
          ...selectedChat,
          currentUserId,
        });
        if (deletedMessage) deletedById.set(String(deletedMessage.id), deletedMessage);
      });

      if (successfulIds.size === 0) {
        throw (
          results.find((result) => result.status === "rejected")?.reason ||
          new Error("Messages could not be deleted")
        );
      }

      setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
        const next = { ...previous };
        keys.forEach((key) => {
          const original = snapshots.get(key) || [];
          next[key] = (previous[key] || []).map((message) => {
            const id = String(message.id);
            if (failedIds.has(id))
              return original.find((item) => String(item.id) === id) || message;
            if (!successfulIds.has(id)) return message;
            return deletedById.get(id) || message;
          });
        });
        return next;
      });

      // Keep the local history cache consistent with the successful server
      // delete by retaining a tombstone. Cache persistence must not turn a
      // successful delete into a failed chat action if IndexedDB is unavailable.
      const cacheResults = await Promise.allSettled(
        keys.flatMap((key) =>
          [...successfulIds].map((messageId) =>
            markCachedChatMessageDeleted(
              key,
              messageId,
              deletedById.get(messageId)?.deletedAt || new Date().toISOString(),
            ),
          ),
        ),
      );
      const failedCacheUpdates = cacheResults.filter((result) => result.status === "rejected");
      if (failedCacheUpdates.length > 0) {
        console.warn("Some deleted chat messages could not be removed from IndexedDB", {
          failedCount: failedCacheUpdates.length,
        });
      }

      if (failedIds.size > 0) {
        setSendError(`${failedIds.size} message(s) could not be deleted.`);
      }
      return true;
    } catch (error) {
      setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
        const next = { ...previous };
        keys.forEach((key) => {
          next[key] = snapshots.get(key) || previous[key] || [];
        });
        return next;
      });
      setSendError(normalizeChatError(error));
      return false;
    }
  };

  return handleDeleteMessages;
}
