import { AUTH_PATHS, CHAT_API_BASE_URL } from "@/lib/config";
import { getStoredUser } from "@/lib/api/client";
import {
  AuthSessionRequiredError,
  fetchWithAuthSession,
  getAuthSession,
} from "@/lib/auth-session";
import { resolveChatFileUploadTimeoutMs } from "@/services/Team-chat/chatUploadTimeout";

// ==================================================================
//  Types
// ==================================================================

type ChatId = string | number;
type ChatParams = Record<string, unknown>;
type ChatPayload = Record<string, unknown>;
type UserIdList = Array<string | number>;

const CHAT_PAGE_SIZE = 50;
const configuredChatFileUploadTimeoutMs = Number(import.meta.env.VITE_CHAT_UPLOAD_TIMEOUT_MS);
const CHAT_FILE_UPLOAD_TIMEOUT_MS = resolveChatFileUploadTimeoutMs(
  Number.isFinite(configuredChatFileUploadTimeoutMs)
    ? configuredChatFileUploadTimeoutMs
    : undefined,
);

type ChatPageParams = {
  limit?: number;
} & ({ before?: string; after?: never } | { before?: never; after?: string });

export interface ChatPagination {
  limit: number;
  hasMore: boolean;
  nextCursor: string | null;
  syncCursor: string | null;
}

export interface ChatMessagesPage {
  chatId: string;
  messages: ChatPayload[];
  unreadCount: number;
  pagination: ChatPagination;
}

export interface ChatMessagesResponse {
  success: boolean;
  data: ChatMessagesPage;
}

export interface ChatConversationsResponse {
  success: boolean;
  data: ChatPayload[];
  pagination: ChatPagination;
}

export interface ChatPinnedConversationsResponse {
  success: boolean;
  data: ChatPayload[];
}

type RequestConfig = {
  headers?: Record<string, string>;
  params?: ChatParams;
  auth?: boolean;
  /** Set false to skip the in-flight dedupe cache. Useful for polling. */
  dedupe?: boolean;
};

export type ChatFileUploadOptions = {
  signal?: AbortSignal;
  onProgress?: (loaded: number, total: number) => void;
};

export type ChatNotePayload = {
  title: string;
  content: string;
  isPinned?: boolean;
  isArchived?: boolean;
};

interface LoginCredentials {
  login?: string;
  email?: string;
  password: string;
}

// ==================================================================
//  In-flight request dedupe — merges identical concurrent GETs
// ==================================================================

const inFlight = new Map<string, Promise<unknown>>();

const buildDedupeKey = (
  method: string,
  path: string,
  params: ChatParams | undefined,
  sessionKey: string,
): string | null => {
  if (method !== "GET") return null;
  const sortedParams = params
    ? Object.entries(params)
        .filter(([, v]) => v !== undefined && v !== null)
        .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))
    : [];
  return `${sessionKey}:${method}:${path}:${JSON.stringify(sortedParams)}`;
};

// ==================================================================
//  Request core
// ==================================================================

