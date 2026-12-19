import { CHAT_APP_BASE_PATH, getChatRoute } from "../team-chat/chatRoutes";

export const getNotificationLink = (
  type?: string,
  requestId?: string | number,
  chatId?: string | number,
  messageId?: string | number,
): string | undefined => {
  const normalizedType = String(type || "").toLowerCase();
  const explicitChatId = String(chatId ?? "").trim();
  const isChatNotification =
    normalizedType === "chat_message" ||
    normalizedType.startsWith("chat_message:") ||
    normalizedType === "chat_reaction" ||
    normalizedType.startsWith("chat_reaction:") ||
    normalizedType === "otp" ||
    normalizedType.startsWith("otp:");

  if (isChatNotification && explicitChatId) {
    return getChatRoute(explicitChatId, messageId);
  }

  if (normalizedType === "otp_manager") return "/otp/manager";
  if (normalizedType === "otp_backoffice_pending") return "/otp/backoffice";
  if (normalizedType === "otp") return CHAT_APP_BASE_PATH;
  if (normalizedType.startsWith("otp:")) {
    return getChatRoute(normalizedType.slice("otp:".length));
  }

  if (
    normalizedType.startsWith("chat_message:") ||
    normalizedType.startsWith("chat_reaction:")
  ) {
    return getChatRoute(normalizedType.slice(normalizedType.indexOf(":") + 1));
  }

  return requestId ? `/expenses/requests/${encodeURIComponent(String(requestId))}` : undefined;
};

// Temporary message:new and persisted notification:new rows share one identity.
// Reactions and OTP decisions have distinct durable IDs even for the same message.
export function notificationKey(item: {
  id: string; type?: string | null; chatId?: string | number | null; messageId?: string | number | null;
}) {
  const type = String(item.type ?? "").split(":")[0].toLowerCase();
  return type === "chat_message" && item.messageId
    ? JSON.stringify([type, item.chatId, item.messageId])
    : item.id;
}
