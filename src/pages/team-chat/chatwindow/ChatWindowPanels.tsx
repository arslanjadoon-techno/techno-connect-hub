import type { MouseEvent, PointerEvent, ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import { Check, Loader2, Pin, Users } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { getChatUsersService } from "@/services/Team-chat/chat.service";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from "@/components/ui/tooltip";
import {
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  getGroupId,
  getGroupName,
  getImageUrl,
} from "../chatHealper";
import { mergeChatSearchItems, readChatSearchPage } from "../chatSearchPagination";

type ChatRecord = Record<string, any>;
interface ToolBtnProps {
  title: string;
  icon: ReactNode;
  disabled?: boolean;
  onClick?: (event: MouseEvent<HTMLButtonElement>) => void;
  onPointerDown?: (event: PointerEvent<HTMLButtonElement>) => void;
}
interface PinnedMessage {
  text?: string;
  [key: string]: unknown;
}
interface ForwardMessageDialogProps {
  availableChats?: ChatRecord[];
  availableChatsHasMore?: boolean;
  loadingMoreChats?: boolean;
  forwardMessage?: unknown;
  onClose: () => void;
  onLoadMoreChats?: () => void;
  onForwardToChats: (chats: ChatRecord[]) => void | Promise<void>;
  selectedChat?: ChatRecord | null;
}

function getForwardTargetKey(chat: ChatRecord) {
  const group = chat.__conversationType === "group" || chat.type === "group";
  const id = group
    ? getGroupId(chat)
    : getBuddySendId(chat) || chat.directConversationId || chat.chat_id || chat.chatId;
  const fallback = group ? getGroupName(chat) : getBuddyName(chat);
  return `${group ? "group" : "direct"}:${String(id || fallback || "")}`;
}

export function ToolBtn({ title, icon, disabled, onClick, onPointerDown }: ToolBtnProps) {
  return (
    <TooltipProvider>
      <Tooltip>
        <TooltipTrigger asChild>
          <Button
            variant="ghost"
            size="icon"
            className="h-7 w-7 rounded-md text-muted-foreground hover:text-foreground"
            disabled={disabled}
            onClick={onClick}
            onPointerDown={onPointerDown}
          >
            {icon}
          </Button>
        </TooltipTrigger>
        <TooltipContent>{title}</TooltipContent>
      </Tooltip>
    </TooltipProvider>
  );
}

export function PinnedMessageBanner({
  latestPinnedMessage,
  pinnedCount,
  onClick,
}: {
  latestPinnedMessage?: PinnedMessage | null;
  pinnedCount: number;
  onClick?: () => void;
}) {
  if (!latestPinnedMessage) return null;
  return (
    <button
      type="button"
      onClick={onClick}
      className="sticky top-0 z-20 flex w-full items-center gap-2 border-b border-l-4 border-border border-l-primary bg-background px-4 py-2 text-left text-foreground shadow-sm hover:bg-accent"
    >
      <Pin className="h-4 w-4 shrink-0 text-primary" />
      <div className="min-w-0 flex-1">
        <p className="truncate text-xs font-bold">Pinned message</p>
        <p className="truncate text-xs text-muted-foreground">
          {latestPinnedMessage.text || "Attachment"}
        </p>
      </div>
      {pinnedCount > 1 && <span className="shrink-0 text-xs font-bold">+{pinnedCount - 1}</span>}
    </button>
  );
}

export function ForwardMessageDialog({
  availableChats = [],
  availableChatsHasMore = false,
  loadingMoreChats = false,
  forwardMessage,
  onClose,
  onLoadMoreChats,
  onForwardToChats,
  selectedChat,
}: ForwardMessageDialogProps) {
  const [search, setSearch] = useState("");
  const [selectedTargetRecords, setSelectedTargetRecords] = useState<ChatRecord[]>([]);
  const [forwarding, setForwarding] = useState(false);
  const [directoryUsers, setDirectoryUsers] = useState<ChatRecord[]>([]);
  const [directoryPage, setDirectoryPage] = useState(1);
  const [directoryHasMore, setDirectoryHasMore] = useState(false);
  const [directoryLoading, setDirectoryLoading] = useState(false);
  const [directoryError, setDirectoryError] = useState("");
  const directoryRequestRef = useRef(0);
  const directoryLoadMoreRef = useRef(false);

  useEffect(() => {
    setSearch("");
    setSelectedTargetRecords([]);
    setForwarding(false);
    setDirectoryUsers([]);
    setDirectoryPage(1);
    setDirectoryHasMore(false);
    setDirectoryError("");
  }, [forwardMessage]);

  useEffect(() => {
    const requestId = ++directoryRequestRef.current;
    const query = search.trim();
    setDirectoryUsers([]);
    setDirectoryPage(1);
    setDirectoryHasMore(false);
    setDirectoryError("");

    if (!forwardMessage || !query) {
      setDirectoryLoading(false);
      return undefined;
    }

    const timer = window.setTimeout(() => {
      setDirectoryLoading(true);
      void getChatUsersService({
        excludeSelf: true,
        search: query,
        page: 1,
        pageSize: 50,
        limit: 50,
      })
        .then((response) => {
          if (requestId !== directoryRequestRef.current) return;
          const page = readChatSearchPage<ChatRecord>(response);
          const users = page.items;
          setDirectoryUsers(users.map((user) => ({ ...user, __conversationType: "person" })));
          setDirectoryHasMore(page.hasMore);
        })
        .catch((error) => {
          if (requestId === directoryRequestRef.current) {
            setDirectoryError(
              error instanceof Error ? error.message : "Unable to search people to forward to.",
            );
          }
        })
        .finally(() => {
          if (requestId === directoryRequestRef.current) setDirectoryLoading(false);
        });
    }, 250);

    return () => {
      window.clearTimeout(timer);
      if (directoryRequestRef.current === requestId) directoryRequestRef.current += 1;
    };
  }, [forwardMessage, search]);

  const loadMorePeople = async () => {
    const query = search.trim();
    if (!query || !directoryHasMore || directoryLoading || directoryLoadMoreRef.current) return;

    const requestId = directoryRequestRef.current;
    const nextPage = directoryPage + 1;
    directoryLoadMoreRef.current = true;
    setDirectoryLoading(true);
    setDirectoryError("");

    try {
      const response = await getChatUsersService({
        excludeSelf: true,
        search: query,
        page: nextPage,
        pageSize: 50,
        limit: 50,
      });
      if (requestId !== directoryRequestRef.current) return;

      const page = readChatSearchPage<ChatRecord>(response);
      const users = page.items;
      setDirectoryUsers((previous) =>
        mergeChatSearchItems(
          previous,
          users.map((user) => ({ ...user, __conversationType: "person" })),
          getForwardTargetKey,
        ),
      );
      setDirectoryPage(nextPage);
      setDirectoryHasMore(page.hasMore);
    } catch (error) {
      if (requestId === directoryRequestRef.current) {
        setDirectoryError(
          error instanceof Error ? error.message : "Unable to load more people.",
        );
      }
    } finally {
      directoryLoadMoreRef.current = false;
      if (requestId === directoryRequestRef.current) setDirectoryLoading(false);
    }
  };

  const candidateMap = new Map<string, ChatRecord>();
  [...availableChats, ...directoryUsers].forEach((chat) => {
    const key = getForwardTargetKey(chat);
    if (key !== "direct:" && key !== "group:") candidateMap.set(key, candidateMap.get(key) || chat);
  });
  const candidates = Array.from(candidateMap.values());

  const targets = candidates.filter((chat) => {
    const id =
      chat.__conversationType === "group"
        ? getGroupId(chat)
        : getBuddySendId(chat) || chat.directConversationId || chat.chat_id || chat.chatId;
    const selectedId = selectedChat?.id;
    if (String(id || "") === String(selectedId || "")) return false;
    const query = search.trim().toLowerCase();
    if (!query) return true;
    return `${getBuddyName(chat)} ${getGroupName(chat)} ${getBuddyEmail(chat)}`
      .toLowerCase()
      .includes(query);
  });
  const selectedTargets = selectedTargetRecords;
  const selectedTargetKeys = new Set(selectedTargets.map(getForwardTargetKey));

  const toggleTarget = (chat: ChatRecord) => {
    const key = getForwardTargetKey(chat);
    setSelectedTargetRecords((previous) => {
      const alreadySelected = previous.some((item) => getForwardTargetKey(item) === key);
      return alreadySelected
        ? previous.filter((item) => getForwardTargetKey(item) !== key)
        : [...previous, chat];
    });
  };

  const handleForward = async () => {
    if (selectedTargets.length === 0 || forwarding) return;

    setForwarding(true);
    try {
      await onForwardToChats(selectedTargets);
    } finally {
      setForwarding(false);
    }
  };

  return (
    <Dialog open={Boolean(forwardMessage)} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Forward to conversations</DialogTitle>
        </DialogHeader>
        <Input
          autoFocus
          value={search}
          onChange={(event) => setSearch(event.target.value)}
          placeholder="Search people or conversations"
        />
        <p className="text-xs text-muted-foreground">Select one or more conversations.</p>
        <div className="max-h-[360px] min-w-0 overflow-y-auto overscroll-contain [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
          <div className="space-y-1 p-0.5">
            {directoryLoading && (
              <p role="status" className="px-3 py-2 text-center text-xs text-muted-foreground">
                Searching people…
              </p>
            )}
            {directoryError && (
              <p role="alert" className="px-3 py-2 text-center text-xs text-destructive">
                {directoryError}
              </p>
            )}
            {targets.map((chat) => {
              const group = chat.__conversationType === "group" || chat.type === "group";
              const title = group ? getGroupName(chat) : getBuddyName(chat);
              const key = getForwardTargetKey(chat);
              const selected = selectedTargetKeys.has(key);
              return (
                <button
                  type="button"
                  key={key}
                  aria-pressed={selected}
                  onClick={() => toggleTarget(chat)}
                  className={`flex w-full items-center gap-3 rounded-md p-2 text-left transition-colors hover:bg-accent ${selected ? "bg-accent ring-1 ring-primary/30" : ""}`}
                >
                  <Avatar className="h-8 w-8">
                    <AvatarImage src={getImageUrl(chat)} />
                    <AvatarFallback>
                      {group ? <Users className="h-4 w-4" /> : String(title).charAt(0)}
                    </AvatarFallback>
                  </Avatar>
                  <span className="min-w-0">
                    <span className="block truncate text-sm font-semibold">{title}</span>
                    <span className="block truncate text-xs text-muted-foreground">
                      {group ? "Group" : getBuddyEmail(chat)}
                    </span>
                  </span>
                  <span
                    aria-hidden="true"
                    className={`ml-auto flex h-5 w-5 shrink-0 items-center justify-center rounded-full border ${selected ? "border-primary bg-primary text-primary-foreground" : "border-border text-transparent"}`}
                  >
                    <Check className="h-3.5 w-3.5" />
                  </span>
                </button>
              );
            })}
            {targets.length === 0 && !directoryLoading && (
              <p className="p-4 text-center text-sm text-muted-foreground">
                {search.trim() ? "No matching conversations or people." : "No chats available."}
              </p>
            )}
            {directoryHasMore && (
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={() => void loadMorePeople()}
                disabled={directoryLoading}
              >
                {directoryLoading ? "Loading people…" : "Load more people"}
              </Button>
            )}
            {availableChatsHasMore && onLoadMoreChats && (
              <Button
                type="button"
                variant="ghost"
                className="w-full"
                onClick={onLoadMoreChats}
                disabled={loadingMoreChats}
              >
                {loadingMoreChats ? "Loading conversations…" : "Load more conversations"}
              </Button>
            )}
          </div>
        </div>
        <DialogFooter>
          <Button variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button disabled={selectedTargets.length === 0 || forwarding} onClick={handleForward}>
            {forwarding && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
            Forward{selectedTargets.length > 0 ? ` (${selectedTargets.length})` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

export function LoadingIcon({ size = 14 }: { size?: number }) {
  return <Loader2 className="animate-spin" style={{ width: size, height: size }} />;
}
