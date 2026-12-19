import { useEffect, useRef } from "react";
import {
  HubConnectionBuilder,
  HubConnectionState,
  LogLevel,
  type HubConnection,
} from "@microsoft/signalr";
import { CHAT_API_BASE_URL } from "@/lib/config";
import {
  getAuthSession,
  invalidateSessionForUnauthorized,
  type AuthSessionSnapshot,
} from "@/lib/auth-session";
import {
  listActiveDirectCalls,
  type DirectCall,
  type DirectCallSignal,
} from "@/services/Team-chat/directCall.service";
import { getBuddySendId, getImageUrl } from "./chatHealper";
import { showChatNotification, playCallNotificationSound } from "./chatNotifications";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";

const SIGNAL_EVENT = "direct-call:signal";
export const DIRECT_CALL_TIMELINE_EVENT = "direct-call:timeline-updated";
const RECONNECT_DELAYS = [0, 2_000, 10_000, 30_000];

export interface DirectCallSocket {
  sendSignal: (signal: Omit<DirectCallSignal, "fromUserId">) => Promise<void>;
  acknowledgeDelivery: (callId: string) => Promise<void>;
  onSignal: (handler: (signal: DirectCallSignal) => void) => () => void;
  onReconnected: (handler: () => void) => () => void;
  readonly connected: boolean;
}

type ChatRecord = Record<string, any>;

type DirectCallRealtimeOptions = {
  enabled: boolean;
  currentUserId: string;
  activeCall: ChatRecord | null;
  incomingCall: ChatRecord | null;
  blockedUserIds: string[];
  buddies: ChatRecord[];
  setActiveCall: (value: any) => void;
  setIncomingCall: (value: any) => void;
  setCallError: (value: string) => void;
  setCallNotice: (value: string) => void;
};

type Handler = (...args: any[]) => void;

const normalizeCall = (call: DirectCall | null | undefined): DirectCall | null => {
  if (!call?.id) return null;
  return { ...call, id: String(call.id), chatId: String(call.chatId || call.conversationId || "") };
};

const getErrorMessage = (error: unknown): string =>
  error instanceof Error ? error.message : "Direct call connection failed";
const isUnauthorizedSignalRError = (error: unknown): boolean =>
  /\b401\b|unauthorized/i.test(error instanceof Error ? error.message : String(error));

