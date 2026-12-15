import { useCallback, useEffect, useRef, useState } from "react";
import {
  CheckCheck,
  Mic,
  MicOff,
  Minimize2,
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
import type { CallMediaControls } from "./callTypes";

interface Props {
  activeCall: GroupCall;
  currentUserId: string;
  modal?: boolean;
  onMinimize?: () => void;
  onEnd: () => void;
  onMediaControlsChange?: (controls: CallMediaControls | null) => void;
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
  onMediaControlsChange,
}: Props) {
  const localVideoRef = useRef<HTMLVideoElement>(null);
  const remoteAudioRef = useRef<HTMLAudioElement>(null);
  const localStreamRef = useRef<MediaStream | null>(null);
  const sessionRef = useRef<GroupCallMediaSession | null>(null);
  const remoteAudioTracksRef = useRef(new Map<string, MediaStreamTrack>());
  const remoteProducerUsersRef = useRef(new Map<string, string>());
  const [remoteTiles, setRemoteTiles] = useState<RemoteTile[]>([]);
  const [remoteMediaStates, setRemoteMediaStates] = useState<
    Record<string, { audio: boolean; video: boolean }>
  >({});
  const [micEnabled, setMicEnabled] = useState(true);
  const [cameraEnabled, setCameraEnabled] = useState(activeCall.type === "video");
  const [mediaReady, setMediaReady] = useState(false);
  const [status, setStatus] = useState("Connecting");
  const [error, setError] = useState("");
  const [mediaRetryKey, setMediaRetryKey] = useState(0);
  const mediaRetryAttemptsRef = useRef(0);

  const isVideoCall = activeCall.type === "video";
  const isStarter = String(activeCall.startedBy?.id || "") === String(currentUserId);
  const joinedCount =
    activeCall.participants?.filter((participant) => participant.status === "joined").length || 0;
  const videoTileCount = remoteTiles.length + 1;
  const videoGridColumns =
    videoTileCount === 1
      ? "grid-cols-1"
      : videoTileCount === 2 || videoTileCount === 4
        ? "grid-cols-1 sm:grid-cols-2"
        : "grid-cols-1 sm:grid-cols-2 lg:grid-cols-3";

  const attachRemoteAudio = useCallback(() => {
    const audio = remoteAudioRef.current;
    if (!audio) return;
    audio.srcObject = new MediaStream(Array.from(remoteAudioTracksRef.current.values()));
    void audio.play().catch(() => undefined);
  }, []);

  const handleRemoteTrack = useCallback(
    (remote: GroupRemoteTrack) => {
      remoteProducerUsersRef.current.set(remote.producerId, remote.userId);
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

  const handleRemotePeerLeft = useCallback(
    (userId: string) => {
      for (const [producerId, ownerId] of remoteProducerUsersRef.current.entries()) {
        if (ownerId !== userId) continue;
        remoteProducerUsersRef.current.delete(producerId);
        remoteAudioTracksRef.current.delete(producerId);
      }
      setRemoteTiles((previous) => previous.filter((tile) => tile.userId !== userId));
      setRemoteMediaStates((previous) => {
        if (!(userId in previous)) return previous;
        const next = { ...previous };
        delete next[userId];
        return next;
      });
      attachRemoteAudio();
    },
    [attachRemoteAudio],
  );

  const handleRemoteMediaState = useCallback(
    ({ userId, kind, enabled }: { userId: string; kind: "audio" | "video"; enabled: boolean }) => {
      setRemoteMediaStates((previous) => ({
        ...previous,
        [userId]: {
          audio: previous[userId]?.audio ?? true,
          video: previous[userId]?.video ?? true,
          [kind]: enabled,
        },
      }));
    },
    [],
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
        setMediaReady(false);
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
        setMediaReady(true);
        if (localVideoRef.current) localVideoRef.current.srcObject = stream;
        setMicEnabled(stream.getAudioTracks().some((track) => track.enabled));
        setCameraEnabled(isVideoCall && stream.getVideoTracks().some((track) => track.enabled));

        session = new GroupCallMediaSession({
          onRemoteTrack: handleRemoteTrack,
          onRemoteProducerClosed: handleRemoteProducerClosed,
          onRemotePeerLeft: handleRemotePeerLeft,
          onRemoteMediaState: handleRemoteMediaState,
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
        void Promise.all([
          session.setMediaState("audio", stream.getAudioTracks().some((track) => track.enabled)),
          session.setMediaState("video", isVideoCall && stream.getVideoTracks().some((track) => track.enabled)),
        ]).catch(() => undefined);
      } catch (connectionError) {
        setMediaReady(false);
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
    const producerUsers = remoteProducerUsersRef.current;
    void initialize();
    return () => {
      disposed = true;
      if (retryTimer !== undefined) window.clearTimeout(retryTimer);
      sessionRef.current?.close();
      sessionRef.current = null;
      localStreamRef.current?.getTracks().forEach((track) => track.stop());
      localStreamRef.current = null;
      setMediaReady(false);
      audioTracks.clear();
      producerUsers.clear();
      setRemoteTiles([]);
      setRemoteMediaStates({});
    };
  }, [
    activeCall.id,
    handleRemoteMediaState,
    handleRemotePeerLeft,
    handleRemoteProducerClosed,
    handleRemoteTrack,
    isVideoCall,
    mediaRetryKey,
  ]);

  const toggleMicrophone = useCallback(() => {
    const track = localStreamRef.current?.getAudioTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setMicEnabled(track.enabled);
    void sessionRef.current?.setMediaState("audio", track.enabled).catch(() => undefined);
  }, []);

  const toggleCamera = useCallback(() => {
    const track = localStreamRef.current?.getVideoTracks()[0];
    if (!track) return;
    track.enabled = !track.enabled;
    setCameraEnabled(track.enabled);
    void sessionRef.current?.setMediaState("video", track.enabled).catch(() => undefined);
  }, []);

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
    return () => onMediaControlsChange?.(null);
  }, [cameraEnabled, mediaReady, micEnabled, onMediaControlsChange, toggleCamera, toggleMicrophone]);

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
        <GroupParticipantMuteStrip
          participants={activeCall.participants ?? []}
          currentUserId={currentUserId}
          currentUserAudioEnabled={micEnabled}
          remoteMediaStates={remoteMediaStates}
        />
        {isVideoCall ? (
          <div className={`grid min-h-[390px] ${videoGridColumns} gap-2 rounded-2xl bg-slate-900 p-2`}>
            {remoteTiles.map((tile) => {
              const participant = findParticipant(tile.userId);
              return (
                <RemoteVideoTile
                  key={tile.producerId}
                  tile={tile}
                  participant={participant?.user}
                  mediaState={remoteMediaStates[tile.userId]}
                />
              );
            })}
            <div className="relative aspect-video min-h-40 overflow-hidden rounded-xl bg-slate-800">
              <video
                ref={localVideoRef}
                autoPlay
                muted
                playsInline
                className={`h-full w-full -scale-x-100 object-cover transition-opacity ${cameraEnabled ? "" : "opacity-0"}`}
              />
              {!cameraEnabled && (
                <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900 text-slate-300">
                  <VideoOff className="h-8 w-8" />
                  <span className="text-xs">Camera off</span>
                </div>
              )}
              <span className="absolute bottom-2 left-2 rounded-full bg-black/50 px-2 py-1 text-[11px] text-white">
                You
              </span>
              {!micEnabled && (
                <span className="absolute right-2 top-2 rounded-full bg-black/60 p-1.5 text-red-200" title="You are muted">
                  <MicOff className="h-3.5 w-3.5" />
                </span>
              )}
            </div>
            {remoteTiles.length === 0 && (
              <div className="col-span-full flex min-h-40 items-center justify-center rounded-xl bg-white/5 text-sm text-slate-400">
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
            aria-label="Minimize call"
            title="Minimize call"
          >
            <Minimize2 aria-hidden="true" />
          </Button>
        )}
        <Button variant="destructive" className="h-12 shrink-0 rounded-full px-4 sm:px-6" onClick={onEnd}>
          <PhoneOff /> {isStarter ? "End call" : "Leave call"}
        </Button>
      </div>
    </div>
  );
}

function GroupParticipantMuteStrip({
  participants,
  currentUserId,
  currentUserAudioEnabled,
  remoteMediaStates,
}: {
  participants: GroupCall["participants"];
  currentUserId: string;
  currentUserAudioEnabled: boolean;
  remoteMediaStates: Record<string, { audio: boolean; video: boolean }>;
}) {
  const joinedParticipants = participants.filter((participant) => participant.status === "joined");
  if (joinedParticipants.length === 0) return null;

  return (
    <div
      className="mb-2 flex flex-wrap items-center gap-2 rounded-xl bg-black/25 px-3 py-2"
      aria-label="Call participants and microphone status"
    >
      {joinedParticipants.map((participant) => {
        const userId = String(participant.userId);
        const isCurrentUser = userId === String(currentUserId);
        const audioEnabled = isCurrentUser
          ? currentUserAudioEnabled
          : (remoteMediaStates[userId]?.audio ?? true);
        const name = participant.user?.name || (isCurrentUser ? "You" : "Participant");

        return (
          <span
            key={userId}
            className="inline-flex items-center gap-1.5 rounded-full bg-white/10 px-2.5 py-1 text-[11px] text-slate-200"
            title={`${name}: ${audioEnabled ? "microphone on" : "muted"}`}
          >
            <Avatar className="h-5 w-5">
              <AvatarImage src={participant.user?.profileImage || undefined} alt={name} />
              <AvatarFallback className="bg-white/20 text-[9px] text-white">
                {name.charAt(0)}
              </AvatarFallback>
            </Avatar>
            <span className="max-w-28 truncate">{name}</span>
            {audioEnabled ? (
              <Mic className="h-3.5 w-3.5 text-emerald-300" />
            ) : (
              <MicOff className="h-3.5 w-3.5 text-red-200" />
            )}
          </span>
        );
      })}
    </div>
  );
}

function RemoteVideoTile({
  tile,
  participant,
  mediaState,
}: {
  tile: RemoteTile;
  participant?: { name?: string; profileImage?: string | null } | null;
  mediaState?: { audio: boolean; video: boolean };
}) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const name = participant?.name || "Participant";
  const audioEnabled = mediaState?.audio ?? true;
  const videoEnabled = mediaState?.video ?? true;

  useEffect(() => {
    const videoElement = videoRef.current;
    if (videoElement) videoElement.srcObject = tile.stream;
    return () => {
      if (videoElement) videoElement.srcObject = null;
    };
  }, [tile.stream]);

  return (
    <div className="relative aspect-video min-h-40 overflow-hidden rounded-xl bg-slate-800">
      <video
        ref={videoRef}
        autoPlay
        playsInline
        className={`h-full w-full object-cover transition-opacity ${videoEnabled ? "" : "opacity-0"}`}
      />
      {!videoEnabled && (
        <div className="absolute inset-0 flex flex-col items-center justify-center gap-2 bg-slate-900 text-slate-300">
          <VideoOff className="h-8 w-8" />
          <span className="text-xs">Camera off</span>
        </div>
      )}
      {!audioEnabled && (
        <span className="absolute right-2 top-2 flex items-center gap-1 rounded-full bg-black/65 px-2 py-1 text-[11px] text-red-100">
          <MicOff className="h-3.5 w-3.5" />
          Muted
        </span>
      )}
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
