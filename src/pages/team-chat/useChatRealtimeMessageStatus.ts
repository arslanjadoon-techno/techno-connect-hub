import { useCallback } from "react";
import { rememberReceiptStatus, resolveReceiptStatus, receiptStatusRank } from "./chatReceiptStatus";
import { updatePendingChatSend } from "./chatMessageIndexedDb";

type ChatRecord = Record<string, any>;

export function useChatRealtimeMessageStatus({ setSendError }: { setSendError: (error: string) => void }) {
  const updateStatus = useCallback(
    (payload: ChatRecord = {}) => {
      const event =
        payload?.message && typeof payload.message === "object"
          ? payload.message
          : payload?.data && typeof payload.data === "object"
            ? payload.data
            : payload;
      const clientMessageId = String(
        payload.clientMessageId ||
          payload.client_message_id ||
          event.clientMessageId ||
          event.client_message_id ||
          "",
      );
      if (!clientMessageId) return;

      const status = String(payload.status || event.status || "").toLowerCase();
      const failed = status === "failed" || Boolean(payload.error || event.error);
      const errorMessage = payload.error || event.error || "Message could not be saved.";
      const serverMessageId = String(
        payload.messageId ||
          payload.message_id ||
          event.messageId ||
          event.message_id ||
          event.id ||
          "",
      );
      if (failed && receiptStatusRank(resolveReceiptStatus(serverMessageId, clientMessageId, ""))) return;
      rememberReceiptStatus([clientMessageId, serverMessageId], failed ? "failed" : "sent");

      void updatePendingChatSend(clientMessageId, {
        status: failed ? "failed" : "accepted",
        ...(serverMessageId ? { serverMessageId } : {}),
        error: failed ? errorMessage : undefined,
        unknownOutcome: false,
        nextRetryAt: undefined,
      }).catch(() => {
        // SignalR status handling must not fail because local persistence is unavailable.
      });

      if (failed) setSendError(errorMessage);
    },
    [setSendError],
  );

  return { handleMessageAccepted: updateStatus, handleMessageFailed: updateStatus };
}