const apiRequest = async <T>(
  path: string,
  method: string,
  body?: unknown,
  config: RequestConfig = {},
): Promise<T> => {
  const session = config.auth === false ? null : getAuthSession();
  if (config.auth !== false && !session) throw new AuthSessionRequiredError();
  const sessionKey = session ? `${session.version}:${session.token}` : "public";
  const dedupeKey = config.dedupe !== false
    ? buildDedupeKey(method, path, config.params, sessionKey)
    : null;

  if (dedupeKey && inFlight.has(dedupeKey)) {
    return inFlight.get(dedupeKey) as Promise<T>;
  }

  const run = async (): Promise<T> => {
    const url = new URL(`${CHAT_API_BASE_URL}${path}`);
    if (config.params) {
      for (const [key, value] of Object.entries(config.params)) {
        if (value !== undefined && value !== null) {
          url.searchParams.set(key, String(value));
        }
      }
    }

    const token = session?.token;
    const isFormData = body instanceof FormData;

    const headers: Record<string, string> = {
      ...(isFormData ? {} : { "Content-Type": "application/json" }),
      ...(token ? { token } : {}),
      ...(config.headers ?? {}),
    };

    const request = {
      method,
      headers,
      body: body === undefined ? undefined : isFormData ? (body as FormData) : JSON.stringify(body),
    } satisfies RequestInit;
    const response = session
      ? await fetchWithAuthSession(url.toString(), request, session)
      : await fetch(url.toString(), request);

    // 204 or empty body → no JSON to parse
    if (response.status === 204) {
      return undefined as T;
    }

    // Always read as text first; JSON.parse only if there's content
    const text = await response.text();
    let payload: any = null;
    if (text) {
      try {
        payload = JSON.parse(text);
      } catch {
        payload = null;
      }
    }

    if (!response.ok) {
      const message =
        payload?.error ??
        payload?.message ??
        (response.status === 429
          ? "Too many chat requests. Please wait a moment and try again."
          : `Chat request failed (${response.status})`);

      const error = new Error(message) as Error & {
        status?: number;
        code?: string;
        details?: unknown;
      };
      error.status = response.status;
      error.code = payload?.code;
      error.details = payload?.details;
      throw error;
    }

    return payload as T;
  };

  const promise = run();

  if (dedupeKey) {
    inFlight.set(dedupeKey, promise);
    // Clean up without creating a second rejected promise. Calling finally()
    // here without handling its returned promise causes an extra
    // "Uncaught (in promise)" in the browser when the request fails.
    promise.then(
      () => inFlight.delete(dedupeKey),
      () => inFlight.delete(dedupeKey),
    );
  }

  return promise;
};

// ==================================================================
//  HTTP verbs
// ==================================================================

const api = {
  get: <T = unknown>(path: string, config?: RequestConfig) =>
    apiRequest<T>(path, "GET", undefined, config),
  post: <T = unknown>(path: string, body?: unknown, config?: RequestConfig) =>
    apiRequest<T>(path, "POST", body, config),
  put: <T = unknown>(path: string, body?: unknown, config?: RequestConfig) =>
    apiRequest<T>(path, "PUT", body, config),
  patch: <T = unknown>(path: string, body?: unknown, config?: RequestConfig) =>
    apiRequest<T>(path, "PATCH", body, config),
  delete: <T = unknown>(path: string, config?: RequestConfig) =>
    apiRequest<T>(path, "DELETE", undefined, config),
};

// ==================================================================
//  Shared helpers
// ==================================================================

const CHAT_HEADERS: RequestConfig = {
  headers: {
    // Backend chat controllers use X-App-Name to select the chat tenant.
    "x-app-name": "chat",
  },
};

const chatConfig = (params?: ChatParams): RequestConfig => ({
  ...CHAT_HEADERS,
  params,
});

// ==================================================================
//  Auth
// ==================================================================

export const loginChatService = ({ login, email, password }: LoginCredentials) =>
  api.post(AUTH_PATHS.login, { email: email || login, password }, { auth: false });

// ==================================================================
//  Users / status
// ==================================================================

export const getChatStatusService = () => api.get("/api/v1/chat/users/me", CHAT_HEADERS);

export const getChatUsersService = (params: ChatParams = {}) =>
  api.get("/api/v1/chat/users", chatConfig({ limit: 50, ...params }));

export const updateChatStatusService = (presence: string) => {
  const normalizedPresence = presence.trim().toLowerCase();
  const canonicalPresence =
    normalizedPresence === "dnd" || normalizedPresence === "do not disturb"
      ? "do_not_disturb"
      : normalizedPresence;

  return api.patch("/api/v1/chat/users/me/presence", { presence: canonicalPresence }, CHAT_HEADERS);
};

