import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";
import { useAuth } from "@/lib/auth";
import { normalizeChatError } from "../team-chat/chatHealper";
import { ChatNotice } from "../team-chat/ChatSystemOverlays";
import IncomingCallDialog from "../team-chat/calls/IncomingCallDialog";
import { useCallTone } from "../team-chat/calls/useCallTone";
import DirectCallOverlay from "../team-chat/DirectCallOverlay";
import {
  endDirectCall,
  respondToDirectCall,
  startDirectCall,
  type DirectCall,
  type DirectCallType,
} from "@/services/Team-chat/directCall.service";
import { useDirectCallRealtime } from "../team-chat/useDirectCallRealtime";

const CALLS_ENABLED = true;
const UNANSWERED_CALL_TIMEOUT_MS = 60_000;

type DirectCallTarget = {
  conversationId?: string | number;
  userId?: string | number;
};

type DirectCallContextValue = {
  activeCall: DirectCall | null;
  incomingCall: DirectCall | null;
  callStarting: boolean;
  startCall: (type: DirectCallType, target: DirectCallTarget) => Promise<void>;
};

const DirectCallContext = createContext<DirectCallContextValue | null>(null);

const getCurrentUserId = (user: { id?: string | number } | null): string =>
  user?.id == null ? "" : String(user.id);

export function DirectCallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const currentUserId = getCurrentUserId(user);
  const [activeCall, setActiveCall] = useState<DirectCall | null>(null);
  const [incomingCall, setIncomingCall] = useState<DirectCall | null>(null);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callStarting, setCallStarting] = useState(false);
  const [callResponding, setCallResponding] = useState(false);
  const [callError, setCallError] = useState("");
  const [callNotice, setCallNotice] = useState("");

  const { directCallSocketRef } = useDirectCallRealtime({
    enabled: CALLS_ENABLED && Boolean(currentUserId),
    currentUserId,
    activeCall,
    incomingCall,
    blockedUserIds: [],
    buddies: [],
    setActiveCall,
    setIncomingCall,
    setCallError,
    setCallNotice,
  });

  useCallTone(
    incomingCall ? "incoming" : activeCall?.status === "ringing" ? "outgoing" : null,
  );

  const startCall = useCallback(
    async (type: DirectCallType, target: DirectCallTarget) => {
      if (!CALLS_ENABLED || callStarting) return;
      if (activeCall?.id || incomingCall?.id) {
        setCallNotice("A direct call is already active.");
        return;
      }

      setCallStarting(true);
      setCallError("");
      setCallNotice("");
      try {
        const call = await startDirectCall({ type, ...target });
        setActiveCall((current) => (current?.id === call.id ? current : call));
      } catch (error) {
        setCallNotice(normalizeChatError(error));
      } finally {
        setCallStarting(false);
      }
    },
    [activeCall?.id, callStarting, incomingCall?.id],
  );

  const respondToCall = useCallback(
    async (action: "accept" | "decline") => {
      if (!incomingCall?.id || callResponding) return;

      setCallResponding(true);
      setCallError("");
      try {
        const call = await respondToDirectCall(incomingCall.id, action);
        setIncomingCall(null);
        if (action === "accept") setActiveCall(call);
      } catch (error) {
        const message = normalizeChatError(error);
        setCallError(message);
        setCallNotice(message);
      } finally {
        setCallResponding(false);
        if (action === "decline") setIncomingCall(null);
      }
    },
    [callResponding, incomingCall?.id],
  );

  const endCall = useCallback(async () => {
    const callId = activeCall?.id;
    if (!callId) {
      setActiveCall(null);
      setCallMinimized(false);
      return;
    }

    try {
      await endDirectCall(callId);
    } catch (error) {
      setCallNotice(normalizeChatError(error));
    } finally {
      setActiveCall(null);
      setCallMinimized(false);
    }
  }, [activeCall?.id]);

  useEffect(() => {
    if (!activeCall?.id || activeCall.status !== "ringing") return undefined;
    const callId = activeCall.id;
    const timeout = window.setTimeout(() => {
      void endDirectCall(callId).catch(() => undefined);
      setActiveCall((current) => (current?.id === callId ? null : current));
      setCallMinimized(false);
    }, UNANSWERED_CALL_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [activeCall?.id, activeCall?.status]);

  useEffect(() => {
    if (!incomingCall?.id) return undefined;
    const callId = incomingCall.id;
    const timeout = window.setTimeout(() => {
      setIncomingCall((current) => (current?.id === callId ? null : current));
      void respondToDirectCall(callId, "decline").catch(() => undefined);
    }, UNANSWERED_CALL_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [incomingCall?.id]);

  const contextValue = useMemo<DirectCallContextValue>(
    () => ({ activeCall, incomingCall, callStarting, startCall }),
    [activeCall, callStarting, incomingCall, startCall],
  );

  return (
    <DirectCallContext.Provider value={contextValue}>
      {children}
      <IncomingCallDialog
        call={incomingCall}
        error={callError}
        responding={callResponding}
        minimized={callMinimized}
        onAccept={() => void respondToCall("accept")}
        onDecline={() => void respondToCall("decline")}
        onMinimize={() => setCallMinimized(true)}
        onRestore={() => setCallMinimized(false)}
      />
      <DirectCallOverlay
        activeCall={activeCall}
        accepted={activeCall?.status === "accepted"}
        minimized={callMinimized}
        currentUserId={currentUserId}
        socketRef={directCallSocketRef}
        onMinimize={() => setCallMinimized(true)}
        onRestore={() => setCallMinimized(false)}
        onEnd={() => void endCall()}
      />
      <ChatNotice message={callNotice} onClose={() => setCallNotice("")} />
    </DirectCallContext.Provider>
  );
}

export function useDirectCalls(): DirectCallContextValue {
  const context = useContext(DirectCallContext);
  if (!context) {
    throw new Error("useDirectCalls must be used inside DirectCallProvider");
  }
  return context;
}
