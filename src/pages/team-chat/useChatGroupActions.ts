import {
  deleteGroupConversationService,
  leaveGroupConversationService,
  removeGroupMemberService,
  setGroupMemberRoleService,
  transferGroupOwnershipService,
  updateGroupConversationService,
  unmuteConversationService,
} from "@/services/Team-chat/chat.service";
import { getBuddySendId, getGroupId, normalizeChatError } from "./chatHealper";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";

export function useChatGroupActions({
  setGroups,
  setMessagesByChat,
  setMutedChatIds,
  setSelectedChat,
  setSendError,
  navigate,
  // setProfileUser,
  fetchChatData,
}: any) {
  const handleLeaveGroup = async (chatId: any) => {
    if (!chatId) return;
    try {
      await leaveGroupConversationService(chatId);
      setGroups((prev: any[]) =>
        prev.filter((group) => String(getGroupId(group)) !== String(chatId)),
      );
      setMessagesByChat((prev: Record<string, any[]>) => {
        const next = { ...prev };
        delete next[String(chatId)];
        return next;
      });
      setMutedChatIds((prev: string[]) => prev.filter((id) => id !== String(chatId)));
      void unmuteConversationService(chatId).catch(() => undefined);
      setSelectedChat(null);
      navigate(CHAT_APP_BASE_PATH);
    } catch (error) {
      setSendError(normalizeChatError(error));
    }
  };

  const handleDeleteGroup = async (chatId: any) => {
    if (!chatId) return;
    try {
      await deleteGroupConversationService(chatId);
      setGroups((prev: any[]) =>
        prev.filter((group) => String(getGroupId(group)) !== String(chatId)),
      );
      setMessagesByChat((prev: Record<string, any[]>) => {
        const next = { ...prev };
        delete next[String(chatId)];
        return next;
      });
      setMutedChatIds((prev: string[]) => prev.filter((id) => id !== String(chatId)));
      void unmuteConversationService(chatId).catch(() => undefined);
      setSelectedChat(null);
      navigate(CHAT_APP_BASE_PATH);
    } catch (error) {
      setSendError(normalizeChatError(error));
    }
  };

  const handleTransferOwnership = async (chatId: any, userId: any) => {
    if (chatId == null || userId == null) return;

    try {
      await transferGroupOwnershipService(chatId, userId);

      // The ownership update succeeded.
      setSendError("");

      // Refresh in the background instead of blocking the dialog.
      void fetchChatData()
        .catch((error: unknown) => {
          console.error("[Transfer Ownership] Background refresh failed", error);
        });
    } catch (error) {
      console.error("[Transfer Ownership] API failed", error);
      setSendError(normalizeChatError(error));
      throw error;
    }
  };

  const handleRenameGroup = async (chatId: any, title: string) => {
    const nextTitle = String(title || "").trim();
    if (!chatId || !nextTitle) {
      const error = new Error("Group name is required.");
      setSendError(error.message);
      throw error;
    }

    try {
      const response: any = await updateGroupConversationService(chatId, nextTitle);
      const updatedConversation = response?.data?.data || response?.data || {};
      const resolvedTitle = String(updatedConversation?.title || nextTitle).trim();

      setGroups((previous: any[]) =>
        previous.map((group) => {
          if (String(getGroupId(group)) !== String(chatId)) return group;
          return {
            ...group,
            title: resolvedTitle,
            raw: { ...(group.raw || {}), ...updatedConversation, title: resolvedTitle },
          };
        }),
      );
      setSelectedChat((previous: any) => {
        if (!previous) return previous;
        const ids = [previous.id, previous.chatId].filter(Boolean).map(String);
        if (!ids.includes(String(chatId))) return previous;
        return {
          ...previous,
          title: resolvedTitle,
          raw: { ...(previous.raw || {}), ...updatedConversation, title: resolvedTitle },
        };
      });
      setSendError("");

      void fetchChatData().catch((error: unknown) => {
        console.error("[Rename Group] Background refresh failed", error);
      });
    } catch (error) {
      setSendError(normalizeChatError(error));
      throw error;
    }
  };

  const handleRemoveGroupMember = async (chatId: any, userId: any) => {
    if (!chatId || !userId) return;
    try {
      await removeGroupMemberService(chatId, userId);
      setGroups((previous: any[]) =>
        previous.map((group) => {
          if (String(getGroupId(group)) !== String(chatId)) return group;
          const filterMember = (member: any) => String(getBuddySendId(member)) !== String(userId);
          return {
            ...group,
            ...(Array.isArray(group.participants)
              ? { participants: group.participants.filter(filterMember) }
              : {}),
            ...(Array.isArray(group.members)
              ? { members: group.members.filter(filterMember) }
              : {}),
          };
        }),
      );
      setSelectedChat((previous: any) => {
        if (!previous || String(previous.id) !== String(chatId)) return previous;
        const participants = Array.isArray(previous.raw?.participants)
          ? previous.raw.participants
          : [];
        const remaining = participants.filter(
          (participant: any) => String(getBuddySendId(participant)) !== String(userId),
        );
        return {
          ...previous,
          participants: remaining,
          raw: { ...(previous.raw || {}), participants: remaining },
        };
      });
    } catch (error) {
      setSendError(normalizeChatError(error));
      throw error;
    }
  };

  const handleSetGroupMemberAdmin = async (chatId: any, userId: any, isAdmin: boolean) => {
    if (!chatId || !userId) return;
    try {
      await setGroupMemberRoleService(chatId, userId, isAdmin ? "admin" : "member");
      setSendError("");
      try {
        await fetchChatData();
      } catch (error) {
        console.error("[Group Admin] Background refresh failed", error);
      }
    } catch (error) {
      setSendError(normalizeChatError(error));
      throw error;
    }
  };

  return {
    handleLeaveGroup,
    handleDeleteGroup,
    handleRenameGroup,
    handleTransferOwnership,
    handleRemoveGroupMember,
    handleSetGroupMemberAdmin,
  };
}
