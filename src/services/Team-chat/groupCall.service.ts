import { CHAT_API_BASE_URL } from "@/lib/config";
import {
  AuthSessionRequiredError,
  fetchWithAuthSession,
  getAuthSession,
} from "@/lib/auth-session";

export type GroupCallType = "audio" | "video";
export type GroupCallStatus = "ringing" | "active" | "cancelled" | "ended" | "missed";
export type GroupCallParticipantStatus = "invited" | "joined" | "declined" | "left" | "missed";

export interface GroupCallActor {
  id: string;
  name: string;
  email?: string;
  profileImage?: string | null;
}

export interface GroupCallParticipant {
  userId: string;
  status: GroupCallParticipantStatus | string;
  respondedAt?: string | null;
  joinedAt?: string | null;
  leftAt?: string | null;
  user?: GroupCallActor | null;
}

export interface GroupCall {
  id: string;
  appName?: string;
  conversationId: string;
  chatId: string;
  type: GroupCallType;
  status: GroupCallStatus | string;
  provider: string;
  providerRoomId?: string | null;
  maxParticipants: number;
  startedAt: string;
  activeAt?: string | null;
  endedAt?: string | null;
  startedBy?: GroupCallActor | null;
  participants: GroupCallParticipant[];
}

export interface GroupCallJoinDetails {
  callId: string;
  provider: string;
  roomId: string;
  serverUrl?: string | null;
  token?: string | null;
  iceServers?: WebRtcIceServer[];
  expiresAt?: string | null;
}

export interface WebRtcIceServer {
  urls: string[];
  username?: string | null;
  credential?: string | null;
}

type GroupCallRequest = {
  method?: "GET" | "POST";
  body?: unknown;
};

const baseUrl = CHAT_API_BASE_URL.replace(/\/$/, "");

async function request<T>(path: string, options: GroupCallRequest = {}): Promise<T> {
  const session = getAuthSession();
  if (!session) throw new AuthSessionRequiredError();
  const token = session.token;
  const request = {
    method: options.method || "GET",
    headers: {
      Accept: "application/json",
      ...(options.body === undefined ? {} : { "Content-Type": "application/json" }),
      ...(token ? { Authorization: `Bearer ${token}`, token } : {}),
      "X-App-Name": "chat",
    },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  } satisfies RequestInit;
  const response = await fetchWithAuthSession(`${baseUrl}${path}`, request, session);

  const body = (await response.json().catch(() => null)) as
    { error?: string; message?: string; code?: string } | T | null;
  if (!response.ok) {
    const error = new Error(
      typeof body === "object" && body !== null && "error" in body
        ? String(body.error || body.message || "Group call request failed")
        : "Group call request failed",
    ) as Error & { response?: { data?: unknown } };
    error.response = { data: body };
    throw error;
  }

  return body as T;
}

export const startGroupCall = (payload: {
  conversationId: string | number;
  type: GroupCallType;
  maxParticipants?: number;
}) => request<GroupCall>("/api/v1/group-calls", { method: "POST", body: payload });

export const respondToGroupCall = (callId: string, action: "accept" | "join" | "decline") =>
  request<GroupCall>(`/api/v1/group-calls/${encodeURIComponent(callId)}/respond`, {
    method: "POST",
    body: { action },
  });

export const leaveGroupCall = (callId: string) =>
  request<GroupCall>(`/api/v1/group-calls/${encodeURIComponent(callId)}/leave`, {
    method: "POST",
  });

export const endGroupCall = (callId: string) =>
  request<GroupCall>(`/api/v1/group-calls/${encodeURIComponent(callId)}/end`, {
    method: "POST",
  });

export const listActiveGroupCalls = () => request<GroupCall[]>("/api/v1/group-calls/active");

export const getGroupCallJoinDetails = (callId: string) =>
  request<GroupCallJoinDetails>(`/api/v1/group-calls/${encodeURIComponent(callId)}/join-details`);
