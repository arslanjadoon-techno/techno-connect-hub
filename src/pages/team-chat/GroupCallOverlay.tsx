import { useCallback, useState } from "react";
import { Maximize2, Mic, MicOff, Phone, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import type { GroupCall } from "@/services/Team-chat/groupCall.service";
import GroupWebRtcCallPanel from "./calls/GroupWebRtcCallPanel";
import type { CallMediaControls } from "./calls/callTypes";

interface Props {
  activeCall: GroupCall | null;
  minimized: boolean;
  currentUserId: string;
  onMinimize: () => void;
  onRestore: () => void;
  onEnd: () => void;
}

export default function GroupCallOverlay({
  activeCall,
  minimized,
  currentUserId,
  onMinimize,
  onRestore,
  onEnd,
}: Props) {
  const [mediaControls, setMediaControls] = useState<CallMediaControls | null>(null);
  const handleMediaControlsChange = useCallback(
    (controls: CallMediaControls | null) => setMediaControls(controls),
    [],
  );
  if (!activeCall) return null;
  const isVideoCall = activeCall.type === "video";

  return (
    <>
      <Dialog open modal={!minimized} onOpenChange={() => undefined}>
        <DialogContent
          forceMount
          overlayClassName={minimized ? "hidden" : undefined}
          aria-hidden={minimized}
          className={`max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[min(94vw,980px)] ${minimized ? "pointer-events-none invisible opacity-0" : ""} gap-0 overflow-y-auto overflow-x-hidden rounded-3xl border border-white/10 bg-transparent p-0 shadow-2xl shadow-slate-950/50 transition-opacity [&>button]:hidden`}
        >
          <GroupWebRtcCallPanel
            activeCall={activeCall}
            currentUserId={currentUserId}
            modal
            onMinimize={onMinimize}
            onEnd={onEnd}
            onMediaControlsChange={handleMediaControlsChange}
          />
        </DialogContent>
      </Dialog>
      {minimized && (
        <div className="fixed bottom-3 left-3 right-3 z-50 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-white/10 bg-slate-950/95 px-3 py-3 text-white shadow-2xl shadow-slate-950/30 backdrop-blur-xl sm:bottom-4 sm:left-auto sm:right-4 sm:flex-nowrap sm:gap-3 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="flex h-9 w-9 items-center justify-center rounded-full bg-gradient-to-br from-sky-400/30 to-indigo-500/30 ring-1 ring-white/10">
              {isVideoCall ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
            </span>
            <span className="min-w-0 truncate">
              {isVideoCall ? "Group video call" : "Group voice call"}
              <span className="block truncate text-xs text-slate-400">
                {activeCall.participants.length} participants
              </span>
            </span>
          </div>
          {isVideoCall && (
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 shrink-0 rounded-full bg-white/10 text-white hover:bg-white/20"
              onClick={() => mediaControls?.toggleCamera()}
              disabled={!mediaControls}
              aria-label={mediaControls?.cameraEnabled === false ? "Turn camera on" : "Turn camera off"}
              title={mediaControls?.cameraEnabled === false ? "Turn camera on" : "Turn camera off"}
            >
              {mediaControls?.cameraEnabled === false ? <VideoOff className="h-4 w-4" /> : <Video className="h-4 w-4" />}
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className="h-9 w-9 shrink-0 rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={() => mediaControls?.toggleMicrophone()}
            disabled={!mediaControls}
            aria-label={mediaControls?.micEnabled === false ? "Unmute microphone" : "Mute microphone"}
            title={mediaControls?.micEnabled === false ? "Unmute microphone" : "Mute microphone"}
          >
            {mediaControls?.micEnabled === false ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Button size="icon" variant="outline" className="shrink-0" onClick={onRestore} aria-label="Maximize call" title="Maximize call">
            <Maximize2 className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="destructive" className="shrink-0" onClick={onEnd}>
            End
          </Button>
        </div>
      )}
    </>
  );
}
