import { useCallback } from "react";
import { rememberReceiptStatus } from "./chatReceiptStatus";

const deliveryStatusRank = (status: unknown): number => {
  switch (String(status || "").toLowerCase()) {
    case "seen":
    case "read":
      return 3;
    case "delivered":
      return 2;
    case "sent":
      return 1;
    default:
      return 0;
  }
};

export function useChatRealtimeMessageDelivered({
  setMessagesByChat,
  setChannels,
  setBuddies,
}: any) {
  return useCallback(
    (payload: any = {}) => {
      const event =
        payload?.data && typeof payload.data === "object" && !Array.isArray(payload.data)
          ? payload.data
          : payload;
      const chatId = event.chatId ?? event.chat_id ?? event.conversationId ?? event.conversation_id;
      const messageId = event.messageId ?? event.message_id ?? event.id;
      const clientMessageId = event.clientMessageId ?? event.client_message_id;
      const status =
        event.allDelivered === false ? "sent" : String(event.status || "delivered").toLowerCase();
      if (!chatId || (!messageId && !clientMessageId)) return;
      rememberReceiptStatus([messageId, clientMessageId], status);

      setMessagesByChat((previous: Record<string, any[]>) => {
        const next = { ...previous };
        let updated = false;

        // History can be indexed by conversation id and by the local
        // buddy/channel id. Update every matching copy so a receipt cannot be
        // lost because the server and UI used different chat keys.
        Object.keys(next).forEach((key) => {
          const messages = next[key];
          if (!Array.isArray(messages)) return;

          const mapped = messages.map((message) => {
            const storedMessageId = message.id ?? message.message_id ?? message.messageId;
            const storedClientMessageId =
              message.clientMessageId ??
              message.client_message_id;
            const matchesCanonicalId = String(storedMessageId) === String(messageId);
            const matchesClientId =
              clientMessageId && String(storedClientMessageId) === String(clientMessageId);
            const currentStatus = String(message.deliveryStatus || message.delivery_status || "").toLowerCase();
            const stalePartialDelivery =
              status === "sent" && ["delivered", "seen", "read"].includes(currentStatus);

            if (
              (!matchesCanonicalId && !matchesClientId) ||
              stalePartialDelivery ||
              deliveryStatusRank(currentStatus) >= deliveryStatusRank(status) ||
              ["seen", "read"].includes(currentStatus) ||
              status === "read" ||
              status === "seen"
            ) {
              return message;
            }

            updated = true;
            return { ...message, deliveryStatus: status };
          });

          next[key] = mapped;
        });

        return updated ? next : previous;
      });

      const updateSidebarPreview = (record: any, changed: { value: boolean }) => {
        const lastMessage = record?.lastMessage || record?.last_message;
        if (!lastMessage) return record;

        const storedMessageId = lastMessage.id ?? lastMessage.message_id ?? lastMessage.messageId;
        const storedClientMessageId =
          lastMessage.clientMessageId ?? lastMessage.client_message_id;
        const matchesCanonicalId = String(storedMessageId) === String(messageId);
        const matchesClientId =
          clientMessageId && String(storedClientMessageId) === String(clientMessageId);
        if (!matchesCanonicalId && !matchesClientId) return record;

        const currentStatus = String(
          lastMessage.deliveryStatus ||
            lastMessage.delivery_status ||
            lastMessage.status ||
            record.deliveryStatus ||
            record.delivery_state ||
            "",
        ).toLowerCase();
        if (deliveryStatusRank(currentStatus) >= deliveryStatusRank(status)) return record;

        const updatedMessage = {
          ...lastMessage,
          deliveryStatus: status,
          delivery_status: status,
        };
        changed.value = true;
        return {
          ...record,
          lastMessage: updatedMessage,
          last_message: updatedMessage,
          deliveryStatus: status,
          delivery_state: status,
        };
      };

      const updateSidebar = (previous: any[]) => {
        const changed = { value: false };
        const next = previous.map((record) => updateSidebarPreview(record, changed));
        return changed.value ? next : previous;
      };

      setChannels?.(updateSidebar);
      setBuddies?.(updateSidebar);
    },
    [setBuddies, setChannels, setMessagesByChat],
  );
}
