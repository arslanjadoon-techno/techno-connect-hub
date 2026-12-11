import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import { useAuth } from "@/lib/auth";
import {
  endGroupCall,
  leaveGroupCall,
  respondToGroupCall,
  startGroupCall,
  type GroupCall,
  type GroupCallType,
} from "@/services/Team-chat/groupCall.service";
import { normalizeChatError } from "../team-chat/chatHealper";
import { ChatNotice } from "../team-chat/ChatSystemOverlays";
import GroupCallOverlay from "../team-chat/GroupCallOverlay";
import GroupIncomingCallDialog from "../team-chat/calls/GroupIncomingCallDialog";
import { useCallTone } from "../team-chat/calls/useCallTone";
import { useGroupCallRealtime } from "../team-chat/useGroupCallRealtime";
import { GroupCallContext, type GroupCallContextValue } from "./groupCallContext";

const GROUP_CALLS_ENABLED = true;
const UNANSWERED_GROUP_CALL_TIMEOUT_MS = 60_000;

const getCurrentUserId = (user: { id?: string | number } | null): string =>
  user?.id == null ? "" : String(user.id);

export function GroupCallProvider({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  const currentUserId = getCurrentUserId(user);
  const [activeCall, setActiveCall] = useState<GroupCall | null>(null);
  const [incomingCall, setIncomingCall] = useState<GroupCall | null>(null);
  const [callMinimized, setCallMinimized] = useState(false);
  const [callStarting, setCallStarting] = useState(false);
  const [callResponding, setCallResponding] = useState(false);
  const [callError, setCallError] = useState("");
  const [callNotice, setCallNotice] = useState("");

  useGroupCallRealtime({
    enabled: GROUP_CALLS_ENABLED && Boolean(currentUserId),
    currentUserId,
    activeCall,
    incomingCall,
    setActiveCall,
    setIncomingCall,
    setCallError,
    setCallNotice,
  });

  useCallTone(incomingCall ? "incoming" : activeCall?.status === "ringing" ? "outgoing" : null);

  const startCall = useCallback(
    async (type: GroupCallType, conversationId: string | number) => {
      if (!GROUP_CALLS_ENABLED || callStarting) return;
      if (activeCall?.id || incomingCall?.id) {
        setCallNotice("A group call is already active.");
        return;
      }

      setCallStarting(true);
      setCallError("");
      setCallNotice("");
      try {
        const call = await startGroupCall({ conversationId, type });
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
        const call = await respondToGroupCall(incomingCall.id, action);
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

    const isStarter = String(activeCall.startedBy?.id || "") === currentUserId;
    try {
      if (isStarter) await endGroupCall(callId);
      else await leaveGroupCall(callId);
    } catch (error) {
      setCallNotice(normalizeChatError(error));
    } finally {
      setActiveCall(null);
      setCallMinimized(false);
    }
  }, [activeCall, currentUserId]);

  useEffect(() => {
    if (!activeCall?.id || activeCall.status !== "ringing") return undefined;
    const callId = activeCall.id;
    const timeout = window.setTimeout(() => {
      void endGroupCall(callId).catch(() => undefined);
      setActiveCall((current) => (current?.id === callId ? null : current));
      setCallMinimized(false);
    }, UNANSWERED_GROUP_CALL_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [activeCall?.id, activeCall?.status]);

  useEffect(() => {
    if (!incomingCall?.id) return undefined;
    const callId = incomingCall.id;
    const timeout = window.setTimeout(() => {
      setIncomingCall((current) => (current?.id === callId ? null : current));
      void respondToGroupCall(callId, "decline").catch(() => undefined);
    }, UNANSWERED_GROUP_CALL_TIMEOUT_MS);
    return () => window.clearTimeout(timeout);
  }, [incomingCall?.id]);

  const contextValue = useMemo<GroupCallContextValue>(
    () => ({ activeCall, incomingCall, callStarting, startGroupCall: startCall }),
    [activeCall, callStarting, incomingCall, startCall],
  );

  return (
    <GroupCallContext.Provider value={contextValue}>
      {children}
      <GroupIncomingCallDialog
        call={incomingCall}
        responding={callResponding}
        minimized={callMinimized}
        onAccept={() => void respondToCall("accept")}
        onDecline={() => void respondToCall("decline")}
        onMinimize={() => setCallMinimized(true)}
        onRestore={() => setCallMinimized(false)}
      />
      <GroupCallOverlay
        activeCall={activeCall}
        minimized={callMinimized}
        currentUserId={currentUserId}
        onMinimize={() => setCallMinimized(true)}
        onRestore={() => setCallMinimized(false)}
        onEnd={() => void endCall()}
      />
      <ChatNotice
        message={callNotice || callError}
        onClose={() => {
          setCallNotice("");
          setCallError("");
        }}
      />
    </GroupCallContext.Provider>
  );
}
