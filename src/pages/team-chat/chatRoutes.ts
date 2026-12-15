/** Shared route base for the Team Chat feature. */
export const CHAT_APP_BASE_PATH = "/chat";

/** Build a chat route from the persisted conversation and optional message identifiers. */
export const getChatRoute = (
  conversationId?: string | number | null,
  messageId?: string | number | null,
): string => {
  const normalizedId = String(conversationId ?? "").trim();
  const route = normalizedId
    ? `${CHAT_APP_BASE_PATH}/${encodeURIComponent(normalizedId)}`
    : CHAT_APP_BASE_PATH;
  const normalizedMessageId = String(messageId ?? "").trim();
  return normalizedMessageId ? `${route}?messageId=${encodeURIComponent(normalizedMessageId)}` : route;
};
