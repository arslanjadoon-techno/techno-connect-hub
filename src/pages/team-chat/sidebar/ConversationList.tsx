import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Loader2, MessageCircle } from "lucide-react";
import { getBuddySendId, getGroupId, getUnreadCount } from "../chatHealper";
import {
  setChatConversationPinnedService,
  setDirectChatConversationPinnedService,
} from "@/services/Team-chat/chat.service";
import ConversationListItem from "./ConversationListItem";
import { getConversationActivityTime, getConversationKey } from "../chatConversationKeys";
import { countPinnedGroups } from "../chatPinning";

type Conversation = Record<string, any>;
type Filter = "all" | "chats" | "groups" | "unread";

interface Props {
  connectUrl?: string;
  conversationsHasMore?: boolean;
  conversationsLoading?: boolean;
  allConversationItems?: Conversation[];
  filteredItems?: Conversation[];
  loadError?: string | null;
  loading?: boolean;
  onLoadMoreConversations?: () => void;
  onLoadMoreUsers?: () => void;
  onRefresh?: () => void;
  onSelectBuddy: (item: Conversation) => void;
  onSelectGroup: (item: Conversation) => void;
  searchLoading?: boolean;
  userSearchHasMore?: boolean;
  userSearchError?: string;
  selectedChat?: Conversation | null;
  currentUserId?: string;
}

const EMPTY: Conversation[] = [];
const MAX_PINNED_GROUPS = 5;

const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "All" },
  { value: "unread", label: "Unread" },
  { value: "chats", label: "Chats" },
  { value: "groups", label: "Groups" },
];

const EMPTY_TEXT: Record<Filter, { title: string; hint: string }> = {
  all: { title: "No conversations found", hint: "Try a different search, or start a new chat." },
  unread: { title: "No unread chats", hint: "New unread messages will appear here." },
  chats: { title: "No chats found", hint: "Your direct chats will appear here." },
  groups: { title: "No groups found", hint: "Your group chats will appear here." },
};

const CHIP_BASE =
  "shrink-0 whitespace-nowrap rounded-full px-2.5 py-1.5 text-[13px] font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";
const CHIP_ACTIVE = "bg-primary/10 text-primary";
const CHIP_IDLE = "bg-muted text-muted-foreground hover:text-foreground";
const LINK_BUTTON = "font-medium text-primary hover:underline disabled:opacity-60";

