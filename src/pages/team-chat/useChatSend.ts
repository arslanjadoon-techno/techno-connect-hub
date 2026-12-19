import { receiptStatusRank, rememberReceiptStatus, resolveReceiptStatus } from "./chatReceiptStatus";
import {
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  normalizeChatError,
} from "./chatHealper";
import { normalizeRealtimeMessage } from "./chatMessageNormalization";
import { getChatMessageEditRestriction } from "./chatEditRules";
import {
  dedupeConversationRecords,
  getConversationPreviewTimestamp,
  upsertConversationRecord,
  updateConversationPreview,
} from "./chatConversationKeys";
import {
  getConversationIdFromResponse,
  MENTION_ALL_LABEL,
  textContainsMention,
} from "./ChatSystemUtils";
import {
  createClientMessageId,
  createOptimisticMessage,
  getMessageClientId,
  getMessageServerId,
  getOptimisticMessageKeys,
  mergeChatMessages,
  updateMessageByClientId,
} from "./chatMessageState";
import {
  cancelPendingChatSend,
  getPendingChatSend,
  saveCachedChatMessages,
  savePendingChatSend,
  updatePendingChatSend,
  type PendingChatAttachment,
  type PendingChatSend,
} from "./chatMessageIndexedDb";
import {
  isUnknownSendError,
  pendingChatSendErrorMessage,
  pendingChatSendMessageKeys,
  pendingChatSendStatusToMessageState,
  pendingChatSendToOptimisticMessage,
} from "./pendingChatSendUtils";
import {
  deleteConversationMessageService,
  editConversationMessageService,
  deleteConversationFileService,
  getChatConversationsService,
  openDirectChatService,
  sendConversationMessageService,
  sendDirectMessageService,
} from "@/services/Team-chat/chat.service";
import {
  CHAT_UPLOAD_CONCURRENCY,
  ChatUploadCancelledError,
  uploadChatAttachments,
  type ChatUploadFileState,
} from "./chatUploadQueue";
import { useRef, useState } from "react";

type ChatRecord = Record<string, any>;

const getReplyTargetId = (message: ChatRecord | null): string => {
  const serverId = getMessageServerId(message);
  if (serverId && !serverId.toLowerCase().startsWith("client-")) return serverId;

  // The backend can resolve a persisted clientMessageId within the same
  // conversation while an optimistic message is being reconciled.
  return getMessageClientId(message) || serverId;
};

export type ActiveChatUploadState = ChatUploadFileState & {
  clientMessageId: string;
};

type PendingSendRetryRef = {
  current: ((clientMessageId: string) => Promise<void>) | null;
};

const activePendingSends = new Map<string, Promise<void>>();

const getConfirmedMessageFromResponse = (
  response: any,
  clientMessageId: string,
): ChatRecord | null => {
  const payload = response?.data?.data ?? response?.data ?? response;
  if (!payload || typeof payload !== "object") return null;

  const nestedMessages = [
    ...(Array.isArray(payload.messages) ? payload.messages : []),
    ...(Array.isArray(payload.Messages) ? payload.Messages : []),
    ...(Array.isArray(payload.messages?.messages) ? payload.messages.messages : []),
    ...(Array.isArray(payload.Messages?.Messages) ? payload.Messages.Messages : []),
  ];
  const candidates = [
    payload.sentMessage,
    payload.SentMessage,
    payload.message,
    payload.Message,
    ...nestedMessages,
    payload,
  ].filter((candidate): candidate is ChatRecord => candidate && typeof candidate === "object");

  return (
    candidates.find((candidate) => getMessageClientId(candidate) === clientMessageId) ||
    candidates.find((candidate) => Boolean(getMessageServerId(candidate))) ||
    null
  );
};

const preserveDeliveryStatus = (current: unknown, confirmed: unknown): string => {
  const next = String(confirmed || "sent");
  return receiptStatusRank(current) > receiptStatusRank(next) ? String(current) : next;
};

