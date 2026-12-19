import { CHAT_API_BASE_URL } from "@/lib/config";
import {
  AuthSessionRequiredError,
  fetchWithAuthSession,
  getAuthSession,
} from "@/lib/auth-session";

export type DirectCallType = "audio" | "video";

export interface DirectCallParticipant {
  userId: string;
  status: string;
  deliveredAt?: string | null;
  joinedAt?: string | null;
  leftAt?: string | null;
}

export interface DirectCallActor {
  id: string;
  name: string;
  email?: string;
  profileImage?: string | null;
}

export interface DirectCall {
  id: string;
  appName?: string;
  conversationId: string;
  chatId: string;
  type: DirectCallType;
  status: string;
  startedAt: string;
  acceptedAt?: string | null;
  endedAt?: string | null;
  startedBy?: DirectCallActor | null;
  participants: DirectCallParticipant[];
}

export interface DirectCallSignal {
  callId: string;
  fromUserId: string;
  signalType: "ready" | "offer" | "answer" | "candidate" | "media-state";
  signalData: string;
}

export interface WebRtcIceServer {
  urls: string[];
  username?: string | null;
  credential?: string | null;
}

export interface DirectCallIceConfig {
  provider: "native_webrtc";
  iceServers: WebRtcIceServer[];
}

type DirectCallRequest = {
  method?: "GET" | "POST";
  body?: unknown;
};

const baseUrl = CHAT_API_BASE_URL.replace(/\/$/, "");

async function request<T>(path: string, options: DirectCallRequest = {}): Promise<T> {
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
    | { error?: string; message?: string; code?: string }
    | T
    | null;
  if (!response.ok) {
    const error = new Error(
      typeof body === "object" && body !== null && "error" in body
        ? String(body.error || body.message || "Direct call request failed")
        : "Direct call request failed",
    ) as Error & { response?: { data?: unknown } };
    error.response = { data: body };
    throw error;
  }

  return body as T;
}

export const startDirectCall = (payload: {
  conversationId?: string | number;
  userId?: string | number;
  type: DirectCallType;
}) => request<DirectCall>("/api/v1/direct-calls", { method: "POST", body: payload });

export const respondToDirectCall = (callId: string, action: "accept" | "decline") =>
  request<DirectCall>(`/api/v1/direct-calls/${encodeURIComponent(callId)}/respond`, {
    method: "POST",
    body: { action },
  });

export const endDirectCall = (callId: string) =>
  request<DirectCall>(`/api/v1/direct-calls/${encodeURIComponent(callId)}/end`, {
    method: "POST",
  });

export const listActiveDirectCalls = () =>
  request<DirectCall[]>("/api/v1/direct-calls/active");

export const getDirectCallIceConfig = (callId: string) =>
  request<DirectCallIceConfig>(
    `/api/v1/direct-calls/${encodeURIComponent(callId)}/ice-config`,
  );
