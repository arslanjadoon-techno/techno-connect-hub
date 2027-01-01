import { MessageCircle, Users } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { getImageUrl } from "../chatHealper";
import { BouncingBallsBackdrop } from "./BouncingBallsBackdrop";

interface ChatItem {
  id: string | number;
  type?: string;
  title: string;
  imageUrl?: string;
  unreadCount?: number;
  raw?: Record<string, unknown>;
}
export function EmptyChatState() {
  return (
    <div className="relative flex h-full items-center justify-center overflow-hidden bg-[#f7f5f3] px-6 py-8">
      <BouncingBallsBackdrop />
      <div className="relative z-10 w-full max-w-md rounded-2xl border border-border/70 bg-card/80 px-6 py-10 text-center shadow-sm backdrop-blur">
        <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/15">
          <MessageCircle className="h-6 w-6" />
        </div>
        <h2 className="font-display text-lg font-semibold text-foreground">Your conversations</h2>
        <p className="mx-auto mt-1 max-w-[340px] text-sm leading-relaxed text-muted-foreground">
          Choose a person or group from the list to open a conversation.
        </p>
      </div>
    </div>
  );
}

export function ReadyToSendState({ selectedChat }: { selectedChat: ChatItem }) {
  return (
    <div className="flex min-h-full items-center justify-center bg-gradient-to-b from-muted/10 via-background to-background px-4 py-8">
      <div className="w-full max-w-md rounded-2xl border border-border/70 bg-card/80 px-6 py-8 text-center shadow-sm backdrop-blur">
        <Avatar className="mx-auto mb-3 h-14 w-14 rounded-2xl bg-primary/10 text-xl font-semibold text-primary ring-1 ring-primary/15">
          <AvatarImage src={getImageUrl(selectedChat) || selectedChat.imageUrl} />
          <AvatarFallback>
            {selectedChat.type === "group" ? <Users /> : selectedChat.title.charAt(0)}
          </AvatarFallback>
        </Avatar>
        <h2 className="mb-1 text-base font-semibold text-foreground">{selectedChat.title}</h2>
        <p className="text-sm leading-relaxed text-muted-foreground">
          {selectedChat.type === "group"
            ? "This is the beginning of this group. Send a message to everyone."
            : `This is the very beginning of your direct message history with ${selectedChat.title}. Say hello!`}
        </p>
      </div>
    </div>
  );
}
