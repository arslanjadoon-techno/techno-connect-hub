import { useCallback, useEffect, useRef, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import type { ChatBodyView } from "./ChatBodyPanels";
// import {
//   getBuddyEmail,
//   getBuddyName,
//   getBuddySendId,
//   getGroupId,
//   getGroupName,
// } from "./chatHealper";
import { useChatComposer } from "./useChatComposer";
import { useChatMessageHistory } from "./useChatMessageHistory";
import { useChatMessageList } from "./useChatMessageList";
import { useChatMessageActions } from "./useChatMessageActions";
import { useChatGroupActions } from "./useChatGroupActions";
import { useChatNotes } from "./useChatNotes";
import { useChatLibrary } from "./useChatLibrary";
import { useChatSend } from "./useChatSend";
import { useChatData } from "./useChatData";
import { useChatSelection } from "./useChatSelection";
import { useChatGroupComposer } from "./useChatGroupComposer";
import { useChatDeleteMessages } from "./useChatDeleteMessages";
import { useChatRuntime } from "./useChatRuntime";
import { useChatLifecycle } from "./useChatLifecycle";
import { useChatConfirmation } from "./useChatConfirmation";
import { useChatModeration } from "./useChatModeration";
import { useChatPageState } from "./useChatPageState";
import ChatSystemView from "./ChatSystemView";
import { canRequestOtp } from "@/lib/otp-access";
import { useAuth } from "@/lib/auth";
import { useDirectCalls } from "../shell/DirectCallProvider";
import { useGroupCalls } from "../shell/groupCallContext";
import { DIRECT_CALL_TIMELINE_EVENT } from "./useDirectCallRealtime";
import { GROUP_CALL_TIMELINE_EVENT } from "./useGroupCallRealtime";
import { getConversationRecordId, getConversationType } from "./chatConversationKeys";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";
const CALLS_ENABLED = true;
type ChatState = Record<string, any> | null;
export default function ChatSystem({ standalone = false, adminPage = false }) {
  const { permissions } = useAuth();

  useEffect(() => {
    const visualViewport = window.visualViewport;
    const rootStyle = document.documentElement.style;
    const previousHeight = rootStyle.getPropertyValue("--chat-visual-viewport-height");
    let animationFrame = 0;

    const updateViewportHeight = () => {
      const height = visualViewport?.height ?? window.innerHeight;
      rootStyle.setProperty("--chat-visual-viewport-height", `${Math.round(height)}px`);
    };
    const scheduleViewportUpdate = () => {
      window.cancelAnimationFrame(animationFrame);
      animationFrame = window.requestAnimationFrame(updateViewportHeight);
    };

    updateViewportHeight();
    visualViewport?.addEventListener("resize", scheduleViewportUpdate);
    visualViewport?.addEventListener("scroll", scheduleViewportUpdate);
    window.addEventListener("resize", scheduleViewportUpdate);

    return () => {
      window.cancelAnimationFrame(animationFrame);
      visualViewport?.removeEventListener("resize", scheduleViewportUpdate);
      visualViewport?.removeEventListener("scroll", scheduleViewportUpdate);
      window.removeEventListener("resize", scheduleViewportUpdate);
      if (previousHeight) rootStyle.setProperty("--chat-visual-viewport-height", previousHeight);
      else rootStyle.removeProperty("--chat-visual-viewport-height");
    };
  }, []);
  const navigate = useNavigate();
  const location = useLocation();
  const groupPage = location.pathname.endsWith("/groups/new");
  const bodyView: ChatBodyView = location.pathname.endsWith("/calls")
    ? "calls"
    : location.pathname.endsWith("/media")
      ? "media"
      : location.pathname.endsWith("/notes")
        ? "notes"
        : "conversations";
  const showConversationSidebar = bodyView === "conversations" && !groupPage;
  const routeParams = useParams();
  const targetMessageId = new URLSearchParams(location.search).get("messageId")?.trim() || undefined;
  const wildcardSegments = String(routeParams["*"] || "")
    .split("/")
    .filter(Boolean);
  const wildcardId = wildcardSegments[0];
  const nonConversationSegments = new Set(["calls", "media", "notes", "groups"]);
  const id =
    routeParams.id ||
    (wildcardId && !nonConversationSegments.has(wildcardId.toLowerCase()) ? wildcardId : undefined);
  const pageState = useChatPageState();
  const retryFailedMessage = useCallback((id: string) => { void pendingSendRetryRef.current?.(id); }, []);
  const pendingSendRetryRef = useRef<((clientMessageId: string) => Promise<void>) | null>(null);
  const {
    addMemberUserIds,
    addMembersDialogOpen,
    addMembersError,
    addingMembers,
    buddies,
    groups,
    chatBoxRef,
    chatClearVersionsRef,
    creatingGroup,
    currentUser,
    currentUserEmail,
    currentUserId,
    groupDialogOpen,
    groupError,
    groupSearch,
    groupTitle,
    groupUserCacheRef,
    groupUserIds,
    handledRealtimeMessageKeysRef,
    initialFetchStartedRef,
    libraryError,
    libraryLoading,
    libraryMessages,
    loadError,
    loadedChatHistoryRef,
    loading,
    loadingChatHistoryRef,
    loadingOlderMessages,
    managedUsers,
    managedUsersLoading,
    messagePaginationByChat,
    messagesByChat,
    mutedChatIds,
    notes,
    notesError,
    notesLoading,
    profileUser,
    searchTerm,
    selectedChat,
    typingUsersByChat,
  } = pageState;
  const { activeCall, incomingCall, callStarting, startCall } = useDirectCalls();
  const {
    activeCall: activeGroupCall,
    incomingCall: incomingGroupCall,
    callStarting: groupCallStarting,
    startGroupCall,
  } = useGroupCalls();

  const handleRealtimeNotification = useCallback((payload: any) => {
    if (typeof window === "undefined") return;
    window.dispatchEvent(new CustomEvent("app:notification", { detail: payload }));
  }, []);
  const {
    setAddMemberUserIds,
    setAddMembersDialogOpen,
    setAddMembersError,
    setAddingMembers,
    setBuddies,
    setGroups,
    setCreatingGroup,
    setCurrentStatus,
    setGroupDialogOpen,
    setGroupError,
    setGroupSearch,
    setGroupTitle,
    setGroupUserIds,
    setLibraryError,
    setLibraryLoading,
    setLibraryMessages,
    setLoadError,
    setLoading,
    setLoadingOlderMessages,
    setManagedUsers,
    setManagedUsersLoading,
    setMentionNotifications,
    setMessagePaginationByChat,
    setMessagesByChat,
    setMutedChatIds,
    setNotes,
    setNotesError,
    setNotesLoading,
    setProfileUser,
    setSearchTerm,
    setSelectedChat,
    setTab,
    setTypingUsersByChat,
  } = pageState;

  const handleCloseChat = useCallback(() => {
    setSelectedChat(null);
    navigate(CHAT_APP_BASE_PATH);
  }, [navigate, setSelectedChat]);

  useEffect(() => {
    const handleEscape = (event: KeyboardEvent) => {
      if (event.key !== "Escape" || event.defaultPrevented) return;

      const currentPath = location.pathname;
      const isChatRoute =
        currentPath === CHAT_APP_BASE_PATH || currentPath.startsWith(`${CHAT_APP_BASE_PATH}/`);
      const isChatHome = currentPath === CHAT_APP_BASE_PATH || currentPath === `${CHAT_APP_BASE_PATH}/`;

      if (!isChatRoute || isChatHome) return;

      event.preventDefault();
      handleCloseChat();
    };

    document.addEventListener("keydown", handleEscape);
    return () => document.removeEventListener("keydown", handleEscape);
  }, [handleCloseChat, location.pathname]);

  const { refreshSelectedChatMessages } = useChatMessageHistory({
    selectedChat,
    setMessagesByChat,
    chatClearVersionsRef,
  });

  useEffect(() => {
    const handleCallTimelineUpdate = (event: Event) => {
      const call = (event as CustomEvent<Record<string, any>>).detail;
      const selectedConversationId = getConversationRecordId(selectedChat);
      const callConversationId = String(call?.conversationId || call?.chatId || "");
      if (
        !selectedConversationId ||
        !callConversationId ||
        String(selectedConversationId) !== callConversationId
      ) {
        return;
      }

      void refreshSelectedChatMessages(selectedConversationId);
    };

    window.addEventListener(DIRECT_CALL_TIMELINE_EVENT, handleCallTimelineUpdate);
    window.addEventListener(GROUP_CALL_TIMELINE_EVENT, handleCallTimelineUpdate);
    return () => {
      window.removeEventListener(DIRECT_CALL_TIMELINE_EVENT, handleCallTimelineUpdate);
      window.removeEventListener(GROUP_CALL_TIMELINE_EVENT, handleCallTimelineUpdate);
    };
  }, [refreshSelectedChatMessages, selectedChat]);

  const { currentMessages } = useChatMessageList({ selectedChat, messagesByChat });
  const {
    inputValue,
    setInputValue,
    replyToMessage,
    setReplyToMessage,
    editingMessage,
    setEditingMessage,
    pendingFiles,
    setPendingFiles,
    editingSaving,
    setEditingSaving,
    sendError,
    setSendError,
    inputValueRef,
    pendingFilesRef,
    handleFileUpload,
    handlePastedFiles,
    removePendingFile,
    handleVoiceMessage,
    handleReplyToMessage,
    handleEditMessage,
    handleCancelComposerMode,
  } = useChatComposer();
  const { handleCopyMessage, handleForwardMessage, handlePinMessage, handleReaction } =
    useChatMessageActions({
      selectedChat,
      currentUserId,
      messagesByChat,
      setSendError,
      refreshSelectedChatMessages,
      setMessagesByChat,
    });
  const [confirmationDialog, setConfirmationDialog] = useState<ChatState>(null);
  const confirmationResolverRef = useRef<((confirmed: boolean) => void) | null>(null);

  const { closeConfirmation, requestConfirmation } = useChatConfirmation({
    confirmationResolverRef,
    setConfirmationDialog,
  });

  const { blockedUserIds, filterBlockedMessages, handleBlockUser, setBlockedUserIds } =
    useChatModeration({
      requestConfirmation,
      setMessagesByChat,
      setSendError,
    });

  const { saveNote, deleteNote } = useChatNotes({
    bodyView,
    currentUserId,
    notes,
    setNotes,
    setNotesLoading,
    setNotesError,
  });
  const {
    libraryHasMore,
    libraryLoadingMore,
    libraryLoadMoreError,
    loadMoreLibraryMessages,
  } = useChatLibrary({
    bodyView,
    currentUserId,
    setLibraryLoading,
    setLibraryError,
    setLibraryMessages,
  });
  const {
    allVisibleBuddies,
    activeConversationId,
    conversationItems,
    isCurrentUserRecord,
    uniqueUsersByIdentity,
    visibleBuddies,
    visibleGroups,
    handleRealtimeMessageUpdated,
    handleRealtimeReactionAdded,
    handleRealtimePresence,
    handleRealtimeAvatar,
    handleRealtimeMemberRemoved,
    callSocketRef,
    isSelfConversation,
    loadOlderMessages,
    handleToggleChatMute,
    handleClearChat,
  } = useChatRuntime({
    ...pageState,
    blockedUserIds,
    filterBlockedMessages,
    navigate,
    onNotification: handleRealtimeNotification,
    requestConfirmation,
    pendingSendRetryRef,
    refreshSelectedChatMessages,
    setSendError,
    callsEnabled: CALLS_ENABLED,
  });

  const {
    fetchChatData,
    loadMoreConversations,
    searchChatUsers,
    loadMoreChatUsers,
    loadDirectChatHistory,
    loadGroupHistory,
    conversationsHasMore,
    conversationsLoading,
    userSearchLoading,
    userSearchHasMore,
    userSearchError,
  } = useChatData({
    ...pageState,
    id,
    isCurrentUserRecord,
    isSelfConversation,
    setBlockedUserIds,
    setSendError,
  });

  const {
    handleLeaveGroup,
    handleDeleteGroup,
    handleRenameGroup,
    handleTransferOwnership,
    handleRemoveGroupMember,
    handleSetGroupMemberAdmin,
  } = useChatGroupActions({
    setGroups,
    setMessagesByChat,
    setMutedChatIds,
    setSelectedChat,
    setSendError,
    navigate,
    fetchChatData,
  });

  const { filteredItems } = useChatLifecycle({
    conversationItems,
    currentUserEmail,
    currentUserId,
    fetchChatData,
    searchChatUsers,
    initialFetchStartedRef,
    loadGroupHistory,
    loadDirectChatHistory,
    loadedChatHistoryRef,
    searchTerm,
    selectedChat,
    routeChatId: id,
    setEditingMessage,
    setPendingFiles,
    setReplyToMessage,
    setSelectedChat,
  });

  const { selectBuddy, selectGroup } = useChatSelection({
    currentUserEmail,
    currentUserId,
    loadedChatHistoryRef,
    navigate,
    setSelectedChat,
    setSendError,
  });

  const {
    addableGroupMembers,
    clearSelectedGroupMembers,
    departmentLoading,
    departmentOptions,
    groupMembers,
    handleDepartmentChange,
    handleAddGroupMembers,
    handleCreateGroup,
    importGroupMemberIds,
    loadMoreManagedUsers,
    managedUsersHasMore,
    openAddMembersDialog,
    selectedGroupMembers,
    selectedGroupParticipantIds,
    selectedMentionableUsers,
    selectedDepartmentIds,
    selectAllGroupUsers,
    selectingAllGroupUsers,
    unmatchedGroupMemberIdentifiers,
    removeImportedGroupMemberIds,
    toggleAddMemberUser,
    toggleGroupUser,
  } = useChatGroupComposer({
    ...pageState,
    groupPage,
    allVisibleBuddies,
    isCurrentUserRecord,
    uniqueUsersByIdentity,
    visibleGroups,
    loadGroupHistory,
    navigate,
  });

  const handleStartConversationCall = useCallback(
    async (type: "audio" | "video", options: Exclude<ChatState, null> = {}) => {
      const requestedConversationId = options.chatId || options.conversationId;
      const selectedUserId =
        !requestedConversationId && selectedChat?.type === "person" ? selectedChat.id : undefined;
      const conversationId = requestedConversationId || selectedChat?.chatId || selectedChat?.id;

      if (!selectedUserId && !conversationId) {
        setSendError("Select a conversation or user before starting a call.");
        return;
      }
      if (selectedUserId && blockedUserIds.includes(String(selectedUserId))) {
        setSendError("Unblock this user before starting a call.");
        return;
      }

      await startCall(type, selectedUserId ? { userId: selectedUserId } : { conversationId });
    },
    [blockedUserIds, selectedChat, setSendError, startCall],
  );

  const handleStartGroupCall = useCallback(
    async (type: "audio" | "video") => {
      const selectedType = getConversationType(selectedChat);
      const conversationId = selectedChat?.chatId || selectedChat?.id;
      if (selectedType !== "group" || !conversationId) {
        setSendError("Select a group conversation before starting a group call.");
        return;
      }
      await startGroupCall(type, conversationId);
    },
    [selectedChat, setSendError, startGroupCall],
  );

  const anyCallStarting =
    callStarting ||
    groupCallStarting ||
    Boolean(activeCall) ||
    Boolean(incomingCall) ||
    Boolean(activeGroupCall) ||
    Boolean(incomingGroupCall);

  const { handleSend, uploadProgress, cancelUpload, cancelPendingSend } = useChatSend({
    blockedUserIds,
    currentUser,
    currentUserId,
    editingMessage,
    inputValueRef,
    pendingFilesRef,
    pendingSendRetryRef,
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
    setBuddies,
    setGroups,
    setSendError,
    uniqueUsersByIdentity,
  });

  const handleOTPRequest = async (request: {
    type: string;
    amount: number;
    otpCount: number;
    storeId: string;
    storeName: string;
    notes: string;
  }) => {
    if (!canRequestOtp(permissions)) {
      setSendError("You do not have permission to request an OTP.");
      return;
    }

    if (!Number.isInteger(request.otpCount) || request.otpCount < 1 || request.otpCount > 3) {
      setSendError("You can request between 1 and 3 OTPs.");
      return;
    }

    const assignedStores = Array.isArray(currentUser?.stores)
      ? currentUser.stores
          .map((store: Record<string, unknown>) => ({
            id: String(store?.id ?? "").trim(),
            name: String(store?.name ?? "").trim(),
          }))
          .filter((store: { id: string; name: string }) => store.id && store.name)
      : [];
    const fallbackStore = {
      id: String(currentUser?.store?.id ?? currentUser?.storeId ?? "").trim(),
      name: String(
        currentUser?.store?.name || currentUser?.storeName || currentUser?.store_name || "",
      ).trim(),
    };
    const requestedStore =
      assignedStores.find(
        (store) => store.id === request.storeId && store.name === request.storeName.trim(),
      ) ??
      (!assignedStores.length && fallbackStore.id && fallbackStore.name === request.storeName.trim()
        ? fallbackStore
        : null);
    if (!requestedStore) {
      setSendError("Your user account does not have a current store assigned.");
      return;
    }

    const requestTypes: Record<string, string> = {
      "qpay-removal": "QPay removal",
      refund: "Refund",
      "payment-type": "Payment type change",
    };
    const requestType = requestTypes[request.type] || request.type;
    const requesterName =
      currentUser?.name || currentUser?.displayName || currentUser?.fullName || "A team member";
    await handleSend(
      [
        `🔐 OTP Request\n👤 Requested by: ${requesterName}\n📋 Type: ${requestType}\n💰 Amount: $${request.amount.toFixed(2)}\n📝 Reason: ${request.notes}`,
        `OTPs needed: ${request.otpCount}`,
        `🏪 Current store ID: ${requestedStore.id}`,
        `🏪 Current store: ${requestedStore.name}`,
      ].join("\n"),
    );
  };

  const handleDeleteMessages = useChatDeleteMessages({
    currentUserId,
    messagesByChat,
    requestConfirmation,
    selectedChat,
    cancelPendingSend,
    setBuddies,
    setGroups,
    setMessagesByChat,
    setSendError,
  });

  return (
    <ChatSystemView
      {...{
        addMembersDialogOpen,
        addMemberUserIds,
        addMembersError,
        addableGroupMembers,
        addingMembers,
        activeCall,
        adminPage,
        bodyView,
        blockedUserIds,
        buddies,
        callSocketRef,
        callStarting: anyCallStarting,
        callsEnabled: CALLS_ENABLED,
        chatBoxRef,
        closeConfirmation,
        confirmationDialog,
        conversationItems,
        creatingGroup,
        currentMessages,
        currentUser,
        currentUserId,
        targetMessageId,
        deleteNote,
        editingMessage,
        fetchChatData,
        loadMoreConversations,
        conversationsHasMore,
        conversationsLoading,
            filteredItems,
        groupDialogOpen,
        groupError,
        groupMembers,
        clearSelectedGroupMembers,
        departmentLoading,
        departmentOptions,
        groupPage,
        groupSearch,
        groupTitle,
        handleDepartmentChange,
        selectedDepartmentIds,
        selectAllGroupUsers,
        selectingAllGroupUsers,
         groupUserIds,
        unmatchedGroupMemberIdentifiers,
        handleAddGroupMembers,
        handleBlockUser,
        handleCancelComposerMode,
        handleClearChat,
        handleCloseChat,
        handleCopyMessage,
        handleCreateGroup,
        importGroupMemberIds,
        handleDeleteMessages,
        handleOTPRequest,
        handleEditMessage,
        handleFileUpload,
        handlePastedFiles,
        handleForwardMessage,
        handleLeaveGroup,
        handleDeleteGroup,
        handleRenameGroup,
        handlePinMessage,
        handleReaction,
        handleRemoveGroupMember,
        handleSetGroupMemberAdmin,
        handleReplyToMessage,
        handleSend,
        onVoiceError: setSendError,
        uploadProgress,
        cancelUpload,
        handleStartConversationCall,
        handleStartGroupCall,
        openAddMembersDialog,
        handleToggleChatMute,
        handleTransferOwnership,
        handleVoiceMessage,
        hasOlderMessages: Boolean(messagePaginationByChat[selectedChat?.id]?.hasMore),
        inputValue,
        incomingCall,
        libraryError,
        libraryLoading,
        libraryMessages,
        libraryHasMore,
        libraryLoadingMore,
        libraryLoadMoreError,
        onLoadMoreLibrary: loadMoreLibraryMessages,
        loadError,
        loadOlderMessages,
        loading,
        loadingOlderMessages,
        loadMoreManagedUsers,
        managedUsersLoading,
        managedUsersHasMore,
        onRetry: retryFailedMessage,
        mutedChatIds,
        navigate,
        notes,
        notesError,
        notesLoading,
        pendingFiles,
        removePendingFile,
        removeImportedGroupMemberIds,
        replyToMessage,
        saveNote,
        searchTerm,
        selectBuddy,
        selectGroup,
        selectedChat,
        selectedGroupMembers,
        selectedMentionableUsers,
        sendError,
        editingSaving,
        setAddMembersDialogOpen,
        setGroupDialogOpen,
        setGroupSearch,
        setGroupTitle,
        setInputValue,
        setNotes,
        setNotesError,
        setSearchTerm,
        setSelectedChat,
        showConversationSidebar,
        standalone,
        toggleAddMemberUser,
        toggleGroupUser,
        typingUsersByChat,
        userSearchLoading,
        userSearchHasMore,
        userSearchError,
        loadMoreChatUsers,
      }}
    />
  );
}
