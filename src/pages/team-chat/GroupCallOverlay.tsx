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

const CONTROL = "h-9 w-9 shrink-0 rounded-full bg-muted text-foreground hover:bg-accent";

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
  const count = activeCall.participants.length;
  const cameraLabel = mediaControls?.cameraEnabled === false ? "Turn camera on" : "Turn camera off";
  const micLabel = mediaControls?.micEnabled === false ? "Unmute microphone" : "Mute microphone";

  return (
    <>
      {/* Our own backdrop, because a non-modal dialog does not draw one */}
      {!minimized && <div aria-hidden="true" className="fixed inset-0 z-40 bg-black/80" />}

      {/* modal stays false: changing it would remount the call panel */}
      <Dialog open modal={false} onOpenChange={() => undefined}>
        <DialogContent
          forceMount
          overlayClassName="hidden"
          aria-hidden={minimized}
          className={`max-h-[calc(100dvh-1rem)] w-[calc(100vw-1rem)] max-w-[min(94vw,980px)] ${minimized ? "pointer-events-none invisible opacity-0" : ""} gap-0 overflow-y-auto overflow-x-hidden rounded-3xl border border-border bg-transparent p-0 shadow-2xl transition-opacity [scrollbar-width:none] [&::-webkit-scrollbar]:hidden [&>button]:hidden`}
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
        <div className="fixed bottom-3 left-3 right-3 z-50 flex min-w-0 flex-wrap items-center gap-2 rounded-2xl border border-border bg-popover px-3 py-3 text-popover-foreground shadow-2xl sm:bottom-4 sm:left-auto sm:right-4 sm:flex-nowrap sm:gap-3 sm:px-4">
          <div className="flex min-w-0 flex-1 items-center gap-2 text-sm">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
              {isVideoCall ? <Video className="h-4 w-4" /> : <Phone className="h-4 w-4" />}
            </span>
            <span className="min-w-0 truncate">
              {isVideoCall ? "Group video call" : "Group voice call"}
              <span className="block truncate text-xs text-muted-foreground">
                {count} {count === 1 ? "participant" : "participants"}
              </span>
            </span>
          </div>
          {isVideoCall && (
            <Button
              size="icon"
              variant="ghost"
              className={CONTROL}
              onClick={() => mediaControls?.toggleCamera()}
              disabled={!mediaControls}
              aria-label={cameraLabel}
              title={cameraLabel}
            >
              {mediaControls?.cameraEnabled === false ? (
                <VideoOff className="h-4 w-4" />
              ) : (
                <Video className="h-4 w-4" />
              )}
            </Button>
          )}
          <Button
            size="icon"
            variant="ghost"
            className={CONTROL}
            onClick={() => mediaControls?.toggleMicrophone()}
            disabled={!mediaControls}
            aria-label={micLabel}
            title={micLabel}
          >
            {mediaControls?.micEnabled === false ? (
              <MicOff className="h-4 w-4" />
            ) : (
              <Mic className="h-4 w-4" />
            )}
          </Button>
          <Button
            size="icon"
            variant="ghost"
            className={CONTROL}
            onClick={onRestore}
            aria-label="Maximize call"
            title="Maximize call"
          >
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