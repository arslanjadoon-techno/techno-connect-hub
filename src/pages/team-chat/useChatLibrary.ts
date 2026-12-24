import { useCallback, useEffect, useRef, useState } from "react";
import { searchChatMessagesService } from "@/services/Team-chat/chat.service";
import {
  normalizeChatMessages,
  unwrapChatMessagesResponse,
} from "./chatMessageNormalization";

type ChatRecord = Record<string, any>;

const CHAT_MEDIA_PAGE_SIZE = 50;
const CHAT_CALLS_PAGE_SIZE = 20;

const getPagination = (payload: ChatRecord) => payload?.pagination || {};

const mergeMessages = (existing: ChatRecord[], incoming: ChatRecord[]): ChatRecord[] => {
  const seen = new Set<string>();
  return [...existing, ...incoming].filter((message) => {
    const id = String(message.id ?? message.messageId ?? message.message_id ?? "");
    const conversationId = String(message.chatId ?? message.chat_id ?? message.conversationId ?? "");
    if (!id) return true;
    const key = conversationId + ":" + id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
};

export function useChatLibrary({
  bodyView,
  currentUserId,
  setLibraryLoading,
  setLibraryError,
  setLibraryMessages,
}: any) {
  const [libraryHasMore, setLibraryHasMore] = useState(false);
  const [libraryLoadingMore, setLibraryLoadingMore] = useState(false);
  const [libraryLoadMoreError, setLibraryLoadMoreError] = useState("");
  const libraryCursorRef = useRef<string | null>(null);
  const requestVersionRef = useRef(0);
  const loadingMoreRef = useRef(false);

  useEffect(() => {
    const requestVersion = ++requestVersionRef.current;
    if (bodyView !== "calls" && bodyView !== "media") {
      setLibraryHasMore(false);
      setLibraryLoadingMore(false);
      setLibraryLoadMoreError("");
      return undefined;
    }

    let cancelled = false;
    setLibraryLoading(true);
    setLibraryError("");
    setLibraryHasMore(false);
    setLibraryLoadingMore(false);
    setLibraryLoadMoreError("");
    loadingMoreRef.current = false;
    libraryCursorRef.current = null;

    const loadInitialPage = async () => {
      try {
        const isCallsPage = bodyView === "calls";
        const response = await searchChatMessagesService({
          limit: isCallsPage ? CHAT_CALLS_PAGE_SIZE : CHAT_MEDIA_PAGE_SIZE,
          ...(isCallsPage ? { type: "calls" } : {}),
        });
        if (cancelled || requestVersion !== requestVersionRef.current) return;

        const payload = unwrapChatMessagesResponse(response);
        const messages = normalizeChatMessages(payload, { currentUserId });
        const pagination = getPagination(payload);
        const nextCursor = pagination.nextCursor ?? pagination.next_cursor ?? null;
        libraryCursorRef.current = nextCursor ? String(nextCursor) : null;
        setLibraryMessages(messages);
        setLibraryHasMore(Boolean((pagination.hasMore ?? pagination.has_more) && nextCursor));
      } catch (error) {
        if (!cancelled && requestVersion === requestVersionRef.current) {
          setLibraryError(
            error instanceof Error
              ? error.message
              : bodyView === "calls"
                ? "Unable to load call history."
                : "Unable to load chat library.",
          );
        }
      } finally {
        if (!cancelled && requestVersion === requestVersionRef.current) {
          setLibraryLoading(false);
        }
      }
    };

    void loadInitialPage();
    return () => {
      cancelled = true;
      if (requestVersionRef.current === requestVersion) requestVersionRef.current += 1;
    };
  }, [
    bodyView,
    currentUserId,
    setLibraryError,
    setLibraryLoading,
    setLibraryMessages,
  ]);

  const loadMoreLibraryMessages = useCallback(async () => {
    if (
      !libraryHasMore ||
      loadingMoreRef.current ||
      (bodyView !== "calls" && bodyView !== "media")
    ) {
      return;
    }

    const cursor = libraryCursorRef.current;
    if (!cursor) {
      setLibraryHasMore(false);
      return;
    }

    loadingMoreRef.current = true;
    const requestVersion = requestVersionRef.current;
    setLibraryLoadingMore(true);
    setLibraryLoadMoreError("");

    try {
      const isCallsPage = bodyView === "calls";
      const response = await searchChatMessagesService({
        limit: isCallsPage ? CHAT_CALLS_PAGE_SIZE : CHAT_MEDIA_PAGE_SIZE,
        before: cursor,
        ...(isCallsPage ? { type: "calls" } : {}),
      });
      if (requestVersion !== requestVersionRef.current) return;

      const payload = unwrapChatMessagesResponse(response);
      const messages = normalizeChatMessages(payload, { currentUserId });
      const pagination = getPagination(payload);
      const nextCursor = pagination.nextCursor ?? pagination.next_cursor ?? null;
      libraryCursorRef.current = nextCursor ? String(nextCursor) : null;
      setLibraryMessages((previous: ChatRecord[]) => mergeMessages(previous, messages));
      setLibraryHasMore(Boolean((pagination.hasMore ?? pagination.has_more) && nextCursor));
    } catch (error) {
      if (requestVersion === requestVersionRef.current) {
        setLibraryLoadMoreError(
          error instanceof Error
            ? error.message
            : bodyView === "calls"
              ? "Unable to load more call history."
              : "Unable to load more chat history.",
        );
      }
    } finally {
      loadingMoreRef.current = false;
      if (requestVersion === requestVersionRef.current) setLibraryLoadingMore(false);
    }
  }, [
    bodyView,
    currentUserId,
    libraryHasMore,
    setLibraryMessages,
  ]);

  return {
    libraryHasMore,
    libraryLoadingMore,
    libraryLoadMoreError,
    loadMoreLibraryMessages,
  };
}