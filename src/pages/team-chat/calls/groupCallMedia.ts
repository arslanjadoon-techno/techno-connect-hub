import { Device, type types as MediasoupTypes } from "mediasoup-client";

type JsonObject = Record<string, unknown>;
type MediaKind = MediasoupTypes.MediaKind;
type Consumer = MediasoupTypes.Consumer;
type Producer = MediasoupTypes.Producer;
type Transport = MediasoupTypes.Transport;
type RtpCapabilities = MediasoupTypes.RtpCapabilities;
type RtpParameters = MediasoupTypes.RtpParameters;
type DtlsParameters = MediasoupTypes.DtlsParameters;
type IceParameters = MediasoupTypes.IceParameters;
type IceCandidate = MediasoupTypes.IceCandidate;
type SctpParameters = MediasoupTypes.SctpParameters;

export interface GroupCallIceServer {
  urls: string[];
  username?: string | null;
  credential?: string | null;
}

export const MAX_REMOTE_VIDEO_CONSUMERS = 9;

export interface GroupRemoteTrack {
  producerId: string;
  userId: string;
  kind: MediaKind;
  track: MediaStreamTrack;
}

export interface GroupCallMediaHandlers {
  onRemoteTrack: (track: GroupRemoteTrack) => void;
  onRemoteProducerClosed: (producerId: string) => void;
  onRemotePeerLeft: (userId: string) => void;
  onRemoteMediaState: (state: { userId: string; kind: MediaKind; enabled: boolean }) => void;
  onStatus: (status: string) => void;
  onError: (error: Error) => void;
}

interface JoinedMessage {
  type: "joined";
  roomId: string;
  callId: string;
  rtpCapabilities: RtpCapabilities;
  existingProducers: RemoteProducer[];
}

interface RemoteProducer {
  producerId: string;
  userId: string;
  kind: MediaKind;
}

interface ServerTransportParameters {
  id: string;
  iceParameters: IceParameters;
  iceCandidates: IceCandidate[];
  dtlsParameters: DtlsParameters;
  sctpParameters?: SctpParameters;
}

interface ServerConsumerParameters {
  id: string;
  producerId: string;
  kind: MediaKind;
  rtpParameters: RtpParameters;
}

interface PendingResponse {
  resolve: (value: unknown) => void;
  reject: (error: Error) => void;
  timeout: number;
}

interface PendingJoin {
  resolve: (value: JoinedMessage) => void;
  reject: (error: Error) => void;
}

export class GroupCallMediaSession {
  private socket: WebSocket | null = null;
  private device: Device | null = null;
  private sendTransport: Transport | null = null;
  private receiveTransport: Transport | null = null;
  private readonly producers = new Map<string, Producer>();
  private readonly consumers = new Map<string, Consumer>();
  private readonly consumingProducerIds = new Set<string>();
  private readonly consumerRetryAttempts = new Map<string, number>();
  private readonly consumerRetryTimers = new Map<string, number>();
  private readonly pendingProducers = new Map<string, RemoteProducer>();
  private readonly pendingResponses = new Map<string, PendingResponse>();
  private pendingJoin: PendingJoin | null = null;
  private requestSequence = 0;
  private remoteVideoCount = 0;
  private closed = false;
  private iceServers: RTCIceServer[] = [];

  constructor(private readonly handlers: GroupCallMediaHandlers) {}

  async connect(
    serverUrl: string,
    token: string,
    localStream: MediaStream,
    iceServers: GroupCallIceServer[] = [],
  ): Promise<void> {
    if (!serverUrl || !token) throw new Error("The group-call media configuration is incomplete.");

    this.closed = false;
    this.iceServers = iceServers.map((server) => ({
      urls: server.urls,
      ...(server.username ? { username: server.username } : {}),
      ...(server.credential ? { credential: server.credential } : {}),
    }));
    this.handlers.onStatus("Connecting");
    const joined = await this.open(serverUrl, token);
    if (this.closed) return;

    const device = new Device();
    await device.load({ routerRtpCapabilities: joined.rtpCapabilities });
    this.device = device;

    const [sendTransport, receiveTransport] = await Promise.all([
      this.createTransport("send"),
      this.createTransport("recv"),
    ]);
    this.sendTransport = sendTransport;
    this.receiveTransport = receiveTransport;

    await this.produceLocalTracks(localStream);
    for (const producer of joined.existingProducers) {
      this.pendingProducers.set(producer.producerId, producer);
    }
    await this.consumePendingProducers();
    this.handlers.onStatus("Connected");
  }

