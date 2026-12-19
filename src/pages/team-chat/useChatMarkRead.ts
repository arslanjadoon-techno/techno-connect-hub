import { useEffect, useRef, type RefObject } from "react";
import { getConversationRecordId } from "./chatConversationKeys";
import type { ChatRecord } from "./chatHealper";

type Socket = {
  connected: boolean;
  received: (chatId: string, id: string) => void;
  emit: (event: string, payload: { chatId: string; messageIds: string[] }) =>
    Promise<{ ok?: boolean; code?: string; changedMessageIds?: string[] }>;
  on: (event: string, listener: () => void) => void;
  off: (event: string, listener: () => void) => void;
};
type UpdateRows = (update: (rows: ChatRecord[]) => ChatRecord[]) => void;

export function useChatMarkRead({ activeConversationId, callSocketRef, chatBoxRef, currentUserId,
  setChannels, setBuddies }: {
  activeConversationId?: string | number | null;
  callSocketRef: RefObject<Socket | null>;
  chatBoxRef: RefObject<HTMLDivElement | null>;
  currentUserId: string;
  setChannels: UpdateRows;
  setBuddies: UpdateRows;
}) {
  const queued = useRef(new Map<string, Set<string>>());
  const schedule = useRef<() => void>(() => {});

  useEffect(() => {
    const socket = callSocketRef.current;
    const queue = queued.current;
    if (!socket) return;
    let stopped = false;
    let busy = false;
    let timer: number | undefined;
    let failures = 0;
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
        const result = await socket.emit("message:read:ack", { chatId, messageIds });
        if (stopped) return;
        if (!result?.ok && result?.code !== "CHAT_CONVERSATION_FORBIDDEN")
          throw new Error("Read receipt was not persisted");
        for (const id of messageIds) ids.delete(id);
        failures = 0;
        const count = result.changedMessageIds?.length ?? 0;
        if (count) {
          const update = (rows: ChatRecord[]) => rows.map((row) => {
            if (getConversationRecordId(row) !== chatId) return row;
            const unread = Math.max(0, Number(row.unreadCount ?? row.unread_count ?? 0) - count);
            return { ...row, unreadCount: unread, unread_count: unread };
          });
          setChannels(update);
          setBuddies(update);
        }
      } catch {
        failures = Math.min(failures + 1, 7);
      } finally {
        busy = false;
        if (!stopped) {
          queue.delete(chatId);
          if (ids.size) queue.set(chatId, ids);
          schedule.current();
        }
      }
    };
    const wake = () => {
      if (!busy && !stopped && queue.size && timer === undefined && socket.connected) {
        const delay = failures ? Math.min(30000, 250 * 2 ** failures) * (0.5 + Math.random() / 2) : 75;
        timer = window.setTimeout(flush, delay);
      }
    };
    schedule.current = wake;
    socket.on("connect", wake);
    return () => {
      stopped = true;
      window.clearTimeout(timer);
      socket.off("connect", wake);
      queue.clear();
    };
  }, [callSocketRef, currentUserId, setChannels, setBuddies]);

  useEffect(() => {
    const chatId = String(activeConversationId || "");
    if (!chatId) return;
    const visible = new Set<HTMLElement>();
    const seen = new Set<string>();
    const readVisible = () => {
      if (document.hidden || !document.hasFocus()) return;
      for (const element of visible) {
        const id = element.dataset.messageId;
        if (!element.isConnected || !id || seen.has(id) || element.dataset.readChat !== chatId) continue;
        seen.add(id);
        const ids = queued.current.get(chatId) ?? new Set<string>();
        ids.add(id);
        queued.current.set(chatId, ids);
      }
      schedule.current();
    };
    const observer = new IntersectionObserver((entries) => {
      for (const entry of entries) {
        const element = entry.target as HTMLElement;
        if (entry.isIntersecting && entry.intersectionRect.height > 0 && entry.intersectionRect.width > 0)
          visible.add(element);
        else visible.delete(element);
      }
      readVisible();
    }, { threshold: [0, 0.01] });
    const observe = (element: HTMLElement) => {
      if (element.dataset.readChat !== chatId || !element.dataset.messageId) return;
      callSocketRef.current?.received(chatId, element.dataset.messageId);
      observer.observe(element);
    };
    const track = (node: Node, added: boolean) => {
      if (!(node instanceof HTMLElement)) return;
      const apply = (item: HTMLElement) => {
        if (added) observe(item);
        else { observer.unobserve(item); visible.delete(item); }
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
    changes.observe(box ?? document.body, {
      subtree: true, childList: true, attributes: true, attributeFilter: ["data-read-chat", "data-message-id"],
    });
    window.addEventListener("focus", readVisible);
    document.addEventListener("visibilitychange", readVisible);
    return () => {
      changes.disconnect();
      observer.disconnect();
      window.removeEventListener("focus", readVisible);
      document.removeEventListener("visibilitychange", readVisible);
    };
  }, [activeConversationId, callSocketRef, chatBoxRef, currentUserId]);
}
