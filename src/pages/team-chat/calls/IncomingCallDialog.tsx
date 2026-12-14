import { Maximize2, Minimize2, Mic, Phone, PhoneOff, Video } from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import type { DirectCall } from "@/services/Team-chat/directCall.service";

interface IncomingCallDialogProps {
  call: DirectCall | null;
  error?: string;
  responding?: boolean;
  minimized?: boolean;
  onAccept: () => void;
  onDecline: () => void;
  onMinimize?: () => void;
  onRestore?: () => void;
}

export default function IncomingCallDialog({
  call,
  error,
  responding = false,
  minimized = false,
  onAccept,
  onDecline,
  onMinimize,
  onRestore,
}: IncomingCallDialogProps) {
  if (!call) return null;
  const callerName = call?.startedBy?.name || "Chat user";
  const callLabel = call.type === "video" ? "Video call" : "Voice call";

  if (minimized) {
    return (
      <div className="fixed bottom-4 left-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/95 px-4 py-3 text-white shadow-2xl shadow-slate-950/30 backdrop-blur-xl">
        <div className="flex items-center gap-2 text-sm">
          <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-emerald-400/30 to-sky-500/30 ring-1 ring-white/10">
            {call.type === "video" ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
          </span>
          <span>
            {callerName} is calling
            <span className="block text-xs text-slate-400">Incoming {callLabel.toLowerCase()}</span>
          </span>
          <span className="flex items-center gap-1 text-slate-300" aria-label="Camera and microphone">
            {call.type === "video" && <Video className="h-4 w-4" aria-hidden="true" />}
            <Mic className="h-4 w-4" aria-hidden="true" />
          </span>
        </div>
        <Button size="icon" variant="outline" onClick={onRestore} aria-label="Maximize call" title="Maximize call">
          <Maximize2 className="h-4 w-4" />
        </Button>
        <Button size="sm" disabled={responding} onClick={onAccept}>
          Accept
        </Button>
        <Button size="sm" variant="destructive" disabled={responding} onClick={onDecline}>
          Decline
        </Button>
      </div>
    );
  }

  return (
    <Dialog open={Boolean(call)} onOpenChange={() => undefined}>
      <DialogContent className="max-w-sm overflow-hidden rounded-3xl border border-white/10 bg-gradient-to-br from-[#0b1730] via-[#111f3f] to-[#1d1742] p-0 text-white shadow-2xl shadow-slate-950/50 [&>button]:hidden">
        <div className="relative p-7 text-center">
          <span className="pointer-events-none absolute -right-20 -top-20 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl" />
          <span className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl" />
          <DialogHeader className="relative items-center">
            <div className="relative mb-5 flex h-24 w-24 items-center justify-center">
              <span className="absolute inset-0 animate-ping rounded-full bg-emerald-400/15 [animation-duration:2.4s]" />
              <Avatar className="relative h-20 w-20 bg-white/10 text-white ring-1 ring-white/25">
                <AvatarFallback className="bg-white/10 text-white">
                  {call.type === "video" ? <Video className="h-8 w-8" /> : <Phone className="h-8 w-8" />}
                </AvatarFallback>
              </Avatar>
            </div>
            <DialogTitle className="text-2xl tracking-tight">{callerName}</DialogTitle>
            <p className="mt-1 text-sm text-slate-300">Incoming {callLabel.toLowerCase()}</p>
            <p className="mt-2 text-xs text-slate-400">Accept to join a private in-app call.</p>
          </DialogHeader>
          <div className="relative mt-6 flex items-center justify-center gap-2 text-xs font-medium uppercase tracking-[0.16em] text-emerald-300">
            <span className="h-2 w-2 animate-pulse rounded-full bg-emerald-300" />
            Ringing now
          </div>
        </div>
        <div className="relative border-t border-white/10 bg-black/15 p-5">
          {error && (
            <Alert variant="destructive" className="mb-4 border-red-300/20 bg-red-950/50 text-left text-red-100">
              <AlertDescription>{error}</AlertDescription>
            </Alert>
          )}
          <DialogFooter className="flex-row justify-center gap-2 sm:justify-center">
            {onMinimize && (
              <Button
                size="icon"
                variant="ghost"
                className="text-slate-300 hover:bg-white/10 hover:text-white"
                disabled={responding}
                onClick={onMinimize}
                aria-label="Minimize call"
                title="Minimize call"
              >
                <Minimize2 aria-hidden="true" />
              </Button>
            )}
            <Button variant="destructive" className="rounded-full" disabled={responding} onClick={onDecline}>
              <PhoneOff /> Decline
            </Button>
            <Button className="rounded-full bg-emerald-500 text-white shadow-lg shadow-emerald-950/30 hover:bg-emerald-400" disabled={responding} onClick={onAccept}>
              <Phone /> Accept
            </Button>
          </DialogFooter>
        </div>
      </DialogContent>
    </Dialog>
  );
}
