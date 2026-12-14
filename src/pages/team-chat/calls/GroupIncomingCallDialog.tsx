import { Maximize2, Mic, Minimize2, Phone, PhoneOff, Video } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogTitle } from "@/components/ui/dialog";
import type { GroupCall } from "@/services/Team-chat/groupCall.service";

interface Props {
  call: GroupCall | null;
  responding: boolean;
  minimized: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onMinimize: () => void;
  onRestore: () => void;
}

export default function GroupIncomingCallDialog({
  call,
  responding,
  minimized,
  onAccept,
  onDecline,
  onMinimize,
  onRestore,
}: Props) {
  if (!call) return null;
  const callerName = call.startedBy?.name || "A team member";
  const isVideo = call.type === "video";
  const participantCount = call.participants?.length || 0;

  if (minimized) {
    return (
      <div className="fixed bottom-3 left-3 right-3 z-50 flex min-w-0 items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/95 px-3 py-3 text-white shadow-2xl backdrop-blur-xl sm:bottom-4 sm:left-auto sm:right-4 sm:gap-3 sm:px-4">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-sky-400/20">
          {isVideo ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
        </span>
        <span className="min-w-0 flex-1 truncate text-sm">
          Group call
          <span className="block truncate text-xs text-slate-400">{callerName} is calling</span>
        </span>
        <span className="flex shrink-0 items-center gap-1 text-slate-300" aria-label="Camera and microphone">
          {isVideo && <Video className="h-4 w-4" aria-hidden="true" />}
          <Mic className="h-4 w-4" aria-hidden="true" />
        </span>
        <Button size="icon" variant="outline" className="shrink-0" onClick={onRestore} aria-label="Maximize call" title="Maximize call">
          <Maximize2 className="h-4 w-4" />
        </Button>
      </div>
    );
  }

  return (
    <Dialog open onOpenChange={() => undefined}>
      <DialogContent className="w-[calc(100vw-1.5rem)] max-w-sm overflow-hidden rounded-3xl border-0 bg-slate-950 p-0 text-white shadow-2xl [&>button]:hidden">
        <div className="relative overflow-hidden bg-gradient-to-br from-sky-950 via-indigo-950 to-slate-950 p-4 sm:p-6">
          <div className="pointer-events-none absolute -right-16 -top-20 h-48 w-48 rounded-full bg-sky-400/20 blur-3xl" />
          <div className="relative flex flex-col items-center text-center">
            <div className="relative mb-4 sm:mb-5">
              <span className="absolute inset-0 animate-ping rounded-full bg-sky-400/20" />
              <Avatar className="relative h-20 w-20 ring-2 ring-white/20 sm:h-24 sm:w-24">
                <AvatarImage src={call.startedBy?.profileImage || undefined} alt={callerName} />
                <AvatarFallback className="bg-white/10 text-2xl text-white">
                  {callerName.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
            </div>
            <DialogTitle className="max-w-full truncate text-xl sm:text-2xl">{callerName}</DialogTitle>
            <DialogDescription className="mt-1 text-slate-300">
              Incoming group {isVideo ? "video" : "voice"} call · {participantCount} participants
            </DialogDescription>
          </div>
          <div className="relative mt-6 grid grid-cols-3 gap-2 sm:mt-7 sm:gap-3">
            <Button
              variant="destructive"
              className="h-11 min-w-0 gap-1 rounded-full px-2 text-xs sm:h-12 sm:px-3 sm:text-sm"
              disabled={responding}
              onClick={onDecline}
            >
              <PhoneOff className="h-4 w-4 shrink-0" /> <span>Decline</span>
            </Button>
            <Button
              variant="ghost"
              className="h-11 min-w-0 gap-1 rounded-full bg-white/10 px-2 text-xs text-white hover:bg-white/20 sm:h-12 sm:px-3 sm:text-sm"
              disabled={responding}
              onClick={onMinimize}
            >
              <Minimize2 className="h-4 w-4 shrink-0" aria-hidden="true" />
              <span className="sr-only">Minimize call</span>
            </Button>
            <Button
              className="h-11 min-w-0 gap-1 rounded-full bg-emerald-500 px-2 text-xs text-white hover:bg-emerald-400 sm:h-12 sm:px-3 sm:text-sm"
              disabled={responding}
              onClick={onAccept}
            >
              <Phone className="h-4 w-4 shrink-0" /> <span>Join</span>
            </Button>
          </div>
        </div>
      </DialogContent>
    </Dialog>
  );
}
