type PendingChatSendLookupRecord = {
  clientMessageId: string;
};

type PendingChatSendLookupStore = Pick<IDBObjectStore, "index">;

export function requestPendingChatSendsForConversation<T extends PendingChatSendLookupRecord>(
  pendingStore: PendingChatSendLookupStore,
  chatId: string,
  onSuccess: (pendingSends: T[]) => void,
  onError: (error: unknown) => void,
): void {
  const pendingByClientId = new Map<string, T>();
  let completedRequests = 0;
  let failed = false;

  const fail = (error: unknown) => {
    if (failed) return;
    failed = true;
    onError(error);
  };

  const handleRequest = (request: IDBRequest<T[]>) => {
    request.onsuccess = () => {
      if (failed) return;
      for (const pending of request.result || []) {
        if (pending && typeof pending.clientMessageId === "string") {
          pendingByClientId.set(pending.clientMessageId, pending);
        }
      }
      completedRequests += 1;
      if (completedRequests === 2) {
        onSuccess(Array.from(pendingByClientId.values()));
      }
    };
    request.onerror = () => fail(request.error || new Error("Pending chat send lookup failed."));
  };

  try {
    handleRequest(
      pendingStore.index("byLocalChatKey").getAll(chatId) as IDBRequest<T[]>,
    );
    handleRequest(
      pendingStore.index("byChatId").getAll(chatId) as IDBRequest<T[]>,
    );
  } catch (error) {
    fail(error);
  }
}