/**
 * Requests an explicit offline transition during logout. The backend keeps
 * this operation connection-aware so another active tab/device is not taken
 * offline accidentally.
 */
export const setChatOfflineService = () =>
  api.post("/api/v1/chat/users/me/offline", {}, CHAT_HEADERS);

// ==================================================================
//  Settings
// ==================================================================

export const getChatSettingsService = () =>
  api.get("/api/v1/chat/preferences/settings", CHAT_HEADERS);

export const updateChatSettingsService = (settings: ChatPayload) =>
  api.put("/api/v1/chat/preferences/settings", settings, CHAT_HEADERS);

export const muteConversationService = (chatId: ChatId) =>
  api.post(`/api/v1/chat/preferences/mute/${encodeURIComponent(chatId)}`, {}, CHAT_HEADERS);

export const unmuteConversationService = (chatId: ChatId) =>
  api.delete(`/api/v1/chat/preferences/mute/${encodeURIComponent(chatId)}`, CHAT_HEADERS);

// ==================================================================
//  Notes
// ==================================================================

export const getNotes = (includeArchived = false) =>
  api.get("/api/v1/notes", chatConfig({ includeArchived }));

export const getNote = (id: ChatId) =>
  api.get(`/api/v1/notes/${encodeURIComponent(id)}`, CHAT_HEADERS);

export const createNote = (note: ChatNotePayload) => api.post("/api/v1/notes", note, CHAT_HEADERS);

export const updateNote = (id: ChatId, note: ChatNotePayload) =>
  api.put(`/api/v1/notes/${encodeURIComponent(id)}`, note, CHAT_HEADERS);

export const deleteNote = (id: ChatId) =>
  api.delete(`/api/v1/notes/${encodeURIComponent(id)}`, CHAT_HEADERS);

// ==================================================================
//  Conversations
// ==================================================================

export const getChatConversationsService = (params: ChatPageParams = {}) =>
  api.get<ChatConversationsResponse>(
    "/api/v1/chat",
    chatConfig({ limit: CHAT_PAGE_SIZE, ...params }),
  );

export const getPinnedChatConversationsService = () =>
  api.get<ChatPinnedConversationsResponse>("/api/v1/chat/pinned", CHAT_HEADERS);

export const setChatConversationPinnedService = (chatId: ChatId, isPinned: boolean) =>
  api.put(`/api/v1/chat/${encodeURIComponent(chatId)}/pin`, { isPinned }, CHAT_HEADERS);

export const setDirectChatConversationPinnedService = (userId: ChatId, isPinned: boolean) =>
  api.put(`/api/v1/chat/direct/${encodeURIComponent(userId)}/pin`, { isPinned }, CHAT_HEADERS);

export const openDirectChatService = (userId: ChatId) =>
  api.post("/api/v1/chat/direct", { userId: String(userId || "") }, CHAT_HEADERS);

// ==================================================================
//  Groups
// ==================================================================

export const createGroupChatService = ({
  title,
  userIds,
}: {
  title: string;
  userIds: UserIdList;
}) => api.post("/api/v1/chat/groups", { title, userIds }, CHAT_HEADERS);

export const updateGroupConversationService = (chatId: ChatId, title: string) =>
  api.patch(
    `/api/v1/chat/${encodeURIComponent(chatId)}/group`,
    { title },
    CHAT_HEADERS,
  );

export const addGroupMembersService = (chatId: ChatId, userIds: UserIdList) =>
  api.post(`/api/v1/chat/${encodeURIComponent(chatId)}/members`, { userIds }, CHAT_HEADERS);

export const removeGroupMemberService = (chatId: ChatId, userId: ChatId) =>
  api.delete(
    `/api/v1/chat/${encodeURIComponent(chatId)}/members/${encodeURIComponent(userId)}`,
    CHAT_HEADERS,
  );

