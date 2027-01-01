import { useEffect, type ReactNode } from "react";
import {
  ArrowLeft,
  Ban,
  Bell,
  BellOff,
  CalendarDays,
  MoreHorizontal,
  Paperclip,
  Phone,
  Search,
  Trash2,
  UsersRound,
  Video,
  X,
  type LucideIcon,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getAvailability, getBuddyName, getImageUrl, parseChatDate } from "../chatHealper";
import GroupActions from "./GroupActions";

function MenuItem({
  icon: Icon,
  children,
  onClick,
  destructive = false,
}: {
  icon: LucideIcon;
  children: ReactNode;
  onClick: () => void;
  destructive?: boolean;
}) {
  return (
    <button
      type="button"
      role="menuitem"
      className={`flex w-full items-center gap-3  px-3 py-2.5 text-left text-sm font-normal focus-visible:outline-none ${
        destructive
          ? "text-destructive hover:bg-destructive/10 focus-visible:bg-destructive/10"
          : "hover:bg-accent focus-visible:bg-accent"
      }`}
      onClick={onClick}
    >
      <Icon className={`h-4 w-4 shrink-0 ${destructive ? "" : "text-muted-foreground"}`} />
      {children}
    </button>
  );
}

export default function ChatWindowHeader(props: Record<string, any>) {
  const {
    chatMenuOpen,
    chatMenuRef,
    currentUser,
    groupInfoOpen,
    groupMembers,
    groupMenuAnchor,
    handleBlockUser,
    isGroup,
    isGroupAdmin,
    isGroupMuted,
    isSamePerson,
    leaveConfirmOpen,
    messageSearchOpen,
    messageSearchTerm,
    onClearChat,
    onCloseChat,
    onOpenAddMembers,
    onOpenChatMenu,
    onLeaveGroup,
    onDeleteGroup,
    onRenameGroup,
    onRemoveGroupMember,
    onSetGroupMemberAdmin,
    onScheduleCall,
    onStartConversationCall,
    onStartGroupCall,
    callStarting = false,
    onSearchMessages,
    onToggleGroupMute,
    muteConversationId,
    onTransferOwnership,
    onViewUser,
    isGroupOwner,
    selectedChat,
    selectedUserBlocked,
    setChatMenuOpen,
    setGroupInfoOpen,
    setGroupMenuAnchor,
    filteredSearchMessages = [],
    setLeaveConfirmOpen,
    setMediaDialogOpen,
    setMessageSearchOpen,
    setMessageSearchTerm,
    setScheduleCallOpen,
    setSelectedChat,
    title,
    typingUser,
    searchLoading = false,
    searchError = "",
    searchHasMore = false,
    searchLoadMoreError = "",
    onLoadMoreSearchResults,
  } = props;

  const displayTitle = String(title || "Conversation");
  const profileUser = selectedChat?.raw || selectedChat || {};
  const canViewUser = !isGroup && Boolean(selectedChat);
  const profileName = getBuddyName(profileUser) || displayTitle;
  const profileImageUrl = getImageUrl(selectedChat) || getImageUrl(profileUser);
  const profileAvailability = getAvailability(profileUser);
  const memberCount = Array.isArray(groupMembers) ? groupMembers.length : 0;
  const subtitle = typingUser
    ? "typing…"
    : isGroup
      ? memberCount > 0
        ? `${memberCount} ${memberCount === 1 ? "member" : "members"}`
        : "Group conversation"
      : "Direct message";
  const onStartCall = isGroup ? onStartGroupCall : onStartConversationCall;
  const callLabel = isGroup ? "group" : "direct";

  const closeSearch = () => {
    setMessageSearchOpen(false);
    setMessageSearchTerm("");
  };

  // Escape closes the chat options menu.
  useEffect(() => {
    if (!chatMenuOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setChatMenuOpen(false);
    };
    document.addEventListener("keydown", onKeyDown);
    return () => document.removeEventListener("keydown", onKeyDown);
  }, [chatMenuOpen, setChatMenuOpen]);

  const closeMenuAnd = (action?: () => void) => () => {
    action?.();
    setChatMenuOpen(false);
  };

  return (
    <>
      <header className="relative z-30  flex min-h-14 items-center gap-2 border-b border-border/70 bg-card/95 px-2.5 py-1.5 shadow-sm backdrop-blur sm:px-3">
        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 shrink-0 md:hidden"
          aria-label="Back to chats"
          title="Back to chats"
          onClick={() => setSelectedChat?.(null)}
        >
          <ArrowLeft />
        </Button>

        {/* On phones the title gives way to the search box while searching. */}
        {canViewUser ? (
          <span
            className={`relative ${messageSearchOpen ? "hidden sm:inline-block" : "inline-block"}`}
          >
            <button
              type="button"
              className="rounded-full focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              aria-label={`View ${profileName}`}
              title={`View ${profileName}`}
              onClick={() => onViewUser?.(profileUser)}
            >
              <Avatar className="h-9 w-9 bg-primary/10 text-primary ring-1 ring-border/60">
                <AvatarImage src={profileImageUrl} alt={`${profileName} profile`} />
                <AvatarFallback>{profileName.charAt(0).toUpperCase()}</AvatarFallback>
              </Avatar>
            </button>
            <span
              className="absolute bottom-0 right-0 h-3 w-3 rounded-full border-2 border-card"
              style={{ backgroundColor: profileAvailability.color }}
              title={profileAvailability.label}
              aria-label={profileAvailability.label}
            />
          </span>
        ) : (
          <Avatar
            className={`h-9 w-9 shrink-0 bg-primary/10 text-primary ring-1 ring-border/60 ${messageSearchOpen ? "hidden sm:flex" : ""}`}
          >
            <AvatarImage src={profileImageUrl} alt={`${displayTitle} profile`} />
            <AvatarFallback>
              <UsersRound className="h-5 w-5" />
            </AvatarFallback>
          </Avatar>
        )}

        <div className={`min-w-0 flex-1 ${messageSearchOpen ? "hidden sm:block" : ""}`}>
          {canViewUser ? (
            <button
              type="button"
              className="block max-w-full truncate text-left text-[15px] font-semibold leading-tight hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              title={`View ${profileName}`}
              onClick={() => onViewUser?.(profileUser)}
            >
              {displayTitle}
            </button>
          ) : (
            <h2 className="truncate text-[15px] font-semibold leading-tight" title={displayTitle}>
              {displayTitle}
            </h2>
          )}
          <p
            className={`truncate text-xs leading-tight ${typingUser ? "text-primary" : "text-muted-foreground"}`}
            aria-live="polite"
          >
            {subtitle}
          </p>
        </div>

        {messageSearchOpen ? (
          <div className="relative z-50 min-w-0 flex-1 sm:w-[280px] sm:flex-none">
            <div className="flex h-9 w-full items-center rounded-lg border border-primary bg-primary/5 px-2">
              <Search className="mr-1.5 h-4 w-4 shrink-0 text-muted-foreground" />

              <input
                autoFocus
                type="search"
                aria-label="Search messages in this conversation"
                value={messageSearchTerm}
                onChange={(event) => setMessageSearchTerm(event.target.value)}
                onKeyDown={(event) => {
                  if (event.key === "Escape") closeSearch();
                }}
                placeholder="Search messages"
                className="min-w-0 flex-1 bg-transparent py-1.5 text-[13px] outline-none"
              />

              <button
                type="button"
                aria-label="Close message search"
                onClick={closeSearch}
                className="rounded p-1 hover:bg-accent focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
              >
                <X className="h-4 w-4" />
              </button>
            </div>

            {messageSearchTerm.trim() && (
              <div className="absolute left-0 right-0 top-full mt-2 max-h-[min(18rem,50dvh)] overflow-y-auto rounded-lg border bg-popover p-1 text-popover-foreground shadow-lg [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
                {searchLoading && filteredSearchMessages.length === 0 ? (
                  <p
                    role="status"
                    aria-live="polite"
                    className="px-3 py-3 text-center text-xs text-muted-foreground"
                  >
                    Searching messages…
                  </p>
                ) : searchError ? (
                  <p role="alert" className="px-3 py-3 text-center text-xs text-destructive">
                    {searchError}
                  </p>
                ) : filteredSearchMessages.length > 0 ? (
                  <>
                    {filteredSearchMessages.map((message: any, index: number) => (
                      <button
                        key={message.id ?? index}
                        type="button"
                        className="block w-full rounded-md px-3 py-2.5 text-left transition-colors hover:bg-accent focus-visible:bg-accent focus-visible:outline-none"
                        onClick={() => {
                          if (!message.id) return;
                          closeSearch();
                          props.onJumpToMessage?.(message);
                        }}
                      >
                        <div className="mb-1 flex items-center justify-between gap-3">
                          <span className="truncate text-xs text-primary">
                            {message.sender?.name || message.authorName || "Unknown user"}
                          </span>

                          <span className="shrink-0 text-[10px] text-muted-foreground">
                            {message.createdAt
                              ? parseChatDate(message.createdAt).toLocaleString([], {
                                  day: "2-digit",
                                  month: "short",
                                  hour: "2-digit",
                                  minute: "2-digit",
                                  hour12: true,
                                })
                              : ""}
                          </span>
                        </div>

                        <p className="line-clamp-2 break-words text-sm leading-5 text-muted-foreground">
                          {message.text || "Attachment"}
                        </p>
                      </button>
                    ))}
                    {searchLoadMoreError && (
                      <p role="alert" className="px-3 py-2 text-center text-xs text-destructive">
                        {searchLoadMoreError}
                      </p>
                    )}
                    {searchHasMore && onLoadMoreSearchResults && (
                      <button
                        type="button"
                        className="w-full rounded-md px-3 py-2 text-center text-xs font-medium text-primary hover:bg-accent disabled:opacity-60"
                        onClick={onLoadMoreSearchResults}
                        disabled={searchLoading}
                      >
                        {searchLoading ? "Loading more messages…" : "Load more messages"}
                      </button>
                    )}
                  </>
                ) : (
                  <p className="px-3 py-3 text-center text-xs text-muted-foreground">
                    No messages match "{messageSearchTerm.trim()}".
                  </p>
                )}
              </div>
            )}
          </div>
        ) : (
          <Button
            size="icon"
            variant="ghost"
            className="h-9 w-9 shrink-0"
            title="Search messages"
            aria-label="Search messages"
            onClick={() => {
              setMessageSearchOpen(true);
              onSearchMessages?.();
            }}
          >
            <Search />
          </Button>
        )}

        {onStartCall && (
          <div
            className={`shrink-0 items-center gap-0.5 sm:gap-1 ${messageSearchOpen ? "hidden sm:flex" : "flex"}`}
            role="group"
            aria-label={`${callLabel} call actions`}
          >
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 shrink-0 touch-manipulation rounded-md"
              title={`Start ${callLabel} voice call`}
              aria-label={`Start ${callLabel} voice call`}
              disabled={callStarting}
              onClick={() => onStartCall("audio")}
            >
              <Phone className="h-5 w-5" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 shrink-0 touch-manipulation rounded-md"
              title={`Start ${callLabel} video call`}
              aria-label={`Start ${callLabel} video call`}
              disabled={callStarting}
              onClick={() => onStartCall("video")}
            >
              <Video className="h-5 w-5" />
            </Button>
          </div>
        )}

        <Button
          size="icon"
          variant="ghost"
          className="h-9 w-9 shrink-0"
          title="More chat options"
          aria-label="More chat options"
          aria-haspopup="menu"
          aria-expanded={isGroup ? Boolean(groupMenuAnchor) : Boolean(chatMenuOpen)}
          data-chat-menu-trigger
          onClick={(event) => {
            if (isGroup) {
              // Read the target now: it is cleared before the state updater may run.
              const trigger = event.currentTarget;
              setGroupMenuAnchor((anchor: HTMLElement | null) => (anchor ? null : trigger));
            } else {
              setChatMenuOpen((open: boolean) => !open);
            }

            onOpenChatMenu?.();
          }}
        >
          <MoreHorizontal />
        </Button>

        <Button
          size="icon"
          variant="ghost"
          className={`h-9 w-9 shrink-0 ${messageSearchOpen ? "hidden sm:inline-flex" : "inline-flex"}`}
          title={isGroup ? "Close group chat" : "Close conversation"}
          aria-label={isGroup ? "Close group chat" : "Close conversation"}
          onClick={() => {
            if (onCloseChat) {
              onCloseChat();
            } else {
              setSelectedChat?.(null);
            }
          }}
        >
          <X className="h-5 w-5" />
        </Button>

        {chatMenuOpen && (
          <div
            ref={chatMenuRef}
            role="menu"
            aria-label="Chat options"
            className="absolute right-2 top-12 z-[100] isolate w-[min(15rem,calc(100vw-1rem))] overflow-hidden rounded-xl border border-border bg-popover p-1.5 text-popover-foreground shadow-xl ring-1 ring-black/10 sm:right-3 dark:ring-white/10"
          >
            <MenuItem
              icon={CalendarDays}
              onClick={closeMenuAnd(() => {
                setScheduleCallOpen(true);
                onScheduleCall?.();
              })}
            >
              Schedule a meeting
            </MenuItem>

            <MenuItem icon={Paperclip} onClick={closeMenuAnd(() => setMediaDialogOpen(true))}>
              Media, links &amp; files
            </MenuItem>

            <MenuItem
              icon={isGroupMuted ? Bell : BellOff}
              onClick={closeMenuAnd(() => onToggleGroupMute?.(muteConversationId))}
            >
              {isGroupMuted ? "Unmute notifications" : "Mute notifications"}
            </MenuItem>

            <div className="my-1 border-t" role="separator" />

            <MenuItem icon={Trash2} destructive onClick={closeMenuAnd(() => onClearChat?.())}>
              Clear chat
            </MenuItem>

            {!isGroup && (
              <MenuItem
                icon={Ban}
                destructive
                onClick={closeMenuAnd(() =>
                  handleBlockUser?.({ authorId: selectedChat?.id, sender: selectedChat }),
                )}
              >
                {selectedUserBlocked ? "Unblock user" : "Block user"}
              </MenuItem>
            )}
          </div>
        )}
      </header>

      {isGroup && (
        <GroupActions
          anchorEl={groupMenuAnchor}
          currentUser={currentUser}
          groupInfoOpen={groupInfoOpen}
          groupMembers={groupMembers}
          isGroupMuted={isGroupMuted}
          isSamePerson={isSamePerson}
          leaveConfirmOpen={leaveConfirmOpen}
          onCloseInfo={() => setGroupInfoOpen(false)}
          onCloseLeaveConfirm={() => setLeaveConfirmOpen(false)}
          onCloseMenu={() => setGroupMenuAnchor(null)}
          onLeaveGroup={onLeaveGroup}
          onDeleteGroup={onDeleteGroup}
          onRenameGroup={onRenameGroup}
          onTransferOwnership={onTransferOwnership}
          onRemoveMember={onRemoveGroupMember}
          onSetMemberAdmin={onSetGroupMemberAdmin}
          isGroupAdmin={isGroupAdmin}
          isGroupOwner={isGroupOwner}
          onOpenInfo={() => setGroupInfoOpen(true)}
          onOpenAddMembers={() => {
            setGroupInfoOpen(false);
            onOpenAddMembers?.();
          }}
          onViewUser={onViewUser}
          onOpenMedia={() => setMediaDialogOpen(true)}
          onClearChat={onClearChat}
          onOpenLeaveConfirm={() => setLeaveConfirmOpen(true)}
          onToggleMute={() => onToggleGroupMute?.(muteConversationId)}
          open={Boolean(groupMenuAnchor)}
          selectedChat={selectedChat}
        />
      )}
    </>
  );
}