export function useDirectCallRealtime({
  enabled,
  currentUserId,
  activeCall,
  incomingCall,
  blockedUserIds,
  buddies,
  setActiveCall,
  setIncomingCall,
  setCallError,
  setCallNotice,
}: DirectCallRealtimeOptions) {
  const socketRef = useRef<DirectCallSocket | null>(null);
  const connectionRef = useRef<HubConnection | null>(null);
  const signalHandlersRef = useRef(new Set<(signal: DirectCallSignal) => void>());
  const reconnectHandlersRef = useRef(new Set<() => void>());
  const stateRef = useRef({ activeCall, incomingCall, blockedUserIds, buddies, currentUserId });
  const callbacksRef = useRef({ setActiveCall, setIncomingCall, setCallError, setCallNotice });

  stateRef.current = { activeCall, incomingCall, blockedUserIds, buddies, currentUserId };
  callbacksRef.current = { setActiveCall, setIncomingCall, setCallError, setCallNotice };

  useEffect(() => {
    const initialSession = enabled && currentUserId ? getAuthSession() : null;
    if (!initialSession) return undefined;

    let disposed = false;
    let negotiationSession: AuthSessionSnapshot = initialSession;
    const connection = new HubConnectionBuilder()
      .withUrl(
        `${CHAT_API_BASE_URL.replace(/\/$/, "")}/hubs/direct-calls?appName=chat`,
        {
          accessTokenFactory: () => {
            const session = getAuthSession();
            if (!session) throw new Error("The authenticated session is unavailable.");
            negotiationSession = session;
            return session.token;
          },
        },
      )
      .withAutomaticReconnect(RECONNECT_DELAYS)
      .configureLogging(LogLevel.Warning)
      .build();
    connectionRef.current = connection;

    const removeCall = (callId: string) => {
      callbacksRef.current.setIncomingCall((previous: ChatRecord | null) =>
        previous?.id === callId ? null : previous,
      );
      callbacksRef.current.setActiveCall((previous: ChatRecord | null) =>
        previous?.id === callId ? null : previous,
      );
    };

    const handleRinging = (call: DirectCall) => {
      const normalized = normalizeCall(call);
      if (!normalized?.id) return;
      const callerId = String(normalized.startedBy?.id || "");
      const current = stateRef.current;
      if (callerId === current.currentUserId) {
        callbacksRef.current.setActiveCall(normalized);
        return;
      }
      if (
        current.activeCall?.id ||
        current.incomingCall?.id ||
        current.blockedUserIds.includes(callerId)
      )
        return;

      callbacksRef.current.setCallError("");
      callbacksRef.current.setIncomingCall(normalized);
      const deliverySocket = socketRef.current;
      if (deliverySocket?.connected) {
        void deliverySocket.acknowledgeDelivery(normalized.id).catch(() => undefined);
      }
      const profile = current.buddies.find(
        (buddy) => String(getBuddySendId(buddy)) === callerId,
      );
      showChatNotification({
        title: `Incoming ${normalized.type === "video" ? "video" : "audio"} call`,
        body: `${normalized.startedBy?.name || "A chat user"} is calling you`,
        icon: getImageUrl(profile || normalized.startedBy),
        tag: `direct-call-${normalized.id}`,
        url: `${CHAT_APP_BASE_PATH}/${encodeURIComponent(normalized.chatId || "")}`,
        onClick: () => {
          // Rehydrate the modal when the user clicks a notification after the
          // incoming state was hidden by navigation or another render.
          callbacksRef.current.setCallError("");
          callbacksRef.current.setIncomingCall(normalized);
        },
        preserveCall: true,
        requireInteraction: true,
      });
      playCallNotificationSound();
    };

    const handleDelivered = (call: DirectCall) => {
      const normalized = normalizeCall(call);
      if (!normalized?.id) return;
      const current = stateRef.current;
      const isParticipant = normalized.participants?.some(
        (participant) => String(participant.userId) === current.currentUserId,
      );
      if (!isParticipant) return;
      callbacksRef.current.setIncomingCall((previous: ChatRecord | null) =>
        previous?.id === normalized.id ? normalized : previous,
      );
      callbacksRef.current.setActiveCall((previous: ChatRecord | null) =>
        previous?.id === normalized.id ? normalized : previous,
      );
    };

    const handleAccepted = (call: DirectCall) => {
      const normalized = normalizeCall(call);
      if (!normalized?.id) return;
      const current = stateRef.current;
      const isParticipant = normalized.participants?.some(
        (participant) => String(participant.userId) === current.currentUserId,
      );
      if (!isParticipant) return;
      callbacksRef.current.setIncomingCall((previous: ChatRecord | null) =>
        previous?.id === normalized.id ? null : previous,
      );
      callbacksRef.current.setActiveCall(normalized);
      showChatNotification({
        title: "Call accepted",
        body: "Your private call is ready.",
        tag: `direct-call-${normalized.id}`,
      });
    };

    const handleClosed = (call: DirectCall, message?: string) => {
      const normalized = normalizeCall(call);
      if (!normalized?.id) return;
      if (typeof window !== "undefined") {
        window.dispatchEvent(
          new CustomEvent(DIRECT_CALL_TIMELINE_EVENT, { detail: normalized }),
        );
      }
      removeCall(normalized.id);
      if (message) callbacksRef.current.setCallNotice(message);
    };

    const handlers: Array<[string, Handler]> = [
      ["direct-call:ringing", handleRinging],
      ["direct-call:delivered", handleDelivered],
      ["direct-call:accepted", handleAccepted],
      ["direct-call:declined", (call: DirectCall) => {
        const normalized = normalizeCall(call);
        const startedBy = String(normalized?.startedBy?.id || "");
        handleClosed(call);
        if (startedBy === stateRef.current.currentUserId)
          callbacksRef.current.setCallNotice("The other user declined the call.");
      }],
      ["direct-call:cancelled", (call: DirectCall) =>
        handleClosed(call, "The caller cancelled the call.")],
      ["direct-call:ended", (call: DirectCall) => handleClosed(call)],
      ["direct-call:missed", (call: DirectCall) =>
        handleClosed(call, "The call was missed.")],
      [SIGNAL_EVENT, (signal: DirectCallSignal) => {
        signalHandlersRef.current.forEach((handler) => handler(signal));
      }],
    ];
    handlers.forEach(([event, handler]) => connection.on(event, handler));

    connection.onreconnected(() => {
      reconnectHandlersRef.current.forEach((handler) => handler());
      void loadActiveCalls();
    });
    connection.onclose((error) => {
      if (!disposed && error && isUnauthorizedSignalRError(error)) {
        invalidateSessionForUnauthorized(negotiationSession);
      } else if (!disposed && error) {
        callbacksRef.current.setCallError(getErrorMessage(error));
      }
    });

    const handleAuthLogout = () => {
      disposed = true;
      void connection.stop();
    };
    window.addEventListener("auth:logout", handleAuthLogout);

    const socket: DirectCallSocket = {
      sendSignal: async (signal) => {
        if (connection.state !== HubConnectionState.Connected)
          throw new Error("Direct call signaling is not connected");
        await connection.invoke("SendSignal", signal);
      },
      acknowledgeDelivery: async (callId) => {
        if (connection.state !== HubConnectionState.Connected)
          throw new Error("Direct call signaling is not connected");
        await connection.invoke("AcknowledgeDelivery", callId);
      },
      onSignal: (handler) => {
        signalHandlersRef.current.add(handler);
        return () => signalHandlersRef.current.delete(handler);
      },
      onReconnected: (handler) => {
        reconnectHandlersRef.current.add(handler);
        return () => reconnectHandlersRef.current.delete(handler);
      },
      get connected() {
        return connection.state === HubConnectionState.Connected;
      },
    };
    socketRef.current = socket;

    const loadActiveCalls = async () => {
      const previous = stateRef.current;
      try {
        const calls = await listActiveDirectCalls();
        if (disposed) return;
        const current = stateRef.current;
        const ownCall = calls.find((call) =>
          call.participants?.some((participant) => String(participant.userId) === current.currentUserId),
        );
        if (!ownCall) {
          const staleCallIds = new Set(
            [previous.activeCall?.id, previous.incomingCall?.id]
              .filter((id) => id != null)
              .map(String),
          );
          callbacksRef.current.setActiveCall((call: ChatRecord | null) =>
            call?.id != null && staleCallIds.has(String(call.id)) ? null : call,
          );
          callbacksRef.current.setIncomingCall((call: ChatRecord | null) =>
            call?.id != null && staleCallIds.has(String(call.id)) ? null : call,
          );
          return;
        }
        const normalized = normalizeCall(ownCall);
        if (!normalized) return;
        if (normalized.status === "accepted") callbacksRef.current.setActiveCall(normalized);
        else if (String(normalized.startedBy?.id) === current.currentUserId)
          callbacksRef.current.setActiveCall(normalized);
        else {
          callbacksRef.current.setIncomingCall(normalized);
          const ownParticipant = normalized.participants?.find(
            (participant) => String(participant.userId) === current.currentUserId,
          );
          if (!ownParticipant?.deliveredAt) {
            const deliverySocket = socketRef.current;
            if (deliverySocket?.connected) {
              void deliverySocket.acknowledgeDelivery(normalized.id).catch(() => undefined);
            }
          }
        }
      } catch (error) {
        if (!disposed) callbacksRef.current.setCallError(getErrorMessage(error));
      }
    };

    void connection
      .start()
      .then(loadActiveCalls)
      .catch((error) => {
        if (isUnauthorizedSignalRError(error)) {
          invalidateSessionForUnauthorized(negotiationSession);
        } else if (!disposed) {
          callbacksRef.current.setCallError(getErrorMessage(error));
        }
      });

    return () => {
      disposed = true;
      window.removeEventListener("auth:logout", handleAuthLogout);
      handlers.forEach(([event, handler]) => connection.off(event, handler));
      signalHandlersRef.current.clear();
      reconnectHandlersRef.current.clear();
      socketRef.current = null;
      connectionRef.current = null;
      void connection.stop();
    };
  }, [currentUserId, enabled]);

  return { directCallSocketRef: socketRef };
}
