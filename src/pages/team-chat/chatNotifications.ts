const NOTIFICATIONS_ENABLED_KEY = "chat_notifications_enabled";
const DESKTOP_NOTIFICATION_CLAIM_TTL_MS = 7 * 24 * 60 * 60 * 1000;
const MAX_DESKTOP_NOTIFICATION_CLAIMS = 2000;
let notificationAudioContext: AudioContext | null = null;

export type ChatNotificationOptions = {
  title?: string;
  body?: string;
  icon?: string;
  tag?: string;
  dedupeKey?: string;
  onClick?: () => void;
  url?: string;
  preserveCall?: boolean;
  requireInteraction?: boolean;
};

export const CHAT_IN_APP_NOTIFICATION_EVENT = "chat:in-app-notification";

const hasNotificationApi = () => typeof window !== "undefined" && "Notification" in window;

const getNotificationServiceWorker = async (): Promise<ServiceWorkerRegistration | null> => {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator)) return null;

  try {
    const existingRegistration = await navigator.serviceWorker.getRegistration("/");
    if (existingRegistration) return existingRegistration;

    let timeoutId: number | undefined;
    const timeout = new Promise<null>((resolve) => {
      timeoutId = window.setTimeout(() => resolve(null), 1500);
    });

    try {
      return await Promise.race([navigator.serviceWorker.ready, timeout]);
    } finally {
      if (timeoutId !== undefined) window.clearTimeout(timeoutId);
    }
  } catch (error) {
    console.warn("[Chat notifications] Could not access service worker", error);
    return null;
  }
};

/** Presence policy shared by Chat and the root MIS notification listener. */
export const isChatDoNotDisturb = (): boolean => {
  if (typeof window === "undefined") return false;

  try {
    const presence = String(window.localStorage.getItem("chat_presence") || "")
      .trim()
      .toLowerCase();
    return presence === "dnd" || presence === "do not disturb" || presence === "do_not_disturb";
  } catch {
    return false;
  }
};

const claimDesktopNotification = (dedupeKey?: string): boolean => {
  if (!dedupeKey || typeof window === "undefined") return true;

  const storageKey = "chat:desktop-notification-claims";
  const now = Date.now();
  try {
    const stored = JSON.parse(window.localStorage.getItem(storageKey) || "{}") as Record<
      string,
      number
    >;
    const claims = Object.fromEntries(
      Object.entries(stored)
        .filter(([, timestamp]) => now - Number(timestamp) < DESKTOP_NOTIFICATION_CLAIM_TTL_MS)
        .sort(([, left], [, right]) => Number(right) - Number(left))
        .slice(0, MAX_DESKTOP_NOTIFICATION_CLAIMS),
    ) as Record<string, number>;
    // This covers duplicate SignalR connections, reconnect retries, and
    // multiple MIS tabs for the same stable notification ID.
    if (
      Number.isFinite(claims[dedupeKey]) &&
      now - claims[dedupeKey] < DESKTOP_NOTIFICATION_CLAIM_TTL_MS
    ) {
      return false;
    }
    claims[dedupeKey] = now;
    window.localStorage.setItem(storageKey, JSON.stringify(claims));
  } catch {
    // Browser storage can be disabled; the notification API remains usable.
  }
  return true;
};

export const areChatNotificationsEnabled = () => {
  if (!hasNotificationApi()) return false;

  try {
    const stored = window.localStorage.getItem(NOTIFICATIONS_ENABLED_KEY);
    // If the user has never set an app preference, follow the browser permission.
    // An explicit "false" remains respected as an intentional opt-out.
    if (stored === null) return Notification.permission === "granted";
    return stored === "true";
  } catch (error) {
    console.warn("[Chat notifications] Could not read notification preference", error);
    return Notification.permission === "granted";
  }
};

export const setChatNotificationsEnabled = (enabled: boolean) => {
  try {
    window.localStorage.setItem(NOTIFICATIONS_ENABLED_KEY, enabled ? "true" : "false");
  } catch (error) {
    console.warn("[Chat notifications] Could not save notification preference", error);
  }
};

