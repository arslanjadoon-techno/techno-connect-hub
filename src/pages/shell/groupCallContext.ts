import { createContext, useContext } from "react";
import type { GroupCall, GroupCallType } from "@/services/Team-chat/groupCall.service";

export interface GroupCallContextValue {
  activeCall: GroupCall | null;
  incomingCall: GroupCall | null;
  callStarting: boolean;
  startGroupCall: (type: GroupCallType, conversationId: string | number) => Promise<void>;
}

export const GroupCallContext = createContext<GroupCallContextValue | null>(null);

export function useGroupCalls(): GroupCallContextValue {
  const context = useContext(GroupCallContext);
  if (!context) throw new Error("useGroupCalls must be used inside GroupCallProvider");
  return context;
}
