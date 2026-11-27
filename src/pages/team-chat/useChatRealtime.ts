import { useEffect, useRef } from "react";
import { HubConnectionBuilder, HubConnectionState, LogLevel } from "@microsoft/signalr";
import { getToken } from "@/lib/api/client";
import { CHAT_API_BASE_URL } from "@/lib/config";
import {
  getRealtimeConversationId,
  getRealtimeMessage,
  getRealtimeMessageId,
} from "./chatRealtimePayload";

// The token and app name travel in the query string because browsers cannot send
// custom headers on a WebSocket handshake. The server reads both from the query.
const getHubUrl = () => {
  const token = encodeURIComponent(
    getToken()
      ?.replace(/^Bearer\s+/i, "")
      .trim() || "",
  );

  return `${CHAT_API_BASE_URL}/hubs/chat?appName=chat&token=${token}`;
};

type RealtimeHandler = (payload?: any) => void;
type RealtimePayload = Record<string, any> | string | number;

type RealtimeOptions = {
  enabled?: boolean;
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

export function useChatRealtime({
  enabled = true,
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
    if (!enabled || !getToken()) {
      ref.current = null;
      return undefined;
    }

    let disposed = false;

    const connection = new HubConnectionBuilder()
      .withUrl(getHubUrl(), {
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
            if (chatId && messageId) {
              void connection
                .invoke("AcknowledgeMessageDelivered", String(chatId), String(messageId))
                .then((acknowledgement) => {
                  if (acknowledgement?.ok === false) {
                    console.warn("[Chat realtime] Delivery acknowledgement was rejected", {
                      chatId: String(chatId),
                      messageId: String(messageId),
                      code: acknowledgement.code,
                    });
                  }
                })
                .catch((error) => {
                  console.warn("[Chat realtime] Delivery acknowledgement failed", error);
                });
            }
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

    const startConnection = (): Promise<void> => {
      if (disposed || connection.state !== HubConnectionState.Disconnected) {
        return Promise.resolve();
      }

      if (startTask) return startTask;

      startTask = (async () => {
        let attempt = 0;

        while (!disposed && connection.state === HubConnectionState.Disconnected) {
          try {
            await connection.start();
            if (disposed) {
              await connection.stop();
              return;
            }

            await joinActiveConversation();
            if (hasConnected) {
              handlers.current.onReconnected?.();
            } else {
              hasConnected = true;
              handlers.current.onConnected?.();
            }
            return;
          } catch (error) {
            if (disposed) return;

            const retryDelay = Math.min(1000 * 2 ** Math.min(attempt, 5), 30000);
            attempt += 1;
            if (attempt === 1 || attempt % 5 === 0) {
              console.warn("[Chat realtime] Connection attempt failed; retrying", {
                attempt,
                retryDelay,
                error,
              });
            }
            await new Promise((resolve) => window.setTimeout(resolve, retryDelay));
          }
        }
      })().finally(() => {
        startTask = null;
      });

      return startTask;
    };

    connection.onreconnected(async () => {
      await joinActiveConversation();
      handlers.current.onReconnected?.();
    });

    connection.onclose(() => {
      // withAutomaticReconnect stops after its configured delays. Keep the
      // application-level lifecycle alive until the user logs out or the
      // component unmounts.
      if (!disposed) void startConnection();
    });

    const handleAuthLogout = () => {
      if (connection.state !== HubConnectionState.Connected) return;

      void connection.invoke("SignOut").catch((error) => {
        // The REST logout fallback and normal disconnect cleanup still cover
        // older backend deployments or a connection that is shutting down.
        console.warn("[Chat realtime] Explicit sign-out failed", error);
      });
    };
    window.addEventListener("auth:logout", handleAuthLogout);

    const methods: Record<string, string> = {
      "join:conversation": "JoinConversation",
      "leave:conversation": "LeaveConversation",
      "typing:update": "TypingUpdate",
      // This requires an exact matching method on ChatHub.
      "message:delivered:ack": "AcknowledgeMessageDelivered",
      "message:read:ack": "AcknowledgeMessagesRead",
    };

    const compat: ChatRealtimeClient = {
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
        } else if (event === "message:delivered:ack") {
          const chatId = payloadObject.chatId;
          const messageId = payloadObject.messageId;

          if (
            chatId === undefined ||
            chatId === null ||
            messageId === undefined ||
            messageId === null
          ) {
            const result = {
              ok: false,
              error: "chatId and messageId are required",
            };
            acknowledge?.(result);
            return Promise.resolve(result);
          }

          // Confirm this signature against ChatHub.cs before relying on it.
          invocation = connection.invoke(method, String(chatId), String(messageId));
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
          connection.onreconnected(handler);
        } else {
          connection.on(event, handler);
        }
      },

      off: (event, handler) => {
        if (event === "connect" || event === "reconnected") {
          connection.off("reconnected", handler);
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
      window.removeEventListener("auth:logout", handleAuthLogout);
      if (ref.current === compat) ref.current = null;

      // Wait for start/negotiation to settle before stopping the connection.
      void startPromise.then(() => connection.stop()).catch(() => undefined);
    };
  }, [enabled]);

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
  }, [activeConversationId, enabled]);

  return ref;
}
