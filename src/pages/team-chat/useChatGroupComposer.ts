import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  getArrayPayload,
  getBuddyEmail,
  getBuddyName,
  getBuddySendId,
  getChannelId,
  getChannelName,
  getImageUrl,
  normalizeChatError,
} from "./chatHealper";
import { CHAT_APP_BASE_PATH } from "./chatRoutes";
import { upsertConversationRecord } from "./chatConversationKeys";
import { addGroupMembersService, createGroupChatService } from "@/services/Team-chat/group.service";
import { getChatUsersService } from "@/services/Team-chat/chat.service";
import { departmentsService } from "@/services/user-manager/departments.service";

type ChatRecord = Record<string, any>;
type GroupDepartment = { id: string; name: string };
const DIRECTORY_PAGE_SIZE = 50;

const getDirectoryPagination = (response: ChatRecord) =>
  response?.data?.pagination || response?.pagination || response?.data?.data?.pagination || {};

const normalizeImportedIdentifier = (value: unknown) =>
  String(value ?? "")
    .trim()
    .toLowerCase();

const matchesImportedIdentifier = (user: ChatRecord, identifier: string) =>
  [getBuddyEmail(user), getBuddySendId(user)].some(
    (value) => normalizeImportedIdentifier(value) === identifier,
  );

type ChatGroupComposerOptions = {
  addMembersDialogOpen: boolean;
  addMemberUserIds: string[];
  allVisibleBuddies: ChatRecord[];
  currentUserId: string;
  creatingGroup: boolean;
  groupDialogOpen: boolean;
  groupPage: boolean;
  groupSearch: string;
  groupTitle: string;
  groupUserCacheRef: { current: Map<string, ChatRecord> };
  groupUserIds: string[];
  isCurrentUserRecord: (user: ChatRecord) => boolean;
  managedUsers: ChatRecord[];
  managedUsersLoading: boolean;
  selectedChat: ChatRecord | null;
  selectedGroupParticipantIds?: Set<string>;
  uniqueUsersByIdentity: (users: ChatRecord[]) => ChatRecord[];
  visibleChannels: ChatRecord[];
  addingMembers: boolean;
  loadChannelHistory: (chat: ChatRecord) => Promise<unknown>;
  navigate: (path: string) => void;
  setAddMemberUserIds: (value: any) => void;
  setAddMembersDialogOpen: (value: any) => void;
  setAddMembersError: (value: any) => void;
  setAddingMembers: (value: any) => void;
  setChannels: (value: any) => void;
  setCreatingGroup: (value: any) => void;
  setGroupError: (value: any) => void;
  setGroupDialogOpen: (value: any) => void;
  setGroupSearch: (value: any) => void;
  setGroupTitle: (value: any) => void;
  setGroupUserIds: (value: any) => void;
  setManagedUsers: (value: any) => void;
  setManagedUsersLoading: (value: any) => void;
  setSelectedChat: (value: any) => void;
  setTab: (value: any) => void;
};

