import { useCallback, useEffect, useRef, useState, type MutableRefObject } from "react";
import {
  Check,
  CheckCheck,
  Mic,
  MicOff,
  Minimize2,
  Phone,
  PhoneOff,
  Volume2,
  Video,
  VideoOff,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Button } from "@/components/ui/button";
import {
  getDirectCallIceConfig,
  type DirectCall,
  type WebRtcIceServer,
} from "@/services/Team-chat/directCall.service";
import type { DirectCallSocket } from "../useDirectCallRealtime";
import type { CallMediaControls } from "./callTypes";

type Props = {
  activeCall: DirectCall;
  currentUserId: string;
  socketRef: MutableRefObject<DirectCallSocket | null>;
  modal?: boolean;
  onMinimize?: () => void;
  onEnd: () => void;
  onMediaControlsChange?: (controls: CallMediaControls | null) => void;
};

type SignalDescription = RTCSessionDescriptionInit;
type DirectMediaKind = "audio" | "video";

function getMediaErrorMessage(error: unknown, videoCall: boolean): string {
  const errorName = error instanceof DOMException ? error.name : "";

  switch (errorName) {
    case "NotAllowedError":
    case "SecurityError":
      return videoCall
        ? "Microphone and camera permission is required for this video call."
        : "Microphone permission is required for this voice call.";
    case "NotFoundError":
      return videoCall
        ? "No microphone or camera was found on this device."
        : "No microphone was found on this device.";
    case "NotReadableError":
      return videoCall
        ? "The microphone or camera is already in use by another application or browser tab."
        : "The microphone is already in use by another application or browser tab.";
    case "OverconstrainedError":
      return "The selected media device cannot satisfy the call requirements.";
    case "AbortError":
      return "The browser stopped access to the microphone or camera. Try again.";
    default:
      return error instanceof Error
        ? error.message
        : "Unable to access the microphone or camera.";
  }
}

function isUsableIceServer(server: WebRtcIceServer): boolean {
  const urls = Array.isArray(server.urls)
    ? server.urls.filter((url): url is string => typeof url === "string" && url.trim().length > 0)
    : [];
  if (urls.length === 0) return false;

  const isTurnServer = urls.some((url) => /^turns?:/i.test(url.trim()));
  if (!isTurnServer) return true;

  return Boolean(server.username?.trim() && server.credential?.trim());
}

