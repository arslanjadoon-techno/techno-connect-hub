import { useEffect, useRef, type RefObject } from "react";
import { getChatStateKeys, getConversationRecordId } from "./chatConversationKeys";
import type { ChatRecord } from "./chatHealper";
import {
  deletePendingChatReceipts,
  getPendingChatReceipts,
  savePendingChatReceipts,
} from "./chatMessageIndexedDb";
import { markConversationReadService } from "@/services/Team-chat/chat.service";

type Socket = {
  connected: boolean;
  received: (chatId: string, id: string) => void;
  emit: (
    event: string,
    payload: { chatId: string; messageIds: string[] },
  ) => Promise<{ ok?: boolean; code?: string; changedMessageIds?: string[] }>;
  on: (event: string, listener: () => void) => void;
  off: (event: string, listener: () => void) => void;
};
type UpdateRows = (update: (rows: ChatRecord[]) => ChatRecord[]) => void;
const pendingReadKey = (ownerId: string, chatId: string, messageId: string) =>
  ownerId + "\u0000" + chatId + "\u0000" + messageId;
const MAX_PENDING_READS_IN_MEMORY = 200;

export function useChatMarkRead({
  activeConversationId,
  callSocketRef,
  chatBoxRef,
  currentUserId,
  selectedChat,
  setGroups,
  setBuddies,
}: {
  activeConversationId?: string | number | null;
  selectedChat?: ChatRecord | null;
  callSocketRef: RefObject<Socket | null>;
  chatBoxRef: RefObject<HTMLDivElement | null>;
  currentUserId: string;
  setGroups: UpdateRows;
  setBuddies: UpdateRows;
}) {
  const queued = useRef(new Map<string, Set<string>>());
  const pendingWrites = useRef(new Map<string, Promise<void>>());
  const restorePendingRef = useRef<() => void>(() => {});
  const schedule = useRef<() => void>(() => {});
  const directPeerId = String(
    selectedChat?.type === "person" || selectedChat?.isDirect === true
      ? selectedChat?.peerUserId ||
          selectedChat?.peer_user_id ||
          selectedChat?.userId ||
          selectedChat?.user_id ||
          selectedChat?.appUserId ||
          selectedChat?.app_user_id ||
          selectedChat?.id ||
          selectedChat?.raw?.userId ||
          selectedChat?.raw?.user_id ||
          selectedChat?.raw?.appUserId ||
          selectedChat?.raw?.app_user_id ||
          selectedChat?.raw?.id ||
          ""
      : "",
  )
    .trim()
    .toLowerCase();

  useEffect(() => {
    const socket = callSocketRef.current;
    const queue = queued.current;
    if (!socket) return;
    let stopped = false;
    let busy = false;
    let timer: number | undefined;
    let failures = 0;
    let restoreTask: Promise<void> | null = null;
    const restorePending = (): Promise<void> => {
      if (!currentUserId) return Promise.resolve();
      if (restoreTask) return restoreTask;
      restoreTask = getPendingChatReceipts(currentUserId, "read", 200)
        .then((rows) => {
          let pendingCount = Array.from(queue.values()).reduce((count, ids) => count + ids.size, 0);
          rows.forEach((row) => {
            if (pendingCount >= MAX_PENDING_READS_IN_MEMORY) return;
            const ids = queue.get(row.chatId) ?? new Set<string>();
            const alreadyPending = ids.has(row.messageId);
            ids.add(row.messageId);
            queue.set(row.chatId, ids);
            if (!alreadyPending) pendingCount += 1;
          });
        })
        .catch((error) => {
          console.warn("[Chat] Could not restore pending read acknowledgements", error);
        })
        .finally(() => {
          restoreTask = null;
        });
      return restoreTask;
    };
    restorePendingRef.current = () => {
      void restorePending().then(() => schedule.current());
    };
    const flush = async () => {
      timer = undefined;
      if (stopped || busy || !socket.connected || !queue.size) return;
      const [chatId, ids] = queue.entries().next().value!;
      const messageIds: string[] = [];
      for (const id of ids) {
        messageIds.push(id);
        if (messageIds.length === 200) break;
      }
      busy = true;
      try {
        await Promise.all(
          messageIds.map((id) =>
            pendingWrites.current.get(pendingReadKey(currentUserId, chatId, id)),
          ),
        );
        const result = await socket.emit("message:read:ack", { chatId, messageIds });
        if (stopped) return;
        if (!result?.ok && result?.code !== "CHAT_CONVERSATION_FORBIDDEN")
          throw new Error("Read receipt was not persisted");
        await deletePendingChatReceipts(currentUserId, chatId, messageIds, "read");
        messageIds.forEach((id) =>
          pendingWrites.current.delete(pendingReadKey(currentUserId, chatId, id)),
        );
        for (const id of messageIds) ids.delete(id);
        failures = 0;
        const count = result.changedMessageIds?.length ?? 0;
        if (count) {
          const update = (rows: ChatRecord[]) =>
            rows.map((row) => {
              if (getConversationRecordId(row) !== chatId) return row;
              const unread = Math.max(0, Number(row.unreadCount ?? row.unread_count ?? 0) - count);
              return { ...row, unreadCount: unread, unread_count: unread };
            });
          setGroups(update);
          setBuddies(update);
        }
      } catch {
        failures = Math.min(failures + 1, 7);
      } finally {
        busy = false;
        if (!stopped) {
          queue.delete(chatId);
          if (ids.size) queue.set(chatId, ids);
          if (failures === 0) void restorePending().then(() => schedule.current());
          else schedule.current();
        }
      }
    };
    const wake = () => {
      if (!busy && !stopped && queue.size && timer === undefined && socket.connected) {
        const delay = failures
          ? Math.min(30000, 250 * 2 ** failures) * (0.5 + Math.random() / 2)
          : 75;
        timer = window.setTimeout(flush, delay);
      }
      if (!busy && !stopped && socket.connected && !queue.size) {
        void restorePending().then(() => {
          if (queue.size && timer === undefined) schedule.current();
        });
      }
    };
    schedule.current = wake;
    socket.on("connect", wake);
    if (socket.connected) void restorePending().then(() => schedule.current());
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket.off("connect", wake);
      queue.clear();
      restorePendingRef.current = () => {};
    };
  }, [callSocketRef, currentUserId, setGroups, setBuddies]);

  useEffect(() => {
    const chatId = String(activeConversationId || "");
    if (!chatId) return;
    const visible = new Set<HTMLElement>();
    const seen = new Set<string>();
    let stopped = false;
    let readRequestInFlight = false;
    let conversationRead = false;
    let readRetryAfter = 0;
    const markConversationRead = () => {
      if (
        stopped ||
        conversationRead ||
        readRequestInFlight ||
        document.hidden ||
        !document.hasFocus() ||
        Date.now() < readRetryAfter
      )
        return;
      readRequestInFlight = true;
      void markConversationReadService(chatId)
        .then(() => {
          conversationRead = true;
          const targetChatId = chatId.trim().toLowerCase();
          const clearUnread = (rows: ChatRecord[], includePeer: boolean) =>
            rows.map((row) => {
              const matchesConversation = [
                getConversationRecordId(row),
                ...getChatStateKeys(row),
              ].some(
                (id) =>
                  String(id ?? "")
                    .trim()
                    .toLowerCase() === targetChatId,
              );
              const peerIds = [
                row?.id,
                row?.userId,
                row?.user_id,
                row?.appUserId,
                row?.app_user_id,
                row?.raw?.id,
                row?.raw?.userId,
                row?.raw?.user_id,
                row?.raw?.appUserId,
                row?.raw?.app_user_id,
              ].map((id) =>
                String(id ?? "")
                  .trim()
                  .toLowerCase(),
              );
              const matchesPeer = includePeer && directPeerId && peerIds.includes(directPeerId);
              return matchesConversation || matchesPeer
                ? { ...row, unreadCount: 0, unread_count: 0 }
                : row;
            });
          setGroups((rows) => clearUnread(rows, false));
          setBuddies((rows) => clearUnread(rows, true));
        })
        .catch((error) => {
          readRetryAfter = Date.now() + 5000;
          console.warn("[Chat] Conversation read acknowledgement failed", error);
        })
        .finally(() => {
          readRequestInFlight = false;
        });
    };
    const readVisible = () => {
      if (document.hidden || !document.hasFocus()) return;
      markConversationRead();
      for (const element of visible) {
        const id = element.dataset.messageId;
        if (!element.isConnected || !id || seen.has(id) || element.dataset.readChat !== chatId)
          continue;
        seen.add(id);
        const ids = queued.current.get(chatId) ?? new Set<string>();
        if (!ids.has(id)) {
          const key = pendingReadKey(currentUserId, chatId, id);
          const pendingCount = Array.from(queued.current.values()).reduce(
            (count, values) => count + values.size,
            0,
          );
          const needsRestoreAfterWrite = pendingCount >= MAX_PENDING_READS_IN_MEMORY;
          const write = savePendingChatReceipts(currentUserId, chatId, [id], "read").catch(
            (error) => {
              console.warn("[Chat] Read acknowledgement could not be persisted locally", error);
            },
          );
          pendingWrites.current.set(key, write);
          void write.finally(() => {
            if (pendingWrites.current.get(key) === write) pendingWrites.current.delete(key);
            if (needsRestoreAfterWrite) restorePendingRef.current();
          });
          if (pendingCount < MAX_PENDING_READS_IN_MEMORY) ids.add(id);
        }
        if (ids.size) queued.current.set(chatId, ids);
      }
      schedule.current();
    };
    const observer = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          const element = entry.target as HTMLElement;
          if (
            entry.isIntersecting &&
            entry.intersectionRect.height > 0 &&
            entry.intersectionRect.width > 0
          )
            visible.add(element);
          else visible.delete(element);
        }
        readVisible();
      },
      { threshold: [0, 0.01] },
    );
    const observe = (element: HTMLElement) => {
      if (element.dataset.readChat !== chatId || !element.dataset.messageId) return;
      callSocketRef.current?.received(chatId, element.dataset.messageId);
      observer.observe(element);
    };
    const track = (node: Node, added: boolean) => {
      if (!(node instanceof HTMLElement)) return;
      const apply = (item: HTMLElement) => {
        if (added) observe(item);
        else {
          observer.unobserve(item);
          visible.delete(item);
        }
      };
      if (node.dataset.messageId) apply(node);
      node.querySelectorAll<HTMLElement>("[data-read-chat]").forEach(apply);
    };
    const changes = new MutationObserver((records) => {
      for (const record of records) {
        if (record.type === "attributes") {
          const node = record.target as HTMLElement;
          observer.unobserve(node);
          visible.delete(node);
          observe(node);
        } else {
          record.removedNodes.forEach((node) => track(node, false));
          record.addedNodes.forEach((node) => track(node, true));
        }
      }
    });
    const box = chatBoxRef.current;
    if (box) track(box, true);
    markConversationRead();
    changes.observe(box ?? document.body, {
      subtree: true,
      childList: true,
      attributes: true,
      attributeFilter: ["data-read-chat", "data-message-id"],
    });
    window.addEventListener("focus", readVisible);
    document.addEventListener("visibilitychange", readVisible);
    return () => {
      stopped = true;
      changes.disconnect();
      observer.disconnect();
      window.removeEventListener("focus", readVisible);
      document.removeEventListener("visibilitychange", readVisible);
    };
  }, [
    activeConversationId,
    callSocketRef,
    chatBoxRef,
    currentUserId,
    directPeerId,
    setGroups,
    setBuddies,
  ]);
}
