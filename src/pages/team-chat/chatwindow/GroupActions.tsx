import { useEffect, useMemo, useRef, useState } from "react";
import {
  Archive,
  ArrowRightLeft,
  Check,
  FileText,
  Info,
  Loader2,
  LogOut,
  Pencil,
  Search,
  Trash2,
  UserMinus,
  UserPlus,
  Users,
  Volume2,
  VolumeX,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Separator } from "@/components/ui/separator";
import {
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  getImageUrl,
  normalizeChatError,
} from "../chatHealper";

type Person = Record<string, any>;

const getMemberRole = (member: Person) =>
  String(
    member.conversationRole ||
      member.conversation_role ||
      member.memberRole ||
      member.member_role ||
      member.role ||
      member.roleName ||
      member.role_name ||
      "",
  )
    .trim()
    .toLowerCase();

const isGroupOwnerMember = (member: Person) =>
  Boolean(member.isOwner || member.is_owner || getMemberRole(member) === "owner");

const isGroupAdminMember = (member: Person) =>
  Boolean(
    isGroupOwnerMember(member) ||
      member.isAdmin ||
      member.is_admin ||
      ["admin", "administrator"].includes(getMemberRole(member)),
  );
interface GroupActionsProps {
  anchorEl?: HTMLElement | null;
  currentUser?: Person;
  groupInfoOpen: boolean;
  groupMembers?: Person[];
  isGroupMuted?: boolean;
  isSamePerson: (a: Person, b?: Person) => boolean;
  leaveConfirmOpen: boolean;
  onCloseInfo?: () => void;
  onCloseLeaveConfirm: () => void;
  onCloseMenu?: () => void;
  onLeaveGroup?: (id: string | number) => void;
  onDeleteGroup?: (id: string | number) => Promise<void>;
  onRenameGroup?: (chatId: string | number, title: string) => Promise<void>;
  onTransferOwnership?: (chatId: string | number, memberId: string | number) => Promise<void>;
  onRemoveMember?: (chatId: string | number, memberId: string | number) => Promise<void>;
  onSetMemberAdmin?: (
    chatId: string | number,
    memberId: string | number,
    isAdmin: boolean,
  ) => Promise<void>;
  onOpenInfo?: () => void;
  onOpenAddMembers?: () => void;
  onOpenMedia?: () => void;
  onClearChat?: () => void;
  onViewUser?: (user: Person) => void;
  onOpenLeaveConfirm?: () => void;
  isGroupAdmin?: boolean;
  isGroupOwner?: boolean;
  onToggleMute?: () => void;
  open: boolean;
  selectedChat?: Person | null;
}

const Action = ({
  icon: Icon,
  label,
  onClick,
  danger = false,
}: {
  icon: typeof Info;
  label: string;
  onClick?: () => void;
  danger?: boolean;
}) => (
  <button
    type="button"
    onClick={onClick}
    className={`flex w-full items-center gap-3 px-3 py-2.5 text-left text-sm font-medium hover:bg-accent ${danger ? "text-destructive" : "text-foreground"}`}
  >
    <Icon className="h-4 w-4" />
    {label}
  </button>
);
const PersonRow = ({
  member,
  current,
  removable,
  isAdmin,
  isOwner,
  adminActionLoading,
  adminActionDisabled,
  onAdminAction,
  onRemove,
  onView,
}: {
  member: Person;
  current: boolean;
  removable?: boolean;
  isAdmin?: boolean;
  isOwner?: boolean;
  adminActionLoading?: boolean;
  adminActionDisabled?: boolean;
  onAdminAction?: () => void;
  onRemove?: () => void;
  onView?: () => void;
}) => (
  <div
    className={`flex items-center gap-3 rounded-md px-2 py-2 ${onView ? "cursor-pointer hover:bg-accent" : ""}`}
    role={onView ? "button" : undefined}
    tabIndex={onView ? 0 : undefined}
    onClick={onView}
    onKeyDown={(event) => {
      if (onView && (event.key === "Enter" || event.key === " ")) {
        event.preventDefault();
        onView();
      }
    }}
  >
    <Avatar className="h-8 w-8">
      <AvatarImage src={getImageUrl(member)} />
      <AvatarFallback>{getBuddyName(member).charAt(0)}</AvatarFallback>
    </Avatar>
    <div className="min-w-0 flex-1">
      <p className="truncate text-sm font-semibold">{current ? "You" : getBuddyName(member)}</p>
      <div className="flex items-center gap-2">
        <p className="truncate text-xs text-muted-foreground">{getBuddyEmail(member)}</p>
        {isAdmin && (
          <span className="shrink-0 rounded-full bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold text-primary">
            {isOwner ? "Owner" : "Admin"}
          </span>
        )}
      </div>
    </div>
    {onAdminAction && (
      <Button
        size="sm"
        variant="outline"
        className="h-8 shrink-0 gap-1 border-border bg-background px-2 text-xs font-medium shadow-sm hover:bg-accent"
        disabled={adminActionDisabled || adminActionLoading}
        aria-label={
          adminActionLoading
            ? "Updating admin role"
            : isAdmin
              ? "Dismiss as admin"
              : "Make admin"
        }
        onClick={(event) => {
          event.stopPropagation();
          onAdminAction();
        }}
      >
        {adminActionLoading ? (
          <Loader2 className="h-3.5 w-3.5 animate-spin" />
        ) : isAdmin ? (
          <UserMinus className="h-3.5 w-3.5" />
        ) : (
          <UserPlus className="h-3.5 w-3.5" />
        )}
        <span>{isAdmin ? "Dismiss admin" : "Make admin"}</span>
      </Button>
    )}
    {removable && (
      <Button
        size="icon"
        variant="ghost"
        className="text-destructive"
        onClick={(event) => {
          event.stopPropagation();
          onRemove?.();
        }}
      >
        <UserMinus />
      </Button>
    )}
  </div>
);