export default function DirectWebRtcCallPanel({
  activeCall,
  currentUserId,
  socketRef,
  modal = false,
  onMinimize,
  onEnd,
  onMediaControlsChange,
}: Props) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const peerRef = useRef<RTCPeerConnection | null>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const remoteStreamRef = useRef<MediaStream | null>(null);
  const pendingCandidatesRef = useRef<RTCIceCandidateInit[]>([]);
  const offerSentRef = useRef(false);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(activeCall.type === "video");
  const [mediaReady, setMediaReady] = useState(false);
  const [status, setStatus] = useState("Connecting");
  const [error, setError] = useState("");
  const [remoteMediaState, setRemoteMediaState] = useState({ audio: true, video: true });
  const [mediaRetryKey, setMediaRetryKey] = useState(0);
  const [audioPlaybackBlocked, setAudioPlaybackBlocked] = useState(false);
  const mediaRetryAttemptsRef = useRef(0);

  const isCaller = String(activeCall.startedBy?.id || "") === String(currentUserId);
  const isVideoCall = activeCall.type === "video";
  const peerParticipant = activeCall.participants?.find(
    (participant) => String(participant.userId) !== String(currentUserId),
  );
  const deliveryAcknowledged = Boolean(peerParticipant?.deliveredAt);

  const playRemoteAudio = useCallback(async () => {
    const audio = remoteAudioRef.current;
    if (!audio) return;

    try {
      audio.autoplay = true;
      audio.muted = false;
      audio.volume = 1;
      await audio.play();
      setAudioPlaybackBlocked(false);
    } catch {
      setAudioPlaybackBlocked(true);
    }
  }, []);

  useEffect(() => {
    if (activeCall.status !== "accepted") return undefined;

    let disposed = false;
    let readyInterval: number | undefined;
    let socketPollTimer: number | undefined;
    let retryTimer: number | undefined;
    let removeSignal: (() => void) | undefined;
    let removeReconnected: (() => void) | undefined;
    let peer: RTCPeerConnection | null = null;
    const remoteStream = new MediaStream();
    offerSentRef.current = false;
    pendingCandidatesRef.current = [];
    setRemoteMediaState({ audio: true, video: true });
    remoteStreamRef.current = remoteStream;

    const attachRemoteStream = () => {
      if (remoteVideoRef.current) remoteVideoRef.current.srcObject = remoteStream;
      if (remoteAudioRef.current) remoteAudioRef.current.srcObject = remoteStream;
      void playRemoteAudio();
    };

    const sendSignal = async (
      signalType: "ready" | "offer" | "answer" | "candidate" | "media-state",
      data: unknown,
    ) => {
      try {
        await socketRef.current?.sendSignal({
          callId: activeCall.id,
          signalType,
          signalData: JSON.stringify(data ?? {}),
        });
      } catch (signalError) {
        if (!disposed) setError(signalError instanceof Error ? signalError.message : "Signaling failed");
      }
    };

    const flushCandidates = async () => {
      if (!peer?.remoteDescription) return;
      const activePeer = peer;
      const candidates = pendingCandidatesRef.current.splice(0);
      for (const candidate of candidates) {
        try {
          await activePeer.addIceCandidate(candidate);
        } catch {
          // A late candidate can be invalid after a completed ICE restart.
        }
      }
    };

    const createOffer = async (remoteUserId?: string) => {
      const shouldInitiate = remoteUserId
        ? String(currentUserId).localeCompare(String(remoteUserId)) < 0
        : isCaller;
      if (disposed || !peer || !localStreamRef.current || !shouldInitiate || offerSentRef.current) return;
      const activePeer = peer;
      offerSentRef.current = true;
      try {
        const offer = await activePeer.createOffer();
        await activePeer.setLocalDescription(offer);
        await sendSignal("offer", activePeer.localDescription);
      } catch (offerError) {
        offerSentRef.current = false;
        if (!disposed) setError(offerError instanceof Error ? offerError.message : "Unable to create call offer");
      }
    };

    const handleSignal = async (signal: {
      callId: string;
      fromUserId: string;
      signalType: string;
      signalData: string;
    }) => {
      if (disposed || !peer || signal.callId !== activeCall.id) return;
      const activePeer = peer;
      let data: unknown = {};
      try {
        data = signal.signalData ? JSON.parse(signal.signalData) : {};
      } catch {
        setError("The peer sent an invalid signaling message.");
        return;
      }

      try {
        if (signal.signalType === "ready") {
          await createOffer(signal.fromUserId);
        } else if (signal.signalType === "offer") {
          offerSentRef.current = false;
          await activePeer.setRemoteDescription(data as SignalDescription);
          await flushCandidates();
          const answer = await activePeer.createAnswer();
          await activePeer.setLocalDescription(answer);
          await sendSignal("answer", activePeer.localDescription);
        } else if (signal.signalType === "answer") {
          await activePeer.setRemoteDescription(data as SignalDescription);
          await flushCandidates();
        } else if (signal.signalType === "candidate" && isIceCandidateData(data)) {
          if (activePeer.remoteDescription) await activePeer.addIceCandidate(data);
          else pendingCandidatesRef.current.push(data);
        } else if (signal.signalType === "media-state" && isDirectMediaState(data)) {
          setRemoteMediaState((previous) => ({
            ...previous,
            [data.kind]: data.enabled,
          }));
        }
      } catch (signalError) {
        if (!disposed) setError(signalError instanceof Error ? signalError.message : "Unable to negotiate the call");
      }
    };

    const sendReady = () => {
      if (!socketRef.current?.connected) return;
      void sendSignal("ready", {});
      const stream = localStreamRef.current;
      if (stream) {
        void sendSignal("media-state", {
          kind: "audio",
          enabled: stream.getAudioTracks().some((track) => track.enabled),
        });
        void sendSignal("media-state", {
          kind: "video",
          enabled: isVideoCall && stream.getVideoTracks().some((track) => track.enabled),
        });
      }
    };

    const scheduleMediaRetry = (message: string) => {
      if (disposed || retryTimer !== undefined) return;
      const attempt = mediaRetryAttemptsRef.current + 1;
      if (attempt > 3) {
        setStatus("Connection failed");
        setError(message);
        return;
      }

      mediaRetryAttemptsRef.current = attempt;
      setStatus("Reconnecting");
      setError(`${message} Retrying media connection…`);
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined;
        if (!disposed) setMediaRetryKey((value) => value + 1);
      }, Math.min(1_000 * 2 ** (attempt - 1), 8_000));
    };

    const registerSocket = () => {
      const socket = socketRef.current;
      if (!socket) return;
      removeSignal = socket.onSignal(handleSignal);
      removeReconnected = socket.onReconnected(() => {
        offerSentRef.current = false;
        sendReady();
      });
      if (socketPollTimer !== undefined) window.clearInterval(socketPollTimer);
      socketPollTimer = undefined;
    };

    const attachPeerHandlers = () => {
      if (!peer) return;
      peer.ontrack = (event) => {
        if (!remoteStream.getTracks().some((existing) => existing.id === event.track.id))
          remoteStream.addTrack(event.track);
        attachRemoteStream();
      };
      peer.onicecandidate = (event) => {
        if (event.candidate) void sendSignal("candidate", event.candidate.toJSON());
      };
      peer.onconnectionstatechange = () => {
        if (disposed || !peer) return;
        if (peer.connectionState === "connected") {
          mediaRetryAttemptsRef.current = 0;
          setStatus("Connected");
          setError("");
        }
        else if (peer.connectionState === "connecting") setStatus("Connecting");
        else if (peer.connectionState === "disconnected") setStatus("Reconnecting");
        else if (peer.connectionState === "failed") {
          scheduleMediaRetry("The peer connection failed. Check the network or TURN configuration.");
        }
      };
      peer.oniceconnectionstatechange = () => {
        if (disposed || !peer) return;
        if (peer.iceConnectionState === "checking") setStatus("Connecting");
        else if (peer.iceConnectionState === "connected" || peer.iceConnectionState === "completed") {
          mediaRetryAttemptsRef.current = 0;
          setStatus("Connected");
          setError("");
        }
        else if (peer.iceConnectionState === "disconnected") setStatus("Reconnecting");
        else if (peer.iceConnectionState === "failed") {
          scheduleMediaRetry(
            "The browsers could not establish a media path. Configure a reachable TURN server for calls across different networks.",
          );
        }
      };
      peer.onicecandidateerror = () => {
        const connectionEstablished =
          peer?.iceConnectionState === "connected" ||
          peer?.iceConnectionState === "completed" ||
          peer?.connectionState === "connected";
        if (!disposed && !connectionEstablished) {
          setError(
            "ICE server lookup failed. Calls on different networks need a reachable STUN/TURN configuration.",
          );
        }
      };
    };

    const initialize = async () => {
      try {
        setStatus("Requesting media");
        setError("");
        setMediaReady(false);
        setAudioPlaybackBlocked(false);
        const iceConfig = await getDirectCallIceConfig(activeCall.id);
        const iceServers = (Array.isArray(iceConfig.iceServers) ? iceConfig.iceServers : []).filter(
          isUsableIceServer,
        );
        if (iceServers.length === 0) {
          throw new Error(
            "No usable STUN/TURN servers are configured. Configure a TURN username and credential on the backend.",
          );
        }
        peer = new RTCPeerConnection({
          iceServers: iceServers.map((server) => ({
            urls: server.urls,
            ...(server.username ? { username: server.username } : {}),
            ...(server.credential ? { credential: server.credential } : {}),
          })),
        });
        peerRef.current = peer;
        attachPeerHandlers();
        const activePeer = peer;
        if (!navigator.mediaDevices?.getUserMedia) {
          throw new Error("This browser does not support microphone access.");
        }
        const stream = await navigator.mediaDevices.getUserMedia({
          audio: {
            autoGainControl: true,
            echoCancellation: true,
            noiseSuppression: true,
          },
          video: isVideoCall,
        });
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }
        localStreamRef.current = stream;
        setMediaReady(true);
        if (localVideoRef.current) {
          localVideoRef.current.srcObject = stream;
          void localVideoRef.current.play().catch(() => undefined);
        }
        stream.getTracks().forEach((track) => activePeer.addTrack(track, stream));

        setStatus("Waiting for peer");
        sendReady();
        readyInterval = window.setInterval(sendReady, 1_000);
      } catch (connectionError) {
        setMediaReady(false);
        if (!disposed) setError(getMediaErrorMessage(connectionError, isVideoCall));
        setStatus("Unavailable");
      }
    };

    registerSocket();
    if (!removeSignal) socketPollTimer = window.setInterval(registerSocket, 250);
    void initialize();

    return () => {
      disposed = true;
      if (readyInterval !== undefined) window.clearInterval(readyInterval);
      if (socketPollTimer !== undefined) window.clearInterval(socketPollTimer);
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      removeSignal?.();
      removeReconnected?.();
      peer?.close();
      peerRef.current = null;
      offerSentRef.current = false;
      pendingCandidatesRef.current = [];
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setMediaReady(false);
      remoteStream.getTracks().forEach((track) => track.stop());
      remoteStreamRef.current = null;
    };
  }, [
    activeCall.id,
    activeCall.status,
    currentUserId,
    isCaller,
    isVideoCall,
    mediaRetryKey,
    playRemoteAudio,
    socketRef,
  ]);

  const publishMediaState = useCallback(
    (kind: DirectMediaKind, enabled: boolean) => {
      if (!socketRef.current?.connected) return;
      void socketRef.current
        .sendSignal({
          callId: activeCall.id,
          signalType: "media-state",
          signalData: JSON.stringify({ kind, enabled }),
        })
        .catch(() => undefined);
    },
    [activeCall.id, socketRef],
  );

  const toggleMicrophone = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicEnabled(track.enabled);
    publishMediaState("audio", track.enabled);
  }, [publishMediaState]);

  const toggleCamera = useCallback(() => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCameraEnabled(track.enabled);
    publishMediaState("video", track.enabled);
  }, [publishMediaState]);

  useEffect(() => {
    if (!mediaReady) {
      onMediaControlsChange?.(null);
      return undefined;
    }
    onMediaControlsChange?.({
      micEnabled,
      cameraEnabled,
      toggleMicrophone,
      toggleCamera,
    });
    return undefined;
  }, [cameraEnabled, mediaReady, micEnabled, onMediaControlsChange, toggleCamera, toggleMicrophone]);

  useEffect(() => () => onMediaControlsChange?.(null), [onMediaControlsChange]);

  const retryMedia = useCallback(() => {
    mediaRetryAttemptsRef.current = 0;
    setError("");
    setStatus("Retrying media");
    setMediaRetryKey((value) => value + 1);
  }, []);

  if (activeCall.status !== "accepted") {
    return (
      <div className="relative flex min-h-[360px] flex-col overflow-hidden bg-gradient-to-br from-[#0b1730] via-[#111f3f] to-[#1d1742] p-6 text-white sm:p-8">
        <div className="pointer-events-none absolute -right-16 -top-20 h-56 w-56 rounded-full bg-sky-400/20 blur-3xl" />
        <div className="pointer-events-none absolute -bottom-24 -left-20 h-64 w-64 rounded-full bg-violet-500/20 blur-3xl" />
        <div className="relative flex items-center justify-between text-xs font-medium uppercase tracking-[0.18em] text-slate-300">
          <span className="flex items-center gap-2">
            <span className="h-2 w-2 animate-pulse rounded-full bg-amber-300 shadow-[0_0_14px_rgba(252,211,77,0.9)]" />
            {isVideoCall ? "Video call" : "Voice call"}
          </span>
          {isCaller && (
            <span className="flex items-center gap-1 normal-case tracking-normal text-slate-300">
              {deliveryAcknowledged ? <CheckCheck className="h-4 w-4" /> : <Check className="h-4 w-4" />}
              {deliveryAcknowledged ? "Delivered" : "Sending"}
            </span>
          )}
        </div>
        <div className="relative flex flex-1 flex-col items-center justify-center py-8 text-center">
          <div className="relative mb-6 flex h-28 w-28 items-center justify-center">
            <span className="absolute inset-0 animate-ping rounded-full bg-sky-400/15 [animation-duration:2.4s]" />
            <span className="absolute inset-3 rounded-full border border-sky-300/25" />
            <span className="relative flex h-20 w-20 items-center justify-center rounded-full bg-white/10 shadow-2xl shadow-sky-950/40 ring-1 ring-white/20 backdrop-blur-xl">
              {isVideoCall ? <Video className="h-8 w-8 text-sky-200" /> : <Phone className="h-8 w-8 text-sky-200" />}
            </span>
          </div>
          <h2 className="text-2xl font-semibold tracking-tight">Waiting for an answer</h2>
          <p className="mt-2 max-w-xs text-sm text-slate-300">
            The call is ringing. You can safely continue using MIS while you wait.
          </p>
        </div>
        <div className="relative flex items-center justify-center gap-3 border-t border-white/10 pt-5">
          {onMinimize && (
            <Button size="icon" variant="ghost" className="h-11 w-11 rounded-full text-slate-200 hover:bg-white/10 hover:text-white" onClick={onMinimize}>
            <Minimize2 aria-hidden="true" />
            </Button>
          )}
          <Button variant="destructive" className="h-11 rounded-full px-6" onClick={onEnd}>
            <PhoneOff />
            Cancel call
          </Button>
        </div>
      </div>
    );
  }

  return (
    <div className={`relative overflow-hidden bg-[#06111f] text-white ${modal ? "rounded-3xl" : "rounded-2xl"}`}>
      <div className="flex items-center justify-between border-b border-white/10 bg-white/[0.03] px-5 py-3 text-xs text-slate-300 backdrop-blur-xl">
        <span className="flex items-center gap-2 font-medium">
          <span className={`h-2 w-2 rounded-full ${status === "Connected" ? "bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]" : "bg-sky-400 animate-pulse"}`} />
          {isVideoCall ? "Video call" : "Voice call"}
        </span>
        <span className="flex items-center gap-2">
          {status}
        {isCaller && activeCall.status === "accepted" && (
          <span
            className="inline-flex items-center text-sky-400"
            title="Call accepted"
            aria-label="Call accepted"
          >
            <CheckCheck className="h-4 w-4" />
          </span>
        )}
        </span>
      </div>
      <div className={`relative p-2 ${isVideoCall ? (modal ? "h-[min(68vh,620px)] min-h-[360px]" : "h-[420px]") : (modal ? "min-h-[320px]" : "min-h-[220px]")}`}>
        {isVideoCall ? (
          <>
            <div className="relative h-full w-full overflow-hidden rounded-2xl bg-slate-900 shadow-inner">
              <video
                ref={remoteVideoRef}
                autoPlay
                playsInline
                className={`h-full w-full object-cover transition-opacity ${remoteMediaState.video ? "" : "opacity-0"}`}
              />
              {!remoteMediaState.video && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900 text-slate-300">
                  <VideoOff className="h-10 w-10" />
                  <span className="text-sm">Camera off</span>
                </div>
              )}
              {!remoteMediaState.audio && (
                <span className="absolute right-3 top-3 flex items-center gap-1.5 rounded-full bg-black/65 px-3 py-1.5 text-xs text-red-100 backdrop-blur-md">
                  <MicOff className="h-3.5 w-3.5" />
                  Muted
                </span>
              )}
            </div>
            <div className="pointer-events-none absolute inset-x-5 bottom-5 flex items-end justify-between">
              <span className="rounded-full bg-black/35 px-3 py-1 text-xs text-slate-200 backdrop-blur-md">Private call</span>
              <div className="pointer-events-auto relative h-28 w-40 overflow-hidden rounded-2xl border border-white/20 bg-slate-800 shadow-2xl sm:h-32 sm:w-44">
                <video
                  ref={localVideoRef}
                  autoPlay
                  muted
                  playsInline
                  onLoadedMetadata={(event) => void event.currentTarget.play().catch(() => undefined)}
                  className={`h-full w-full -scale-x-100 object-cover transition-opacity ${cameraEnabled ? "" : "opacity-0"}`}
                />
                {!cameraEnabled && (
                  <div className="absolute inset-0 flex items-center justify-center bg-slate-900 text-slate-300">
                    <VideoOff className="h-6 w-6" />
                  </div>
                )}
                {!micEnabled && (
                  <span className="absolute right-2 top-2 rounded-full bg-black/65 p-1.5 text-red-100" title="You are muted">
                    <MicOff className="h-3.5 w-3.5" />
                  </span>
                )}
                <span className="absolute bottom-2 left-2 rounded-full bg-black/55 px-2 py-1 text-[10px] text-white">
                  You
                </span>
              </div>
            </div>
          </>
        ) : (
          <>
            <audio
              ref={remoteAudioRef}
              autoPlay
              playsInline
              onLoadedMetadata={() => void playRemoteAudio()}
              onCanPlay={() => void playRemoteAudio()}
            />
            <div className="relative flex h-full min-h-[300px] flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#0d2140] via-[#111d3b] to-[#241844] text-slate-200">
              <span className="pointer-events-none absolute -left-12 top-4 h-40 w-40 rounded-full bg-sky-400/15 blur-3xl" />
              <span className="pointer-events-none absolute -bottom-16 -right-8 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl" />
              <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-white/10 shadow-2xl ring-1 ring-white/20">
                <Phone className="h-10 w-10 text-sky-200" />
              </span>
              <span className="relative mt-5 text-lg font-medium text-white">
                {status === "Connected" ? "Audio connected" : status}
              </span>
              <span className="relative mt-1 text-sm text-slate-400">
                {status === "Connected" ? "Your microphone is active" : "Preparing secure audio"}
              </span>
              {!remoteMediaState.audio && (
                <span className="relative mt-4 flex items-center gap-1.5 rounded-full bg-black/35 px-3 py-1.5 text-xs text-red-100">
                  <MicOff className="h-3.5 w-3.5" />
                  Participant muted
                </span>
              )}
              {audioPlaybackBlocked && (
                <Button
                  variant="ghost"
                  className="relative mt-5 rounded-full bg-white/10 text-white hover:bg-white/20"
                  onClick={() => void playRemoteAudio()}
                >
                  <Volume2 />
                  Enable speaker
                </Button>
              )}
            </div>
          </>
        )}
      </div>
      {error && (
        <Alert variant="destructive" className="mx-4 mb-3 border-red-300/20 bg-red-950/50 text-red-100">
          <AlertDescription className="flex items-center justify-between gap-3">
            <span>{error}</span>
            {status === "Unavailable" && (
              <Button size="sm" variant="outline" onClick={retryMedia}>
                Retry
              </Button>
            )}
          </AlertDescription>
        </Alert>
      )}
      <div className="flex items-center justify-center gap-3 border-t border-white/10 bg-black/20 px-4 py-4">
        <Button size="icon" variant="ghost" className="h-12 w-12 rounded-full bg-white/10 text-white hover:bg-white/20" onClick={toggleMicrophone}>
          {micEnabled ? <Mic /> : <MicOff />}
        </Button>
        {isVideoCall && (
          <Button size="icon" variant="ghost" className="h-12 w-12 rounded-full bg-white/10 text-white hover:bg-white/20" onClick={toggleCamera}>
            {cameraEnabled ? <Video /> : <VideoOff />}
          </Button>
        )}
        {onMinimize && (
          <Button
            size="icon"
            variant="ghost"
            className="h-12 w-12 rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={onMinimize}
            aria-label="Minimize call"
            title="Minimize call"
          >
            <Minimize2 aria-hidden="true" />
          </Button>
        )}
        <Button variant="destructive" className="h-12 rounded-full px-6" onClick={onEnd}><PhoneOff /> End call</Button>
      </div>
    </div>
  );
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null;
}

function isIceCandidateData(value: unknown): value is RTCIceCandidateInit {
  return isRecord(value) && typeof value.candidate === "string";
}

function isDirectMediaState(
  value: unknown,
): value is { kind: DirectMediaKind; enabled: boolean } {
  return (
    isRecord(value) &&
    (value.kind === "audio" || value.kind === "video") &&
    typeof value.enabled === "boolean"
  );
}
