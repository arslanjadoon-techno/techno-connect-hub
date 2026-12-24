import { useCallback, useEffect, useRef, useState } from "react";
import { Bell, MessageCircle, PhoneCall, X } from "lucide-react";
import {
  CHAT_IN_APP_NOTIFICATION_EVENT,
  type ChatNotificationOptions,
} from "../team-chat/chatNotifications";

type NotificationToast = {
  id: string;
  options: ChatNotificationOptions;
};

const TOAST_DURATION_MS = 6500;
const MAX_VISIBLE_TOASTS = 3;

export default function ChatNotificationToasts() {
  const [toasts, setToasts] = useState<NotificationToast[]>([]);
  const visibleToastsRef = useRef<NotificationToast[]>([]);
  const timersRef = useRef(new Map<string, number>());

  const dismiss = useCallback((id: string) => {
    const timer = timersRef.current.get(id);
    if (timer !== undefined) window.clearTimeout(timer);
    timersRef.current.delete(id);

    const next = visibleToastsRef.current.filter((toast) => toast.id !== id);
    visibleToastsRef.current = next;
    setToasts(next);
  }, []);

  useEffect(() => {
    const handleNotification = (event: Event) => {
      const options = (event as CustomEvent<ChatNotificationOptions>).detail;
      if (!options) return;

      const id = Date.now().toString() + "-" + Math.random().toString(36).slice(2);
      const next = [...visibleToastsRef.current, { id, options }];
      const overflow: NotificationToast[] = [];
      while (next.length > MAX_VISIBLE_TOASTS) {
        const overflowIndex = next.findIndex((toast) => !toast.options.requireInteraction);
        if (overflowIndex < 0) break;
        overflow.push(...next.splice(overflowIndex, 1));
      }
      overflow.forEach((toast) => {
        const timer = timersRef.current.get(toast.id);
        if (timer !== undefined) window.clearTimeout(timer);
        timersRef.current.delete(toast.id);
      });
      visibleToastsRef.current = next;
      setToasts(next);
      if (!options.requireInteraction) {
        timersRef.current.set(id, window.setTimeout(() => dismiss(id), TOAST_DURATION_MS));
      }
    };

    window.addEventListener(CHAT_IN_APP_NOTIFICATION_EVENT, handleNotification);
    return () => {
      window.removeEventListener(CHAT_IN_APP_NOTIFICATION_EVENT, handleNotification);
      timersRef.current.forEach((timer) => window.clearTimeout(timer));
      timersRef.current.clear();
      visibleToastsRef.current = [];
    };
  }, [dismiss]);

  const openNotification = (toast: NotificationToast) => {
    try {
      if (toast.options.onClick) {
        toast.options.onClick();
      } else if (toast.options.url) {
        window.dispatchEvent(
          new CustomEvent("chat-notification-click", {
            detail: { url: toast.options.url },
          }),
        );
      }
    } finally {
      dismiss(toast.id);
    }
  };

  if (toasts.length === 0) return null;

  return (
    <div
      aria-live="polite"
      aria-relevant="additions"
      className="pointer-events-none fixed bottom-4 right-4 z-[100] flex w-[min(24rem,calc(100vw-2rem))] flex-col gap-3"
    >
      {toasts.map((toast) => {
        const isCall = toast.options.preserveCall || /call/i.test(toast.options.title || "");
        return (
          <article
            key={toast.id}
            className="pointer-events-auto relative overflow-hidden rounded-2xl border border-border/80 bg-card/95 text-card-foreground shadow-2xl shadow-black/15 backdrop-blur-xl"
          >
            <div className="absolute inset-y-0 left-0 w-1 bg-primary" />
            <button
              type="button"
              onClick={() => openNotification(toast)}
              className="flex w-full items-start gap-3 px-4 py-4 pr-11 text-left transition-colors hover:bg-accent/50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-primary"
              aria-label={"Open notification: " + (toast.options.title || "New message")}
            >
              <span className="relative mt-0.5 flex h-11 w-11 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-primary/10 text-primary ring-1 ring-primary/15">
                {isCall ? (
                  <PhoneCall className="h-5 w-5" />
                ) : (
                  <MessageCircle className="h-5 w-5" />
                )}
                {toast.options.icon && (
                  <img
                    src={toast.options.icon}
                    alt=""
                    className="absolute inset-0 h-full w-full object-cover"
                    onError={(event) => {
                      event.currentTarget.style.display = "none";
                    }}
                  />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span className="mb-1 flex items-center gap-1.5 text-[10px] font-bold uppercase tracking-[0.14em] text-primary">
                  <Bell className="h-3 w-3" />
                  {isCall ? "Call alert" : "Team chat"}
                  <span className="ml-auto text-[10px] font-medium tracking-normal text-muted-foreground">
                    now
                  </span>
                </span>
                <span className="block truncate text-sm font-semibold leading-5">
                  {toast.options.title || "New message"}
                </span>
                <span className="mt-0.5 line-clamp-2 block text-sm leading-5 text-muted-foreground">
                  {toast.options.body || "You have a new notification."}
                </span>
                <span className="mt-3 inline-flex items-center gap-1.5 text-xs font-semibold text-primary">
                  {isCall ? "Open call" : "Open conversation"}
                </span>
              </span>
            </button>
            <button
              type="button"
              onClick={() => dismiss(toast.id)}
              className="absolute right-2 top-2 rounded-lg p-1.5 text-muted-foreground transition-colors hover:bg-muted hover:text-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
              aria-label="Dismiss notification"
            >
              <X className="h-4 w-4" />
            </button>
            <div className="h-0.5 bg-primary/25" />
          </article>
        );
      })}
    </div>
  );
}
