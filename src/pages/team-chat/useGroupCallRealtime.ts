import { useEffect, useRef } from "react";
import { HubConnectionBuilder, LogLevel } from "@microsoft/signalr";
import { CHAT_API_BASE_URL } from "@/lib/config";
import {
  getAuthSession,
  invalidateSessionForUnauthorized,
  type AuthSessionSnapshot,
} from "@/lib/auth-session";
import {
  listActiveGroupCalls,
  type GroupCall,
  type GroupCallParticipant,
} from "@/services/Team-chat/groupCall.service";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";
import { playCallNotificationSound, showChatNotification } from "./chatNotifications";

export const GROUP_CALL_TIMELINE_EVENT = "group-call:timeline-updated";

const RECONNECT_DELAYS = [0, 2_000, 10_000, 30_000];
const isUnauthorizedSignalRError = (error: unknown): boolean =>
  /\b401\b|unauthorized/i.test(error instanceof Error ? error.message : String(error));

interface GroupCallRealtimeOptions {
  enabled: boolean;
  currentUserId: string;
  activeCall: GroupCall | null;
  incomingCall: GroupCall | null;
  setActiveCall: (
    value: GroupCall | null | ((previous: GroupCall | null) => GroupCall | null),
  ) => void;
  setIncomingCall: (
    value: GroupCall | null | ((previous: GroupCall | null) => GroupCall | null),
  ) => void;
  setCallError: (value: string) => void;
  setCallNotice: (value: string) => void;
}

type Handler = (call: GroupCall) => void;