  close(): void {
    if (this.closed) return;
    this.closed = true;

    this.rejectPendingResponses(new Error("The group-call media session was closed."));
    this.pendingJoin?.reject(new Error("The group-call media session was closed."));
    this.pendingJoin = null;

    for (const consumer of this.consumers.values()) consumer.close();
    for (const producer of this.producers.values()) producer.close();
    this.consumers.clear();
    this.producers.clear();
    this.sendTransport?.close();
    this.receiveTransport?.close();
    this.sendTransport = null;
    this.receiveTransport = null;
    for (const timer of this.consumerRetryTimers.values()) window.clearTimeout(timer);
    this.consumerRetryTimers.clear();
    this.consumerRetryAttempts.clear();
    this.pendingProducers.clear();
    this.consumingProducerIds.clear();

    if (
      this.socket &&
      (this.socket.readyState === WebSocket.OPEN || this.socket.readyState === WebSocket.CONNECTING)
    ) {
      this.socket.close(1000, "left");
    }
    this.socket = null;
  }

  private async open(serverUrl: string, token: string): Promise<JoinedMessage> {
    const socket = new WebSocket(serverUrl);
    this.socket = socket;

    return new Promise<JoinedMessage>((resolve, reject) => {
      this.pendingJoin = { resolve, reject };
      socket.onopen = () => {
        this.send({ type: "join", token });
      };
      socket.onmessage = (event) => this.handleMessage(event.data);
      socket.onerror = () => {
        if (this.closed) return;
        const error = new Error("The group-call media server could not be reached.");
        this.pendingJoin?.reject(error);
        this.handlers.onError(error);
      };
      socket.onclose = (event: CloseEvent) => {
        if (this.socket !== socket || this.closed) return;
        this.socket = null;
        const reason = Array.from(event.reason, (character) => {
          const code = character.charCodeAt(0);
          return code < 32 || code === 127 ? " " : character;
        })
          .join("")
          .trim()
          .slice(0, 120);
        const details = [
          "code " + event.code,
          event.wasClean ? "clean close" : "unclean close",
          reason ? "reason: " + reason : "",
        ]
          .filter(Boolean)
          .join(", ");
        const error = new Error("The group-call media connection closed (" + details + ").");
        this.rejectPendingResponses(error);
        this.pendingJoin?.reject(error);
        this.pendingJoin = null;
        this.handlers.onStatus("Disconnected");
        this.handlers.onError(error);
      };
    });
  }

  private handleMessage(raw: unknown): void {
    let message: JsonObject;
    try {
      message = JSON.parse(String(raw)) as JsonObject;
    } catch {
      this.handlers.onError(new Error("The media server returned an invalid message."));
      return;
    }

    if (message.type === "joined") {
      this.pendingJoin?.resolve(message as unknown as JoinedMessage);
      this.pendingJoin = null;
      return;
    }

    if (message.type === "response") {
      const requestId = typeof message.requestId === "string" ? message.requestId : "";
      const pending = this.pendingResponses.get(requestId);
      if (!pending) return;
      this.pendingResponses.delete(requestId);
      window.clearTimeout(pending.timeout);
      if (message.ok === true) pending.resolve(message.data);
      else pending.reject(new Error(String(message.error || "Media server request failed.")));
      return;
    }

    if (message.type === "new-producer") {
      const producerId = stringValue(message.producerId);
      const userId = stringValue(message.userId);
      const kind = mediaKind(message.kind);
      if (producerId && userId && kind) {
        const producer = { producerId, userId, kind };
        this.pendingProducers.set(producerId, producer);
        void this.consumePendingProducers();
      }
      return;
    }

    if (message.type === "producer-closed") {
      const producerId = stringValue(message.producerId);
      if (producerId) this.closeConsumerForProducer(producerId);
      return;
    }

    if (message.type === "peer-left") {
      const userId = stringValue(message.userId);
      if (userId) this.handlers.onRemotePeerLeft(userId);
      return;
    }

    if (message.type === "media-state") {
      const userId = stringValue(message.userId);
      const kind = mediaKind(message.kind);
      if (userId && kind && typeof message.enabled === "boolean") {
        this.handlers.onRemoteMediaState({ userId, kind, enabled: message.enabled });
      }
    }
  }