export const getChatReactionDedupeKey = ({
  eventKey,
  chatId,
  messageId,
  actorName,
}: {
  eventKey?: string;
  chatId: string;
  messageId: string;
  actorName: string;
}): string =>
  eventKey
    ? `chat-reaction-event:${eventKey}`
    : `chat-reaction:${JSON.stringify([chatId, messageId, actorName.trim().toLowerCase()])}`;

type ChatMessageNotificationMarker = {
  systemEventType?: unknown;
  system_event_type?: unknown;
  clientMessageId?: unknown;
  client_message_id?: unknown;
  metadata?: {
    systemEventType?: unknown;
    system_event_type?: unknown;
  } | null;
};

export const isOtpApprovalMessage = (
  message: ChatMessageNotificationMarker | null | undefined,
): boolean => {
  const systemEventType = String(
    message?.systemEventType ??
      message?.system_event_type ??
      message?.metadata?.systemEventType ??
      message?.metadata?.system_event_type ??
      "",
  )
    .trim()
    .toLowerCase();
  const clientMessageId = String(message?.clientMessageId ?? message?.client_message_id ?? "")
    .trim()
    .toLowerCase();

  return systemEventType === "otp_approval" || clientMessageId.startsWith("otp-decision:");
};

export const requestChatNotificationPermission = async () => {
  if (!hasNotificationApi()) return "unsupported";

  if (Notification.permission === "granted") {
    setChatNotificationsEnabled(true);
    return "granted";
  }

  if (Notification.permission === "denied") return "denied";

  const permission = await Notification.requestPermission();
  setChatNotificationsEnabled(permission === "granted");
  return permission;
};

export const getNotificationSupport = () => {
  if (!hasNotificationApi()) return "unsupported";
  if (Notification.permission === "denied") return "denied";
  if (Notification.permission === "granted") return "granted";
  return "default";
};

const createWindowNotification = ({
  title,
  body,
  icon,
  tag,
  onClick,
  url,
  preserveCall,
  requireInteraction,
}: ChatNotificationOptions) => {
  try {
    const notification = new Notification(title || "New message", {
      body: body || "",
      icon: icon || undefined,
      tag: tag || undefined,
      renotify: true,
      requireInteraction: Boolean(requireInteraction),
      data: { url: url || "/", preserveCall: Boolean(preserveCall) },
      silent: false,
    } as NotificationOptions);

    notification.onclick = () => {
      try {
        window.focus();
      } catch {
        // Some browser privacy settings can reject focus from a notification.
      }

      try {
        if (onClick) onClick();
        else if (url) {
          // Keep notification clicks inside the SPA when the service worker
          // is unavailable and the browser creates a page-owned notification.
          window.dispatchEvent(
            new CustomEvent("chat-notification-click", {
              detail: { url },
            }),
          );
        }
      } finally {
        notification.close();
      }
    };

    notification.onerror = (event) => {
      console.error("[Chat notifications] Browser notification error", event);
    };
    return notification;
  } catch (error) {
    console.error("[Chat notifications] Failed to create desktop notification", error);
    return null;
  }
};