export default function ConversationList({
  allConversationItems = EMPTY,
  filteredItems = EMPTY,
  conversationsHasMore = false,
  conversationsLoading = false,
  loadError,
  loading = false,
  onLoadMoreConversations,
  onLoadMoreUsers,
  onRefresh,
  onSelectBuddy,
  onSelectGroup,
  searchLoading = false,
  userSearchHasMore = false,
  userSearchError = "",
  selectedChat,
  currentUserId = "",
}: Props) {
  const [conversationFilter, setConversationFilter] = useState<Filter>("all");
  const [pinOverrides, setPinOverrides] = useState<Record<string, boolean>>({});
  const [pinError, setPinError] = useState<string | null>(null);
  const pinMigrationUserRef = useRef<string | null>(null);

  useEffect(() => {
    setPinOverrides({});
    setPinError(null);
  }, [currentUserId]);

  useEffect(() => {
    const userId = currentUserId.trim();
    if (!userId || pinMigrationUserRef.current === userId || typeof window === "undefined") return;

    pinMigrationUserRef.current = userId;
    const storageKey = `chat:pinned-conversations:v1:${encodeURIComponent(userId)}`;
    let storedKeys: unknown;
    try {
      storedKeys = JSON.parse(window.localStorage.getItem(storageKey) || "[]");
    } catch {
      return;
    }
    if (!Array.isArray(storedKeys)) return;

    const migrateLegacyPins = async () => {
      let migratedGroupCount = 0;
      for (const value of storedKeys) {
        if (typeof value !== "string") continue;
        const separator = value.indexOf(":");
        if (separator < 0) continue;

        const kind = value.slice(0, separator);
        const targetId = value.slice(separator + 1);
        if (!targetId) continue;

        if (kind === "group") {
          if (migratedGroupCount >= MAX_PINNED_GROUPS) continue;
          migratedGroupCount += 1;
          await setChatConversationPinnedService(targetId, true);
        } else if (kind === "direct") {
          await setChatConversationPinnedService(targetId, true);
        } else if (kind === "direct-user") {
          await setDirectChatConversationPinnedService(targetId, true);
        }
      }

      window.localStorage.removeItem(storageKey);
      onRefresh?.();
    };

    void migrateLegacyPins().catch((error) => {
      pinMigrationUserRef.current = null;
      setPinError(error instanceof Error ? error.message : "Unable to migrate saved pins.");
    });
  }, [currentUserId, onRefresh]);

  const isPinnedFor = useCallback(
    (item: Conversation, key: string) =>
      Object.prototype.hasOwnProperty.call(pinOverrides, key)
        ? pinOverrides[key]
        : Boolean(item.isPinned ?? item.is_pinned),
    [pinOverrides],
  );
  const pinnedKeys = useMemo(
    () => filteredItems
      .filter((item) => isPinnedFor(item, getConversationKey(item)))
      .map(getConversationKey)
      .filter(Boolean),
    [filteredItems, isPinnedFor],
  );
  const pinnedGroupCount = useMemo(
    () => countPinnedGroups(allConversationItems, getConversationKey, isPinnedFor),
    [allConversationItems, isPinnedFor],
  );

  const togglePinned = useCallback(
    async (item: Conversation, isGroup: boolean, key: string) => {
      const wasPinned = isPinnedFor(item, key);
      const nextPinned = !wasPinned;
      const targetId = isGroup ? getGroupId(item) : getBuddySendId(item);
      if (!targetId) {
        setPinError("This conversation is not ready to pin yet.");
        return;
      }
      if (isGroup && nextPinned && pinnedGroupCount >= MAX_PINNED_GROUPS) {
        setPinError(`You can pin up to ${MAX_PINNED_GROUPS} groups.`);
        return;
      }

      setPinOverrides((previous) => ({ ...previous, [key]: nextPinned }));
      setPinError(null);
      try {
        if (isGroup) {
          await setChatConversationPinnedService(String(targetId), nextPinned);
        } else {
          await setDirectChatConversationPinnedService(String(targetId), nextPinned);
        }
        onRefresh?.();
      } catch (error) {
        setPinOverrides((previous) => ({ ...previous, [key]: wasPinned }));
        onRefresh?.();
        setPinError(error instanceof Error ? error.message : "Unable to update the pin.");
      }
    },
    [isPinnedFor, onRefresh, pinnedGroupCount],
  );

  const { visibleItems, unreadChats } = useMemo(() => {
    const pinned = new Set(pinnedKeys);
    const visible: Conversation[] = [];
    let unread = 0;
    for (const item of filteredItems) {
      const type = item.__conversationType;
      const unreadCount = Number(getUnreadCount(item)) || 0;
      if (unreadCount > 0) unread += 1;
      const matchesFilter =
        conversationFilter === "all" ||
        (conversationFilter === "chats" && type === "person") ||
        (conversationFilter === "groups" && type === "group") ||
        (conversationFilter === "unread" && unreadCount > 0);
      if (matchesFilter) visible.push(item);
    }
    // Like WhatsApp: pinned first, newest activity first within each section
    visible.sort(
      (first, second) =>
        Number(pinned.has(getConversationKey(second))) -
          Number(pinned.has(getConversationKey(first))) ||
        getConversationActivityTime(second) - getConversationActivityTime(first),
    );
    return { visibleItems: visible, unreadChats: unread };
  }, [filteredItems, conversationFilter, pinnedKeys]);

  const canLoadMore = conversationsHasMore && Boolean(onLoadMoreConversations);
  const canLoadMorePeople = userSearchHasMore && Boolean(onLoadMoreUsers);
  const isEmpty = !loading && !searchLoading && !loadError && visibleItems.length === 0;

  return (
    <div className="flex min-h-0 flex-1 flex-col overflow-y-auto overscroll-contain scroll-smooth bg-background [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
      <div
        role="group"
        aria-label="Conversation filters"
        className="sticky top-0 z-10 flex shrink-0 flex-wrap gap-1.5 bg-background px-2 py-2"
      >
        {FILTERS.map((filter) => {
          const active = filter.value === conversationFilter;
          return (
            <button
              key={filter.value}
              type="button"
              aria-pressed={active}
              onClick={() => setConversationFilter(filter.value)}
              className={`${CHIP_BASE} ${active ? CHIP_ACTIVE : CHIP_IDLE}`}
            >
              {filter.label}
              {filter.value === "unread" && unreadChats > 0 && (
                <span className="ml-1.5">{unreadChats > 99 ? "99+" : unreadChats}</span>
              )}
            </button>
          );
        })}
      </div>

      {searchLoading && (
        <div role="status" className="flex items-center gap-2 px-4 py-2 text-xs text-muted-foreground">
          <Loader2 className="h-3.5 w-3.5 animate-spin text-primary" />
          Searching chats…
        </div>
      )}

      {loadError && (
        <div
          role="alert"
          className="mx-3 mb-2 rounded-lg bg-destructive/10 p-3 text-sm text-destructive"
        >
          <p>{loadError}</p>
          {onRefresh && (
            <button type="button" className="mt-2 font-medium underline" onClick={onRefresh}>
              Try again
            </button>
          )}
        </div>
      )}

      {userSearchError && (
        <div role="alert" className="mx-3 mb-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {userSearchError}
        </div>
      )}

      {pinError && (
        <div role="alert" className="mx-3 mt-2 rounded-lg bg-destructive/10 px-3 py-2 text-xs text-destructive">
          {pinError}
        </div>
      )}

      {loading ? (
        <div role="status" className="flex justify-center py-10">
          <Loader2
            className="h-6 w-6 animate-spin text-primary"
            aria-label="Loading conversations"
          />
        </div>
      ) : (
        <div className="flex flex-col">
          {visibleItems.map((item) => {
            const group = item.__conversationType === "group";
            const key = getConversationKey(item);
            const isPinned = pinnedKeys.includes(key);
            return (
              <ConversationListItem
                key={`${item.__conversationType}-${key}`}
                item={item}
                isGroup={group}
                isPinned={isPinned}
                canPin={!group || isPinned || pinnedGroupCount < MAX_PINNED_GROUPS}
                conversationKey={key}
                selectedChat={selectedChat}
                onSelectBuddy={onSelectBuddy}
                onSelectGroup={onSelectGroup}
                onTogglePin={() => {
                  void togglePinned(item, group, key);
                }}
              />
            );
          })}
        </div>
      )}

      {isEmpty && (
        <div className="flex flex-col items-center px-6 py-12 text-center">
          <MessageCircle className="mb-3 h-10 w-10 text-muted-foreground" />
          <p className="text-foreground">
            {EMPTY_TEXT[conversationFilter].title}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            {canLoadMore
              ? "Load more to check older conversations."
              : EMPTY_TEXT[conversationFilter].hint}
          </p>
        </div>
      )}

      {!loading && canLoadMore && (
        <button
          type="button"
          className={`${LINK_BUTTON} flex shrink-0 items-center justify-center gap-2 py-3 text-sm`}
          disabled={conversationsLoading}
          onClick={onLoadMoreConversations}
        >
          {conversationsLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          {conversationsLoading ? "Loading conversations…" : "Load more conversations"}
        </button>
      )}

      {!loading && canLoadMorePeople && (
        <button
          type="button"
          className={`${LINK_BUTTON} flex shrink-0 items-center justify-center gap-2 py-3 text-sm`}
          disabled={searchLoading}
          onClick={onLoadMoreUsers}
        >
          {searchLoading && <Loader2 className="h-4 w-4 animate-spin" />}
          {searchLoading ? "Loading people…" : "Load more people"}
        </button>
      )}
    </div>
  );
}
