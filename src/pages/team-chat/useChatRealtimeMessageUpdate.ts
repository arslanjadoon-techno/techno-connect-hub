import { useCallback } from "react";
import { normalizeRealtimeMessage, resolveLocalChatKey } from "./chatMessageNormalization";
import { getCachedChatMessages, saveCachedChatMessages } from "./chatMessageIndexedDb";
import { mergeChatMessages } from "./chatMessageState";
import { getChatStateKeys, updateConversationPreview } from "./chatConversationKeys";
import { getRealtimeConversationId, getRealtimeMessage } from "./chatRealtimePayload";
import { CHAT_MESSAGE_DELETED_EVENT } from "./chatHealper";

export function useChatRealtimeMessageUpdate({
  channels,
  buddies,
  currentUserId,
  selectedChat,
  setMessagesByChat,
  setChannels,
}: any) {
  return useCallback(
    (payload: any = {}) => {
      // Accept both wrapped notifications and raw message DTOs from realtime
      // producers during deployments and system-message fanout.
      const message = getRealtimeMessage(payload);
      const chatId = getRealtimeConversationId(payload, message);

      if (!chatId || !message) return;

      const localKey = resolveLocalChatKey({ chatId, channels, buddies, currentUserId });
      const normalizedMessage = normalizeRealtimeMessage(message, {
        ...(selectedChat || {}),
        id: localKey || selectedChat?.id || chatId,
        currentUserId,
      });

      if (!normalizedMessage) return;

      const deletedAt = normalizedMessage.deletedAt ?? normalizedMessage.deleted_at;
      if (deletedAt && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(CHAT_MESSAGE_DELETED_EVENT, { detail: payload }));
      }

      const stateKeys = Array.from(
        new Set([localKey, chatId, ...getChatStateKeys(selectedChat)].filter(Boolean).map(String)),
      );

      setMessagesByChat((previous: Record<string, any[]>) => {
        const next = { ...previous };
        stateKeys.forEach((key) => {
          const current = previous[key] || [];
          // message:updated contains the authoritative message, including its
          // complete reaction list. Merge it even when one local alias bucket
          // has not been populated yet; this is common for direct chats.
          next[key] = mergeChatMessages(current, [normalizedMessage]);
        });
        return next;
      });

      // The message update is already delivered to every participant. Keep the
      // sidebar correct even when the separate conversation update is delayed
      // or lost during a reconnect. updateConversationPreview ignores this
      // event when a newer message is already the sidebar preview.
      if (deletedAt) {
        setChannels((previous: any[]) =>
          updateConversationPreview(previous, {
            chatId,
            message: normalizedMessage,
          }),
        );
      }

      // A delete/edit can arrive through realtime while this client is not
      // viewing the conversation. Persist the server update so reopening the
      // chat does not restore stale IndexedDB content.
      void Promise.all(
        stateKeys.map(async (key) => {
          const cached = await getCachedChatMessages(key);
          if (cached.length === 0) return;

          const updated = mergeChatMessages(cached, [normalizedMessage]);

          const ordered = mergeChatMessages(updated);
          if (ordered.some((item, index) => item !== cached[index])) {
            await saveCachedChatMessages(key, ordered);
          }
        }),
      ).catch((error) => {
        console.warn("Could not update cached chat message", error);
      });
    },
    [buddies, channels, currentUserId, selectedChat, setChannels, setMessagesByChat],
  );
}