export function useChatGroupComposer({
  addMembersDialogOpen,
  addMemberUserIds,
  allVisibleBuddies,
  currentUserId,
  creatingGroup,
  groupDialogOpen,
  groupPage,
  groupSearch,
  groupTitle,
  groupUserCacheRef,
  groupUserIds,
  isCurrentUserRecord,
  managedUsers,
  managedUsersLoading,
  selectedChat,
  uniqueUsersByIdentity,
  visibleChannels,
  addingMembers,
  loadChannelHistory,
  navigate,
  setAddMemberUserIds,
  setAddMembersDialogOpen,
  setAddMembersError,
  setAddingMembers,
  setChannels,
  setCreatingGroup,
  setGroupError,
  setGroupDialogOpen,
  setGroupSearch,
  setGroupTitle,
  setGroupUserIds,
  setManagedUsers,
  setManagedUsersLoading,
  setSelectedChat,
  setTab,
}: ChatGroupComposerOptions) {
  const [managedUsersPage, setManagedUsersPage] = useState(0);
  const [managedUsersHasMore, setManagedUsersHasMore] = useState(false);
  const [unmatchedGroupMemberIdentifiers, setUnmatchedGroupMemberIdentifiers] = useState<string[]>(
    [],
  );
  const [departmentOptions, setDepartmentOptions] = useState<GroupDepartment[]>([]);
  const [departmentLoading, setDepartmentLoading] = useState(false);
  const [selectedDepartmentIds, setSelectedDepartmentIds] = useState<string[]>([]);
  const [selectingAllGroupUsers, setSelectingAllGroupUsers] = useState(false);
  const directoryRequestRef = useRef(0);
  const directoryLoadingRef = useRef(false);
  const groupCreationOpen = groupPage || groupDialogOpen;

  const managedUsersById = useMemo(
    () =>
      new Map(
        managedUsers.map((user) => [String(getBuddySendId(user)), user] as [string, ChatRecord]),
      ),
    [managedUsers],
  );

  const toggleGroupUser = useCallback(
    (userId: string) => {
      const selectedUser = managedUsersById.get(String(userId));
      if (selectedUser) {
        groupUserCacheRef.current.set(String(userId), selectedUser);
        const selectedIdentifiers = new Set([
          normalizeImportedIdentifier(getBuddyEmail(selectedUser)),
          normalizeImportedIdentifier(getBuddySendId(selectedUser)),
        ]);
        setUnmatchedGroupMemberIdentifiers((previous: string[]) =>
          previous.filter(
            (identifier) => !selectedIdentifiers.has(normalizeImportedIdentifier(identifier)),
          ),
        );
      }
      setGroupUserIds((prev: string[]) =>
        prev.some((selectedId: string) => String(selectedId) === String(userId))
          ? prev.filter((selectedId: string) => String(selectedId) !== String(userId))
          : [...prev, String(userId)],
      );
    },
    [groupUserCacheRef, managedUsersById, setGroupUserIds, setUnmatchedGroupMemberIdentifiers],
  );

  const importGroupMemberIds = useCallback(
    async (identifiers: string[]) => {
      const normalizedIdentifiers = Array.from(
        new Map(
          identifiers
            .map((value) => String(value ?? "").trim())
            .filter(Boolean)
            .map((value) => [normalizeImportedIdentifier(value), value]),
        ).entries(),
      );
      if (normalizedIdentifiers.length === 0) return;

      setGroupError("");
      setUnmatchedGroupMemberIdentifiers([]);
      const knownUsers = uniqueUsersByIdentity([
        ...managedUsers,
        ...groupUserCacheRef.current.values(),
      ]);
      const matchedUsers = new Map<string, ChatRecord>();

      knownUsers.forEach((user) => {
        normalizedIdentifiers.forEach(([normalizedIdentifier]) => {
          if (
            !matchedUsers.has(normalizedIdentifier) &&
            matchesImportedIdentifier(user, normalizedIdentifier)
          ) {
            matchedUsers.set(normalizedIdentifier, user);
          }
        });
      });

      let directoryPage = 1;
      let hasMoreDirectoryUsers = true;
      while (matchedUsers.size < normalizedIdentifiers.length && hasMoreDirectoryUsers) {
        try {
          const response: any = await getChatUsersService({
            excludeSelf: true,
            page: directoryPage,
            pageSize: 100,
            limit: 100,
          });
          const directoryUsers = uniqueUsersByIdentity(getArrayPayload(response) as ChatRecord[]);
          directoryUsers.forEach((user) => {
            normalizedIdentifiers.forEach(([normalizedIdentifier]) => {
              if (
                !matchedUsers.has(normalizedIdentifier) &&
                matchesImportedIdentifier(user, normalizedIdentifier)
              ) {
                matchedUsers.set(normalizedIdentifier, user);
              }
            });
          });

          const pagination = getDirectoryPagination(response);
          hasMoreDirectoryUsers =
            typeof pagination.hasMore === "boolean"
              ? pagination.hasMore
              : directoryUsers.length >= 100;
          directoryPage += 1;
          if (directoryUsers.length === 0) hasMoreDirectoryUsers = false;
        } catch {
          hasMoreDirectoryUsers = false;
        }
      }

      const matchedIds = Array.from(
        new Set(
          Array.from(matchedUsers.values()).map((user) => {
            const userId = String(getBuddySendId(user));
            groupUserCacheRef.current.set(userId, user);
            return userId;
          }),
        ),
      );
      setGroupUserIds((previous: string[]) => Array.from(new Set([...previous, ...matchedIds])));

      const unmatched = normalizedIdentifiers
        .filter(([normalizedIdentifier]) => !matchedUsers.has(normalizedIdentifier))
        .map(([, originalIdentifier]) => originalIdentifier);
      setUnmatchedGroupMemberIdentifiers(unmatched);
      if (unmatched.length > 0) {
        const preview = unmatched.slice(0, 5).join(", ");
        const suffix = unmatched.length > 5 ? ` and ${unmatched.length - 5} more` : "";
        setGroupError(
          `${matchedIds.length} users selected. Could not find ${unmatched.length}: ${preview}${suffix}`,
        );
      }
    },
    [
      groupUserCacheRef,
      managedUsers,
      setGroupError,
      setGroupUserIds,
      setUnmatchedGroupMemberIdentifiers,
      uniqueUsersByIdentity,
    ],
  );

  const removeImportedGroupMemberIds = useCallback(
    (memberIds: string[]) => {
      const idsToRemove = new Set(memberIds);
      setGroupUserIds((previous: string[]) => previous.filter((id) => !idsToRemove.has(id)));
    },
    [setGroupUserIds],
  );

  const clearSelectedGroupMembers = useCallback(() => {
    setGroupUserIds([]);
    setUnmatchedGroupMemberIdentifiers([]);
  }, [setGroupUserIds, setUnmatchedGroupMemberIdentifiers]);

  const handleCreateGroup = async () => {
    if (creatingGroup) return;
    if (!groupTitle.trim()) {
      setGroupError("Enter a group name.");
      return;
    }
    if (groupUserIds.length === 0) {
      setGroupError("Select at least one person.");
      return;
    }

    setCreatingGroup(true);
    setGroupError("");

    try {
      const response: any = await createGroupChatService(groupTitle.trim(), groupUserIds);
      const conversation = response?.data?.data ?? response?.data ?? response;
      const channelId = getChannelId(conversation);

      setChannels((prev: ChatRecord[]) => upsertConversationRecord(prev, conversation));
      setSelectedChat({
        type: "channel",
        source: "local",
        id: channelId,
        title: getChannelName(conversation),
        subtitle: channelId,
        raw: conversation,
        imageUrl: getImageUrl(conversation),
        currentUserId,
      });
      setTab("conversations");
      setGroupDialogOpen(false);

      if (channelId) {
        navigate(`${CHAT_APP_BASE_PATH}/${encodeURIComponent(channelId)}`);
      }
    } catch (error) {
      setGroupError(normalizeChatError(error));
    } finally {
      setCreatingGroup(false);
    }
  };

  const groupMembers = useMemo(
    () =>
      managedUsers.filter((buddy) => {
        const search = groupSearch.trim().toLowerCase();
        if (!search) return true;
        return `${getBuddyName(buddy)} ${getBuddyEmail(buddy)} ${getBuddySendId(buddy)}`
          .toLowerCase()
          .includes(search);
      }),
    [managedUsers, groupSearch],
  );

  useEffect(() => {
    if (!groupCreationOpen) return;

    let cancelled = false;
    setDepartmentLoading(true);
    void departmentsService
      .getAll()
      .then((response) => {
        if (cancelled) return;
        const departments = Array.isArray(response?.data) ? response.data : [];
        const uniqueDepartments = Array.from(
          new Map(
            departments
              .map((department) => ({
                id: String(department?.id ?? "").trim(),
                name: String(department?.name ?? "").trim(),
              }))
              .filter((department) => department.id && department.name)
              .map((department) => [department.id, department]),
          ).values(),
        ).sort((left, right) => left.name.localeCompare(right.name));
        setDepartmentOptions(uniqueDepartments);
      })
      .catch(() => {
        if (!cancelled) setDepartmentOptions([]);
      })
      .finally(() => {
        if (!cancelled) setDepartmentLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [groupCreationOpen]);

  const handleDepartmentChange = useCallback(
    (departmentIds: string[]) => {
      directoryRequestRef.current += 1;

      setSelectedDepartmentIds(Array.from(new Set(departmentIds.filter(Boolean))));

      setGroupSearch("");
      setGroupError("");
      setSelectingAllGroupUsers(false);
    },
    [setGroupError, setGroupSearch],
  );

  const fetchManagedUsersPage = useCallback(
    async (query: string, departmentIds: string[], page: number, append: boolean) => {
      directoryLoadingRef.current = true;
      const requestId = directoryRequestRef.current + 1;
      directoryRequestRef.current = requestId;
      setManagedUsersLoading(true);

      try {
        // The directory remains authoritative for IDs, names, presence, and
        // profile images. Only one bounded page is requested at a time.
        const requestedDepartmentIds: Array<string | undefined> =
          departmentIds.length > 0 ? departmentIds : [undefined];
        const responses: any[] = await Promise.all(
          requestedDepartmentIds.map((departmentId) =>
            getChatUsersService({
              excludeSelf: true,
              search: query || undefined,
              departmentId,
              page,
              pageSize: DIRECTORY_PAGE_SIZE,
              limit: DIRECTORY_PAGE_SIZE,
            }),
          ),
        );
        if (requestId !== directoryRequestRef.current) return;

        const usersByDepartment = responses.map((response) =>
          uniqueUsersByIdentity(
            (getArrayPayload(response) as ChatRecord[]).filter(
              (user: ChatRecord) => !isCurrentUserRecord(user),
            ),
          ),
        );
        const users = uniqueUsersByIdentity(usersByDepartment.flat());
        setManagedUsers((previous: ChatRecord[]) =>
          append ? uniqueUsersByIdentity([...previous, ...users]) : users,
        );
        setManagedUsersPage(page);
        setManagedUsersHasMore(
          responses.some((response, index) => {
            const pagination = getDirectoryPagination(response);
            return typeof pagination.hasMore === "boolean"
              ? pagination.hasMore
              : usersByDepartment[index].length >= DIRECTORY_PAGE_SIZE;
          }),
        );
      } catch {
        // Keep the last successful user page visible if loading fails.
      } finally {
        if (requestId === directoryRequestRef.current) {
          directoryLoadingRef.current = false;
          setManagedUsersLoading(false);
        }
      }
    },
    [isCurrentUserRecord, setManagedUsers, setManagedUsersLoading, uniqueUsersByIdentity],
  );

  useEffect(() => {
    if (!groupPage && !groupDialogOpen && !addMembersDialogOpen) return;

    const timer = window.setTimeout(() => {
      void fetchManagedUsersPage(
        groupSearch.trim(),
        groupCreationOpen ? selectedDepartmentIds : [],
        1,
        false,
      );
    }, 250);

    return () => window.clearTimeout(timer);
  }, [
    addMembersDialogOpen,
    fetchManagedUsersPage,
    groupCreationOpen,
    groupDialogOpen,
    groupPage,
    groupSearch,
    selectedDepartmentIds,
  ]);

  const loadMoreManagedUsers = useCallback(() => {
    if (managedUsersLoading || !managedUsersHasMore || directoryLoadingRef.current) return;

    void fetchManagedUsersPage(
      groupSearch.trim(),
      groupCreationOpen ? selectedDepartmentIds : [],
      managedUsersPage + 1,
      true,
    );
  }, [
    fetchManagedUsersPage,
    groupCreationOpen,
    groupSearch,
    managedUsersHasMore,
    managedUsersLoading,
    managedUsersPage,
    selectedDepartmentIds,
  ]);

  const selectAllGroupUsers = useCallback(async () => {
    if (selectedDepartmentIds.length === 0 || selectingAllGroupUsers) return;

    const requestId = directoryRequestRef.current + 1;
    directoryRequestRef.current = requestId;

    directoryLoadingRef.current = true;
    setSelectingAllGroupUsers(true);
    setManagedUsersLoading(true);

    const allDepartmentUsers: ChatRecord[] = [];
    const departmentsWithMore = new Set(selectedDepartmentIds);
    const nextPageByDepartment = new Map(selectedDepartmentIds.map((id) => [id, 1]));

    try {
      while (departmentsWithMore.size > 0) {
        const departmentIds = Array.from(departmentsWithMore);
        const responses: any[] = await Promise.all(
          departmentIds.map((departmentId) =>
            getChatUsersService({
              excludeSelf: true,
              departmentId,
              page: nextPageByDepartment.get(departmentId) ?? 1,
              pageSize: 100,
              limit: 100,
            }),
          ),
        );
        if (requestId !== directoryRequestRef.current) return;

        const usersByDepartment = responses.map((response) =>
          uniqueUsersByIdentity(
            (getArrayPayload(response) as ChatRecord[]).filter(
              (user: ChatRecord) => !isCurrentUserRecord(user),
            ),
          ),
        );
        allDepartmentUsers.push(...usersByDepartment.flat());
        departmentIds.forEach((departmentId, index) => {
          const pagination = getDirectoryPagination(responses[index]);
          const hasMore =
            typeof pagination.hasMore === "boolean"
              ? pagination.hasMore
              : usersByDepartment[index].length >= 100;
          if (!hasMore || usersByDepartment[index].length === 0) {
            departmentsWithMore.delete(departmentId);
            return;
          }
          nextPageByDepartment.set(departmentId, (nextPageByDepartment.get(departmentId) ?? 1) + 1);
        });
      }

      const uniqueDepartmentUsers = uniqueUsersByIdentity(allDepartmentUsers);

      uniqueDepartmentUsers.forEach((user) => {
        const userId = String(getBuddySendId(user));
        groupUserCacheRef.current.set(userId, user);
      });

      setManagedUsers((previous: ChatRecord[]) =>
        uniqueUsersByIdentity([...previous, ...uniqueDepartmentUsers]),
      );

      setGroupUserIds((previous: string[]) =>
        Array.from(
          new Set([
            ...previous,
            ...uniqueDepartmentUsers.map((user) => String(getBuddySendId(user))),
          ]),
        ),
      );

      setManagedUsersPage(Math.max(...nextPageByDepartment.values(), 1));
      setManagedUsersHasMore(false);
    } catch {
      if (requestId === directoryRequestRef.current) {
        setGroupError(
          "Unable to select all users from the selected departments. Please try again.",
        );
      }
    } finally {
      if (requestId === directoryRequestRef.current) {
        directoryLoadingRef.current = false;
        setSelectingAllGroupUsers(false);
        setManagedUsersLoading(false);
      }
    }
  }, [
    groupUserCacheRef,
    isCurrentUserRecord,
    selectedDepartmentIds,
    selectingAllGroupUsers,
    setGroupError,
    setGroupUserIds,
    setManagedUsers,
    setManagedUsersLoading,
    uniqueUsersByIdentity,
  ]);

  const selectedGroupMembers = useMemo(
    () =>
      groupUserIds
        .map((id) => managedUsersById.get(String(id)) || groupUserCacheRef.current.get(String(id)))
        .filter((value): value is ChatRecord => Boolean(value)),
    [groupUserCacheRef, groupUserIds, managedUsersById],
  );

  const selectedGroupParticipantIds = useMemo(() => {
    const refreshedChannel = visibleChannels.find(
      (channel) => getChannelId(channel) === selectedChat?.id,
    );
    const participants = Array.isArray(refreshedChannel?.participants)
      ? refreshedChannel.participants
      : Array.isArray(selectedChat?.raw?.participants)
        ? selectedChat.raw.participants
        : [];

    return new Set(
      participants
        .map((participant: ChatRecord) => String(getBuddySendId(participant) || ""))
        .filter(Boolean),
    );
  }, [selectedChat, visibleChannels]);

  const addableGroupMembers = useMemo(
    () =>
      managedUsers.filter(
        (buddy) => !selectedGroupParticipantIds.has(String(getBuddySendId(buddy))),
      ),
    [managedUsers, selectedGroupParticipantIds],
  );
  const selectedMentionableUsers = useMemo(() => {
    if (!selectedChat) return [];

    const refreshedChannel = visibleChannels.find(
      (channel) => getChannelId(channel) === selectedChat.id,
    );
    const participants =
      selectedChat.type === "channel" || selectedChat.type === "group"
        ? Array.isArray(refreshedChannel?.participants)
          ? refreshedChannel.participants
          : Array.isArray(selectedChat.participants)
            ? selectedChat.participants
            : Array.isArray(selectedChat.raw?.participants)
              ? selectedChat.raw.participants
              : Array.isArray(selectedChat.raw?.members)
                ? selectedChat.raw.members
                : []
        : [];
    const participantIds = new Set(
      participants
        .map((participant: ChatRecord) => String(getBuddySendId(participant) || ""))
        .filter(Boolean),
    );

    return uniqueUsersByIdentity([
      ...participants,
      ...allVisibleBuddies.filter((user) => participantIds.has(String(getBuddySendId(user)))),
    ]);
  }, [allVisibleBuddies, selectedChat, uniqueUsersByIdentity, visibleChannels]);

  const openAddMembersDialog = useCallback(async () => {
    setAddMemberUserIds([]);
    setAddMembersError("");
    setGroupSearch("");
    setAddMembersDialogOpen(true);
  }, [setAddMemberUserIds, setAddMembersError, setAddMembersDialogOpen, setGroupSearch]);

  const toggleAddMemberUser = useCallback(
    (userId: string) => {
      setAddMemberUserIds((prev: string[]) =>
        prev.includes(userId)
          ? prev.filter((selectedId) => selectedId !== userId)
          : [...prev, userId],
      );
    },
    [setAddMemberUserIds],
  );

  const handleAddGroupMembers = async () => {
    if (!selectedChat || selectedChat.type !== "channel" || addingMembers) return;
    if (addMemberUserIds.length === 0) {
      setAddMembersError("Select at least one person.");
      return;
    }
    const alreadyInGroup = addMemberUserIds.some((userId) =>
      selectedGroupParticipantIds.has(String(userId)),
    );
    if (alreadyInGroup) {
      setAddMembersError("User is already in this group.");
      return;
    }

    setAddingMembers(true);
    setAddMembersError("");

    try {
      const response: any = await addGroupMembersService(selectedChat.id, addMemberUserIds);
      const updatedConversation =
        response.data?.data?.conversation || response.data?.data || selectedChat.raw;

      setChannels((prev: ChatRecord[]) =>
        prev.map((channel: ChatRecord) =>
          getChannelId(channel) === selectedChat.id ? updatedConversation : channel,
        ),
      );
      setSelectedChat((prev: ChatRecord | null) => {
        if (!prev || prev.id !== selectedChat.id) return prev;
        return {
          ...prev,
          title: getChannelName(updatedConversation),
          participants:
            updatedConversation?.participants ||
            updatedConversation?.members ||
            updatedConversation?.raw?.participants ||
            prev.participants,
          members:
            updatedConversation?.members || updatedConversation?.participants || prev.members,
          raw: updatedConversation,
          imageUrl: getImageUrl(updatedConversation),
        };
      });
      setAddMembersDialogOpen(false);
      await loadChannelHistory({ ...selectedChat, id: selectedChat.id, chatId: selectedChat.id });
    } catch (error) {
      setAddMembersError(normalizeChatError(error));
    } finally {
      setAddingMembers(false);
    }
  };

  return {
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
  };
}
