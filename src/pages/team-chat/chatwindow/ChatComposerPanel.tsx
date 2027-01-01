import { useLayoutEffect, useMemo, type ClipboardEvent, type KeyboardEvent } from "react";
import {
  AlertCircle,
  Bold,
  CheckCircle2,
  Mic,
  Paperclip,
  SendHorizontal,
  Smile,
  X,
  ClipboardCheck,
  Megaphone,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import EmojiPicker from "./EmojiPicker";
import ConversationMediaDialog from "./ConversationMediaDialog";
import ScheduleCallDialog from "../calls/ScheduleCallDialog";
import { ForwardMessageDialog } from "./ChatWindowPanels";
import {
  extractPastedImageFiles,
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
} from "../chatHealper";
import { AttachmentPreview } from "./AttachmentPreview";
import OTPDialog from "./OTPDialog";
import { canRequestOtp as userCanRequestOtp } from "@/lib/otp-access";
import { useAuth } from "@/lib/auth";
import { MENTION_ALL_LABEL } from "../ChatSystemUtils";

const MAX_INPUT_HEIGHT = 224; // px, about 9 lines; scrolls after this
// Planned chat controls; keep the implementation in place but do not expose them yet.
const SHOW_CHAT_AUDIT_ANNOUNCEMENTS = false;
type MentionCandidate = {
  member: Record<string, any>;
  email: string;
  name: string;
  isSelf: boolean;
  isAll?: boolean;
};

const normalizeMentionSearchValue = (value: string) =>
  value
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .trim()
    .replace(/\s+/g, " ")
    .toLocaleLowerCase();

export default function ChatComposerPanel(props: Record<string, any>) {
  const { permissions } = useAuth();
  const {
    actionsMessage,
    availableChats = [],
    availableChatsHasMore = false,
    loadingMoreChats = false,
    onLoadMoreChats,
    composerInputRef,
    currentMessages = [],
    currentUser,
    editingMessage,
    emojiAnchor,
    emojiTarget,
    fileInputRef,
    groupMembers = [],
    handleComposerChange,
    handleForwardMessage,
    handleSend,
    uploadProgress = [],
    cancelUpload,
    inputValue = "",
    insertEmoji,
    insertMention,
    mentionQuery,
    onComposerKeyDown,
    onPasteFiles,
    onTyping,
    pendingFiles = [],
    recording,
    removePendingFile,
    replyToMessage,
    selectedChat,
    sendError,
    sendMessageIsSuccess,
    editingSaving,
    setActionsMessage,
    setEmojiAnchor,
    setEmojiTarget,
    setScheduleCallOpen,
    toggleRecording,
    scheduleCallOpen,
    mediaDialogOpen,
    setMediaDialogOpen,
    handleCancelComposerMode,
  } = props;

  const userStores = Array.isArray(currentUser?.stores)
    ? currentUser.stores
        .map((store: Record<string, unknown>) => ({
          id: String(store?.id ?? "").trim(),
          name: String(store?.name ?? "").trim(),
        }))
        .filter((store: { id: string; name: string }) => store.id && store.name)
    : [];
  const currentStore =
    userStores[0] ?? {
      id: String(currentUser?.store?.id ?? currentUser?.storeId ?? "").trim(),
      name: String(
        currentUser?.store?.name || currentUser?.storeName || currentUser?.store_name || "",
      ).trim(),
    };

  // Grow the text box with its content so longer messages stay visible.
  useLayoutEffect(() => {
    const el = composerInputRef?.current as HTMLTextAreaElement | null;
    if (!el) return;
    el.style.height = "auto";
    const next = Math.min(el.scrollHeight, MAX_INPUT_HEIGHT);
    el.style.height = `${next}px`;
    el.style.overflowY = el.scrollHeight > MAX_INPUT_HEIGHT ? "auto" : "hidden";
  }, [inputValue, composerInputRef]);

  // Normal sends are optimistic and must never make the shared composer busy.
  // Only an active edit is held until its PATCH request completes.
  const busy = Boolean(editingMessage && editingSaving);
  const canSend = !busy && (inputValue.trim().length > 0 || pendingFiles.length > 0);
  const canRequestOtp = userCanRequestOtp(permissions);
  const replyPreview = String(
    replyToMessage?.text ||
      replyToMessage?.body ||
      replyToMessage?.content ||
      (Array.isArray(replyToMessage?.attachments) && replyToMessage.attachments.length
        ? "Attachment"
        : "Message"),
  );

  const mentionCandidates = useMemo<MentionCandidate[]>(() => {
    if (selectedChat?.type !== "group") {
      return [];
    }

    const currentIds = new Set(
      [
        currentUser?.id,
        currentUser?.userId,
        currentUser?.user_id,
        currentUser?.appUserId,
        currentUser?.app_user_id,
      ]
        .filter((id) => id != null && id !== "")
        .map((id) => String(id).toLowerCase()),
    );

    const currentEmail = String(currentUser?.email ?? currentUser?.email_id ?? "")
      .trim()
      .toLowerCase();

    const members = groupMembers.map((member: any) => {
      const memberIds = [
        member.id,
        member.userId,
        member.user_id,
        member.appUserId,
        member.app_user_id,
      ]
        .filter((id) => id != null && id !== "")
        .map((id) => String(id).toLowerCase());

      const email = String(getBuddyEmail(member) ?? "")
        .trim()
        .toLowerCase();

      const name = String(getBuddyName(member) || "");

      const isSelf =
        memberIds.some((id: string) => currentIds.has(id)) ||
        (!!currentEmail && currentEmail === email);

      return { member, email, name, isSelf };
    });

    return [
      {
        member: {
          id: "*",
          name: MENTION_ALL_LABEL,
          displayName: MENTION_ALL_LABEL,
          __mentionAll: true,
        },
        email: "",
        name: MENTION_ALL_LABEL,
        isSelf: false,
        isAll: true,
      },
      ...members,
    ];
  }, [groupMembers, currentUser, selectedChat?.type]);

  const filteredMentionMembers = useMemo<MentionCandidate[]>(() => {
    if (mentionQuery === null) return [];

    const query = normalizeMentionSearchValue(mentionQuery);

    return mentionCandidates
      .filter(({ name, email, isSelf }) => {
        if (isSelf) return false;
        return (
          normalizeMentionSearchValue(name).includes(query) ||
          normalizeMentionSearchValue(email).includes(query)
        );
      })
      .sort((first, second) => {
        const firstStartsWithQuery = normalizeMentionSearchValue(first.name).startsWith(query);
        const secondStartsWithQuery = normalizeMentionSearchValue(second.name).startsWith(query);
        return Number(secondStartsWithQuery) - Number(firstStartsWithQuery);
      });
  }, [mentionCandidates, mentionQuery]);

  const toggleBold = () => {
    const input = composerInputRef?.current as HTMLTextAreaElement | null;
    const value = String(inputValue || "");
    const start = input?.selectionStart ?? value.length;
    const end = input?.selectionEnd ?? start;
    const selected = value.slice(start, end);
    const alreadyBold = selected.length >= 4 && selected.startsWith("**") && selected.endsWith("**");
    const replacement = alreadyBold ? selected.slice(2, -2) : `**${selected || ""}**`;
    const nextValue = `${value.slice(0, start)}${replacement}${value.slice(end)}`;
    const nextCursor = alreadyBold ? start + replacement.length : start + 2;

    handleComposerChange?.(nextValue, nextCursor);
    requestAnimationFrame(() => {
      input?.focus();
      input?.setSelectionRange(nextCursor, selected ? start + replacement.length : nextCursor);
    });
  };

  // Enter sends. Shift+Enter inserts a new line (the textarea's default behavior).
  const handleKeyDown = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if ((event.ctrlKey || event.metaKey) && event.key.toLowerCase() === "b") {
      event.preventDefault();
      toggleBold();
      return;
    }

    // While the mention list is open, Enter picks the first match instead of sending.
    if (
      event.key === "Enter" &&
      !event.shiftKey &&
      !event.nativeEvent.isComposing &&
      mentionQuery !== null &&
      filteredMentionMembers.length > 0
    ) {
      event.preventDefault();
      insertMention(filteredMentionMembers[0].member);
      return;
    }

    // Let the parent handle anything else first (for example Escape closing the mention list).
    onComposerKeyDown?.(event);
    if (event.defaultPrevented) return;

    if (event.key === "Enter" && !event.shiftKey && !event.nativeEvent.isComposing) {
      event.preventDefault();
      if (canSend) handleSend?.();
    }
  };

  const handlePaste = (event: ClipboardEvent<HTMLTextAreaElement>) => {
    if (busy) return;
    const pastedImages = extractPastedImageFiles(event.clipboardData);
    if (!pastedImages.length) return;

    event.preventDefault();
    onPasteFiles?.(pastedImages);
  };

  const bannerBase = "flex items-center gap-2 border-t border-border/70 px-3 py-2 text-xs";

  return (
    <>
      {replyToMessage && (
        <div className={`${bannerBase} items-start bg-muted/40`}>
          <div className="min-w-0 flex-1">
            <div className="truncate text-muted-foreground">
              Replying to {replyToMessage.authorName || "message"}
            </div>
            <div className="truncate text-foreground" title={replyPreview}>
              {replyPreview}
            </div>
          </div>
          <Button size="sm" variant="ghost" onClick={handleCancelComposerMode}>
            Cancel
          </Button>
        </div>
      )}
      {editingMessage && (
        <div className={`${bannerBase} justify-between bg-muted/40`}>
          <span>Editing message</span>
          <Button size="sm" variant="ghost" onClick={handleCancelComposerMode}>
            Cancel
          </Button>
        </div>
      )}
      {sendError && (
        <div
          role={sendMessageIsSuccess ? "status" : "alert"}
          className={`${bannerBase} ${sendMessageIsSuccess ? "bg-muted/40 text-muted-foreground" : "bg-destructive/5 text-destructive"}`}
        >
          {sendMessageIsSuccess ? (
            <CheckCircle2 className="h-3.5 w-3.5 shrink-0" />
          ) : (
            <AlertCircle className="h-3.5 w-3.5 shrink-0" />
          )}
          <span className="min-w-0 break-words">{sendError}</span>
        </div>
      )}

      {uploadProgress.length > 0 && (
        <div className="border-t border-border/70 px-3 py-2" aria-live="polite">
          <div className="mb-1 flex items-center justify-between text-xs font-medium">
            <span>Attachments</span>
            {uploadProgress.some(
              (file: any) => file.status === "uploading" || file.status === "queued",
            ) && (
              <Button type="button" size="sm" variant="ghost" onClick={cancelUpload}>
                Cancel upload
              </Button>
            )}
          </div>
          <div className="space-y-1.5">
            {uploadProgress.map((file: any) => (
              <div key={file.key} className="text-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="min-w-0 truncate">{file.name}</span>
                  <span className="shrink-0 text-muted-foreground">
                    {file.status === "completed"
                      ? "Uploaded"
                      : file.status === "uploading"
                        ? `${file.percent}%`
                        : file.status === "queued"
                          ? "Waiting"
                          : file.status === "cancelled"
                            ? "Cancelled"
                            : "Failed"}
                  </span>
                </div>
                <div className="mt-1 h-1.5 overflow-hidden rounded-full bg-muted">
                  <div
                    className={`h-full transition-[width] ${
                      file.status === "failed" || file.status === "cancelled"
                        ? "bg-destructive"
                        : "bg-primary"
                    }`}
                    style={{ width: `${Math.max(0, Math.min(100, file.percent || 0))}%` }}
                  />
                </div>
                {file.error && <div className="mt-0.5 text-destructive">{file.error}</div>}
              </div>
            ))}
          </div>
        </div>
      )}

      <footer className="sticky bottom-0 z-10 min-w-0 shrink-0 border-t border-border/70 bg-card/95 p-1.5 pb-[max(0.375rem,env(safe-area-inset-bottom))] shadow-[0_-8px_24px_rgba(15,23,42,0.04)] backdrop-blur sm:p-2 sm:pb-2 dark:shadow-[0_-8px_24px_rgba(0,0,0,0.16)]">
        <div className="relative rounded-2xl border border-border/80 bg-background shadow-sm transition-colors focus-within:border-primary/30 focus-within:ring-2 focus-within:ring-primary/10">
          <input ref={fileInputRef} type="file" multiple hidden onChange={props.handleFileUpload} />

          {pendingFiles.length > 0 && (
            <div className="flex gap-2 overflow-x-auto px-3 pt-2 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {pendingFiles.map((file: File, index: number) => (
                <div
                  key={`${file.name}-${index}`}
                  className="flex shrink-0 items-center gap-2 rounded-lg border border-border/70 bg-muted/40 py-1 pl-2 pr-1 text-xs"
                >
                  <AttachmentPreview file={file} />
                  <span className="max-w-[200px] truncate">{file.name}</span>
                  <button
                    type="button"
                    aria-label={`Remove ${file.name}`}
                    className="flex h-5 w-5 items-center justify-center rounded hover:bg-muted"
                    onClick={() => removePendingFile?.(index)}
                  >
                    <X className="h-3 w-3" />
                  </button>
                </div>
              ))}
            </div>
          )}

          {recording && (
            <div className="flex items-center gap-2 border-b bg-destructive/5 px-3 py-2 text-xs text-destructive">
              <span className="h-2 w-2 animate-pulse rounded-full bg-destructive" />
              Recording voice message. Select the microphone to stop.
            </div>
          )}

          {mentionQuery !== null && filteredMentionMembers.length > 0 && (
            <div className="max-h-48 overflow-y-auto border-b bg-popover p-1 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden">
              {filteredMentionMembers.map(({ member, email, name, isAll }) => (
                <button
                  key={isAll ? "mention-all" : String(getBuddySendId(member) || email)}
                  type="button"
                  className="flex w-full items-center rounded-lg px-3 py-2 text-left text-sm hover:bg-accent"
                  onMouseDown={(event) => {
                    event.preventDefault();
                    insertMention(member);
                  }}
                >
                  <span>{isAll ? "Everyone" : name}</span>
                  <span className="ml-2 truncate text-xs text-muted-foreground">
                    {isAll ? "@all" : getBuddyEmail(member)}
                  </span>
                </button>
              ))}
            </div>
          )}

          <div className="flex min-w-0 items-end gap-0.5 px-1 py-1 sm:gap-1 sm:px-1.5 [&>button]:h-9 [&>button]:w-9 [&>button]:shrink-0 sm:[&>button]:h-10 sm:[&>button]:w-10">
            <Button
              size="icon"
              variant="ghost"
              disabled={busy}
              onClick={() => fileInputRef.current?.click()}
              title="Attach file"
              aria-label="Attach file"
            >
              <Paperclip className="h-[18px] w-[18px]" />
            </Button>

            <Textarea
              ref={composerInputRef}
              value={inputValue}
              placeholder="Write a message"
              aria-label="Message"
              disabled={busy}
              onChange={(event) =>
                handleComposerChange(event.target.value, event.target.selectionStart || 0)
              }
              onKeyDown={handleKeyDown}
              onPaste={handlePaste}
              onBlur={() => onTyping?.(false)}
              rows={1}
              className="min-h-[40px] min-w-0 flex-1 resize-none rounded-none border-0 bg-transparent px-1 py-2 text-sm font-normal shadow-none focus-visible:ring-0 [scrollbar-width:none] [&::-webkit-scrollbar]:hidden"
            />

            {(selectedChat?.type === "group") && (
              <>
                {canRequestOtp && (
                  <OTPDialog
                    onSubmit={props.handleOTPRequest}
                    currentStore={currentStore}
                    stores={userStores}
                  />
                )}

                {SHOW_CHAT_AUDIT_ANNOUNCEMENTS && (
                  <>
                    <Button
                      size="icon"
                      variant="ghost"
                      title="Audit"
                      aria-label="Audit"
                      disabled={busy}
                      onClick={(event) => setEmojiAnchor(event.currentTarget)}
                    >
                      <ClipboardCheck className="h-[18px] w-[18px]" />
                    </Button>

                    <Button
                      size="icon"
                      variant="ghost"
                      title="Announcements"
                      aria-label="Announcements"
                      disabled={busy}
                      onClick={(event) => setEmojiAnchor(event.currentTarget)}
                    >
                      <Megaphone className="h-[18px] w-[18px]" />
                    </Button>
                  </>
                )}
              </>
            )}
            <Button
              size="icon"
              variant="ghost"
              title="Bold (Ctrl+B)"
              aria-label="Bold"
              disabled={busy}
              onMouseDown={(event) => event.preventDefault()}
              onClick={toggleBold}
            >
              <Bold className="h-[18px] w-[18px]" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              title="Emoji"
              aria-label="Emoji"
              disabled={busy}
              onClick={(event) => setEmojiAnchor(event.currentTarget)}
            >
              <Smile className="h-[18px] w-[18px]" />
            </Button>
            <Button
              size="icon"
              variant="ghost"
              disabled={busy && !recording}
              onClick={toggleRecording}
              title={recording ? "Stop recording" : "Record voice message"}
              aria-label={recording ? "Stop recording" : "Record voice message"}
            >
              <Mic className={`h-[18px] w-[18px] ${recording ? "text-destructive" : ""}`} />
            </Button>
            <Button
              size="icon"
              variant="default"
              disabled={!canSend}
              onClick={() => handleSend?.()}
              title="Send message"
              aria-label="Send message"
              className="rounded-lg shadow-sm disabled:opacity-40"
            >
              <SendHorizontal className="h-[17px] w-[17px]" />
            </Button>
          </div>
        </div>

        <div className="mt-1 flex justify-between px-1 text-[11px] text-muted-foreground">
          <span className="hidden sm:inline">
            Enter to send, Shift+Enter for a new line, Ctrl+V to paste images
          </span>
          <span>
            {pendingFiles.length > 0
              ? `${pendingFiles.length} ${pendingFiles.length === 1 ? "attachment" : "attachments"}`
              : ""}
          </span>
        </div>
      </footer>

      <EmojiPicker
        anchorEl={emojiAnchor}
        onClose={() => {
          setEmojiAnchor(null);
          setEmojiTarget(null);
        }}
        onSelect={(emoji) => {
          if (emojiTarget?.id != null) props.handleReaction?.(emojiTarget.id, emoji);
          else insertEmoji(emoji);
        }}
      />
      <ConversationMediaDialog
        messages={currentMessages}
        open={mediaDialogOpen}
        onClose={() => setMediaDialogOpen(false)}
      />
      <ScheduleCallDialog
        currentUser={currentUser}
        selectedChat={selectedChat}
        open={scheduleCallOpen}
        onClose={() => setScheduleCallOpen(false)}
      />
      <ForwardMessageDialog
        availableChats={availableChats}
        availableChatsHasMore={availableChatsHasMore}
        loadingMoreChats={loadingMoreChats}
        onLoadMoreChats={onLoadMoreChats}
        forwardMessage={actionsMessage}
        selectedChat={selectedChat}
        onClose={() => setActionsMessage(null)}
        onForwardToChats={async (targets) => {
          if (!actionsMessage) return;

          try {
            for (const target of targets) {
              try {
                await handleForwardMessage?.(actionsMessage, target);
              } catch (error) {
                console.error("Forward failed", target, error);
              }
            }
          } finally {
            setActionsMessage(null);
          }
        }}
      />
    </>
  );
}