  private async createTransport(direction: "send" | "recv"): Promise<Transport> {
    const device = this.device;
    if (!device) throw new Error("The media device has not loaded.");

    const parameters = await this.request<ServerTransportParameters>("create-transport", {
      direction,
    });
    const transport =
      direction === "send"
        ? device.createSendTransport({ ...parameters, iceServers: this.iceServers })
        : device.createRecvTransport({ ...parameters, iceServers: this.iceServers });

    transport.on("connect", ({ dtlsParameters }, callback, errback) => {
      void this.request("connect-transport", {
        transportId: transport.id,
        dtlsParameters,
      })
        .then(() => callback())
        .catch((error: unknown) => errback(toError(error)));
    });
    transport.on("connectionstatechange", (state) => {
      if (state === "failed" || state === "disconnected") this.handlers.onStatus("Reconnecting");
      if (state === "connected") this.handlers.onStatus("Connected");
    });

    if (direction === "send") {
      transport.on("produce", ({ kind, rtpParameters, appData }, callback, errback) => {
        void this.request<{ id: string }>("produce", {
          transportId: transport.id,
          kind,
          rtpParameters,
          appData,
        })
          .then(({ id }) => callback({ id }))
          .catch((error: unknown) => errback(toError(error)));
      });
    }

    return transport;
  }

  private async produceLocalTracks(localStream: MediaStream): Promise<void> {
    if (!this.sendTransport) throw new Error("The send transport is unavailable.");

    for (const track of localStream.getTracks()) {
      const producer = await this.sendTransport.produce({
        track,
        appData: { source: track.kind },
      });
      this.producers.set(producer.id, producer);
      producer.on("trackended", () => {
        void this.request("close-producer", { producerId: producer.id }).catch(() => undefined);
      });
    }
  }

  private async consumePendingProducers(): Promise<void> {
    if (!this.receiveTransport || !this.device) return;

    for (const producer of this.pendingProducers.values()) {
      if (this.consumingProducerIds.has(producer.producerId)) continue;
      if (producer.kind === "video" && this.remoteVideoCount >= MAX_REMOTE_VIDEO_CONSUMERS)
        continue;
      this.clearConsumerRetry(producer.producerId);
      this.consumingProducerIds.add(producer.producerId);
      try {
        await this.consumeProducer(producer);
        if (this.consumers.has(producer.producerId)) {
          this.pendingProducers.delete(producer.producerId);
          this.consumerRetryAttempts.delete(producer.producerId);
        }
      } catch (error) {
        if (this.pendingProducers.has(producer.producerId)) {
          const consumer = this.consumers.get(producer.producerId);
          if (consumer) this.removeConsumer(producer.producerId, consumer);
          this.handlers.onError(toError(error));
          this.scheduleConsumerRetry(producer);
        }
      } finally {
        this.consumingProducerIds.delete(producer.producerId);
      }
    }
  }

