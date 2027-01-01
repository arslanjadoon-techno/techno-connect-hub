import { useCallback, useRef } from "react";
import {
  isMessageFromCurrentUser,
  normalizeRealtimeMessage,
  resolveLocalChatKey,
} from "./chatMessageNormalization";
import { getCachedChatMessages, saveCachedChatMessages } from "./chatMessageIndexedDb";
import { mergeChatMessages } from "./chatMessageState";
import {
  getChatStateKeys,
  getConversationRecordId,
  hasDeletedMessagePreview,
  updateConversationPreview,
} from "./chatConversationKeys";
import { getRealtimeConversationId, getRealtimeMessage } from "./chatRealtimePayload";
import { getGroupPreviewTitle } from "./chatConversationPreview";
import { CHAT_MESSAGE_DELETED_EVENT } from "./chatHealper";

export function useChatRealtimeMessageUpdate({
  groups,
  buddies,
  currentUserId,
  selectedChat,
  setMessagesByChat,
  setGroups,
  setBuddies,
}: any) {
  const handledUpdateKeysRef = useRef(new Map<string, number>());

  return useCallback(
    (payload: any = {}) => {
      // Accept both wrapped notifications and raw message DTOs from realtime
      // producers during deployments and system-message fanout.
      const message = getRealtimeMessage(payload);
      const chatId = getRealtimeConversationId(payload, message);

      if (!chatId || !message) return;

      const localKey = resolveLocalChatKey({ chatId, groups, buddies, currentUserId });
      const normalizedMessage = normalizeRealtimeMessage(message, {
        ...(selectedChat || {}),
        id: localKey || selectedChat?.id || chatId,
        currentUserId,
      });

      if (!normalizedMessage) return;

      const deletedAt = normalizedMessage.deletedAt ?? normalizedMessage.deleted_at;
      const normalizedChatId = String(chatId).trim().toLowerCase();
      const messageIdentity = String(
        normalizedMessage.id ||
          normalizedMessage.clientMessageId ||
          normalizedMessage.client_message_id ||
          "",
      ).trim();
      const updateVersion = String(
        normalizedMessage.updatedAt ||
          normalizedMessage.updated_at ||
          deletedAt ||
          "",
      ).trim();

      // A message update can arrive once from the direct SignalR fanout and
      // again from the durable outbox retry. Ignore the same message/version
      // briefly so the optimistic delete does not redraw the chat repeatedly.
      if (messageIdentity && updateVersion) {
        const now = Date.now();
        const handledUpdates = handledUpdateKeysRef.current;

        for (const [key, handledAt] of handledUpdates) {
          if (now - handledAt > 60_000) handledUpdates.delete(key);
        }

        const updateKey = `${normalizedChatId}:${messageIdentity}:${updateVersion}`;
        if (handledUpdates.has(updateKey)) return;
        handledUpdates.set(updateKey, now);
      }

      const matchingConversation = (Array.isArray(groups) ? groups : []).find((record: any) =>
        [
          record?.id,
          record?.chatId,
          record?.chat_id,
          record?.conversationId,
          record?.conversation_id,
          record?.directConversationId,
          record?.raw?.id,
          record?.raw?.chatId,
          record?.raw?.chat_id,
          record?.raw?.conversationId,
          record?.raw?.conversation_id,
          record?.raw?.directConversationId,
        ].some((value) => String(value ?? "").trim().toLowerCase() === normalizedChatId),
      );
      const payloadConversationType = String(
        payload?.conversationType ||
          payload?.conversation_type ||
          message?.conversationType ||
          message?.conversation_type ||
          "",
      ).toLowerCase();
      const isDirectConversation =
        selectedChat?.type === "person" ||
        selectedChat?.isDirect === true ||
        String(selectedChat?.conversationType || "").toLowerCase() === "direct" ||
        payloadConversationType === "direct" ||
        payloadConversationType === "person" ||
        matchingConversation?.isDirect === true ||
        String(matchingConversation?.type || "").toLowerCase() === "direct" ||
        String(matchingConversation?.conversationType || "").toLowerCase() === "direct";
      const isOwnMessage = isMessageFromCurrentUser(
        normalizedMessage,
        selectedChat?.currentUser,
        currentUserId,
        selectedChat?.currentUserEmail,
      );
      const matchingPeer = Array.isArray(matchingConversation?.participants)
        ? matchingConversation.participants.find((participant: any) => {
            const participantIds = [
              participant?.id,
              participant?.appUserId,
              participant?.app_user_id,
              participant?.userId,
              participant?.user_id,
            ]
              .filter(Boolean)
              .map(String);
            return !participantIds.includes(String(currentUserId));
          })
        : undefined;
      const sidebarParticipant =
        isDirectConversation && isOwnMessage
          ? matchingPeer || selectedChat?.raw || selectedChat
          : message?.sender && typeof message.sender === "object"
            ? message.sender
            : matchingPeer || selectedChat?.raw || selectedChat;
      const directSidebarParticipant =
        isDirectConversation && sidebarParticipant
          ? {
              ...sidebarParticipant,
              // This participant is the peer for a receiver-side realtime
              // insert. Make that fact explicit so incomplete identity
              // aliases cannot make the sidebar classify the row as self.
              isCurrentUser: false,
              is_current_user: false,
            }
          : sidebarParticipant;
      const groupTitle = getGroupPreviewTitle(matchingConversation, selectedChat);
      const previewTitle = isDirectConversation
        ? String(
            directSidebarParticipant?.name ||
              directSidebarParticipant?.display_name ||
              "Chat user",
          )
        : groupTitle;
      const createConversationPreview = () => {
        if (!isDirectConversation && !previewTitle) return null;
        return {
          id: String(chatId),
          chatId: String(chatId),
          conversationId: String(chatId),
          type: isDirectConversation ? "direct" : "group",
          isDirect: isDirectConversation,
          ...(previewTitle ? { title: String(previewTitle) } : {}),
          participants:
            matchingConversation?.participants ||
            (directSidebarParticipant ? [directSidebarParticipant] : []),
          lastMessage: normalizedMessage,
          last_message: normalizedMessage,
          lastMessageAt:
            normalizedMessage.createdAt || normalizedMessage.created_at || normalizedMessage.sentAt,
          last_message_at:
            normalizedMessage.createdAt || normalizedMessage.created_at || normalizedMessage.sentAt,
        };
      };
      if (deletedAt && typeof window !== "undefined") {
        window.dispatchEvent(new CustomEvent(CHAT_MESSAGE_DELETED_EVENT, { detail: payload }));
      }

      const stateKeys = Array.from(
        new Set([localKey, chatId, ...getChatStateKeys(selectedChat)].filter(Boolean).map(String)),
      );

      setMessagesByChat((previous: Record<string, any[]>) => {
        const next = { ...previous };
        let changed = false;
        stateKeys.forEach((key) => {
          const current = previous[key] || [];
          const existing = current.find(
            (item) =>
              String(item?.id ?? item?.messageId ?? item?.message_id ?? "") === messageIdentity,
          );
          if (deletedAt && (existing?.deletedAt || existing?.deleted_at)) {
            next[key] = current;
            return;
          }

          // message:updated contains the authoritative message, including its
          // complete reaction list. Merge it even when one local alias bucket
          // has not been populated yet; this is common for direct chats.
          const merged = mergeChatMessages(current, [normalizedMessage]);
          if (merged.length !== current.length || merged.some((item, index) => item !== current[index])) {
            changed = true;
          }
          next[key] = merged;
        });
        return changed ? next : previous;
      });

      // Edits and deletes must update the sidebar when the changed message is
      // the latest message. The preview updater ignores an older event, so a
      // deleted/edited historical message cannot replace a newer preview.
      setGroups((previous: any[]) => {
        if (
          deletedAt &&
          previous.some(
            (conversation) =>
              hasDeletedMessagePreview(conversation, messageIdentity) &&
              getConversationRecordId(conversation).toLowerCase() === normalizedChatId,
          )
        ) {
          return previous;
        }
        return updateConversationPreview(previous, {
          chatId,
          message: normalizedMessage,
          createConversation: createConversationPreview,
        });
      });
      if (localKey) {
        setBuddies?.((previous: any[]) => {
          if (
            deletedAt &&
            previous.some((conversation) => hasDeletedMessagePreview(conversation, messageIdentity))
          ) {
            return previous;
          }
          return updateConversationPreview(previous, {
            chatId: localKey,
            message: normalizedMessage,
            createConversation: createConversationPreview,
          });
        });
      }

      // A delete/edit can arrive through realtime while this client is not
      // viewing the conversation. Persist the server update so reopening the
      // chat does not restore stale IndexedDB content.
      void Promise.all(
        stateKeys.map(async (key) => {
          const cached = await getCachedChatMessages(key);
          if (cached.length === 0) return;

          const updated = mergeChatMessages(cached, [normalizedMessage]);

          const ordered = mergeChatMessages(updated);
          if (ordered.some((item, index) => item !== cached[index])) {
            await saveCachedChatMessages(key, ordered);
          }
        }),
      ).catch((error) => {
        console.warn("Could not update cached chat message", error);
      });
    },
    [buddies, groups, currentUserId, selectedChat, setBuddies, setGroups, setMessagesByChat],
  );
}
