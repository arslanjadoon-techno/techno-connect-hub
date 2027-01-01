import { useReceiptStatus } from "../chatReceiptStatus";
import { memo } from "react";
import { Check, CheckCheck, Pin, UsersRound } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  ContextMenu,
  ContextMenuContent,
  ContextMenuItem,
  ContextMenuTrigger,
} from "@/components/ui/context-menu";
import {
  getAvailability,
  getBuddyName,
  getBuddySendId,
  getGroupId,
  getGroupName,
  getImageUrl,
  getUnreadCount,
  parseChatDate,
} from "../chatHealper";
import {
  getDeliveryState,
  getInitial,
  getLastMessagePreview,
  isDirectConversation,
} from "./chatSidebarUtils";

type Conversation = Record<string, any>;

// Keep in step with MAX_PINNED_GROUPS in ConversationList
const MAX_PINNED_GROUPS = 5;

// Created once. Building an Intl formatter is slow when done for every row on every render.
const timeFormat = new Intl.DateTimeFormat(undefined, {
  hour: "numeric",
  minute: "2-digit",
  hour12: true,
});
const shortDateFormat = new Intl.DateTimeFormat(undefined, { month: "short", day: "numeric" });
const longDateFormat = new Intl.DateTimeFormat(undefined, {
  month: "short",
  day: "numeric",
  year: "numeric",
});

function formatConversationTime(item: Conversation) {
  const value =
    item?.lastMessage?.createdAt ||
    item?.lastMessage?.created_at ||
    item?.last_message?.createdAt ||
    item?.last_message?.created_at ||
    item?.lastMessageAt ||
    item?.last_message_at ||
    item?.lastMessageTime ||
    item?.last_message_time;
  if (!value) return "";
  const date = parseChatDate(value);
  if (Number.isNaN(date.getTime())) return "";
  const now = new Date();
  if (date.toDateString() === now.toDateString()) return timeFormat.format(date);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);
  if (date.toDateString() === yesterday.toDateString()) return "Yesterday";
  return (date.getFullYear() !== now.getFullYear() ? longDateFormat : shortDateFormat).format(date);
}

function getRowImageUrl(item: Conversation) {
  return (
    getImageUrl(item) ||
    getImageUrl(item?.user) ||
    getImageUrl(item?.profile) ||
    getImageUrl(item?.participant) ||
    getImageUrl(item?.raw)
  );
}

interface Props {
  item: Conversation;
  isGroup: boolean;
  selectedChat?: Conversation | null;
  isPinned: boolean;
  canPin: boolean;
  conversationKey: string;
  onSelectBuddy: (item: Conversation) => void;
  onSelectGroup: (item: Conversation) => void;
  onTogglePin: (key: string) => void;
}

function PresenceAvatar({
  item,
  title,
  isGroup,
}: Pick<Props, "item" | "isGroup"> & { title: string }) {
  const isDirect = isDirectConversation(item, isGroup);
  const availability = isDirect ? getAvailability(item) : null;

  return (
    <span className="relative shrink-0" title={availability?.label}>
      <Avatar className="h-12 w-12 bg-primary/10 text-primary">
        <AvatarImage src={getRowImageUrl(item)} alt={`${title} profile`} />
        <AvatarFallback>
          {isDirect ? getInitial(title) : <UsersRound className="h-5 w-5" />}
        </AvatarFallback>
      </Avatar>
      {availability && (
        <span
          role="img"
          aria-label={availability.label}
          className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-background"
          style={{ backgroundColor: availability.color }}
        />
      )}
    </span>
  );
}