export const setGroupMemberRoleService = (chatId: ChatId, userId: ChatId, role: "admin" | "member") =>
  api.patch(
    "/api/v1/chat/" + encodeURIComponent(chatId) + "/members/" + encodeURIComponent(userId) + "/role",
    { role },
    CHAT_HEADERS,
  );

export const leaveGroupConversationService = (chatId: ChatId) =>
  api.post(`/api/v1/chat/${encodeURIComponent(chatId)}/leave`, {}, CHAT_HEADERS);

export const deleteGroupConversationService = (chatId: ChatId) =>
  api.delete(`/api/v1/chat/${encodeURIComponent(chatId)}`, CHAT_HEADERS);

export const transferGroupOwnershipService = (chatId: ChatId, userId: ChatId) =>
  api.post(`/api/v1/chat/${encodeURIComponent(chatId)}/transfer-owner`, { userId }, CHAT_HEADERS);

// ==================================================================
//  Messages
// ==================================================================

export const getChatMessagesService = (
  chatId: ChatId,
  params: ChatPageParams = {},
) =>
  api.get<ChatMessagesResponse>(
    `/api/v1/chat/${encodeURIComponent(chatId)}/messages`,
    chatConfig({ limit: CHAT_PAGE_SIZE, ...params }),
  );

export const getChatMessageInfoService = (chatId: ChatId, messageId: ChatId) =>
  api.get(
    `/api/v1/chat/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/info`,
    CHAT_HEADERS,
  );

export const clearChatHistoryService = (chatId: ChatId) =>
  api.post(`/api/v1/chat/${encodeURIComponent(chatId)}/clear-history`, {}, CHAT_HEADERS);

export const sendConversationMessageService = (
  chatId: ChatId,
  text: string,
  options: ChatPayload = {},
) =>
  api.post(
    `/api/v1/chat/${encodeURIComponent(chatId)}/messages`,
    { text, ...options },
    CHAT_HEADERS,
  );

