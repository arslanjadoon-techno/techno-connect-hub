import { useCallback } from "react";
import {
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  getGroupId,
  getGroupName,
  getImageUrl,
} from "./chatHealper";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";

type ChatRecord = Record<string, any>;

type ChatSelectionOptions = {
  currentUserEmail: string;
  currentUserId: string;
  loadedChatHistoryRef: { current: Set<string> };
  navigate: (path: string) => void;
  setSelectedChat: (value: any) => void;
  setSendError: (value: string) => void;
};

export function useChatSelection({
  currentUserEmail,
  currentUserId,
  loadedChatHistoryRef,
  navigate,
  setSelectedChat,
  setSendError,
}: ChatSelectionOptions) {
  const selectBuddy = useCallback(
    async (buddy: ChatRecord) => {
      const email = getBuddyEmail(buddy);
      const sendId = getBuddySendId(buddy);
      if (!sendId) return;

      const directConversationId = buddy?.directConversationId || buddy?.chat_id || buddy?.chatId;
      const chat = {
        type: "person",
        source: "local",
        id: sendId,
        peerUserId: sendId,
        chatId: directConversationId || null,
        title: getBuddyName(buddy),
        subtitle: email,
        raw: buddy,
        imageUrl: getImageUrl(buddy),
        currentUserId,
        currentUserEmail,
      };

      setSelectedChat(chat);
      setSendError("");
      loadedChatHistoryRef.current.delete(String(sendId));
      if (directConversationId) {
        navigate(`${CHAT_APP_BASE_PATH}/${encodeURIComponent(directConversationId)}`);
      }
    },
    [
      currentUserEmail,
      currentUserId,
      loadedChatHistoryRef,
      navigate,
      setSelectedChat,
      setSendError,
    ],
  );

  const selectGroup = useCallback(
    (group: ChatRecord) => {
      const groupId = getGroupId(group);
      if (!groupId) return;

      const chat = {
        type: "group",
        source: "local",
        id: groupId,
        title: getGroupName(group),
        subtitle: groupId,
        lastMessage: group.lastMessage || group.last_message,
        participants: group.participants || group.members || [],
        raw: group,
        imageUrl: getImageUrl(group),
        currentUserId,
        currentUserEmail,
      };

      setSelectedChat(chat);
      setSendError("");
      loadedChatHistoryRef.current.delete(String(groupId));
      navigate(`${CHAT_APP_BASE_PATH}/${encodeURIComponent(groupId)}`);
    },
    [
      currentUserEmail,
      currentUserId,
      loadedChatHistoryRef,
      navigate,
      setSelectedChat,
      setSendError,
    ],
  );

  return { selectBuddy, selectGroup };
}