export const showChatNotification = ({
  title,
  body,
  icon,
  tag,
  dedupeKey,
  onClick,
  url,
  preserveCall = false,
  requireInteraction = false,
}: ChatNotificationOptions) => {
  if (!hasNotificationApi()) {
    console.warn("[Chat notifications] Skipped: Notification API is unsupported");
    return null;
  }
  if (Notification.permission !== "granted") {
    console.warn("[Chat notifications] Skipped: browser permission is", Notification.permission);
    return null;
  }
  if (!areChatNotificationsEnabled()) {
    console.warn(
      "[Chat notifications] Skipped: app preference is disabled. Set chat_notifications_enabled=true or enable it in chat settings.",
    );
    return null;
  }
  if (isChatDoNotDisturb()) {
    return null;
  }
  if (!claimDesktopNotification(dedupeKey)) return null;

  if (!document.hidden && document.hasFocus()) {
    window.dispatchEvent(
      new CustomEvent(CHAT_IN_APP_NOTIFICATION_EVENT, {
        detail: {
          title,
          body,
          icon,
          tag,
          dedupeKey,
          onClick,
          url,
          preserveCall,
          requireInteraction,
        },
      }),
    );
    return true;
  }

  // Keep incoming-call alerts on the page's Notification object so a click
  // does not reload the active WebRTC session.
  // A service-worker notification has no access to the React navigate callback.
  // Use one service-worker click path for routed notifications in browsers
  // that support it. Incoming calls stay page-owned while the call is active.
  if (!preserveCall && url && "serviceWorker" in navigator) {
    return getNotificationServiceWorker()
      .then(async (registration) => {
        if (!registration) {
          return createWindowNotification({
            title,
            body,
            icon,
            tag,
            onClick,
            url,
            preserveCall,
            requireInteraction,
          });
        }

        try {
          await registration.showNotification(title || "New message", {
            body: body || "",
            icon: icon || undefined,
            tag: tag || undefined,
            renotify: true,
            requireInteraction,
            data: { url: url || "/", preserveCall },
            silent: false,
          } as NotificationOptions);
          return registration;
        } catch (error) {
          console.warn(
            "[Chat notifications] Service-worker notification failed; trying page notification",
            error,
          );
          return createWindowNotification({
            title,
            body,
            icon,
            tag,
            onClick,
            url,
            preserveCall,
            requireInteraction,
          });
        }
      })
      .catch((error) => {
        console.warn(
          "[Chat notifications] Service worker unavailable; trying page notification",
          error,
        );
        return createWindowNotification({
          title,
          body,
          icon,
          tag,
          onClick,
          url,
          preserveCall,
          requireInteraction,
        });
      });
  }

  return createWindowNotification({
    title,
    body,
    icon,
    tag,
    onClick,
    url,
    preserveCall,
    requireInteraction,
  });
};

export const playMessageNotificationSound = () => {
  if (!areChatNotificationsEnabled() || isChatDoNotDisturb()) return;

  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    notificationAudioContext ||= new AudioContextClass();
    const context = notificationAudioContext;
    void context.resume().catch(() => undefined);
    const oscillator = context.createOscillator();
    const gain = context.createGain();
    const start = context.currentTime;
    oscillator.type = "sine";
    oscillator.frequency.setValueAtTime(880, start);
    oscillator.frequency.exponentialRampToValueAtTime(660, start + 0.12);
    gain.gain.setValueAtTime(0.0001, start);
    gain.gain.exponentialRampToValueAtTime(0.045, start + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.16);
    oscillator.connect(gain);
    gain.connect(context.destination);
    oscillator.start(start);
    oscillator.stop(start + 0.18);
  } catch (error) {
    console.warn("[Chat notifications] Notification audio unavailable", error);
  }
};

export const playCallNotificationSound = () => {
  if (!areChatNotificationsEnabled() || isChatDoNotDisturb()) return;

  try {
    const AudioContextClass =
      window.AudioContext ||
      (window as Window & { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
    if (!AudioContextClass) return;
    notificationAudioContext ||= new AudioContextClass();
    const context = notificationAudioContext;
    void context.resume().catch(() => undefined);

    [0, 0.28, 0.56].forEach((offset) => {
      const oscillator = context.createOscillator();
      const gain = context.createGain();
      const start = context.currentTime + offset;
      oscillator.type = "sine";
      oscillator.frequency.setValueAtTime(1046, start);
      oscillator.frequency.exponentialRampToValueAtTime(784, start + 0.18);
      gain.gain.setValueAtTime(0.0001, start);
      gain.gain.exponentialRampToValueAtTime(0.08, start + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, start + 0.22);
      oscillator.connect(gain);
      gain.connect(context.destination);
      oscillator.start(start);
      oscillator.stop(start + 0.24);
    });
  } catch (error) {
    console.warn("[Chat notifications] Call notification audio unavailable", error);
  }
};
