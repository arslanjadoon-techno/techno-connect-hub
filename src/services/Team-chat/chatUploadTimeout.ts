export const DEFAULT_CHAT_FILE_UPLOAD_TIMEOUT_MS = 5 * 60 * 1_000;
export const MIN_CHAT_FILE_UPLOAD_TIMEOUT_MS = 30 * 1_000;
export const MAX_CHAT_FILE_UPLOAD_TIMEOUT_MS = 30 * 60 * 1_000;

export function resolveChatFileUploadTimeoutMs(timeoutMs?: number): number {
  if (typeof timeoutMs !== "number" || !Number.isFinite(timeoutMs) || timeoutMs <= 0) {
    return DEFAULT_CHAT_FILE_UPLOAD_TIMEOUT_MS;
  }

  return Math.min(
    MAX_CHAT_FILE_UPLOAD_TIMEOUT_MS,
    Math.max(MIN_CHAT_FILE_UPLOAD_TIMEOUT_MS, Math.floor(timeoutMs)),
  );
}