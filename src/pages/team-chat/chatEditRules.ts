import { parseChatDate } from "./chatHealper";
import { getMessageServerId, type ChatRecord } from "./chatMessageState";

export const CHAT_MESSAGE_EDIT_WINDOW_MS = 5 * 60 * 1000;

const NOT_SENT_STATES = new Set(["pending", "sending", "retrying", "failed", "cancelled"]);

const getMessageState = (message: ChatRecord): string =>
  String(
    message.deliveryStatus ??
      message.delivery_status ??
      message.sendState ??
      message.send_state ??
      "",
  )
    .trim()
    .toLowerCase();

export const getChatMessageEditRestriction = (message: ChatRecord | null | undefined): string | null => {
  if (!message) return "This message cannot be edited.";

  const messageId = getMessageServerId(message);
  const state = getMessageState(message);
  if (!messageId || messageId.toLowerCase().startsWith("client-") || NOT_SENT_STATES.has(state)) {
    return "Wait until the message is sent before editing it.";
  }

  if (message.deletedAt || message.deleted_at) {
    return "Deleted messages cannot be edited.";
  }

  if (message.systemEventType || message.system_event_type) {
    return "Only text messages can be edited.";
  }

  if (Array.isArray(message.attachments) && message.attachments.length > 0) {
    return "Media messages cannot be edited.";
  }

  if (message.isInLastFive === false) {
    return "Only the five most recent messages can be edited.";
  }

  const sentAt = message.createdAt || message.created_at || message.sentAt || message.sent_at;
  const sentDate = parseChatDate(sentAt);
  const messageAge = Date.now() - sentDate.getTime();
  if (
    !Number.isFinite(messageAge) ||
    messageAge < 0 ||
    messageAge > CHAT_MESSAGE_EDIT_WINDOW_MS
  ) {
    return "Messages can only be edited within 5 minutes.";
  }

  return null;
};
