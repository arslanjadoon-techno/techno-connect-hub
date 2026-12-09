import { Phone, Video } from "lucide-react";
import type { MutableRefObject } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import DirectWebRtcCallPanel from "./calls/DirectWebRtcCallPanel";
import type { DirectCall } from "@/services/Team-chat/directCall.service";
import type { DirectCallSocket } from "./useDirectCallRealtime";

interface CallOverlayProps {
  activeCall: Record<string, any> | null;
  accepted: boolean;
  minimized: boolean;
  onMinimize: () => void;
  onRestore: () => void;
  onEnd: () => void;
  currentUserId: string;
  socketRef: MutableRefObject<DirectCallSocket | null>;
}

export default function DirectCallOverlay({
  activeCall,
  accepted,
  minimized,
  onMinimize,
  onRestore,
  onEnd,
  currentUserId,
  socketRef,
}: CallOverlayProps) {
  if (!activeCall) return null;
  const isVideoCall = activeCall.type === "video";
  const modalWidth = isVideoCall ? "max-w-[min(94vw,980px)]" : "max-w-[min(92vw,460px)]";
  return (
    <>
      <Dialog open modal={!minimized} onOpenChange={() => undefined}>
        <DialogContent
          aria-hidden={minimized}
          className={`${modalWidth} ${minimized ? "pointer-events-none invisible opacity-0" : ""} max-h-[92vh] gap-0 overflow-y-auto overflow-x-hidden rounded-3xl border border-white/10 bg-transparent p-0 shadow-2xl shadow-slate-950/50 transition-opacity [&>button]:z-30 [&>button]:rounded-full [&>button]:bg-white/10 [&>button]:p-2 [&>button]:text-white [&>button]:opacity-80 [&>button]:hover:bg-white/20`}
        >
          <DirectWebRtcCallPanel
            activeCall={activeCall as DirectCall}
            currentUserId={currentUserId}
            socketRef={socketRef}
            modal
            onMinimize={onMinimize}
            onEnd={onEnd}
          />
        </DialogContent>
      </Dialog>
      {minimized && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/95 px-4 py-3 text-white shadow-2xl shadow-slate-950/30 backdrop-blur-xl">
          <div className="flex items-center gap-2 text-sm">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sky-400/30 to-indigo-500/30 ring-1 ring-white/10">
              {isVideoCall ? (
                <Video className="h-4 w-4" />
              ) : (
                <Phone className="h-4 w-4" />
              )}
            </span>
            <span>
              {isVideoCall ? "Video call" : "Voice call"}
              <span className="block text-xs text-slate-400">
                {accepted ? "Call in progress" : "Waiting for an answer"}
              </span>
            </span>
          </div>
          <Button size="sm" variant="outline" onClick={onRestore}>
            Restore
          </Button>
          <Button size="sm" variant="destructive" onClick={onEnd}>
            End
          </Button>
        </div>
      )}
    </>
  );
}
