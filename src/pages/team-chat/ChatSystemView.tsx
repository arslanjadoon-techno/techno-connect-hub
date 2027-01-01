import ChatSidebar from "./ChatSidebar";
import ChatBodyPanels from "./ChatBodyPanels";
import ChatWindow from "./chatwindow/ChatWindow";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";
// import AdminPage from "./AdminPage";
import {
  AddMembersDialog,
  GroupCreationDialog,
  GroupCreationPage,
} from "./chatwindow/GroupDialogs";
import { ChatConfirmationDialog } from "./ChatSystemOverlays";
import { updateNote } from "@/services/Team-chat/chat.service";

export default function ChatSystemView(props: Record<string, any>) {
  const {
    addMembersDialogOpen,
    addMemberUserIds,
    addMembersError,
    addableGroupMembers,
    addingMembers,
    activeCall,
    // adminPage,
    bodyView,
    blockedUserIds,
    buddies,
    callSocketRef,
    callStarting,
    callsEnabled,
    chatBoxRef,
    closeConfirmation,
    confirmationDialog,
    conversationItems,
    conversationsHasMore,
    conversationsLoading,
    creatingGroup,
    currentMessages,
    currentUser,
    currentUserId,
    targetMessageId,
    deleteNote,
    editingMessage,
    fetchChatData,
    filteredItems,
    groupDialogOpen,
    clearSelectedGroupMembers,
    departmentLoading,
    departmentOptions,
    groupError,
    groupMembers,
    groupPage,
    groupSearch,
    groupTitle,
    loadMoreChatUsers,
    handleDepartmentChange,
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
    handleDeleteGroup,
    handleEditMessage,
    handleFileUpload,
    handlePastedFiles,
    handleForwardMessage,
    handleLeaveGroup,
    handlePinMessage,
    handleRenameGroup,
    handleReaction,
    handleRemoveGroupMember,
    handleSetGroupMemberAdmin,
    handleReplyToMessage,
    handleSend,
    handleStartGroupCall,
    onVoiceError,
    uploadProgress,
    cancelUpload,
    handleStartConversationCall,
    openAddMembersDialog,
    handleToggleChatMute,
    handleTransferOwnership,
    handleVoiceMessage,
    hasOlderMessages,
    inputValue,
    incomingCall,
    libraryError,
    libraryLoading,
    libraryMessages,
    libraryHasMore,
    libraryLoadingMore,
    libraryLoadMoreError,
    onLoadMoreLibrary,
    loadError,
    loadMoreConversations,
    loadMoreManagedUsers,
    loadOlderMessages,
    loading,
    loadingOlderMessages,
    managedUsersLoading,
    managedUsersHasMore,
    onRetry,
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
    selectedDepartmentIds,
    selectedGroupMembers,
    selectAllGroupUsers,
    selectingAllGroupUsers,
    groupUserIds,
    selectedMentionableUsers,
    unmatchedGroupMemberIdentifiers,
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
  } = props;

  return (
    <>
      <div className={`flex min-h-0 flex-col ${standalone ? "h-[var(--chat-visual-viewport-height,100dvh)]" : "h-full"}`}>
        <div
          className={`chat-shell grid min-h-0 min-w-0 flex-1 grid-rows-1 overflow-hidden bg-background text-foreground md:border md:border-border/70 md:rounded-2xl md:shadow-[0_16px_50px_rgba(15,23,42,0.08)] dark:md:shadow-[0_16px_50px_rgba(0,0,0,0.24)] ${
            standalone
              ? "h-[var(--chat-visual-viewport-height,100dvh)]"
              : "h-full w-full sm:-mx-4 sm:-my-4 sm:h-[calc(100%+2rem)] sm:min-h-[calc(100%+2rem)] sm:w-[calc(100%+2rem)] lg:-mx-6 lg:-my-6 lg:h-[calc(100%+3rem)] lg:min-h-[calc(100%+3rem)] lg:w-[calc(100%+3rem)]"
          } ${
            showConversationSidebar
              ? "grid-cols-1 md:grid-cols-[280px_minmax(0,1fr)]"
              : "grid-cols-1"
          }`}
        >
          {showConversationSidebar && (
            <ChatSidebar
              conversationsHasMore={conversationsHasMore}
              conversationsLoading={conversationsLoading}
              allConversationItems={conversationItems}
              filteredItems={filteredItems}
              loadError={loadError}
              loading={loading}
              onLoadMoreConversations={loadMoreConversations}
              onLoadMoreUsers={loadMoreChatUsers}
              onRefresh={fetchChatData}
              onSelectBuddy={selectBuddy}
              onSelectGroup={selectGroup}
              searchTerm={searchTerm}
              searchLoading={userSearchLoading}
              userSearchHasMore={userSearchHasMore}
              userSearchError={userSearchError}
              selectedChat={selectedChat}
              currentUserId={currentUserId}
              setSearchTerm={setSearchTerm}
            />
          )}
          {groupPage ? (
            <GroupCreationPage
              onClose={() => navigate(CHAT_APP_BASE_PATH)}
              onCreate={handleCreateGroup}
              onClearSelectedMembers={clearSelectedGroupMembers}
              departmentLoading={departmentLoading}
              departmentOptions={departmentOptions}
              onDepartmentChange={handleDepartmentChange}
              onImportMemberIds={importGroupMemberIds}
              onRemoveImportedMemberIds={removeImportedGroupMemberIds}
              onSearchChange={setGroupSearch}
              onSelectMember={toggleGroupUser}
              onSelectAllMembers={selectAllGroupUsers}
              members={groupMembers}
              loading={managedUsersLoading}
              hasMoreMembers={managedUsersHasMore}
              onLoadMoreMembers={loadMoreManagedUsers}
              selectedMembers={selectedGroupMembers}
              selectedMemberIds={groupUserIds}
              unmatchedMemberIdentifiers={unmatchedGroupMemberIdentifiers}
              search={groupSearch}
              selectedDepartmentIds={selectedDepartmentIds}
              title={groupTitle}
              error={groupError}
              selectingAllMembers={selectingAllGroupUsers}
              onTitleChange={setGroupTitle}
              creating={creatingGroup}
            />
          ) : bodyView !== "conversations" ? (
            <ChatBodyPanels
              view={bodyView}
              notes={notes}
              notesLoading={notesLoading}
              notesError={notesError}
              libraryMessages={libraryMessages}
              libraryLoading={libraryLoading}
              libraryError={libraryError}
              libraryHasMore={libraryHasMore}
              libraryLoadingMore={libraryLoadingMore}
              libraryLoadMoreError={libraryLoadMoreError}
              onLoadMoreLibrary={onLoadMoreLibrary}
              callStarting={callStarting || Boolean(activeCall) || Boolean(incomingCall)}
              onBack={() => navigate(CHAT_APP_BASE_PATH)}
              onCloseNotes={() => navigate(CHAT_APP_BASE_PATH)}
              onSaveNote={saveNote}
              onDeleteNote={deleteNote}
              onToggleNote={(note: any, field: "isPinned" | "isArchived") => {
                const payload = {
                  title: note.title || "",
                  content: note.body || "",
                  isPinned: field === "isPinned" ? !note.isPinned : Boolean(note.isPinned),
                  isArchived: field === "isArchived" ? !note.isArchived : Boolean(note.isArchived),
                };
                setNotes((previous: any[]) =>
                  previous.map((item: any) =>
                    String(item.id) === String(note.id)
                      ? {
                          ...item,
                          isPinned: payload.isPinned,
                          isArchived: payload.isArchived,
                          updatedAt: new Date().toISOString(),
                        }
                      : item,
                  ),
                );
                updateNote(note.id, payload)
                  .then((response: any) => {
                    const updated = response?.data?.data || response?.data || response;
                    if (!updated?.id) return;
                    setNotes((previous: any[]) =>
                      previous.map((item: any) =>
                        String(item.id) === String(note.id)
                          ? {
                              ...item,
                              isPinned: payload.isPinned,
                              isArchived: payload.isArchived,
                              updatedAt: updated.updatedAt || item.updatedAt,
                            }
                          : item,
                      ),
                    );
                  })
                  .catch((error) =>
                    setNotesError(
                      error instanceof Error ? error.message : "Unable to update note.",
                    ),
                  );
              }}
              onStartCallFromHistory={({ chatId, type }) =>
                handleStartConversationCall(type === "video" ? "video" : "audio", { chatId })
              }
            />
          ) : (
            <div className={`min-h-0 min-w-0 ${selectedChat ? "block" : "hidden md:block"}`}>
              <ChatWindow
                callSocketRef={callSocketRef}
                chatBoxRef={chatBoxRef}
                callStarting={callStarting || Boolean(activeCall) || Boolean(incomingCall)}
                availableChats={conversationItems}
                availableChatsHasMore={conversationsHasMore}
                loadingMoreChats={conversationsLoading}
                onLoadMoreChats={loadMoreConversations}
                currentUser={currentUser}
                onRetry={onRetry}
                editingMessage={editingMessage}
                currentMessages={currentMessages}
                targetMessageId={targetMessageId}
                typingUser={typingUsersByChat[String(selectedChat?.chatId || selectedChat?.id)]}
                onTyping={(typing) =>
                  callSocketRef.current?.emit("typing:update", {
                    chatId: selectedChat?.chatId || selectedChat?.id,
                    typing,
                  })
                }
                hasOlderMessages={hasOlderMessages}
                loadingOlderMessages={loadingOlderMessages}
                onLoadOlderMessages={loadOlderMessages}
                handleFileUpload={(event) => handleFileUpload(event, selectedChat)}
                onPasteFiles={(files: File[]) => handlePastedFiles(files, selectedChat)}
                onVoiceMessage={(file) => handleVoiceMessage(file, selectedChat)}
                handleCancelComposerMode={handleCancelComposerMode}
                handleEditMessage={handleEditMessage}
                handleForwardMessage={handleForwardMessage}
                handlePinMessage={handlePinMessage}
                handleDeleteMessages={handleDeleteMessages}
                handleBlockUser={handleBlockUser}
                onMessageUser={selectBuddy}
                blockedUserIds={blockedUserIds}
                handleCopyMessage={handleCopyMessage}
                handleReaction={handleReaction}
                handleReplyToMessage={handleReplyToMessage}
                handleSend={handleSend}
                onVoiceError={onVoiceError}
                uploadProgress={uploadProgress}
                cancelUpload={cancelUpload}
                handleOTPRequest={handleOTPRequest}
                onLeaveGroup={handleLeaveGroup}
                onDeleteGroup={handleDeleteGroup}
                onRenameGroup={handleRenameGroup}
                onTransferOwnership={handleTransferOwnership}
                onRemoveGroupMember={handleRemoveGroupMember}
                onSetGroupMemberAdmin={handleSetGroupMemberAdmin}
                inputValue={inputValue}
                mutedGroupIds={mutedChatIds}
                mentionableUsers={selectedMentionableUsers}
                pendingFiles={pendingFiles}
                removePendingFile={removePendingFile}
                selectedChat={selectedChat}
                sendError={sendError}
                editingSaving={editingSaving}
                replyToMessage={replyToMessage}
                onStartConversationCall={callsEnabled ? handleStartConversationCall : undefined}
                onStartGroupCall={callsEnabled ? handleStartGroupCall : undefined}
                onOpenAddMembers={openAddMembersDialog}
                onOpenMedia={() => navigate(`${CHAT_APP_BASE_PATH}/media`)}
                onToggleGroupMute={handleToggleChatMute}
                onClearChat={handleClearChat}
                onCloseChat={handleCloseChat}
                setInputValue={setInputValue}
                setSelectedChat={setSelectedChat}
              />
            </div>
          )}
        </div>
      </div>
      <ChatConfirmationDialog
        dialog={confirmationDialog}
        onClose={() => closeConfirmation(false)}
        onConfirm={() => closeConfirmation(true)}
      />
      <GroupCreationDialog
        open={groupDialogOpen}
        page={groupPage}
        onClose={() => {
          setGroupDialogOpen(false);
          if (groupPage) navigate(CHAT_APP_BASE_PATH);
        }}
        onCreate={handleCreateGroup}
        onClearSelectedMembers={clearSelectedGroupMembers}
        departmentLoading={departmentLoading}
        departmentOptions={departmentOptions}
        onDepartmentChange={handleDepartmentChange}
        onImportMemberIds={importGroupMemberIds}
        onRemoveImportedMemberIds={removeImportedGroupMemberIds}
        onSearchChange={setGroupSearch}
        onSelectMember={toggleGroupUser}
        onSelectAllMembers={selectAllGroupUsers}
        onTitleChange={setGroupTitle}
        members={groupMembers}
        loading={managedUsersLoading}
        hasMoreMembers={managedUsersHasMore}
        onLoadMoreMembers={loadMoreManagedUsers}
        selectedMembers={selectedGroupMembers}
        selectedMemberIds={groupUserIds}
        unmatchedMemberIdentifiers={unmatchedGroupMemberIdentifiers}
        search={groupSearch}
        selectedDepartmentIds={selectedDepartmentIds}
        title={groupTitle}
        error={groupError}
        selectingAllMembers={selectingAllGroupUsers}
        creating={creatingGroup}
      />
      <AddMembersDialog
        open={addMembersDialogOpen}
        onClose={() => setAddMembersDialogOpen(false)}
        onAdd={handleAddGroupMembers}
        onSelect={toggleAddMemberUser}
        members={addableGroupMembers}
        selectedIds={addMemberUserIds}
        error={addMembersError}
        adding={addingMembers}
        loading={managedUsersLoading}
        hasMoreMembers={managedUsersHasMore}
        onLoadMoreMembers={loadMoreManagedUsers}
        onSearchChange={setGroupSearch}
      />
    </>
  );
}