const updateDirectBuddyPreview = (
  buddies: ChatRecord[],
  selectedChat: ChatRecord,
  message: ChatRecord,
) => {
  const selectedIdentity = new Set(
    [
      selectedChat.id,
      selectedChat.chatId,
      selectedChat.chat_id,
      selectedChat.userId,
      selectedChat.user_id,
      selectedChat.appUserId,
      selectedChat.app_user_id,
      selectedChat.email,
      selectedChat.email_id,
    ]
      .filter(Boolean)
      .map((value) => String(value).trim().toLowerCase()),
  );
  const matchesSelected = (buddy: ChatRecord) =>
    [
      buddy.id,
      buddy.chatId,
      buddy.chat_id,
      buddy.userId,
      buddy.user_id,
      buddy.appUserId,
      buddy.app_user_id,
      buddy.email,
      buddy.email_id,
    ]
      .filter(Boolean)
      .some((value) => selectedIdentity.has(String(value).trim().toLowerCase()));

  const selectedIndex = buddies.findIndex(matchesSelected);
  if (selectedIndex < 0) return buddies;

  const previewTimestamp = getConversationPreviewTimestamp(message);
  if (!previewTimestamp) return buddies;
  const updated = {
    ...buddies[selectedIndex],
    lastMessage: message,
    last_message: message,
    lastMessageAt: previewTimestamp,
    last_message_at: previewTimestamp,
    lastMessageTime: previewTimestamp,
    last_message_time: previewTimestamp,
  };
  return [updated, ...buddies.filter((_, index) => index !== selectedIndex)];
};

const createDirectConversationPreview = ({
  chatId,
  currentUser,
  message,
  selectedChat,
  serverConversation,
}: {
  chatId: string;
  currentUser: ChatRecord | null;
  message: ChatRecord;
  selectedChat: ChatRecord;
  serverConversation?: ChatRecord | null;
}): ChatRecord | null => {
  const previewTimestamp = getConversationPreviewTimestamp(
    message,
    serverConversation?.lastMessageAt || serverConversation?.last_message_at || "",
  );
  if (!previewTimestamp) return null;

  const peer = selectedChat.raw || selectedChat;
  const participants =
    Array.isArray(serverConversation?.participants) && serverConversation.participants.length > 0
      ? serverConversation.participants
      : [currentUser, peer].filter(Boolean);

  return {
    ...(serverConversation || {}),
    id: serverConversation?.id || chatId,
    chat_id: serverConversation?.chat_id || serverConversation?.chatId || chatId,
    chatId: serverConversation?.chatId || serverConversation?.chat_id || chatId,
    conversationId: serverConversation?.conversationId || chatId,
    type: serverConversation?.type || "direct",
    isDirect: true,
    participants,
    lastMessage: message,
    last_message: message,
    lastMessageAt: previewTimestamp,
    last_message_at: previewTimestamp,
    lastMessageTime: previewTimestamp,
    unreadCount: 0,
    unread_count: 0,
    // Initial conversation fetches can be in flight when the first message is
    // accepted. This marker lets hydration preserve this local row until the
    // server returns the same persisted conversation.
    __localOnly: true,
  };
};

const enqueueOrderedSend = <T>(
  queues: Map<string, Promise<void>>,
  queueKey: string,
  operation: () => Promise<T>,
): Promise<T> => {
  const previous = queues.get(queueKey) || Promise.resolve();
  const queued = previous.catch(() => undefined).then(operation);
  const settled = queued.then(
    () => undefined,
    () => undefined,
  );
  queues.set(queueKey, settled);
  void settled.then(() => {
    if (queues.get(queueKey) === settled) queues.delete(queueKey);
  });
  return queued;
};

const getSendQueueKey = (
  pending: Pick<PendingChatSend, "chatId" | "localChatKey" | "targetId">,
  selectedChat?: ChatRecord | null,
): string =>
  String(
    pending.chatId ||
      pending.localChatKey ||
      pending.targetId ||
      selectedChat?.chatId ||
      selectedChat?.id ||
      "",
  );

type ChatSendOptions = {
  blockedUserIds: string[];
  currentUser: ChatRecord | null;
  currentUserId: string;
  editingMessage: ChatRecord | null;
  inputValueRef: { current: string };
  pendingFilesRef: { current: File[] };
  refreshSelectedChatMessages: (chatId: string | number) => Promise<unknown>;
  replyToMessage: ChatRecord | null;
  selectedChat: ChatRecord | null;
  selectedMentionableUsers: ChatRecord[];
  setEditingMessage: (message: ChatRecord | null) => void;
  setEditingSaving: (value: boolean) => void;
  setInputValue: (value: string) => void;
  setMessagesByChat: (updater: any) => void;
  setPendingFiles: (files: File[]) => void;
  setReplyToMessage: (message: ChatRecord | null) => void;
  setSelectedChat: (updater: any) => void;
  setChannels: (updater: any) => void;
  setBuddies: (updater: any) => void;
  setSendError: (value: string) => void;
  pendingSendRetryRef?: PendingSendRetryRef;
  textContainsMention?: typeof textContainsMention;
  uniqueUsersByIdentity: (users: ChatRecord[]) => ChatRecord[];
};