export function useGroupCallRealtime({
  enabled,
  currentUserId,
  activeCall,
  incomingCall,
  setActiveCall,
  setIncomingCall,
  setCallError,
  setCallNotice,
}: GroupCallRealtimeOptions) {
  const stateRef = useRef({ activeCall, incomingCall, currentUserId });
  const callbacksRef = useRef({ setActiveCall, setIncomingCall, setCallError, setCallNotice });

  stateRef.current = { activeCall, incomingCall, currentUserId };
  callbacksRef.current = { setActiveCall, setIncomingCall, setCallError, setCallNotice };

  useEffect(() => {
    const initialSession = enabled && currentUserId ? getAuthSession() : null;
    if (!initialSession) return undefined;

    let disposed = false;
    let negotiationSession: AuthSessionSnapshot = initialSession;
    const connection = new HubConnectionBuilder()
      .withUrl(
        `${CHAT_API_BASE_URL.replace(/\/$/, "")}/hubs/group-calls?appName=chat`,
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

    const clearCall = (callId: string) => {
      callbacksRef.current.setIncomingCall((previous) =>
        previous?.id === callId ? null : previous,
      );
      callbacksRef.current.setActiveCall((previous) => (previous?.id === callId ? null : previous));
    };

    const participantForCurrentUser = (call: GroupCall): GroupCallParticipant | undefined =>
      call.participants?.find(
        (participant) => String(participant.userId) === stateRef.current.currentUserId,
      );

    const handleStarted = (call: GroupCall) => {
      const normalized = normalizeGroupCall(call);
      if (!normalized) return;
      const participant = participantForCurrentUser(normalized);
      if (!participant) return;

      const isCaller = String(normalized.startedBy?.id || "") === stateRef.current.currentUserId;
      if (isCaller || participant.status === "joined") {
        callbacksRef.current.setActiveCall(normalized);
        return;
      }

      if (stateRef.current.activeCall?.id || stateRef.current.incomingCall?.id) return;
      callbacksRef.current.setCallError("");
      callbacksRef.current.setIncomingCall(normalized);
      showChatNotification({
        title: `Incoming group ${normalized.type === "video" ? "video" : "voice"} call`,
        body: `${normalized.startedBy?.name || "A team member"} started a group call`,
        tag: `group-call-${normalized.id}`,
        url: `${CHAT_APP_BASE_PATH}/${encodeURIComponent(normalized.chatId || "")}`,
        preserveCall: true,
        requireInteraction: true,
      });
      playCallNotificationSound();
    };

    const handleUpdated = (call: GroupCall) => {
      const normalized = normalizeGroupCall(call);
      if (!normalized || !participantForCurrentUser(normalized)) return;
      const current = stateRef.current;
      const isCaller = String(normalized.startedBy?.id || "") === current.currentUserId;
      if (isCaller || participantForCurrentUser(normalized)?.status === "joined") {
        callbacksRef.current.setIncomingCall((previous) =>
          previous?.id === normalized.id ? null : previous,
        );
        callbacksRef.current.setActiveCall((previous) =>
          previous?.id === normalized.id || !previous ? normalized : previous,
        );
      }
    };

    const handleTerminal = (call: GroupCall, message?: string) => {
      const normalized = normalizeGroupCall(call);
      if (!normalized) return;
      if (typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(GROUP_CALL_TIMELINE_EVENT, { detail: normalized }));
      }
      clearCall(normalized.id);
      if (message) callbacksRef.current.setCallNotice(message);
    };

    const handlers: Array<[string, Handler]> = [
      ["group-call:started", handleStarted],
      ["group-call:participant-joined", handleUpdated],
      ["group-call:participant-declined", handleUpdated],
      ["group-call:participant-left", handleUpdated],
      ["group-call:ended", (call) => handleTerminal(call)],
      ["group-call:missed", (call) => handleTerminal(call, "The group call was missed.")],
    ];
    handlers.forEach(([event, handler]) => connection.on(event, handler));

    const loadActiveCalls = async () => {
      const previous = stateRef.current;
      try {
        const calls = await listActiveGroupCalls();
        if (disposed) return;
        const current = stateRef.current;
        const ownCall = calls.find((call) => participantForCurrentUser(call));
        if (!ownCall) {
          const staleCallIds = new Set(
            [previous.activeCall?.id, previous.incomingCall?.id]
              .filter((id) => id != null)
              .map(String),
          );
          callbacksRef.current.setActiveCall((call) =>
            call?.id != null && staleCallIds.has(String(call.id)) ? null : call,
          );
          callbacksRef.current.setIncomingCall((call) =>
            call?.id != null && staleCallIds.has(String(call.id)) ? null : call,
          );
          return;
        }
        const normalized = normalizeGroupCall(ownCall);
        if (!normalized) return;
        const participant = participantForCurrentUser(normalized);
        const isCaller = String(normalized.startedBy?.id || "") === current.currentUserId;
        if (isCaller || participant?.status === "joined") {
          callbacksRef.current.setActiveCall(normalized);
        } else if (!current.activeCall?.id) {
          callbacksRef.current.setIncomingCall(normalized);
        }
      } catch (error) {
        if (!disposed)
          callbacksRef.current.setCallError(
            error instanceof Error ? error.message : "Group call connection failed",
          );
      }
    };

    connection.onreconnected(() => {
      void loadActiveCalls();
    });
    connection.onclose((error) => {
      if (!disposed && error && isUnauthorizedSignalRError(error)) {
        invalidateSessionForUnauthorized(negotiationSession);
      } else if (!disposed && error) {
        callbacksRef.current.setCallError(error.message);
      }
    });

    const handleAuthLogout = () => {
      disposed = true;
      void connection.stop();
    };
    window.addEventListener("auth:logout", handleAuthLogout);

    void connection
      .start()
      .then(loadActiveCalls)
      .catch((error: unknown) => {
        if (isUnauthorizedSignalRError(error)) {
          invalidateSessionForUnauthorized(negotiationSession);
        } else if (!disposed) {
          callbacksRef.current.setCallError(
            error instanceof Error ? error.message : "Group call connection failed",
          );
        }
      });

    return () => {
      disposed = true;
      window.removeEventListener("auth:logout", handleAuthLogout);
      handlers.forEach(([event, handler]) => connection.off(event, handler));
      void connection.stop();
    };
  }, [currentUserId, enabled]);
}

function normalizeGroupCall(call: GroupCall | null | undefined): GroupCall | null {
  if (!call?.id) return null;
  return {
    ...call,
    id: String(call.id),
    chatId: String(call.chatId || call.conversationId || ""),
    participants: Array.isArray(call.participants) ? call.participants : [],
  };
}
