type SearchPagePayload<T> = {
  items: T[];
  hasMore: boolean;
  nextCursor: string | null;
};

type SearchPageRecord = Record<string, unknown>;

const asRecord = (value: unknown): SearchPageRecord | null =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as SearchPageRecord) : null;

export const readChatSearchPage = <T>(response: unknown): SearchPagePayload<T> => {
  const envelope = asRecord(response);
  const payload = asRecord(envelope?.data) ?? envelope;
  const pagination = asRecord(payload?.pagination);
  const items = Array.isArray(payload?.data)
    ? (payload.data as T[])
    : Array.isArray(payload?.messages)
      ? (payload.messages as T[])
      : [];
  const nextCursor = pagination?.nextCursor;

  return {
    items,
    hasMore: pagination?.hasMore === true,
    nextCursor: typeof nextCursor === "string" && nextCursor ? nextCursor : null,
  };
};

export const mergeChatSearchItems = <T>(
  existing: T[],
  incoming: T[],
  getKey: (item: T) => string,
): T[] => {
  const seen = new Set<string>();
  return [...existing, ...incoming].filter((item) => {
    const key = getKey(item).trim();
    if (!key) return true;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};
