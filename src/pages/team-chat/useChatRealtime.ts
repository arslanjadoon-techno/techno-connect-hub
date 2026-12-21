import { useEffect, useRef } from "react";
import { HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import { getMessageSenderId } from "./chatHealper";
import {
  getAuthSession,
  getValidAuthToken,
  invalidateSessionForUnauthorized,
  type AuthInvalidation,
  type AuthSessionSnapshot,
} from "@/lib/auth-session";
import { CHAT_API_BASE_URL } from "@/lib/config";
import {
  getRealtimeConversationId,
  getRealtimeMessage,
  getRealtimeMessageId,
} from "./chatRealtimePayload";
import {
  deletePendingChatReceipts,
  getPendingChatReceipts,
  savePendingChatReceipts,
} from "./chatMessageIndexedDb";

const getHubUrl = () => `${CHAT_API_BASE_URL.replace(/\/$/, "")}/hubs/chat?appName=chat`;

const isUnauthorizedSignalRError = (error: unknown): boolean =>
  /\b401\b|unauthorized/i.test(error instanceof Error ? error.message : String(error));

type RealtimeHandler = (payload?: any) => void;
type RealtimePayload = Record<string, any> | string | number;

type RealtimeOptions = {
  enabled?: boolean;
  ownerId?: string;
  activeConversationId?: string | number | null;

  onMessage?: RealtimeHandler;
  onMessageAccepted?: RealtimeHandler;
  onMessageFailed?: RealtimeHandler;
  onConnected?: RealtimeHandler;
  onReconnected?: RealtimeHandler;
  onMessageUpdated?: RealtimeHandler;
  onMessageDelivered?: RealtimeHandler;
  onTyping?: RealtimeHandler;
  onMessageRead?: RealtimeHandler;
  onMemberRemoved?: RealtimeHandler;
  onConversationUpdated?: RealtimeHandler;
  onConversationDeleted?: RealtimeHandler;
  onReactionAdded?: RealtimeHandler;
  onPresence?: RealtimeHandler;
  onAvatar?: RealtimeHandler;
  onNotification?: RealtimeHandler;

};

type ChatRealtimeClient = {
  received: (chatId: string, messageId: string) => void;
  emit: (event: string, payload?: RealtimePayload, acknowledge?: RealtimeHandler) => Promise<any>;
  on: (event: string, handler: RealtimeHandler) => void;
  off: (event: string, handler: RealtimeHandler) => void;
  readonly connected: boolean;
  disconnect: () => Promise<void>;
};

const getPayloadObject = (payload: RealtimePayload | undefined): Record<string, any> =>
  payload && typeof payload === "object" ? payload : {};

const getConversationId = (payload: RealtimePayload | undefined): string => {
  if (typeof payload === "string" || typeof payload === "number") {
    return String(payload).trim();
  }

  const value = getPayloadObject(payload).chatId ?? getPayloadObject(payload).conversationId;
  return value === undefined || value === null ? "" : String(value).trim();
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : "SignalR invocation failed";
const MAX_PENDING_RECEIPTS_IN_MEMORY = 200;

export function useChatRealtime({
  enabled = true,
  ownerId,
  activeConversationId,
  onMessage,
  onMessageAccepted,
  onMessageFailed,
  onConnected,
  onReconnected,
  onMessageUpdated,
  onMessageDelivered,
  onTyping,
  onMessageRead,
  onMemberRemoved,
  onConversationUpdated,
  onConversationDeleted,
  onReactionAdded,
  onPresence,
  onAvatar,
  onNotification,
}: RealtimeOptions) {
  const ref = useRef<ChatRealtimeClient | null>(null);
  const active = useRef(activeConversationId);
  const handlers = useRef<Partial<Record<string, RealtimeHandler>>>({});

  active.current = activeConversationId;

  // Update callback references without rebuilding the SignalR connection.
  handlers.current = {
    onMessage,
    onMessageAccepted,
    onMessageFailed,
    onConnected,
    onReconnected,
    onMessageUpdated,
    onMessageDelivered,
    onTyping,
    onMessageRead,
    onMemberRemoved,
    onConversationUpdated,
    onConversationDeleted,
    onReactionAdded,
    onPresence,
    onAvatar,
    onNotification,
  };

  useEffect(() => {
    const initialSession = enabled ? getAuthSession() : null;
    if (!initialSession) {
      ref.current = null;
      return undefined;
    }

    let disposed = false;
    let negotiationSession: AuthSessionSnapshot = initialSession;

    const connection = new HubConnectionBuilder()
      .withUrl(getHubUrl(), {
        accessTokenFactory: () => {
          const session = getAuthSession();
          if (!session) throw new Error("The authenticated session is unavailable.");
          negotiationSession = session;
          return session.token;
        },
        // Keep negotiation enabled for compatibility with the current
        // deployment and reverse-proxy configuration.
        withCredentials: false,
      })
      // Automatic reconnect handles transport drops after the first successful
      // connection. The close handler below also restarts after SignalR has
      // exhausted this schedule, so a temporary outage never permanently
      // disables chat realtime.
      .withAutomaticReconnect([0, 2000, 10000, 30000])
      .configureLogging(LogLevel.Warning)
      .build();

    const connectionListeners = new Set<RealtimeHandler>();
    const pending = new Map<string, Set<string>>();
    const pendingWrites = new Map<string, Promise<void>>();
    let restoreTask: Promise<void> | null = null;
    let deliveryTimer: number | undefined;
    let reconnectTimer: number | undefined;
    let resolveReconnectWait: (() => void) | undefined;
    let flushing = false;
    let attempt = 0;
    const restorePending = (): Promise<void> => {
      if (!ownerId || disposed) return Promise.resolve();
      if (restoreTask) return restoreTask;
      restoreTask = getPendingChatReceipts(ownerId, "delivered", 200)
        .then((rows) => {
          let pendingCount = Array.from(pending.values()).reduce((count, ids) => count + ids.size, 0);
          rows.forEach((row) => {
            if (pendingCount >= MAX_PENDING_RECEIPTS_IN_MEMORY) return;
            const ids = pending.get(row.chatId) ?? new Set<string>();
            const alreadyPending = ids.has(row.messageId);
            ids.add(row.messageId);
            pending.set(row.chatId, ids);
            if (!alreadyPending) pendingCount += 1;
          });
        })
        .catch((error) => {
          console.warn("[Chat] Could not restore pending delivery acknowledgements", error);
        })
        .finally(() => {
          restoreTask = null;
        });
      return restoreTask;
    };
    const schedule = (delay = 25) => {
      if (disposed || flushing || deliveryTimer !== undefined || !pending.size ||
          connection.state !== HubConnectionState.Connected) return;
      deliveryTimer = window.setTimeout(async () => {
        deliveryTimer = undefined;
        if (disposed || !pending.size) return;
        flushing = true;
        const [chatId, ids] = pending.entries().next().value!;
        const batch: string[] = [];
        for (const id of ids) {
          batch.push(id);
          if (batch.length === 200) break;
        }
        try {
          await Promise.all(batch.map((id) => pendingWrites.get(chatId + "\u0000" + id)));
          const result = batch.length === 1
            ? await connection.invoke("AcknowledgeMessageDelivered", chatId, batch[0])
            : await connection.invoke("AcknowledgeMessagesDelivered", chatId, batch);
          const terminalCodes = [
            "CHAT_MESSAGE_NOT_FOUND",
            "CHAT_CONVERSATION_FORBIDDEN",
            "CHAT_RECEIPT_NOT_FOUND",
            "CHAT_INVALID_RECEIPT",
          ];
          if (!result?.ok && !terminalCodes.includes(result?.code))
            throw new Error("Delivery receipt was not persisted");
          if (ownerId) await deletePendingChatReceipts(ownerId, chatId, batch, "delivered");
          batch.forEach((id) => pendingWrites.delete(chatId + "\u0000" + id));
          for (const id of batch) ids.delete(id);
          attempt = 0;
        } catch {
          attempt = Math.min(7, attempt + 1);
          if (attempt === 1) console.warn("[Chat] Delivery acknowledgement queued for retry");
        } finally {
          pending.delete(chatId);
          if (ids.size) pending.set(chatId, ids);
          flushing = false;
          const delay = attempt ? (0.5 + Math.random() / 2) * Math.min(30000, 250 * 2 ** attempt) : 0;
          if (attempt === 0) void restorePending().finally(() => schedule(delay));
          else schedule(delay);
        }
      }, delay);
    };
    const received = (chatId: string, messageId: string) => {
      if (!chatId || !messageId || disposed || messageId.startsWith("call:")) return;
      const ids = pending.get(chatId) ?? new Set<string>();
      if (ids.has(messageId)) return;
      const pendingCount = Array.from(pending.values()).reduce((count, values) => count + values.size, 0);
      const needsRestoreAfterWrite = pendingCount >= MAX_PENDING_RECEIPTS_IN_MEMORY;
      if (pendingCount < MAX_PENDING_RECEIPTS_IN_MEMORY) {
        ids.add(messageId);
        pending.set(chatId, ids);
      }
      if (ownerId) {
        const key = chatId + "\u0000" + messageId;
        const write = savePendingChatReceipts(ownerId, chatId, [messageId], "delivered").catch((error) => {
          console.warn("[Chat] Delivery acknowledgement could not be persisted locally", error);
        });
        pendingWrites.set(key, write);
        void write.finally(() => {
          if (pendingWrites.get(key) === write) pendingWrites.delete(key);
          if (needsRestoreAfterWrite && !disposed) {
            void restorePending().finally(() => schedule(0));
          }
        });
      }
      schedule();
    };
    const connected = () => {
      void restorePending().finally(() => schedule(0));
      connectionListeners.forEach((listener) => listener());
    };

    const events: Record<string, string> = {
      "message:new": "onMessage",
      "message:accepted": "onMessageAccepted",
      "message:failed": "onMessageFailed",
      "message:updated": "onMessageUpdated",
      "message:delivered": "onMessageDelivered",
      "typing:update": "onTyping",
      "message:read": "onMessageRead",
      "conversation:member-removed": "onMemberRemoved",
      "conversation:updated": "onConversationUpdated",
      "conversation:deleted": "onConversationDeleted",
      "reaction:added": "onReactionAdded",
      "presence:update": "onPresence",
      "avatar:update": "onAvatar",
      "notification:new": "onNotification",
    };

    Object.entries(events).forEach(([event, handlerName]) => {
      connection.on(event, (payload: any) => {
        const callback = handlers.current[handlerName];

        try {
          // A message is delivered once this client has received and handled
          // it. Acknowledge before running UI code so an exception or an early
          // return in a notification/message handler cannot lose the receipt.
          if (event === "message:new") {
            const message = getRealtimeMessage(payload);
            const chatId = getRealtimeConversationId(payload, message);
            const messageId = getRealtimeMessageId(payload, message);
            if (chatId && messageId && String(getMessageSenderId(message)) !== ownerId)
              received(chatId, messageId);
          }

          if (!callback) return;
          callback(payload);
        } catch (error) {
          console.error(`[Chat realtime] Handler failed for ${event}`, error);
        }
      });
    });

    const joinActiveConversation = async () => {
      const conversationId = active.current;
      if (
        conversationId === undefined ||
        conversationId === null ||
        String(conversationId).trim().length === 0
      ) {
        return;
      }

      // ChatHub.JoinConversation expects the conversation ID, not an object.
      try {
        await connection.invoke("JoinConversation", String(conversationId));
      } catch (error) {
        console.error("[Chat realtime] JoinConversation failed during connect/reconnect", {
          conversationId: String(conversationId),
          error,
        });
      }
    };

    let startTask: Promise<void> | null = null;
    let hasConnected = false;

    const cancelReconnectWait = () => {
      if (reconnectTimer !== undefined) window.clearTimeout(reconnectTimer);
      reconnectTimer = undefined;
      const resolve = resolveReconnectWait;
      resolveReconnectWait = undefined;
      resolve?.();
    };

    const waitForReconnect = (delay: number) =>
      new Promise<void>((resolve) => {
        resolveReconnectWait = resolve;
        reconnectTimer = window.setTimeout(() => {
          reconnectTimer = undefined;
          resolveReconnectWait = undefined;
          resolve();
        }, delay);
      });

    const startConnection = (): Promise<void> => {
      if (disposed || connection.state !== HubConnectionState.Disconnected) {
        return Promise.resolve();
      }

      if (startTask) return startTask;

      startTask = (async () => {
        let attempt = 0;

        while (
          !disposed &&
          getValidAuthToken() &&
          connection.state === HubConnectionState.Disconnected
        ) {
          try {
            await connection.start();
            if (disposed) {
              await connection.stop();
              return;
            }

            await joinActiveConversation();
            connected();
            if (hasConnected) {
              handlers.current.onReconnected?.();
            } else {
              hasConnected = true;
              handlers.current.onConnected?.();
            }
            return;
          } catch (error) {
            if (disposed) return;
            if (isUnauthorizedSignalRError(error)) {
              invalidateSessionForUnauthorized(negotiationSession);
              return;
            }

            const retryDelay = Math.min(1000 * 2 ** Math.min(attempt, 5), 30000);
            attempt += 1;
            if (attempt === 1 || attempt % 5 === 0) {
              console.warn("[Chat realtime] Connection attempt failed; retrying", {
                attempt,
                retryDelay,
                error,
              });
            }
            await waitForReconnect(retryDelay);
          }
        }
      })().finally(() => {
        startTask = null;
      });

      return startTask;
    };

    connection.onreconnected(async () => {
      if (disposed) return;
      await joinActiveConversation();
      connected();
      handlers.current.onReconnected?.();
    });

    connection.onclose(() => {
      // withAutomaticReconnect stops after its configured delays. Keep the
      // application-level lifecycle alive until the user logs out or the
      // component unmounts.
      if (!disposed) void startConnection();
    });

    const handleAuthLogout = (event: Event) => {
      disposed = true;
      cancelReconnectWait();
      if (deliveryTimer !== undefined) window.clearTimeout(deliveryTimer);
      deliveryTimer = undefined;
      pending.clear();
      pendingWrites.clear();

      const detail = (event as CustomEvent<AuthInvalidation>).detail;
      const signOut = detail?.preservePresence && connection.state === HubConnectionState.Connected
        ? connection.invoke("SignOut").catch((error) => {
            console.warn("[Chat realtime] Explicit sign-out failed", error);
          })
        : Promise.resolve();
      void signOut.finally(() => connection.stop());
    };
    window.addEventListener("auth:logout", handleAuthLogout);

    const methods: Record<string, string> = {
      "join:conversation": "JoinConversation",
      "leave:conversation": "LeaveConversation",
      "typing:update": "TypingUpdate",
      // This requires an exact matching method on ChatHub.
      "message:receipts:sync": "SyncMessageReceipts",
      "message:read:ack": "AcknowledgeMessagesRead",
    };

    const compat: ChatRealtimeClient = {
      received,
      emit: (event, payload = {}, acknowledge) => {
        const method = methods[event];
        if (!method) {
          const result = { ok: false, error: `Unsupported realtime event: ${event}` };
          acknowledge?.(result);
          return Promise.resolve(result);
        }

        if (connection.state !== HubConnectionState.Connected) {
          const result = { ok: false, error: "SignalR is not connected" };
          acknowledge?.(result);
          return Promise.resolve(result);
        }

        const payloadObject = getPayloadObject(payload);
        let invocation: Promise<any>;

        if (event === "join:conversation" || event === "leave:conversation") {
          const conversationId = getConversationId(payload);
          if (!conversationId) {
            const result = { ok: false, error: "conversationId is required" };
            acknowledge?.(result);
            return Promise.resolve(result);
          }

          // Important: pass the string ID positionally, matching the Hub method.
          invocation = connection.invoke(method, conversationId);
        } else if (event === "message:receipts:sync") {
          invocation = connection.invoke(method, payloadObject.messageIds);
        } else if (event === "message:read:ack") {
          const chatId = payloadObject.chatId ?? payloadObject[0];
          const messageIds = payloadObject.messageIds ?? payloadObject[1];
          if (!chatId || !Array.isArray(messageIds) || messageIds.length === 0) {
            const result = { ok: false, error: "chatId and messageIds are required" };
            acknowledge?.(result);
            return Promise.resolve(result);
          }
          invocation = connection.invoke(method, String(chatId), messageIds.map(String));
        } else {
          // Other existing Hub methods use a single payload object.
          invocation = connection.invoke(method, payloadObject);
        }

        const trackedPromise = invocation
          .then((result) => {
            return result ?? { ok: true };
          })
          .catch((error) => {
            const result = { ok: false, error: getErrorMessage(error) };
            console.error(`[Chat realtime] ${method} failed`, {
              event,
              payload,
              error,
            });
            return result;
          });

        if (typeof acknowledge === "function") {
          void trackedPromise.then((result) => acknowledge(result));
        }

        return trackedPromise;
      },

      on: (event, handler) => {
        if (event === "connect" || event === "reconnected") {
          connectionListeners.add(handler);
        } else {
          connection.on(event, handler);
        }
      },

      off: (event, handler) => {
        if (event === "connect" || event === "reconnected") {
          connectionListeners.delete(handler);
        } else {
          connection.off(event, handler);
        }
      },

      get connected() {
        return connection.state === HubConnectionState.Connected;
      },

      disconnect: async () => {
        await connection.stop();
      },
    };

    ref.current = compat;

    const startPromise = startConnection();

    return () => {
      disposed = true;
      if (deliveryTimer !== undefined) window.clearTimeout(deliveryTimer);
      cancelReconnectWait();
      pending.clear();
      pendingWrites.clear();
      connectionListeners.clear();
      Object.keys(events).forEach((event) => connection.off(event));
      window.removeEventListener("auth:logout", handleAuthLogout);
      if (ref.current === compat) ref.current = null;

      // Wait for start/negotiation to settle before stopping the connection.
      void startPromise.then(() => connection.stop()).catch(() => undefined);
    };
  }, [enabled, ownerId]);

  useEffect(() => {
    const connection = ref.current;
    if (!connection) return undefined;

    if (
      activeConversationId === undefined ||
      activeConversationId === null ||
      String(activeConversationId).trim().length === 0
    ) {
      return undefined;
    }

    const conversationId = String(activeConversationId);

    void connection.emit("join:conversation", { chatId: conversationId }).then((result) => {
      if (result?.ok === false) {
        console.warn("[Chat realtime] Active conversation join did not complete", {
          conversationId,
          error: result.error,
        });
      }
    });

    return () => {
      void connection.emit("leave:conversation", { chatId: conversationId }).then((result) => {
        if (result?.ok === false) {
          console.warn("[Chat realtime] Active conversation leave did not complete", {
            conversationId,
            error: result.error,
          });
        }
      });
    };
  }, [activeConversationId, enabled, ownerId]);

  return ref;
}