export default function GroupActions({
  anchorEl,
  currentUser,
  groupInfoOpen,
  groupMembers = [],
  isGroupMuted = false,
  isSamePerson,
  leaveConfirmOpen,
  onCloseInfo,
  onCloseLeaveConfirm,
  onCloseMenu,
  onLeaveGroup,
  onDeleteGroup,
  onRenameGroup,
  onTransferOwnership,
  onRemoveMember,
  onSetMemberAdmin,
  onOpenInfo,
  onOpenAddMembers,
  onViewUser,
  onOpenMedia,
  onClearChat,
  onOpenLeaveConfirm,
  isGroupAdmin = false,
  isGroupOwner = false,
  onToggleMute,
  open,
  selectedChat,
}: GroupActionsProps) {
  const [transferOpen, setTransferOpen] = useState(false);
  const [transferMember, setTransferMember] = useState<Person | null>(null);
  const [transferSearch, setTransferSearch] = useState("");
  const [transferring, setTransferring] = useState(false);
  const [removeMember, setRemoveMember] = useState<Person | null>(null);
  const [removingMemberId, setRemovingMemberId] = useState<string | null>(null);
  const [roleActionMemberId, setRoleActionMemberId] = useState<string | null>(null);
  const [deleteConfirmOpen, setDeleteConfirmOpen] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const [renameOpen, setRenameOpen] = useState(false);
  const [renameTitle, setRenameTitle] = useState("");
  const [renameError, setRenameError] = useState("");
  const [renaming, setRenaming] = useState(false);
  const [memberSearch, setMemberSearch] = useState("");
  const menuRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!groupInfoOpen) setMemberSearch("");
  }, [groupInfoOpen]);

  const filteredGroupMembers = useMemo(() => {
    const query = memberSearch.trim().toLowerCase();
    if (!query) return groupMembers;

    return groupMembers.filter((member) => {
      const name = String(getBuddyName(member) || "").toLowerCase();
      const email = String(getBuddyEmail(member) || "").toLowerCase();
      const id = String(getBuddySendId(member) || "").toLowerCase();
      const selfLabel = isSamePerson(member, currentUser) ? "you" : "";
      return (
        name.includes(query) ||
        email.includes(query) ||
        id.includes(query) ||
        (selfLabel && selfLabel.includes(query))
      );
    });
  }, [currentUser, groupMembers, isSamePerson, memberSearch]);

  const filteredTransferMembers = useMemo(() => {
    const query = transferSearch.trim().toLowerCase();
    return groupMembers.filter((member) => {
      if (isSamePerson(member, currentUser)) return false;
      if (!query) return true;

      return [getBuddyName(member), getBuddyEmail(member), getBuddySendId(member)]
        .some((value) => String(value || "").toLowerCase().includes(query));
    });
  }, [currentUser, groupMembers, isSamePerson, transferSearch]);

  useEffect(() => {
    if (!open) return;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") onCloseMenu?.();
    };
    const closeOnOutsideClick = (event: PointerEvent) => {
      const target = event.target as Node;
      if (!menuRef.current?.contains(target) && target !== anchorEl) onCloseMenu?.();
    };
    document.addEventListener("keydown", closeOnEscape);
    document.addEventListener("pointerdown", closeOnOutsideClick);
    return () => {
      document.removeEventListener("keydown", closeOnEscape);
      document.removeEventListener("pointerdown", closeOnOutsideClick);
    };
  }, [anchorEl, onCloseMenu, open]);

  if (
    !["group", "channel"].includes(
      String(selectedChat?.type ?? "")
        .trim()
        .toLowerCase(),
    )
  ) {
    return null;
  }
  if (!selectedChat) return null;
  const closeMenu = () => onCloseMenu?.();
  const memberId = (member: Person) => getBuddySendId(member) || getBuddyEmail(member);
  const changeMemberAdmin = async (member: Person, currentlyAdmin: boolean) => {
    const id = memberId(member);
    if (!selectedChat || !id || !onSetMemberAdmin || roleActionMemberId) return;

    setRoleActionMemberId(String(id));
    try {
      await onSetMemberAdmin(selectedChat.id, id, !currentlyAdmin);
    } catch {
      // The shared chat error state is set by the action hook.
    } finally {
      setRoleActionMemberId(null);
    }
  };
  const openRenameDialog = () => {
    setRenameTitle(String(selectedChat.title || ""));
    setRenameError("");
    closeMenu();
    setRenameOpen(true);
  };
  const saveRename = async () => {
    if (!onRenameGroup || renaming) return;
    const title = renameTitle.trim();
    if (!title) {
      setRenameError("Group name is required.");
      return;
    }

    setRenaming(true);
    setRenameError("");
    try {
      await onRenameGroup(selectedChat.id, title);
      setRenameOpen(false);
    } catch (error) {
      setRenameError(normalizeChatError(error));
    } finally {
      setRenaming(false);
    }
  };
  return (
    <>
      <div
        ref={menuRef}
        className={`absolute right-2 top-12 z-[100] isolate w-60 overflow-hidden rounded-lg border border-border bg-popover shadow-lg ring-1 ring-black/10 backdrop-blur-none dark:ring-white/10 ${open ? "block" : "hidden"}`}
        style={{ backgroundColor: "var(--popover)" }}
      >
        <Action
          icon={Info}
          label="Group info"
          onClick={() => {
            closeMenu();
            onOpenInfo?.();
          }}
        />
        {isGroupAdmin && (
          <Action icon={Pencil} label="Edit group name" onClick={openRenameDialog} />
        )}
        <Action
          icon={isGroupMuted ? Volume2 : VolumeX}
          label={isGroupMuted ? "Unmute notifications" : "Mute notifications"}
          onClick={onToggleMute}
        />
        <Action icon={FileText} label="Media, links & files" onClick={onOpenMedia} />
        <Action icon={Archive} label="Clear chat" onClick={onClearChat} />
        <>
          {isGroupAdmin && (
            <Action
              icon={ArrowRightLeft}
              label="Transfer ownership"
              onClick={() => {
                closeMenu();
                setTransferMember(null);
                setTransferSearch("");
                setTransferOpen(true);
              }}
            />
          )}
        </>
        {isGroupOwner && (
          <Action
            icon={Trash2}
            label="Delete group"
            danger
            onClick={() => {
              closeMenu();
              setDeleteConfirmOpen(true);
            }}
          />
        )}
        <Separator />
        <Action
          icon={LogOut}
          label="Exit group"
          danger
          onClick={() => {
            closeMenu();
            onOpenLeaveConfirm?.();
          }}
        />
      </div>
      <Dialog open={groupInfoOpen} onOpenChange={(value) => !value && onCloseInfo?.()}>
        <DialogContent className="flex h-[min(80vh,620px)] max-h-[80vh] flex-col">
          <DialogHeader>
            <DialogTitle className="flex items-center gap-3">
              <Avatar className="h-12 w-12 bg-primary/10 text-primary">
                <AvatarImage src={selectedChat.imageUrl} />
                <AvatarFallback>
                  <Users />
                </AvatarFallback>
              </Avatar>
              <span>{selectedChat.title}</span>
            </DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            {groupMembers.length} members{isGroupMuted ? " · Notifications muted" : ""}
          </p>
          <div className="flex items-center justify-between">
            <h3 className="text-xs font-bold tracking-wide text-muted-foreground">MEMBERS</h3>
            {isGroupAdmin && (
              <Button size="sm" variant="outline" onClick={onOpenAddMembers}>
                Add people
              </Button>
            )}
          </div>
          <div className="relative">
            <Search
              className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
              aria-hidden="true"
            />
            <input
              type="search"
              aria-label="Search group members"
              placeholder="Search members by name or email"
              value={memberSearch}
              onChange={(event) => setMemberSearch(event.target.value)}
              className="h-9 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
          </div>
          <div className="min-h-0 flex-1 overflow-y-auto pr-1">
            {filteredGroupMembers.length === 0 ? (
              <p className="py-8 text-center text-sm text-muted-foreground">
                No members match your search.
              </p>
            ) : (
              filteredGroupMembers.map((member) => (
                <PersonRow
                  key={memberId(member) || getBuddyName(member)}
                  member={member}
                  current={isSamePerson(member, currentUser)}
                  isAdmin={Boolean(
                    member.isAdmin ||
                    member.is_admin ||
                    member.isOwner ||
                    member.is_owner ||
                    ["owner", "admin", "administrator"].includes(
                      String(
                        member.conversationRole ||
                          member.conversation_role ||
                          member.memberRole ||
                          member.member_role ||
                          member.role ||
                          member.roleName ||
                          member.role_name ||
                          "",
                      ).toLowerCase(),
                    ),
                  )}
                  isOwner={isGroupOwnerMember(member)}
                  adminActionLoading={roleActionMemberId === String(memberId(member) || "")}
                  adminActionDisabled={
                    Boolean(roleActionMemberId) &&
                    roleActionMemberId !== String(memberId(member) || "")
                  }
                  onAdminAction={
                    isGroupAdmin && !isGroupOwnerMember(member) && onSetMemberAdmin
                      ? () => void changeMemberAdmin(member, isGroupAdminMember(member))
                      : undefined
                  }
                  removable={isGroupAdmin && !isSamePerson(member, currentUser)}
                  onRemove={() => setRemoveMember(member)}
                  onView={() => onViewUser?.(member)}
                />
              ))
            )}
          </div>
          <DialogFooter>
            <Button variant="ghost" onClick={onCloseInfo}>
              Close
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={isGroupAdmin && renameOpen}
        onOpenChange={(value) => {
          if (renaming) return;
          setRenameOpen(value);
          if (!value) setRenameError("");
        }}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Edit group name</DialogTitle>
          </DialogHeader>
          <div className="space-y-2">
            <label htmlFor="group-name" className="text-sm text-foreground">
              Group name
            </label>
            <input
              id="group-name"
              autoFocus
              maxLength={80}
              value={renameTitle}
              onChange={(event) => setRenameTitle(event.target.value)}
              className="h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />
            {renameError && (
              <p role="alert" className="text-sm text-destructive">
                {renameError}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={renaming}
              onClick={() => setRenameOpen(false)}
            >
              Cancel
            </Button>
            <Button disabled={renaming || !renameTitle.trim()} onClick={() => void saveRename()}>
              {renaming ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Saving...
                </>
              ) : (
                "Save"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={isGroupOwner && deleteConfirmOpen}
        onOpenChange={(value) => !value && !deleting && setDeleteConfirmOpen(false)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Delete group?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            This removes {selectedChat.title} from everyone&apos;s chat list. Messages, reactions,
            attachments, and membership history are preserved.
          </p>
          <DialogFooter>
            <Button variant="ghost" disabled={deleting} onClick={() => setDeleteConfirmOpen(false)}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              disabled={deleting}
              onClick={async () => {
                if (!onDeleteGroup || deleting) return;
                setDeleting(true);
                try {
                  await onDeleteGroup(selectedChat.id);
                  setDeleteConfirmOpen(false);
                  onCloseInfo?.();
                } finally {
                  setDeleting(false);
                }
              }}
            >
              {deleting ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Deleting…
                </>
              ) : (
                "Delete group"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={Boolean(removeMember)}
        onOpenChange={(value) => !value && setRemoveMember(null)}
      >
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Remove group member?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Remove {removeMember ? getBuddyName(removeMember) : "this member"} from{" "}
            {selectedChat.title}?
          </p>
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={Boolean(removingMemberId)}
              onClick={() => setRemoveMember(null)}
            >
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={async () => {
                if (!removeMember) return;
                const id = String(memberId(removeMember));
                if (!onRemoveMember || removingMemberId) return;
                setRemovingMemberId(id);
                try {
                  await onRemoveMember(selectedChat.id, memberId(removeMember));
                  setRemoveMember(null);
                  onCloseInfo?.();
                } finally {
                  setRemovingMemberId(null);
                }
              }}
              disabled={Boolean(removingMemberId)}
            >
              {removingMemberId ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  Removing…
                </>
              ) : (
                "Remove"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog
        open={isGroupAdmin && transferOpen}
        onOpenChange={(value) => {
          if (transferring) return;
          setTransferOpen(value);
          if (!value) {
            setTransferMember(null);
            setTransferSearch("");
          }
        }}
      >
        <DialogContent className="flex max-h-[85vh] flex-col overflow-hidden">
          <DialogHeader>
            <DialogTitle>Transfer ownership</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            Choose a group member to become the new owner.
          </p>
          <label className="relative block">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="search"
              value={transferSearch}
              onChange={(event) => setTransferSearch(event.target.value)}
              placeholder="Search group members"
              aria-label="Search group members"
              className="h-10 w-full rounded-md border border-input bg-background pl-9 pr-3 text-sm outline-none placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring"
              disabled={transferring}
            />
          </label>
          <div className="min-h-0 flex-1 space-y-2 overflow-y-auto">
            {filteredTransferMembers.map((member) => (
              <button
                type="button"
                key={memberId(member)}
                className={`flex w-full items-center gap-3 rounded-md border p-2 text-left transition-colors hover:bg-accent ${
                  transferMember && memberId(transferMember) === memberId(member)
                    ? "border-primary bg-primary/10"
                    : "border-transparent"
                }`}
                onClick={() => setTransferMember(member)}
                disabled={transferring}
              >
                <Avatar className="h-8 w-8">
                  <AvatarImage src={getImageUrl(member)} />
                  <AvatarFallback>{getBuddyName(member).charAt(0)}</AvatarFallback>
                </Avatar>
                <span>
                  <span className="block text-sm font-semibold">{getBuddyName(member)}</span>
                  <span className="text-xs text-muted-foreground">{getBuddyEmail(member)}</span>
                </span>
                {transferMember && memberId(transferMember) === memberId(member) && (
                  <Check className="ml-auto h-4 w-4 text-primary" aria-label="Selected" />
                )}
              </button>
            ))}
            {filteredTransferMembers.length === 0 && (
              <p className="py-6 text-center text-sm text-muted-foreground">
                {transferSearch.trim()
                  ? "No members match your search."
                  : "There are no other members to transfer ownership to."}
              </p>
            )}
          </div>
          <DialogFooter>
            <Button
              variant="ghost"
              disabled={transferring}
              onClick={() => {
                setTransferOpen(false);
                setTransferMember(null);
              }}
            >
              Cancel
            </Button>
            <Button
              disabled={!transferMember || transferring}
              onClick={async () => {
                if (!transferMember || !onTransferOwnership || transferring) return;
                setTransferring(true);
                try {
                  await onTransferOwnership(selectedChat.id, memberId(transferMember));
                  setTransferOpen(false);
                  setTransferMember(null);
                } finally {
                  setTransferring(false);
                }
              }}
            >
              {transferring ? (
                <>
                  <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                  Transferring…
                </>
              ) : (
                "Transfer ownership"
              )}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <Dialog open={leaveConfirmOpen} onOpenChange={(value) => !value && onCloseLeaveConfirm()}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Exit group?</DialogTitle>
          </DialogHeader>
          <p className="text-sm text-muted-foreground">
            You will stop receiving messages from {selectedChat.title}.
          </p>
          <DialogFooter>
            <Button variant="ghost" onClick={onCloseLeaveConfirm}>
              Cancel
            </Button>
            <Button
              variant="destructive"
              onClick={() => {
                onCloseLeaveConfirm();
                onLeaveGroup?.(selectedChat.id);
              }}
            >
              Exit group
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  );
}