  private async consumeProducer(producer: RemoteProducer): Promise<void> {
    const receiveTransport = this.receiveTransport;
    const device = this.device;
    if (!receiveTransport || !device) return;

    const parameters = await this.request<ServerConsumerParameters>("consume", {
      transportId: receiveTransport.id,
      producerId: producer.producerId,
      rtpCapabilities: device.rtpCapabilities,
    });
    if (!this.pendingProducers.has(producer.producerId)) return;

    const consumer = await receiveTransport.consume({
      id: parameters.id,
      producerId: parameters.producerId,
      kind: parameters.kind,
      rtpParameters: parameters.rtpParameters,
    });
    if (!this.pendingProducers.has(producer.producerId)) {
      consumer.close();
      return;
    }

    this.consumers.set(producer.producerId, consumer);
    if (producer.kind === "video") this.remoteVideoCount += 1;
    consumer.on("trackended", () => {
      if (this.consumers.get(producer.producerId) === consumer)
        this.closeConsumerForProducer(producer.producerId);
    });
    consumer.on("transportclose", () => {
      if (this.consumers.get(producer.producerId) === consumer)
        this.closeConsumerForProducer(producer.producerId);
    });
    this.handlers.onRemoteTrack({
      producerId: producer.producerId,
      userId: producer.userId,
      kind: producer.kind,
      track: consumer.track,
    });
    await this.request("resume", { consumerId: consumer.id });
  }

  private scheduleConsumerRetry(producer: RemoteProducer): void {
    const producerId = producer.producerId;
    if (
      this.closed ||
      this.socket?.readyState !== WebSocket.OPEN ||
      this.consumerRetryTimers.has(producerId)
    )
      return;

    const attempt = this.consumerRetryAttempts.get(producerId) ?? 0;
    if (attempt >= 3) {
      this.handlers.onStatus("Unavailable");
      return;
    }

    this.consumerRetryAttempts.set(producerId, attempt + 1);
    const timer = window.setTimeout(
      () => {
        this.consumerRetryTimers.delete(producerId);
        void this.consumePendingProducers();
      },
      Math.min(1_000 * 2 ** attempt, 4_000),
    );
    this.consumerRetryTimers.set(producerId, timer);
  }

  private clearConsumerRetry(producerId: string): void {
    const timer = this.consumerRetryTimers.get(producerId);
    if (timer !== undefined) window.clearTimeout(timer);
    this.consumerRetryTimers.delete(producerId);
  }

  private removeConsumer(producerId: string, consumer: Consumer): void {
    this.consumers.delete(producerId);
    if (consumer.kind === "video") this.remoteVideoCount = Math.max(0, this.remoteVideoCount - 1);
    consumer.close();
    this.handlers.onRemoteProducerClosed(producerId);
  }

  private closeConsumerForProducer(producerId: string): void {
    if (this.closed) return;
    const consumer = this.consumers.get(producerId);
    this.pendingProducers.delete(producerId);
    this.clearConsumerRetry(producerId);
    this.consumerRetryAttempts.delete(producerId);
    if (!consumer) return;
    this.removeConsumer(producerId, consumer);
    void this.consumePendingProducers();
  }

  private rejectPendingResponses(error: Error): void {
    for (const pending of this.pendingResponses.values()) {
      window.clearTimeout(pending.timeout);
      pending.reject(error);
    }
    this.pendingResponses.clear();
  }

  private request<T>(type: string, payload: JsonObject): Promise<T> {
    if (!this.socket || this.socket.readyState !== WebSocket.OPEN)
      return Promise.reject(new Error("The group-call media connection is not ready."));

    const requestId = `${Date.now()}-${++this.requestSequence}`;
    return new Promise<T>((resolve, reject) => {
      const timeout = window.setTimeout(() => {
        this.pendingResponses.delete(requestId);
        reject(new Error(`Media server request timed out: ${type}`));
      }, 15_000);
      this.pendingResponses.set(requestId, {
        resolve: (value) => resolve(value as T),
        reject,
        timeout,
      });
      this.send({ type, requestId, ...payload });
    });
  }

  setMediaState(kind: MediaKind, enabled: boolean): Promise<unknown> {
    return this.request("media-state", { kind, enabled });
  }

  private send(message: JsonObject): void {
    if (this.socket?.readyState === WebSocket.OPEN) this.socket.send(JSON.stringify(message));
  }
}

function mediaKind(value: unknown): MediaKind | null {
  return value === "audio" || value === "video" ? value : null;
}

function stringValue(value: unknown): string {
  return typeof value === "string" ? value : "";
}

function toError(error: unknown): Error {
  return error instanceof Error ? error : new Error("Group-call media request failed.");
}