export function useChatSend({
  blockedUserIds,
  currentUser,
  currentUserId,
  editingMessage,
  inputValueRef,
  pendingFilesRef,
  refreshSelectedChatMessages,
  replyToMessage,
  selectedChat,
  selectedMentionableUsers,
  setEditingMessage,
  setEditingSaving,
  setInputValue,
  setMessagesByChat,
  setPendingFiles,
  setReplyToMessage,
  setSelectedChat,
  setChannels,
  setBuddies,
  setSendError,
  pendingSendRetryRef,
  uniqueUsersByIdentity,
}: ChatSendOptions) {
  // Use a wall-clock component so persisted ordering metadata from a previous
  // page session remains older than messages submitted in this session.
  const clientSequenceRef = useRef(Date.now() * 1000);
  const [uploadProgress, setUploadProgress] = useState<ActiveChatUploadState[]>([]);
  const uploadControllersRef = useRef(new Map<string, AbortController>());
  const latestUploadClientMessageIdRef = useRef<string | null>(null);
  const cancelRequestedRef = useRef(new Set<string>());
  const sendQueuesRef = useRef(new Map<string, Promise<void>>());

  const updatePendingMessageState = (
    pending: PendingChatSend,
    status: PendingChatSend["status"],
    errorMessage?: string,
    selectedChatSnapshot?: ChatRecord | null,
  ) => {
    const keys = pendingChatSendMessageKeys(pending, selectedChatSnapshot);
    const state = pendingChatSendStatusToMessageState(status);
    setMessagesByChat((previous: Record<string, ChatRecord[]>) =>
      updateMessageByClientId(previous, keys, pending.clientMessageId, (message: ChatRecord) => ({
        ...message,
        ...state,
        sendError: errorMessage,
      })),
    );
  };

  const persistPendingUpdate = async (
    clientMessageId: string,
    update: Partial<PendingChatSend>,
  ): Promise<PendingChatSend | undefined> => {
    try {
      return await updatePendingChatSend(clientMessageId, update);
    } catch (error) {
      console.warn("Could not update pending chat send", error);
      return undefined;
    }
  };

  const cancelUpload = () => {
    const clientMessageId = latestUploadClientMessageIdRef.current;
    if (!clientMessageId) return;

    const controller = uploadControllersRef.current.get(clientMessageId);
    if (!controller) return;

    cancelRequestedRef.current.add(clientMessageId);
    controller.abort();
  };

  const cancelPendingSend = async (clientMessageId: string): Promise<void> => {
    const id = String(clientMessageId || "").trim();
    if (!id) return;

    // Keep the in-flight send aware of the cancellation. If the request has
    // already reached the API, sendPendingRecord will delete the accepted
    // server message before completing the cancellation.
    cancelRequestedRef.current.add(id);
    uploadControllersRef.current.get(id)?.abort();
    await cancelPendingChatSend(id);
  };

  const sendPendingRecord = async (
    initialPending: PendingChatSend,
    optimisticMessage: ChatRecord,
    selectedChatSnapshot: ChatRecord,
    hadConversationId: boolean,
  ): Promise<{
    success: boolean;
    chatId?: string;
    confirmed?: ChatRecord | null;
    hadConversationId: boolean;
  }> => {
    let pending = initialPending;
    let chatId = pending.chatId || undefined;
    let serverConversation: ChatRecord | null = null;
    const attachments = pending.attachments.map((attachment) => ({ ...attachment }));
    const uploadController = new AbortController();
    const hasAttachments = attachments.length > 0;
    let messageAccepted = false;

    const storedPending = await getPendingChatSend(pending.clientMessageId).catch(() => undefined);
    if (
      cancelRequestedRef.current.has(pending.clientMessageId) ||
      storedPending?.status === "cancelled"
    ) {
      return { success: false, chatId, hadConversationId };
    }

    uploadControllersRef.current.set(pending.clientMessageId, uploadController);
    latestUploadClientMessageIdRef.current = pending.clientMessageId;
    if (hasAttachments) {
      setUploadProgress(
        attachments.map((attachment) => ({
          key: attachment.key,
          name: attachment.name,
          size: attachment.size,
          status: attachment.attachmentId ? "completed" : "queued",
          loaded: attachment.attachmentId ? attachment.size : 0,
          total: attachment.size,
          percent: attachment.attachmentId ? 100 : 0,
          attachmentId: attachment.attachmentId,
          clientMessageId: pending.clientMessageId,
        })),
      );
    } else {
      setUploadProgress([]);
    }

    try {
      const retrying = await persistPendingUpdate(pending.clientMessageId, {
        status: "retrying",
        attempts: pending.attempts + 1,
        lastAttemptAt: Date.now(),
        error: undefined,
        unknownOutcome: false,
        nextRetryAt: undefined,
      });
      pending = retrying || {
        ...pending,
        status: "retrying",
        attempts: pending.attempts + 1,
        lastAttemptAt: Date.now(),
      };
      updatePendingMessageState(pending, "retrying", undefined, selectedChatSnapshot);

      if (pending.targetType === "direct" && !chatId && pending.attachments.length > 0) {
        const openResponse: any = await openDirectChatService(pending.targetId);
        const openedChatId = getConversationIdFromResponse(openResponse);
        chatId = openedChatId ? String(openedChatId) : undefined;
        if (!chatId) throw new Error("The direct conversation could not be opened.");
        if (uploadController.signal.aborted) throw new ChatUploadCancelledError([]);
        pending = (await persistPendingUpdate(pending.clientMessageId, { chatId })) || {
          ...pending,
          chatId,
        };
        setSelectedChat((previous: ChatRecord | null) =>
          previous?.id === selectedChatSnapshot.id ? { ...previous, chatId } : previous,
        );
      }

      if (hasAttachments && !chatId) {
        throw new Error("An attachment requires an active conversation.");
      }

      if (hasAttachments) {
        await uploadChatAttachments({
          chatId: chatId!,
          attachments,
          concurrency: CHAT_UPLOAD_CONCURRENCY,
          signal: uploadController.signal,
          onStateChange: (states) =>
            setUploadProgress(
              states.map((state) => ({ ...state, clientMessageId: pending.clientMessageId })),
            ),
          onAttachmentUploaded: async (attachmentKey, attachmentId) => {
            const attachment = attachments.find((item) => item.key === attachmentKey);
            if (attachment) attachment.attachmentId = attachmentId;
            await updatePendingChatSend(pending.clientMessageId, (current) => ({
              ...current,
              ...(chatId ? { chatId } : {}),
              attachments: current.attachments.map((item) =>
                item.key === attachmentKey ? { ...item, attachmentId } : item,
              ),
            }));
          },
        });
      }

      if (uploadController.signal.aborted) throw new ChatUploadCancelledError([]);
      const attachmentIds = attachments
        .map((attachment) => attachment.attachmentId)
        .filter(Boolean) as string[];
      if (attachmentIds.length !== attachments.length) {
        throw new Error("Every attachment must finish uploading before the message is sent.");
      }
      pending = (await persistPendingUpdate(pending.clientMessageId, {
        attachments,
        ...(chatId ? { chatId } : {}),
      })) || { ...pending, attachments, ...(chatId ? { chatId } : {}) };

      const sendOptions = {
        metadata: pending.metadata,
        ...(pending.replyTo ? { replyTo: pending.replyTo } : {}),
        ...(attachmentIds.length ? { attachmentIds } : {}),
        clientMessageId: pending.clientMessageId,
      };
      const messageText = pending.text || (attachmentIds.length ? "[Attachment]" : "");
      if (!messageText) throw new Error("Message was not sent");

      const cancelledBeforeRequest = await getPendingChatSend(pending.clientMessageId).catch(
        () => undefined,
      );
      if (
        cancelRequestedRef.current.has(pending.clientMessageId) ||
        cancelledBeforeRequest?.status === "cancelled"
      ) {
        return { success: false, chatId, hadConversationId };
      }

      let response: any;
      if (pending.targetType === "channel") {
        response = await sendConversationMessageService(
          pending.chatId || pending.targetId,
          messageText,
          sendOptions,
        );
        chatId = pending.chatId || pending.targetId;
      } else {
        response = chatId
          ? await sendConversationMessageService(chatId, messageText, sendOptions)
          : await sendDirectMessageService(pending.targetId, messageText, sendOptions);
        const data = response?.data?.data || response?.data || {};
        serverConversation = data?.chat || data?.Chat || null;
        chatId =
          String(
            data?.chatId ||
              data?.chat_id ||
              data?.conversationId ||
              data?.conversation_id ||
              data?.chat?.chat_id ||
              data?.chat?.data?.chat_id ||
              chatId ||
              "",
          ) || undefined;
      }

      if (!response || response?.data?.success === false || response?.success === false)
        throw new Error(response?.data?.error || "Message was not sent");

      const pendingAfterResponse = await getPendingChatSend(pending.clientMessageId).catch(
        () => undefined,
      );
      const cancellationRequested =
        cancelRequestedRef.current.has(pending.clientMessageId) ||
        pendingAfterResponse?.status === "cancelled";
      if (cancellationRequested) {
        const cancelledPayload = getConfirmedMessageFromResponse(
          response,
          pending.clientMessageId,
        );
        const cancelledMessage = cancelledPayload
          ? normalizeRealtimeMessage(cancelledPayload, {
              ...selectedChatSnapshot,
              chatId,
              currentUserId,
            })
          : null;
        const cancelledMessageId = cancelledMessage?.id
          ? String(cancelledMessage.id)
          : "";

        if (chatId && cancelledMessageId) {
          await deleteConversationMessageService(chatId, cancelledMessageId);
        }

        await persistPendingUpdate(pending.clientMessageId, {
          status: "cancelled",
          error: "Cancelled by user",
          unknownOutcome: false,
          nextRetryAt: undefined,
        });
        return { success: false, chatId, hadConversationId };
      }

      messageAccepted = true;

      if (chatId && chatId !== pending.chatId) {
        pending = (await persistPendingUpdate(pending.clientMessageId, { chatId })) || {
          ...pending,
          chatId,
        };
      }
      if (chatId) {
        setSelectedChat((previous: ChatRecord | null) =>
          previous?.id === selectedChatSnapshot.id
            ? { ...previous, chatId, directConversationId: chatId }
            : previous,
        );
      }

      const confirmedPayload = getConfirmedMessageFromResponse(response, pending.clientMessageId);
      const confirmed = confirmedPayload
        ? normalizeRealtimeMessage(confirmedPayload, {
            ...selectedChatSnapshot,
            chatId,
            currentUserId,
          })
        : null;
      const serverMessageId = confirmed?.id ? String(confirmed.id) : undefined;
      rememberReceiptStatus([serverMessageId, pending.clientMessageId], confirmed?.deliveryStatus || "sent");
      const confirmedWithClientId = confirmed
        ? { ...confirmed, clientMessageId: confirmed.clientMessageId || pending.clientMessageId }
        : null;
      const confirmedKeys = pendingChatSendMessageKeys(
        { ...pending, chatId },
        selectedChatSnapshot,
      );

      setMessagesByChat((previous: Record<string, ChatRecord[]>) =>
        updateMessageByClientId(
          previous,
          confirmedKeys,
          pending.clientMessageId,
          (message: ChatRecord) => ({
            ...message,
            ...(confirmedWithClientId || {}),
            clientMessageId:
              confirmedWithClientId?.clientMessageId ||
              message.clientMessageId ||
              pending.clientMessageId,
            id: confirmedWithClientId?.id || message.id,
            sendState: "accepted",
            deliveryStatus: preserveDeliveryStatus(
              message.deliveryStatus,
              (confirmedWithClientId as ChatRecord | null)?.deliveryStatus,
            ),
          }),
        ),
      );

      if (confirmedWithClientId) {
        await Promise.all(
          confirmedKeys.map((key) => saveCachedChatMessages(key, [confirmedWithClientId])),
        );
      }

      await persistPendingUpdate(pending.clientMessageId, {
        ...(chatId ? { chatId } : {}),
        ...(serverMessageId ? { serverMessageId } : {}),
        status: "accepted",
        error: undefined,
        unknownOutcome: false,
        nextRetryAt: undefined,
      });

      // Only a server-confirmed timestamp is allowed to update the accepted
      // sidebar preview. The optimistic message uses a local timestamp only
      // while it is pending and must never become the persisted send time.
      const previewMessage = confirmedWithClientId;
      if (chatId && previewMessage) {
        const confirmedChatId = chatId;
        setChannels((previous: ChatRecord[]) =>
          updateConversationPreview(previous, {
            chatId: confirmedChatId,
            message: previewMessage,
            createConversation:
              selectedChatSnapshot.type === "person" && !hadConversationId
                ? () =>
                    createDirectConversationPreview({
                      chatId: confirmedChatId,
                      currentUser,
                      message: previewMessage,
                      selectedChat: selectedChatSnapshot,
                      serverConversation,
                    })
                : undefined,
          }),
        );
        setBuddies((previous: ChatRecord[]) =>
          updateDirectBuddyPreview(previous, selectedChatSnapshot, previewMessage),
        );
      }

      return { success: true, chatId, confirmed: confirmedWithClientId, hadConversationId };
    } catch (error) {
      const cancelled =
        uploadController.signal.aborted || cancelRequestedRef.current.has(pending.clientMessageId);
      if (cancelled) {
        const uploadedIds = attachments
          .map((attachment) => attachment.attachmentId)
          .filter(Boolean) as string[];
        if (chatId && uploadedIds.length > 0) {
          await Promise.allSettled(
            uploadedIds.map((attachmentId) =>
              deleteConversationFileService(chatId!, attachmentId).catch(() => undefined),
            ),
          );
        }

        const cancelledAttachments = attachments.map((attachment) => ({
          ...attachment,
          attachmentId: undefined,
        }));
        await persistPendingUpdate(pending.clientMessageId, {
          status: "cancelled",
          error: "Upload cancelled.",
          unknownOutcome: false,
          nextRetryAt: undefined,
          attachments: cancelledAttachments,
          ...(chatId ? { chatId } : {}),
        });
        updatePendingMessageState(
          { ...pending, attachments: cancelledAttachments, ...(chatId ? { chatId } : {}) },
          "cancelled",
          "Upload cancelled.",
          selectedChatSnapshot,
        );
        return { success: false, hadConversationId };
      }

      if (messageAccepted || receiptStatusRank(resolveReceiptStatus("", pending.clientMessageId, ""))) {
        return { success: true, chatId, hadConversationId };
      }
      const unknownOutcome = isUnknownSendError(error);
      const errorMessage = pendingChatSendErrorMessage(error);
      const failureStatus = unknownOutcome ? "retrying" : "failed";
      const failedAttachments = attachments.map((attachment) => ({
        ...attachment,
        attachmentId: undefined,
      }));

      // A terminal validation/upload failure must not leave successfully
      // uploaded files orphaned on the server. Unknown outcomes keep the
      // uploaded IDs because the idempotent retry may still complete the send.
      if (!unknownOutcome) {
        const uploadedIds = attachments
          .map((attachment) => attachment.attachmentId)
          .filter(Boolean) as string[];
        if (chatId && uploadedIds.length > 0) {
          await Promise.allSettled(
            uploadedIds.map((attachmentId) =>
              deleteConversationFileService(chatId!, attachmentId).catch(() => undefined),
            ),
          );
        }
      }

      await persistPendingUpdate(pending.clientMessageId, {
        status: failureStatus,
        error: errorMessage,
        unknownOutcome,
        ...(!unknownOutcome ? { attachments: failedAttachments } : {}),
        ...(unknownOutcome
          ? {
              nextRetryAt:
                Date.now() + Math.min(60_000, 2_000 * 2 ** Math.min(pending.attempts, 5)),
            }
          : { nextRetryAt: undefined }),
      });
      updatePendingMessageState(
        pending,
        failureStatus,
        unknownOutcome ? undefined : errorMessage,
        selectedChatSnapshot,
      );
      if (!unknownOutcome) setSendError(normalizeChatError(error));
      if (unknownOutcome && typeof window !== "undefined") {
        const delay = Math.min(60_000, 2_000 * 2 ** Math.min(pending.attempts, 5));
        window.setTimeout(() => {
          void pendingSendRetryRef?.current?.(pending.clientMessageId);
        }, delay);
      }
      return { success: false, hadConversationId };
    } finally {
      uploadControllersRef.current.delete(pending.clientMessageId);
      cancelRequestedRef.current.delete(pending.clientMessageId);
      if (latestUploadClientMessageIdRef.current === pending.clientMessageId) {
        latestUploadClientMessageIdRef.current = null;
      }
      if (messageAccepted) setUploadProgress([]);
    }
  };

  const retryPendingSend = async (clientMessageId: string): Promise<void> => {
    const existingAttempt = activePendingSends.get(clientMessageId);
    if (existingAttempt) return existingAttempt;

    const attempt = (async () => {
      const pending = await getPendingChatSend(clientMessageId);
      if (!pending || pending.ownerUserId !== currentUserId) return;
      if (pending.status === "accepted" || pending.status === "cancelled") return;

      const optimisticMessage = pendingChatSendToOptimisticMessage(pending, currentUser);
      const chatSnapshot = {
        id: pending.localChatKey,
        chatId: pending.chatId,
        type: pending.targetType === "channel" ? "channel" : "person",
        userId: pending.targetId,
      };
      const keys = pendingChatSendMessageKeys(pending, selectedChat);
      setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
        const next = { ...previous };
        keys.forEach((key) => {
          next[key] = mergeChatMessages(previous[key] || [], [optimisticMessage]);
        });
        return next;
      });
      await enqueueOrderedSend(
        sendQueuesRef.current,
        getSendQueueKey(pending, chatSnapshot),
        () => sendPendingRecord(pending, optimisticMessage, chatSnapshot, Boolean(pending.chatId)),
      );
    })().finally(() => {
      activePendingSends.delete(clientMessageId);
    });
    activePendingSends.set(clientMessageId, attempt);
    return attempt;
  };

  if (pendingSendRetryRef) pendingSendRetryRef.current = retryPendingSend;

  const handleSend = async (messageOverride?: string) => {
    const hasMessageOverride = typeof messageOverride === "string";
    const text = (hasMessageOverride ? messageOverride : inputValueRef.current).trim();
    const filesToSend = pendingFilesRef.current.slice();
    if ((!text && filesToSend.length === 0) || !selectedChat) return;

    if (selectedChat.type === "person" && blockedUserIds.includes(String(selectedChat.id))) {
      setSendError("Unblock this user before sending messages.");
      return;
    }
    const clientSequence = ++clientSequenceRef.current;
    const mentionedUsers = textContainsMention(text, MENTION_ALL_LABEL)
      ? [{ userId: "*", displayName: MENTION_ALL_LABEL, email: "" }]
      : uniqueUsersByIdentity(selectedMentionableUsers)
          .filter((buddy) => {
            const name = getBuddyName(buddy);
            const email = getBuddyEmail(buddy);
            return textContainsMention(text, name) || textContainsMention(text, email);
          })
          .map((buddy) => ({
            userId: String(getBuddySendId(buddy)),
            displayName: getBuddyName(buddy),
            email: getBuddyEmail(buddy),
          }));
    const replyTargetId = getReplyTargetId(replyToMessage);
    const messageOptions = {
      metadata: {
        ...(mentionedUsers.length ? { mentions: mentionedUsers } : {}),
        clientSequence,
      },
      ...(replyTargetId ? { replyTo: replyTargetId } : {}),
    };

    const clientMessageId = createClientMessageId();
    const optimisticKeys = getOptimisticMessageKeys(selectedChat);
    const optimisticMessage: ChatRecord = {
      ...createOptimisticMessage({
        selectedChat,
        currentUser,
        currentUserId,
        text,
        hasFiles: filesToSend.length > 0,
        clientMessageId,
        clientSequence,
        metadata: messageOptions.metadata,
      }),
      ...(replyTargetId ? { replyTo: replyTargetId, replyToMessageId: replyTargetId } : {}),
    };

    const pendingSend: PendingChatSend = {
      clientMessageId,
      ownerUserId: currentUserId,
      localChatKey: String(selectedChat.id || selectedChat.chatId || ""),
      ...(selectedChat.type === "channel"
        ? { chatId: String(selectedChat.id) }
        : selectedChat.chatId
          ? { chatId: String(selectedChat.chatId) }
          : {}),
      targetType: selectedChat.type === "channel" ? "channel" : "direct",
      targetId: String(selectedChat.type === "channel" ? selectedChat.id : selectedChat.id),
      text,
      metadata: messageOptions.metadata,
      ...(messageOptions.replyTo ? { replyTo: String(messageOptions.replyTo) } : {}),
      clientSequence,
      createdAt: String(optimisticMessage.createdAt),
      updatedAt: Date.now(),
      attempts: 0,
      status: "pending",
      attachments: filesToSend.map((file, index): PendingChatAttachment => ({
        key: `${index}-${file.name}-${file.size}-${file.lastModified}`,
        name: file.name,
        type: file.type || "application/octet-stream",
        size: file.size,
        lastModified: file.lastModified,
        blob: file.slice(0, file.size, file.type || "application/octet-stream"),
      })),
    };

    setEditingSaving(Boolean(editingMessage));
    setSendError("");
    if (!editingMessage) {
      // Claim this client ID before the persistence await. Startup/reconnect
      // recovery can observe the record as soon as it is written and must not
      // launch a second in-flight attempt from this tab.
      activePendingSends.set(clientMessageId, Promise.resolve());
      try {
        // This write completes before any network request, so a refresh or
        // timeout cannot lose the original clientMessageId or file payload.
        await savePendingChatSend(pendingSend);
      } catch (error) {
        // IndexedDB is a reliability enhancement. A private-mode/browser
        // storage failure must not prevent the current send from proceeding.
        console.warn("Could not persist pending chat send", error);
      }

      setMessagesByChat((prev: Record<string, ChatRecord[]>) => {
        const next = { ...prev };
        optimisticKeys.forEach((key) => {
          next[key] = mergeChatMessages(prev[key] || [], [optimisticMessage]);
        });
        return next;
      });

      // Clear only the draft that was just queued. Do not clear the composer
      // again when this request resolves; the user may already be typing the
      // next message by then.
      if (!hasMessageOverride) setInputValue("");
      setPendingFiles([]);
      setReplyToMessage(null);

      // Keep the open timeline optimistic, but wait for the server response
      // before changing sidebar activity or timestamps.
    }
    try {
      const chatId = selectedChat.type === "channel" ? selectedChat.id : selectedChat.chatId;
      const hadConversationId = Boolean(chatId);

      if (editingMessage) {
        const editRestriction = getChatMessageEditRestriction(editingMessage);
        if (editRestriction) {
          setSendError(editRestriction);
          return;
        }
        if (!chatId) {
          setSendError("This message is not attached to a chat.");
          return;
        }
        if (!text) {
          setSendError("Message cannot be empty.");
          return;
        }
        if (filesToSend.length > 0) {
          setSendError("Media messages cannot be added while editing.");
          return;
        }
        const response: any = await editConversationMessageService(
          chatId,
          editingMessage.id,
          text,
          {
            metadata: { mentions: mentionedUsers },
          },
        );
        const responsePayload = response?.data?.data || response?.data;
        const updatedMessage = responsePayload
          ? normalizeRealtimeMessage(responsePayload, { ...selectedChat, currentUserId })
          : null;
        const editedAt = new Date().toISOString();

        setMessagesByChat((previous: Record<string, ChatRecord[]>) => {
          const next = { ...previous };
          Object.keys(next).forEach((key) => {
            next[key] = (next[key] || []).map((message) =>
              String(message.id) === String(editingMessage.id)
                ? {
                    ...message,
                    ...(updatedMessage || {}),
                    text,
                    edited: true,
                    editedAt: updatedMessage?.editedAt || editedAt,
                    metadata: {
                      ...(message.metadata || {}),
                      ...(updatedMessage?.metadata || {}),
                      edited: true,
                    },
                  }
                : message,
            );
          });
          return next;
        });
        await refreshSelectedChatMessages(chatId);
        setInputValue("");
        setPendingFiles([]);
        setEditingMessage(null);
        setReplyToMessage(null);
        return;
      }

      const attempt = enqueueOrderedSend(
        sendQueuesRef.current,
        getSendQueueKey(pendingSend, selectedChat),
        () => sendPendingRecord(pendingSend, optimisticMessage, selectedChat, hadConversationId),
      );
      const trackedAttempt = attempt.then(
        () => undefined,
        () => undefined,
      );
      activePendingSends.set(clientMessageId, trackedAttempt);
      const result = await attempt;
      if (activePendingSends.get(clientMessageId) === trackedAttempt) {
        activePendingSends.delete(clientMessageId);
      }
      const sentChatId = result.chatId;
      if (!result.success) return;
      if (sentChatId) {
        // The persisted response and SignalR event reconcile the active list. Avoid
        // a second full history request on every send; refresh remains available
        // on conversation open/reconnect for recovery.
        const refreshTasks: Promise<unknown>[] = [];

        // A newly created direct conversation is not present in the initial
        // sidebar snapshot. Reconcile the conversation list after the first
        // message, without blocking the composer update above.
        if (selectedChat.type !== "channel" && !hadConversationId) {
          refreshTasks.push(
            getChatConversationsService().then((conversationResponse) => {
              const refreshedConversations = conversationResponse.data;
              setChannels((previous: ChatRecord[]) => {
                const conversations = dedupeConversationRecords([
                  ...refreshedConversations,
                  ...previous,
                ]);
                if (selectedChat.type !== "person") return conversations;

                const conversationKey = String(sentChatId);
                const alreadyPresent = conversations.some((conversation) =>
                  [
                    conversation?.id,
                    conversation?.conversationId,
                    conversation?.conversation_id,
                    conversation?.chatId,
                    conversation?.chat_id,
                  ]
                    .filter(Boolean)
                    .map(String)
                    .includes(conversationKey),
                );
                if (alreadyPresent) return conversations;

                const confirmedPreview = result.confirmed;
                if (!confirmedPreview) return conversations;
                const created = createDirectConversationPreview({
                  chatId: String(sentChatId),
                  currentUser,
                  message: confirmedPreview,
                  selectedChat,
                });
                return created ? upsertConversationRecord(conversations, created) : conversations;
              });
            }),
          );
        }

        Promise.allSettled(refreshTasks).catch(() => {
          // The send already succeeded; a stale refresh must not show an
          // upload failure or put the sent files back in the composer.
        });
      }
    } catch (error) {
      setSendError(normalizeChatError(error));
      setMessagesByChat((prev: Record<string, ChatRecord[]>) =>
        updateMessageByClientId(prev, optimisticKeys, clientMessageId, (message: ChatRecord) => ({
          ...message,
          sendState: "failed",
          deliveryStatus: "failed",
        })),
      );
    } finally {
      if (!editingMessage) activePendingSends.delete(clientMessageId);
      setEditingSaving(false);
    }
  };

  return { handleSend, uploadProgress, cancelUpload, cancelPendingSend };
}
