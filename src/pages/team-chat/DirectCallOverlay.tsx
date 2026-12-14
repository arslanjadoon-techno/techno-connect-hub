import { useCallback, useRef, useState, type MutableRefObject } from "react";
import { Maximize2, Mic, MicOff, Phone, Video, VideoOff } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent } from "@/components/ui/dialog";
import DirectWebRtcCallPanel from "./calls/DirectWebRtcCallPanel";
import type { DirectCall } from "@/services/Team-chat/directCall.service";
import type { DirectCallSocket } from "./useDirectCallRealtime";
import type { CallMediaControls } from "./calls/callTypes";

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
  const mediaControlsRef = useRef<CallMediaControls | null>(null);
  const [mediaControls, setMediaControls] = useState<CallMediaControls | null>(null);
  const handleMediaControlsChange = useCallback(
    (controls: CallMediaControls | null) => {
      mediaControlsRef.current = controls;
      setMediaControls(controls);
    },
    [],
  );
  const toggleMinimizedMicrophone = useCallback(() => {
    mediaControlsRef.current?.toggleMicrophone();
  }, []);
  const toggleMinimizedCamera = useCallback(() => {
    mediaControlsRef.current?.toggleCamera();
  }, []);
  if (!activeCall) return null;
  const isVideoCall = activeCall.type === "video";
  const modalWidth = isVideoCall ? "max-w-[min(94vw,980px)]" : "max-w-[min(92vw,460px)]";
  return (
    <>
      <Dialog open modal={!minimized} onOpenChange={() => undefined}>
        <DialogContent
          forceMount
          overlayClassName={minimized ? "hidden" : undefined}
          aria-hidden={minimized}
          className={`${modalWidth} ${minimized ? "pointer-events-none invisible opacity-0" : ""} max-h-[92vh] gap-0 overflow-y-auto overflow-x-hidden rounded-3xl border border-white/10 bg-transparent p-0 shadow-2xl shadow-slate-950/50 transition-opacity [&>button]:hidden`}
        >
          <DirectWebRtcCallPanel
            activeCall={activeCall as DirectCall}
            currentUserId={currentUserId}
            socketRef={socketRef}
            modal
            onMinimize={onMinimize}
            onEnd={onEnd}
            onMediaControlsChange={handleMediaControlsChange}
          />
        </DialogContent>
      </Dialog>
      {minimized && (
        <div className="fixed bottom-4 right-4 z-50 flex max-w-[calc(100vw-2rem)] items-center gap-3 rounded-2xl border border-white/10 bg-slate-950/95 px-4 py-3 text-white shadow-2xl shadow-slate-950/30 backdrop-blur-xl">
          <div className="flex min-w-0 items-center gap-2 text-sm">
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
          {isVideoCall && (
            <Button
              size="icon"
              variant="ghost"
              className="h-9 w-9 shrink-0 rounded-full bg-white/10 text-white hover:bg-white/20"
              onClick={toggleMinimizedCamera}
              disabled={!accepted || !mediaControls}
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
            onClick={toggleMinimizedMicrophone}
            disabled={!accepted || !mediaControls}
            aria-label={mediaControls?.micEnabled === false ? "Unmute microphone" : "Mute microphone"}
            title={mediaControls?.micEnabled === false ? "Unmute microphone" : "Mute microphone"}
          >
            {mediaControls?.micEnabled === false ? <MicOff className="h-4 w-4" /> : <Mic className="h-4 w-4" />}
          </Button>
          <Button size="icon" variant="outline" className="shrink-0" onClick={onRestore} aria-label="Maximize call" title="Maximize call">
            <Maximize2 className="h-4 w-4" />
          </Button>
          <Button size="sm" variant="destructive" onClick={onEnd}>
            End
          </Button>
        </div>
      )}
    </>
  );
}
