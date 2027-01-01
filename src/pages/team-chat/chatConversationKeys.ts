import { parseChatDate } from "./chatHealper";

export type ChatRecord = Record<string, any>;

export const getConversationType = (chat: ChatRecord | null | undefined): string =>
  String(chat?.raw?.type ?? chat?.conversationType ?? chat?.type ?? "")
    .trim()
    .toLowerCase();

export const getConversationId = (chat: ChatRecord | null | undefined) =>
  chat?.type === "group"
    ? chat?.id || chat?.conversationId || chat?.chatId || null
    : chat?.chatId || chat?.directConversationId || chat?.conversationId || chat?.id || null;

const firstNonEmpty = (...values: unknown[]): string => {
  for (const value of values) {
    const normalized = String(value ?? "").trim();
    if (normalized) return normalized;
  }
  return "";
};

const isDirectConversation = (chat: ChatRecord | null | undefined): boolean => {
  const type = String(chat?.type || chat?.conversationType || "").toLowerCase();
  return (
    chat?.isDirect === true ||
    chat?.__conversationType === "person" ||
    type === "direct" ||
    type === "person"
  );
};

/**
 * Returns the persisted conversation id, never a display name.
 * Direct sidebar rows keep the peer id in `id`, so their conversation id is
 * intentionally checked first through `directConversationId`/`chatId`.
 */
export const getConversationRecordId = (chat: ChatRecord | null | undefined): string => {
  if (!chat) return "";

  return isDirectConversation(chat)
    ? firstNonEmpty(
        chat.directConversationId,
        chat.conversationId,
        chat.conversation_id,
        chat.chatId,
        chat.chat_id,
        chat.id,
        chat.publicId,
        chat.public_id,
      )
    : firstNonEmpty(
        chat.id,
        chat.conversationId,
        chat.conversation_id,
        chat.chatId,
        chat.chat_id,
        chat.groupId,
        chat.group_id,
        chat.publicId,
        chat.public_id,
      );
};

const getConversationIdentifierValues = (chat: ChatRecord | null | undefined): string[] =>
  [
    chat?.directConversationId,
    chat?.conversationId,
    chat?.conversation_id,
    chat?.chatId,
    chat?.chat_id,
    chat?.id,
    chat?.publicId,
    chat?.public_id,
    chat?.raw?.directConversationId,
    chat?.raw?.conversationId,
    chat?.raw?.conversation_id,
    chat?.raw?.chatId,
    chat?.raw?.chat_id,
    chat?.raw?.id,
    chat?.raw?.publicId,
    chat?.raw?.public_id,
  ]
    .map((value) =>
      String(value ?? "")
        .trim()
        .toLowerCase(),
    )
    .filter(Boolean);

/**
 * Stable state/render key. A direct record without a persisted conversation
 * id is a new chat, so its user id is only a fallback until the server creates
 * the conversation. Names are deliberately never used.
 */
export const getConversationKey = (chat: ChatRecord | null | undefined): string => {
  const direct = isDirectConversation(chat);
  const conversationId = getConversationRecordId(chat);
  if (conversationId) return `${direct ? "direct" : "group"}:${conversationId}`;

  if (direct) {
    const userId = firstNonEmpty(
      chat?.appUserId,
      chat?.app_user_id,
      chat?.userId,
      chat?.user_id,
      chat?.id,
      chat?.email,
      chat?.email_id,
    );
    return userId ? `direct-user:${userId.toLowerCase()}` : "";
  }

  return "";
};

const toEpoch = (value: unknown): number => {
  if (value == null || value === "") return 0;
  const numeric = Number(value);
  if (Number.isFinite(numeric)) return numeric < 1e12 ? numeric * 1000 : numeric;
  const parsed = parseChatDate(String(value)).getTime();
  return Number.isFinite(parsed) ? parsed : 0;
};

export const getConversationPreviewTimestamp = (
  message: ChatRecord | null | undefined,
  fallback = "",
) =>
  message?.createdAt ||
  message?.created_at ||
  message?.sentAt ||
  message?.sent_at ||
  message?.timestamp ||
  message?.time ||
  fallback;