function ConversationListItem({
  item,
  isGroup,
  selectedChat,
  isPinned,
  canPin,
  conversationKey,
  onSelectBuddy,
  onSelectGroup,
  onTogglePin,
}: Props) {
  const title = String(isGroup ? getGroupName(item) : getBuddyName(item)) || "Conversation";
  const itemId = isGroup ? getGroupId(item) : getBuddySendId(item);
  const selected = Boolean(itemId) && String(selectedChat?.id || "") === String(itemId);
  const disabled = !itemId;
  const unreadCount = Number(getUnreadCount(item)) || 0;
  const hasUnread = unreadCount > 0;
  const last = item.lastMessage ?? item.last_message;
  const deliveryState = useReceiptStatus(last, getDeliveryState(item));

  return (
    <ContextMenu>
      <ContextMenuTrigger asChild>
        <button
          type="button"
          disabled={disabled}
          aria-current={selected ? "true" : undefined}
          onClick={() => {
            if (isGroup) onSelectGroup(item);
            else onSelectBuddy(item);
          }}
          className={`flex w-full min-w-0 items-center [content-visibility:auto] [contain-intrinsic-size:auto_73px] gap-3 pl-3 text-left text-foreground transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 ${
            selected ? "bg-primary/10" : "hover:bg-accent"
          }`}
        >
          <PresenceAvatar item={item} title={title} isGroup={isGroup} />

          {/* The divider starts after the avatar, as in WhatsApp */}
          <span className="min-w-0 flex-1 border-b border-border/50 py-3 pr-3">
            <span className="flex items-baseline gap-2">
              <span className="min-w-0 flex-1 truncate text-base font-medium" title={title}>
                {title}
              </span>
              <span
                className={`shrink-0 text-xs ${hasUnread ? "font-semibold text-primary" : "text-muted-foreground"}`}
              >
                {formatConversationTime(item)}
              </span>
            </span>

            <span className="mt-0.5 flex min-w-0 items-center gap-1.5">
              {deliveryState === "read" ? (
                <CheckCheck aria-label="Read" className="h-4 w-4 shrink-0 text-blue-600 dark:text-blue-400" />
              ) : deliveryState === "delivered" ? (
                <CheckCheck aria-label="Delivered" className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : deliveryState === "sent" ? (
                <Check aria-label="Sent" className="h-4 w-4 shrink-0 text-muted-foreground" />
              ) : null}
              <span className="min-w-0 flex-1 truncate text-sm text-muted-foreground">
                {getLastMessagePreview(item, isGroup)}
              </span>
              {isPinned && (
                <Pin
                  aria-label="Pinned conversation"
                  className="h-4 w-4 shrink-0 rotate-45 fill-current text-muted-foreground"
                />
              )}
              {hasUnread && (
                <span
                  aria-label={`${unreadCount} unread ${unreadCount === 1 ? "message" : "messages"}`}
                  className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-primary px-1.5 text-[11px] leading-none text-primary-foreground"
                >
                  {unreadCount > 99 ? "99+" : unreadCount}
                </span>
              )}
            </span>
          </span>
        </button>
      </ContextMenuTrigger>
      <ContextMenuContent>
        <ContextMenuItem
          disabled={!canPin && !isPinned}
          onSelect={() => onTogglePin(conversationKey)}
        >
          <Pin className="mr-2 h-4 w-4" />
          {isPinned ? "Unpin conversation" : "Pin conversation"}
        </ContextMenuItem>
        {!canPin && !isPinned && (
          <ContextMenuItem disabled className="text-xs">
            Maximum of {MAX_PINNED_GROUPS} groups can be pinned
          </ContextMenuItem>
        )}
      </ContextMenuContent>
    </ContextMenu>
  );
}

const conversationRowSignature = (item: Conversation, isGroup: boolean) => {
  const availability = getAvailability(item);
  const last = item.lastMessage ?? item.last_message;

  return [
    isGroup ? getGroupId(item) : getBuddySendId(item),
    isGroup ? getGroupName(item) : getBuddyName(item),
    getUnreadCount(item),
    getLastMessagePreview(item, isGroup),
    getDeliveryState(item),
    availability.label,
    availability.color,
    getRowImageUrl(item),
    // A new message can have the same text as the one before it
    last?.id ?? last?.messageId ?? last?.message_id,
    // The shown time, so nested timestamps and "Yesterday" stay correct
    formatConversationTime(item),
  ].join("\u0001");
};

// Only re-render a row when its own data or its selected state changes.
export default memo(
  ConversationListItem,
  (prev, next) =>
    prev.isGroup === next.isGroup &&
    prev.isPinned === next.isPinned &&
    prev.canPin === next.canPin &&
    prev.conversationKey === next.conversationKey &&
    prev.onTogglePin === next.onTogglePin &&
    prev.onSelectBuddy === next.onSelectBuddy &&
    prev.onSelectGroup === next.onSelectGroup &&
    String(prev.selectedChat?.id ?? "") === String(next.selectedChat?.id ?? "") &&
    conversationRowSignature(prev.item, prev.isGroup) ===
      conversationRowSignature(next.item, next.isGroup),
);
