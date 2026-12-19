import { useCallback, useSyncExternalStore } from "react";
import type { ChatRecord } from "./chatHealper";

type ReceiptStatus = "sent" | "delivered" | "seen" | "failed";
type Listener = () => void;

const receiptStates = new Map<string, ReceiptStatus>();
const listeners = new Map<string, Set<Listener>>();
const MAX_RECEIPT_STATES = 10_000;

export const receiptStatusRank = (status: unknown): number => {
  switch (String(status || "").toLowerCase()) {
    case "seen":
    case "read":
      return 3;
    case "delivered":
      return 2;
    case "accepted":
    case "sent":
      return 1;
    default:
      return 0;
  }
};

export const rememberReceiptStatus = (
  identifiers: Array<string | number | null | undefined>,
  status: unknown,
): void => {
  const rank = receiptStatusRank(status);
  if (!rank && status !== "failed") return;
  const value = rank === 3 ? "seen" : rank === 2 ? "delivered" : rank === 1 ? "sent" : "failed";
  for (const id of identifiers) {
    const key = String(id ?? "").trim();
    if (!key || (receiptStates.has(key) && receiptStatusRank(receiptStates.get(key)) >= rank)) continue;
    receiptStates.delete(key);
    receiptStates.set(key, value);
    listeners.get(key)?.forEach((listener) => listener());
  }
  while (receiptStates.size > MAX_RECEIPT_STATES) {
    const oldest = receiptStates.keys().next().value;
    if (oldest === undefined) break;
    receiptStates.delete(oldest);
  }
};

export const subscribeToReceipt = (key: string, listener: Listener) => {
  if (!key) return () => {};
  const subscribers = listeners.get(key) ?? new Set<Listener>();
  subscribers.add(listener);
  listeners.set(key, subscribers);
  return () => {
    subscribers.delete(listener);
    if (!subscribers.size) listeners.delete(key);
  };
};

export const resolveReceiptStatus = (id: string, clientId: string, initial: string) => {
  let status = initial.toLowerCase();
  for (const key of [id, clientId]) {
    const remembered = receiptStates.get(key);
    if (remembered && (receiptStatusRank(remembered) > receiptStatusRank(status) ||
        (remembered === "failed" && ["pending", "sending"].includes(status)))) status = remembered;
  }
  return status === "seen" ? "read" : status === "accepted" ? "sent" : status;
};

export function useReceiptStatus(message: ChatRecord | undefined, initial: string) {
  const id = String(message?.id ?? message?.messageId ?? message?.message_id ?? "");
  const clientId = String(message?.clientMessageId ?? message?.client_message_id ?? "");
  const subscribe = useCallback(
    (notify: Listener) => {
      const offId = subscribeToReceipt(id, notify);
      const offClient = subscribeToReceipt(clientId === id ? "" : clientId, notify);
      return () => {
        offId();
        offClient();
      };
    },
    [id, clientId],
  );
  const snapshot = () => resolveReceiptStatus(id, clientId, initial);
  return useSyncExternalStore(subscribe, snapshot, () => initial);
}

export const applyRememberedReceiptStatus = <T extends ChatRecord>(message: T): T => {
  if (message.direction === "inbound") return message;
  const current = String(message.deliveryStatus || message.delivery_status || message.sendState || "");
  const status = resolveReceiptStatus(
    String(message.id ?? message.messageId ?? message.message_id ?? ""),
    String(message.clientMessageId ?? message.client_message_id ?? ""),
    current,
  );
  return receiptStatusRank(status) > receiptStatusRank(current)
    ? { ...message, deliveryStatus: status }
    : message;
};

export function handleMessageDelivered(payload: ChatRecord = {}) {
  const event = payload.data ?? payload;
  if (!(event.chatId ?? event.chat_id ?? event.conversationId ?? event.conversation_id)) return;
  if (event.allDelivered === false || (event.status && event.status !== "delivered")) return;
  rememberReceiptStatus(
    [event.messageId ?? event.message_id ?? event.id, event.clientMessageId ?? event.client_message_id],
    "delivered",
  );
}

export function handleMessagesRead(payload: ChatRecord = {}) {
  const event = payload.data ?? payload;
  if (!(event.chatId ?? event.chat_id ?? event.conversationId ?? event.conversation_id)) return;
  const ids = event.messageIds ?? event.message_ids;
  if (!Array.isArray(ids) || !(event.readAt || event.read_at || event.status === "read")) return;
  // Only the server knows which messages have been read by every original recipient.
  rememberReceiptStatus(ids, "read");
}
