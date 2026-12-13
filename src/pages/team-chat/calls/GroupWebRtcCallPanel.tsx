import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCheck,
  Mic,
  MicOff,
  MonitorDown,
  PhoneOff,
  UsersRound,
  Video,
  VideoOff,
} from "lucide-react";
import { Alert, AlertDescription } from "@/components/ui/alert";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { getGroupCallJoinDetails, type GroupCall } from "@/services/Team-chat/groupCall.service";
import { GroupCallMediaSession, type GroupRemoteTrack } from "./groupCallMedia";

interface Props {
  activeCall: GroupCall;
  currentUserId: string;
  modal?: boolean;
  onMinimize?: () => void;
  onEnd: () => void;
}

interface RemoteTile {
  producerId: string;
  userId: string;
  track: MediaStreamTrack;
  stream: MediaStream;
}

export default function GroupWebRtcCallPanel({
  activeCall,
  currentUserId,
  modal = false,
  onMinimize,
  onEnd,
}: Props) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<GroupCallMediaSession | null>(null);
  const remoteAudioTracksRef = useRef(new Map<string, MediaStreamTrack>());
  const [remoteTiles, setRemoteTiles] = useState<RemoteTile[]>([]);
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(activeCall.type === "video");
  const [status, setStatus] = useState("Connecting");
  const [error, setError] = useState("");
  const [mediaRetryKey, setMediaRetryKey] = useState(0);
  const mediaRetryAttemptsRef = useRef(0);

  const isVideoCall = activeCall.type === "video";
  const isStarter = String(activeCall.startedBy?.id || "") === String(currentUserId);
  const joinedCount =
    activeCall.participants?.filter((participant) => participant.status === "joined").length || 0;

  const attachRemoteAudio = useCallback(() => {
    const audio = remoteAudioRef.current;
    if (!audio) return;
    audio.srcObject = new MediaStream(Array.from(remoteAudioTracksRef.current.values()));
    void audio.play().catch(() => undefined);
  }, []);

  const handleRemoteTrack = useCallback(
    (remote: GroupRemoteTrack) => {
      if (remote.kind === "audio") {
        remoteAudioTracksRef.current.set(remote.producerId, remote.track);
        attachRemoteAudio();
        return;
      }
      setRemoteTiles((previous) => [
        ...previous.filter((tile) => tile.producerId !== remote.producerId),
        {
          producerId: remote.producerId,
          userId: remote.userId,
          track: remote.track,
          stream: new MediaStream([remote.track]),
        },
      ]);
    },
    [attachRemoteAudio],
  );

  const handleRemoteProducerClosed = useCallback(
    (producerId: string) => {
      remoteAudioTracksRef.current.delete(producerId);
      setRemoteTiles((previous) => previous.filter((tile) => tile.producerId !== producerId));
      attachRemoteAudio();
    },
    [attachRemoteAudio],
  );

  useEffect(() => {
    let disposed = false;
    let retryTimer: number | undefined;

    const scheduleMediaRetry = (message: string) => {
      if (disposed || retryTimer !== undefined) return;
      const attempt = mediaRetryAttemptsRef.current + 1;
      if (attempt > 3) {
        setStatus("Unavailable");
        setError(message);
        return;
      }

      mediaRetryAttemptsRef.current = attempt;
      setStatus("Reconnecting");
      setError(`${message} Retrying media connection...`);
      retryTimer = window.setTimeout(() => {
        retryTimer = undefined;
        if (!disposed) setMediaRetryKey((value) => value + 1);
      }, Math.min(1_000 * 2 ** (attempt - 1), 8_000));
    };

    const initialize = async () => {
      let session: GroupCallMediaSession | null = null;
      let stream: MediaStream | null = null;
      try {
        setStatus("Preparing secure media");
        setError("");
        const details = await getGroupCallJoinDetails(activeCall.id);
        if (details.provider !== "mediasoup_sfu" || !details.serverUrl || !details.token) {
          throw new Error("This group-call media provider is not available in the frontend.");
        }
        if (!navigator.mediaDevices?.getUserMedia)
          throw new Error("This browser does not support microphone access.");

        stream = await navigator.mediaDevices.getUserMedia({
          audio: { autoGainControl: true, echoCancellation: true, noiseSuppression: true },
          video: isVideoCall
            ? { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: "user" }
            : false,
        });
        if (disposed) {
          stream.getTracks().forEach((track) => track.stop());
          return;
        }

        localStreamRef.current = stream;
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        setMicEnabled(stream.getAudioTracks().some((track) => track.enabled));
        setCameraEnabled(isVideoCall && stream.getVideoTracks().some((track) => track.enabled));

        session = new GroupCallMediaSession({
          onRemoteTrack: handleRemoteTrack,
          onRemoteProducerClosed: handleRemoteProducerClosed,
          onStatus: (nextStatus) => {
            if (disposed) return;
            if (nextStatus === "Connected") {
              mediaRetryAttemptsRef.current = 0;
              setStatus(nextStatus);
              return;
            }
            if (nextStatus === "Reconnecting" || nextStatus === "Disconnected") {
              scheduleMediaRetry("The group-call media connection was interrupted.");
              return;
            }
            setStatus(nextStatus);
          },
          onError: (mediaError) => {
            if (!disposed) setError(mediaError.message);
          },
        });
        sessionRef.current = session;
        await session.connect(details.serverUrl, details.token, stream, details.iceServers ?? []);
      } catch (connectionError) {
        session?.close();
        if (sessionRef.current === session) sessionRef.current = null;
        if (stream && localStreamRef.current === stream) {
          stream.getTracks().forEach((track) => track.stop());
          localStreamRef.current = null;
        }
        if (!disposed) {
          setStatus("Unavailable");
          setError(
            connectionError instanceof Error
              ? connectionError.message
              : "Unable to connect to the group-call media server.",
          );
        }
      }
    };

    const audioTracks = remoteAudioTracksRef.current;
    void initialize();
    return () => {
      disposed = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      sessionRef.current?.close();
      sessionRef.current = null;
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      audioTracks.clear();
      setRemoteTiles([]);
    };
  }, [activeCall.id, handleRemoteProducerClosed, handleRemoteTrack, isVideoCall, mediaRetryKey]);

  const toggleMicrophone = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicEnabled(track.enabled);
  }, []);

  const toggleCamera = useCallback(() => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCameraEnabled(track.enabled);
  }, []);

  const retryMedia = useCallback(() => {
    mediaRetryAttemptsRef.current = 0;
    setError("");
    setStatus("Retrying media");
    setMediaRetryKey((value) => value + 1);
  }, []);

  const findParticipant = (userId: string) =>
    activeCall.participants?.find((participant) => String(participant.userId) === String(userId));

  return (
    <div
      className={`relative overflow-hidden bg-[#06111f] text-white ${modal ? "rounded-3xl" : "rounded-2xl"}`}
    >
      <div className="flex items-center justify-between gap-3 border-b border-white/10 bg-white/[0.03] px-3 py-3 text-xs text-slate-300 backdrop-blur-xl sm:px-5">
        <span className="flex items-center gap-2 font-medium">
          <span
            className={`h-2 w-2 rounded-full ${
              status === "Connected"
                ? "bg-emerald-400 shadow-[0_0_12px_rgba(52,211,153,0.9)]"
                : "animate-pulse bg-sky-400"
            }`}
          />
          {isVideoCall ? "Group video call" : "Group voice call"}
        </span>
        <span className="flex items-center gap-2">
          {joinedCount}/{activeCall.maxParticipants || 100} joined
          {isStarter && <CheckCheck className="h-4 w-4 text-sky-400" />}
        </span>
      </div>

      <div className={`relative p-1.5 sm:p-2 ${modal ? "min-h-[430px]" : "min-h-[340px]"}`}>
        <audio ref={remoteAudioRef} autoPlay playsInline />
        {isVideoCall ? (
          <div className="grid min-h-[390px] grid-cols-2 gap-2 rounded-2xl bg-slate-900 p-2 sm:grid-cols-3">
            {remoteTiles.map((tile) => {
              const participant = findParticipant(tile.userId);
              return (
                <RemoteVideoTile
                  key={tile.producerId}
                  tile={tile}
                  participant={participant?.user}
                />
              );
            })}
            <div className="relative min-h-40 overflow-hidden rounded-xl bg-slate-800">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className="h-full min-h-40 w-full object-cover"
              />
              <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2 py-1 text-[11px] text-white">
                You
              </span>
            </div>
            {remoteTiles.length === 0 && (
              <div className="col-span-2 flex min-h-40 items-center justify-center rounded-xl bg-white/5 text-sm text-slate-400 sm:col-span-3">
                Waiting for other participants…
              </div>
            )}
          </div>
        ) : (
          <div className="relative flex min-h-[330px] flex-col items-center justify-center overflow-hidden rounded-2xl bg-gradient-to-br from-[#0d2140] via-[#111d3b] to-[#241844] text-slate-200">
            <span className="pointer-events-none absolute -left-12 top-4 h-40 w-40 rounded-full bg-sky-400/15 blur-3xl" />
            <span className="pointer-events-none absolute -bottom-16 -right-8 h-48 w-48 rounded-full bg-violet-500/15 blur-3xl" />
            <span className="relative flex h-24 w-24 items-center justify-center rounded-full bg-white/10 shadow-2xl ring-1 ring-white/20">
              <UsersRound className="h-10 w-10 text-sky-200" />
            </span>
            <span className="relative mt-5 text-lg font-medium text-white">
              {status === "Connected" ? "Group audio connected" : status}
            </span>
            <span className="relative mt-1 text-sm text-slate-400">
              {joinedCount > 1 ? `${joinedCount} people are connected` : "Waiting for participants"}
            </span>
          </div>
        )}
      </div>

      {error && (
        <Alert
          variant="destructive"
          className="mx-4 mb-3 border-red-300/20 bg-red-950/50 text-red-100"
        >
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

      <div className="flex flex-wrap items-center justify-center gap-2 border-t border-white/10 bg-black/20 px-3 py-3 sm:gap-3 sm:px-4 sm:py-4">
        <Button
          size="icon"
          variant="ghost"
          className="h-12 w-12 shrink-0 rounded-full bg-white/10 text-white hover:bg-white/20"
          onClick={toggleMicrophone}
        >
          {micEnabled ? <Mic /> : <MicOff />}
        </Button>
        {isVideoCall && (
          <Button
            size="icon"
            variant="ghost"
            className="h-12 w-12 shrink-0 rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={toggleCamera}
          >
            {cameraEnabled ? <Video /> : <VideoOff />}
          </Button>
        )}
        {onMinimize && (
          <Button
            size="icon"
            variant="ghost"
            className="h-12 w-12 shrink-0 rounded-full bg-white/10 text-white hover:bg-white/20"
            onClick={onMinimize}
          >
            <MonitorDown />
          </Button>
        )}
        <Button variant="destructive" className="h-12 shrink-0 rounded-full px-4 sm:px-6" onClick={onEnd}>
          <PhoneOff /> {isStarter ? "End call" : "Leave call"}
        </Button>
      </div>
    </div>
  );
}

function RemoteVideoTile({
  tile,
  participant,
}: {
  tile: RemoteTile;
  participant?: { name?: string; profileImage?: string | null } | null;
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const name = participant?.name || "Participant";

  useEffect(() => {
    const videoElement = videoRef.current;
    if (videoElement) videoElement.srcObject = tile.stream;
    return () => {
      if (videoElement) videoElement.srcObject = null;
    };
  }, [tile.stream]);

  return (
    <div className="relative min-h-40 overflow-hidden rounded-xl bg-slate-800">
      <video ref={videoRef} autoPlay playsInline className="h-full min-h-40 w-full object-cover" />
      <div className="absolute bottom-2 left-2 flex items-center gap-2 rounded-full bg-black/50 px-2 py-1 text-[11px] text-white">
        <Avatar className="h-5 w-5">
          <AvatarImage src={participant?.profileImage || undefined} alt={name} />
          <AvatarFallback className="bg-white/20 text-[9px] text-white">
            {name.charAt(0)}
          </AvatarFallback>
        </Avatar>
        {name}
      </div>
    </div>
  );
}