export const editConversationMessageService = (
  chatId: ChatId,
  messageId: ChatId,
  text: string,
  options: ChatPayload = {},
) =>
  api.patch(
    `/api/v1/chat/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
    { text, ...options },
    CHAT_HEADERS,
  );

export const deleteConversationMessageService = (chatId: ChatId, messageId: ChatId) =>
  api.delete(
    `/api/v1/chat/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}`,
    CHAT_HEADERS,
  );

export const pinConversationMessageService = (chatId: ChatId, messageId: ChatId, pinned: boolean) =>
  api.patch(
    `/api/v1/chat/${encodeURIComponent(chatId)}/messages/${encodeURIComponent(messageId)}/pin`,
    { pinned },
    CHAT_HEADERS,
  );

export const searchChatMessagesService = (params: ChatParams = {}) =>
  api.get("/api/v1/chat/messages/search", chatConfig(params));

export const sendDirectMessageService = async (
  userId: ChatId,
  text: string,
  options: ChatPayload = {},
) => {
  const messageResponse: any = await api.post(
    `/api/v1/chat/direct/${encodeURIComponent(userId)}/messages`,
    { text, ...options },
    CHAT_HEADERS,
  );

  const result = messageResponse?.data?.data ?? messageResponse?.data ?? {};
  const sentMessage = result.SentMessage ?? result.sentMessage ?? result.message ?? result;
  const chatId =
    result.ChatId ??
    result.chatId ??
    result.chat_id ??
    result.conversationId ??
    result.conversation_id;

  if (!chatId) throw new Error("Unable to create direct conversation");

  return {
    ...messageResponse,
    data: {
      ...messageResponse.data,
      data: {
        ...(sentMessage || {}),
        chatId,
        conversationId: chatId,
        chat: result.Chat ?? result.chat,
      },
    },
  };
};

// ==================================================================
//  Files
// ==================================================================

const createAbortError = () => {
  const error = new Error("Upload cancelled.");
  error.name = "AbortError";
  return error;
};

const createUploadTimeoutError = () => {
  const error = new Error("File upload timed out.");
  error.name = "TimeoutError";
  return error;
};

/**
 * Uploads one chat file while preserving the existing multipart endpoint.
 * fetch() cannot report upload progress in browsers, so this chat-specific
 * helper uses XHR and keeps the same auth and response contract.
 */
export const shareConversationFileService = (
  chatId: ChatId,
  file: File,
  options: ChatFileUploadOptions = {},
) => {
  const formData = new FormData();
  formData.append("file", file, file.name || "document");
  const session = getAuthSession();
  if (!session) return Promise.reject(new AuthSessionRequiredError());

  return new Promise<any>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    const url = `${CHAT_API_BASE_URL}/api/v1/chat/${encodeURIComponent(chatId)}/files`;
    let settled = false;

    const finish = (callback: () => void) => {
      if (settled) return;
      settled = true;
      options.signal?.removeEventListener("abort", abort);
      callback();
    };

    const abort = () => {
      if (!settled) xhr.abort();
    };

    const timeoutMs = CHAT_FILE_UPLOAD_TIMEOUT_MS;
    xhr.open("POST", url, true);
    xhr.timeout = timeoutMs;
    xhr.setRequestHeader("x-app-name", "chat");
    xhr.setRequestHeader("token", session.token);

    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) options.onProgress?.(event.loaded, event.total);
    };

    xhr.onload = () => {
      const text = xhr.responseText || "";
      let payload: any = null;
      if (text) {
        try {
          payload = JSON.parse(text);
        } catch {
          payload = null;
        }
      }

      if (xhr.status >= 200 && xhr.status < 300) {
        finish(() => resolve(payload));
        return;
      }

      const error = new Error(
        payload?.error ??
          payload?.message ??
          (xhr.status === 429
            ? "Too many chat requests. Please wait a moment and try again."
            : `Chat request failed (${xhr.status})`),
      ) as Error & { status?: number; code?: string; details?: unknown };
      error.status = xhr.status;
      error.code = payload?.code;
      error.details = payload?.details;
      finish(() => reject(error));
    };

    xhr.onerror = () => finish(() => reject(new Error("Network error while uploading the file.")));
    xhr.ontimeout = () => finish(() => reject(createUploadTimeoutError()));
    xhr.onabort = () => finish(() => reject(createAbortError()));

    if (options.signal?.aborted) {
      xhr.abort();
      return;
    }

    options.signal?.addEventListener("abort", abort, { once: true });
    xhr.send(formData);
  });
};

export const deleteConversationFileService = (chatId: ChatId, attachmentId: string) =>
  api.delete(
    `/api/v1/chat/${encodeURIComponent(chatId)}/files/${encodeURIComponent(attachmentId)}`,
    CHAT_HEADERS,
  );

export const getChatFileUrlService = (attachmentId: ChatId) =>
  api.get(
    `/api/v1/chat/files/${encodeURIComponent(attachmentId)}/url`,
    CHAT_HEADERS,
  );

// ==================================================================
//  Read receipts
// ==================================================================

export const markConversationReadService = (chatId: ChatId) =>
  api.post(`/api/v1/chat/${encodeURIComponent(chatId)}/read`, {}, CHAT_HEADERS);

// ==================================================================
//  Reactions
// ==================================================================

export const addMessageReactionService = (chatId: ChatId, messageId: ChatId, emoji: string) =>
  api.post(
    `/api/v1/chat/${encodeURIComponent(
      chatId,
    )}/messages/${encodeURIComponent(messageId)}/reactions`,
    { emoji },
    CHAT_HEADERS,
  );

export const removeMessageReactionService = (chatId: ChatId, messageId: ChatId, emoji: string) =>
  api.delete(
    `/api/v1/chat/${encodeURIComponent(
      chatId,
    )}/messages/${encodeURIComponent(messageId)}/reactions/${encodeURIComponent(emoji)}`,
    CHAT_HEADERS,
  );

