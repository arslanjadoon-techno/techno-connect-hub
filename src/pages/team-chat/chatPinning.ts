type ConversationRecord = Record<string, unknown>;

export function countPinnedGroups<T extends ConversationRecord>(
  conversations: readonly T[],
  getConversationKey: (conversation: T) => string,
  isPinnedFor: (conversation: T, key: string) => boolean,
): number {
  const pinnedGroupKeys = new Set<string>();

  for (const conversation of conversations) {
    if (conversation.__conversationType !== "group") continue;

    const key = getConversationKey(conversation);
    if (key && isPinnedFor(conversation, key)) pinnedGroupKeys.add(key);
  }

  return pinnedGroupKeys.size;
}
