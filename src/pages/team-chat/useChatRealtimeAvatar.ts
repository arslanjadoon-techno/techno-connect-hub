import { useCallback } from "react";
import { getBuddySendId, getImageUrl } from "./chatHealper";

export function useChatRealtimeAvatar({
  currentUserId,
  setBuddies,
  setGroups,
  setMessagesByChat,
  setProfileUser,
  setSelectedChat,
}: any) {
  return useCallback(
    ({ userId, user, profileImage, profile_image, imageUrl }: any) => {
      if (!userId) return;

      // User Management broadcasts only the resolved profile fields. Older
      // deployments may still send a complete user object, so accept both
      // shapes while keeping User Management as the source of truth.
      const profile = user || {
        id: userId,
        profileImage: profileImage ?? profile_image ?? imageUrl ?? null,
      };
      const nextProfileImage = getImageUrl(profile);
      const profileFields = {
        profileImage: nextProfileImage || null,
        imageUrl: nextProfileImage,
      };
      const matchesUser = (record: any) =>
        String(getBuddySendId(record) || "") === String(userId);
      const mergeAvatar = (record: any) => ({
        ...(record || {}),
        ...(profile || {}),
        ...profileFields,
      });

      setBuddies((previous: any[]) =>
        previous.map((buddy) =>
          matchesUser(buddy) ? mergeAvatar(buddy) : buddy,
        ),
      );

      setGroups((previous: any[]) =>
        previous.map((group) => {
          if (!Array.isArray(group?.participants)) return group;
          let changed = false;
          const participants = group.participants.map((participant: any) => {
            if (!matchesUser(participant)) return participant;
            changed = true;
            return mergeAvatar(participant);
          });
          return changed ? { ...group, participants } : group;
        }),
      );

      setSelectedChat((previous: any) => {
        if (!previous) return previous;
        const selectedMatches = matchesUser(previous) || matchesUser(previous.raw);
        const raw = previous.raw && matchesUser(previous.raw)
          ? mergeAvatar(previous.raw)
          : previous.raw;
        const participants = Array.isArray(previous.participants)
          ? previous.participants.map((participant: any) =>
              matchesUser(participant) ? mergeAvatar(participant) : participant,
            )
          : previous.participants;
        const participantsChanged =
          Array.isArray(previous.participants) && participants.some((item: any, index: number) =>
            item !== previous.participants[index],
          );

        if (!selectedMatches && !participantsChanged) return previous;
        return {
          ...previous,
          ...(selectedMatches ? profileFields : {}),
          ...(raw ? { raw } : {}),
          ...(participantsChanged ? { participants } : {}),
        };
      });

      setMessagesByChat((previous: Record<string, any[]>) => {
        const next = { ...previous };
        Object.entries(previous).forEach(([chatKey, messages]) => {
          next[chatKey] = messages.map((message: any) => {
            const sender = message?.sender;
            const senderMatches = matchesUser(sender) ||
              String(message?.authorId || message?.author_id || message?.senderId || "") ===
                String(userId);
            return senderMatches
              ? {
                  ...message,
                  authorProfileImage: nextProfileImage,
                  ...(sender ? { sender: mergeAvatar(sender) } : {}),
                }
              : message;
          });
        });
        return next;
      });

      if (String(userId) === String(currentUserId)) {
        setProfileUser((previous: any) => {
          const nextUser = {
            ...(previous || {}),
            ...(user || {}),
            profileImage: nextProfileImage,
            imageUrl: nextProfileImage,
          };
          localStorage.setItem("user", JSON.stringify(nextUser));
          return nextUser;
        });
      }
    },
    [currentUserId, setBuddies, setGroups, setMessagesByChat, setProfileUser, setSelectedChat],
  );
}