const readConversationLastMessage = (conversation: ChatRecord | null | undefined) => {
  const present =
    conversation != null &&
    Object.prototype.hasOwnProperty.call(conversation, "lastMessage") &&
    conversation.lastMessage !== undefined;
  return { present, value: present ? conversation.lastMessage : null };
};

const getConversationSnapshotTimestamp = (
  conversation: ChatRecord | null | undefined,
  lastMessage: ChatRecord | null | undefined,
) => {
  const candidates = [
    lastMessage?.createdAt,
    conversation?.lastMessageAt,
  ];
  let latestTimestamp: unknown = "";
  let latestTime = 0;

  candidates.forEach((candidate) => {
    const candidateTime = toEpoch(candidate);
    if (candidateTime > latestTime) {
      latestTimestamp = candidate;
      latestTime = candidateTime;
    }
  });

  return latestTimestamp;
};

export const getConversationActivityTime = (conversation: ChatRecord | null | undefined): number => {
  const { value: lastMessage } = readConversationLastMessage(conversation);
  const previewTime = toEpoch(getConversationSnapshotTimestamp(conversation, lastMessage));
  if (previewTime > 0) return previewTime;

  return Math.max(
    toEpoch(conversation?.updatedAt),
    toEpoch(conversation?.createdAt),
  );
};

const mergeConversationRecords = (first: ChatRecord, second: ChatRecord): ChatRecord => {
  const firstTime = getConversationActivityTime(first);
  const secondTime = getConversationActivityTime(second);
  const newer = secondTime >= firstTime ? second : first;
  const older = newer === second ? first : second;
  const merged = { ...older, ...newer };
  const newerLastMessage = readConversationLastMessage(newer);
  const olderLastMessage = readConversationLastMessage(older);
  const previewSource =
    newerLastMessage.present || olderLastMessage.value == null ? newer : older;
  const previewMessage = previewSource === newer ? newerLastMessage.value : olderLastMessage.value;
  const previewTimestamp = getConversationSnapshotTimestamp(previewSource, previewMessage);

  // Keep preview content and its activity timestamp from the same row. A
  // partial newer record may omit lastMessage while still including a newer
  // LastMessageAt; in that case retain the prior preview and its timestamp.
  merged.lastMessage = previewMessage ?? null;
  merged.last_message = previewMessage ?? null;
  merged.lastMessageAt = previewTimestamp || null;
  merged.last_message_at = previewTimestamp || null;
  merged.lastMessageTime = previewTimestamp || null;
  merged.last_message_time = previewTimestamp || null;

  const firstUnread = Number(first.unreadCount ?? first.unread_count ?? 0);
  const secondUnread = Number(second.unreadCount ?? second.unread_count ?? 0);
  const unreadCount = Math.max(
    Number.isFinite(firstUnread) ? firstUnread : 0,
    Number.isFinite(secondUnread) ? secondUnread : 0,
  );
  merged.unreadCount = unreadCount;
  merged.unread_count = unreadCount;

  if (!merged.participants && (first.participants || second.participants)) {
    merged.participants = first.participants || second.participants;
  }

  return merged;
};

/** Collapse only records with the same persisted conversation key. */
export const dedupeConversationRecords = (conversations: ChatRecord[] = []): ChatRecord[] => {
  const result = new Map<string, ChatRecord>();
  const withoutKey: ChatRecord[] = [];

  conversations.forEach((conversation) => {
    const key = getConversationKey(conversation);
    if (!key) {
      withoutKey.push(conversation);
      return;
    }

    const existing = result.get(key);
    result.set(key, existing ? mergeConversationRecords(existing, conversation) : conversation);
  });

  return [...result.values(), ...withoutKey];
};

/** Upsert one realtime/API conversation by persisted id. */
export const upsertConversationRecord = (
  conversations: ChatRecord[] = [],
  conversation: ChatRecord | null | undefined,
): ChatRecord[] => {
  if (!conversation) return dedupeConversationRecords(conversations);

  const current = dedupeConversationRecords(conversations);
  const key = getConversationKey(conversation);
  if (!key) return current;

  const index = current.findIndex((item) => getConversationKey(item) === key);
  if (index < 0) return [conversation, ...current];

  const existing = current[index];
  const merged = mergeConversationRecords(existing, conversation);
  const next = [...current];
  next[index] = merged;

  if (getConversationActivityTime(merged) > getConversationActivityTime(existing)) {
    next.splice(index, 1);
    next.unshift(merged);
  }

  return next;
};

