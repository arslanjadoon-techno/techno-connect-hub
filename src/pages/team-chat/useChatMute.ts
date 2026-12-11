import {
  muteConversationService,
  unmuteConversationService,
} from "@/services/Team-chat/chat.service";
import { CHAT_MUTE_UPDATED_EVENT } from "./chatHealper";

export function useChatMute({ mutedChatIds, setMutedChatIds, setSendError }: any) {
  const handleToggleChatMute = async (chatId: any) => {
    if (!chatId) return;
    const normalizedChatId = String(chatId);
    const wasMuted = mutedChatIds.includes(normalizedChatId);
    const next = wasMuted
      ? mutedChatIds.filter((id: string) => id !== normalizedChatId)
      : [...mutedChatIds, normalizedChatId];

    setMutedChatIds(next);
    window.dispatchEvent(
      new CustomEvent(CHAT_MUTE_UPDATED_EVENT, {
        detail: { chatId: normalizedChatId, muted: !wasMuted },
      }),
    );
    try {
      if (wasMuted) await unmuteConversationService(normalizedChatId);
      else await muteConversationService(normalizedChatId);
    } catch {
      setMutedChatIds(mutedChatIds);
      window.dispatchEvent(
        new CustomEvent(CHAT_MUTE_UPDATED_EVENT, {
          detail: { chatId: normalizedChatId, muted: wasMuted },
        }),
      );
      setSendError("Chat notification setting could not be saved.");
    }
  };
  return { handleToggleChatMute };
}