export const getChatStateKeys = (chat: ChatRecord | null | undefined): string[] =>
  Array.from(
    new Set(
      [
        chat?.chatId,
        chat?.chat_id,
        chat?.conversationId,
        chat?.conversation_id,
        chat?.directConversationId,
        chat?.id,
        chat?.raw?.chatId,
        chat?.raw?.chat_id,
        chat?.raw?.conversationId,
        chat?.raw?.conversation_id,
        chat?.raw?.directConversationId,
        chat?.raw?.id,
      ]
        .filter(Boolean)
        .map(String),
    ),
  );

type ConversationPreviewOptions = {
  chatId: string | number;
  message: ChatRecord;
  unreadIncrement?: number;
  createConversation?: () => ChatRecord | null | undefined;
};

/** Update and promote a conversation without waiting for a sidebar refresh. */
export const updateConversationPreview = (
  conversations: ChatRecord[] = [],
  { chatId, message, unreadIncrement = 0, createConversation }: ConversationPreviewOptions,
): ChatRecord[] => {
  const targetId = String(chatId ?? "")
    .trim()
    .toLowerCase();
  if (!targetId) return conversations;

  let firstMatch = -1;
  let foundMatch = false;
  let didApplyStaleUnreadIncrement = false;
  const previewTimestamp = getConversationPreviewTimestamp(message);
  const previewTime = toEpoch(previewTimestamp);
  const normalizedConversations = dedupeConversationRecords(conversations);
  const next = normalizedConversations.map((conversation, index) => {
    if (!getConversationIdentifierValues(conversation).includes(targetId)) return conversation;
    foundMatch = true;

    // SignalR events can arrive out of order after reconnects. An older event
    // must not overwrite the latest WhatsApp-style sidebar preview or promote
    // that conversation above a newer one.
    const { value: currentLastMessage } = readConversationLastMessage(conversation);
    const currentTime = toEpoch(
      getConversationSnapshotTimestamp(conversation, currentLastMessage),
    );
    const currentUnread = Number(conversation?.unreadCount ?? conversation?.unread_count ?? 0);
    const safeUnread = Number.isFinite(currentUnread) ? currentUnread : 0;
    const nextUnread = Math.max(0, safeUnread + unreadIncrement);

    if (previewTime > 0 && currentTime > previewTime) {
      if (unreadIncrement === 0) return conversation;

      didApplyStaleUnreadIncrement = true;
      return {
        ...conversation,
        unreadCount: nextUnread,
        unread_count: nextUnread,
      };
    }

    if (firstMatch === -1) firstMatch = index;

    const currentPreviewTimestamp = getConversationSnapshotTimestamp(
      conversation,
      currentLastMessage,
    );
    const nextPreviewTimestamp = previewTimestamp || currentPreviewTimestamp;

    return {
      ...conversation,
      lastMessage: message,
      last_message: message,
      lastMessageAt: nextPreviewTimestamp,
      last_message_at: nextPreviewTimestamp,
      lastMessageTime: nextPreviewTimestamp,
      unreadCount: nextUnread,
      unread_count: nextUnread,
    };
  });

  if (firstMatch === -1) {
    if (foundMatch) return didApplyStaleUnreadIncrement ? next : normalizedConversations;
    const created = createConversation?.();
    return created
      ? upsertConversationRecord(normalizedConversations, created)
      : normalizedConversations;
  }

  const [promoted] = next.splice(firstMatch, 1);
  return promoted ? [promoted, ...next] : next;
};

/** True when a conversation already shows the requested deleted message. */
export const hasDeletedMessagePreview = (
  conversation: ChatRecord | null | undefined,
  messageId: unknown,
): boolean => {
  const expectedId = String(messageId ?? "").trim();
  if (!conversation || !expectedId) return false;

  const preview = conversation.lastMessage || conversation.last_message;
  const previewId = String(
    preview?.id ?? preview?.messageId ?? preview?.message_id ?? preview?.publicId ?? "",
  ).trim();

  return previewId === expectedId && Boolean(preview?.deletedAt || preview?.deleted_at);
};
