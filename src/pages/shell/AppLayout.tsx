import { Outlet, useLocation, useNavigate } from "react-router-dom";
import { useEffect, useMemo, useRef, useState } from "react";
import { SidebarProvider, SidebarTrigger } from "@/components/ui/sidebar";
import { AppSidebar } from "@/components/app-sidebar";
import { useAuth } from "@/lib/auth";
import { useData } from "@/lib/data-store";
import { Button } from "@/components/ui/button";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import { Bell, CheckCheck } from "lucide-react";
import { UserMenu } from "@/components/user-menu";
import GlobalChatNotifications from "./GlobalChatNotifications";
import ChatNotificationToasts from "./ChatNotificationToasts";
import { DirectCallProvider } from "./DirectCallProvider";
import { GroupCallProvider } from "./GroupCallProvider";
import { API_BASE_URL } from "@/lib/config";
import { getToken } from "@/lib/api/client";
import type { AppNotification } from "@/lib/types";
import { getNotificationLink, notificationKey } from "./notificationUtils";
import { CHAT_NOTIFICATIONS_CHANGED_EVENT, parseChatDate } from "../team-chat/chatHealper";

const getNotificationTimestamp = (value: string | number | Date | null | undefined): number => {
  const timestamp = parseChatDate(value).getTime();
  return Number.isFinite(timestamp) ? timestamp : 0;
};

const formatNotificationDate = (value: string): string => {
  const date = parseChatDate(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
        hour12: true,
      }).format(date);
};

export default function AppLayout() {
  const { user } = useAuth();
  const { data, set } = useData();
  const navigate = useNavigate();
  const location = useLocation();
  const isChatRoute = location.pathname.startsWith("/chat");
  const notificationsRef = useRef(data.notifications);
  notificationsRef.current = data.notifications;
  const [serverUnreadCount, setServerUnreadCount] = useState(0);
  const feedVersion = useRef(0);
  const snapshotKeys = useRef(new Set<string>());

  useEffect(() => {
    if (!user) navigate("/login");
  }, [user, navigate]);

  useEffect(() => {
    if (!user?.id) return;
    let disposed = false;

    snapshotKeys.current.clear();
    setServerUnreadCount(0);
    const loadNotifications = async () => {
      const version = ++feedVersion.current;
      const token = getToken();
      if (!token || disposed) return;

      let response: Response;
      try {
        response = await fetch(
          `${API_BASE_URL}/api/v1/notifications/my?pageNumber=1&pageSize=100`,
          {
            headers: { Authorization: `Bearer ${token}` },
            cache: "no-store",
          },
        );
      } catch {
        return;
      }
      if (!response.ok || disposed) return;

      let body: any;
      try {
        body = await response.json();
      } catch {
        return;
      }
      if (disposed || version !== feedVersion.current) return;
      setServerUnreadCount(Number(body?.unreadCount) || 0);
      const items = Array.isArray(body?.items) ? body.items : [];
      const serverNotifications = items.map((item: any) => {
        const chatNotificationId = String(
          item.chatNotificationId ?? item.chat_notification_id ?? "",
        ).trim();
        const messageId = item.messageId ?? item.message_id ?? undefined;
        const notificationType = String(item.type ?? "").toLowerCase();
        const isChatNotification =
          Boolean(chatNotificationId) ||
          notificationType.startsWith("chat_") ||
          notificationType.startsWith("otp");
        const link = getNotificationLink(
          item.type,
          item.requestId,
          item.chatId ?? item.chat_id,
          messageId,
        );

        return {
          id: chatNotificationId ? `chat:${chatNotificationId}` : String(item.id),
          chatNotificationId: chatNotificationId || undefined,
          chatEventKey: item.chatEventKey ?? item.chat_event_key ?? undefined,
          userId: String(item.userId ?? user.id),
          requestId: item.requestId,
          chatId: item.chatId ?? item.chat_id,
          messageId,
          type: item.type,
          title: item.title ?? "Notification",
          body: item.message ?? item.body ?? "",
          link,
          createdAt:
            item.createdAt ??
            item.created_at ??
            (isChatNotification ? "" : new Date().toISOString()),
          read: Boolean(item.isRead ?? item.read),
        };
      });

      // Keep a just-arrived realtime item if the polling request hit a stale
      // read replica. The next successful poll naturally replaces it once the
      // persisted row becomes visible.
      const serverKeys = new Set<string>(serverNotifications.map(notificationKey));
      const realtimeOnly = notificationsRef.current.filter(
        (item) => String(item.userId) === String(user.id) &&
          !snapshotKeys.current.has(notificationKey(item)) && !serverKeys.has(notificationKey(item)),
      );
      snapshotKeys.current = serverKeys;
      const merged = [...serverNotifications, ...realtimeOnly]
        .sort(
          (left: any, right: any) =>
            getNotificationTimestamp(right.createdAt) - getNotificationTimestamp(left.createdAt) ||
            String(right.id).localeCompare(String(left.id)),
        )
        .slice(0, 100);
      notificationsRef.current = merged;
      set("notifications", merged);
    };

    void loadNotifications();
    const handleNotificationsChanged = (event: Event) => {
      const messageId = String(
        (event as CustomEvent<{ messageId?: unknown }>).detail?.messageId ?? "",
      ).trim();
      if (messageId) {
        const next = notificationsRef.current.filter(
          (notification) => String(notification.messageId || "") !== messageId,
        );
        notificationsRef.current = next;
        set("notifications", next);
      }
      void loadNotifications();
    };
    window.addEventListener(CHAT_NOTIFICATIONS_CHANGED_EVENT, handleNotificationsChanged);
    // Realtime notification:new updates the bell immediately. Polling is only
    // a recovery path for notifications received while disconnected, so avoid
    // querying the API every few seconds on every MIS page.
    const interval = window.setInterval(() => void loadNotifications(), 30000);
    return () => {
      disposed = true;
      window.clearInterval(interval);
      window.removeEventListener(CHAT_NOTIFICATIONS_CHANGED_EVENT, handleNotificationsChanged);
    };
  }, [set, user?.id]);

  const myNotifications = useMemo(
    () => data.notifications.filter((n) => !n.userId || String(n.userId) === String(user?.id)),
    [data.notifications, user?.id],
  );

  const unread = serverUnreadCount + myNotifications.filter(
    (item) => !item.read && !snapshotKeys.current.has(notificationKey(item)),
  ).length;

  useEffect(() => {
    if (typeof navigator === "undefined") return;

    type BadgeNavigator = Navigator & {
      setAppBadge?: (count?: number) => Promise<void>;
      clearAppBadge?: () => Promise<void>;
    };
    const badgeNavigator = navigator as BadgeNavigator;
    if (typeof badgeNavigator.setAppBadge !== "function") return;

    const update = user?.id && unread > 0
      ? badgeNavigator.setAppBadge(unread)
      : badgeNavigator.clearAppBadge?.() ?? badgeNavigator.setAppBadge(0);
    void update?.catch((error) => {
      console.warn("[Notifications] Could not update installed app badge", error);
    });
  }, [unread, user?.id]);

  if (!user) return null;

  const markAllRead = async () => {
    const token = getToken();
    if (!token) return;

    let response: Response;
    try {
      response = await fetch(`${API_BASE_URL}/api/v1/notifications/read-all`, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      });
    } catch {
      return;
    }
    if (!response.ok) return;

    feedVersion.current++;
    const updated = notificationsRef.current.map((n) =>
      !n.userId || String(n.userId) === String(user.id) ? { ...n, read: true } : n,
    );
    setServerUnreadCount(0);
    notificationsRef.current = updated;
    set("notifications", updated);
  };

  const openNotification = (notification: AppNotification) => {
    const token = getToken();
    const readUrl = notification.chatNotificationId
      ? `${API_BASE_URL}/api/v1/notifications/chat/${encodeURIComponent(notification.chatNotificationId)}/read`
      : /^\d+$/.test(notification.id)
        ? `${API_BASE_URL}/api/v1/notifications/${encodeURIComponent(notification.id)}/read`
        : "";
    feedVersion.current++;
    if (token && readUrl) {
      void fetch(readUrl, {
        method: "POST",
        headers: { Authorization: `Bearer ${token}` },
      }).then((result) => {
        if (!result.ok) window.dispatchEvent(new Event(CHAT_NOTIFICATIONS_CHANGED_EVENT));
      }).catch(() => window.dispatchEvent(new Event(CHAT_NOTIFICATIONS_CHANGED_EVENT)));
    }

    const updated = notificationsRef.current.map((n) =>
      n.id === notification.id ? { ...n, read: true } : n,
    );
    if (snapshotKeys.current.has(notificationKey(notification)) && !notification.read) {
      setServerUnreadCount((count) => Math.max(0, count - 1));
    }
    notificationsRef.current = updated;
    set("notifications", updated);
    if (notification.link) navigate(notification.link);
  };

  return (
    <SidebarProvider>
      <DirectCallProvider>
        <GroupCallProvider>
          <GlobalChatNotifications />
          <ChatNotificationToasts />
          <div
            className={`flex w-full bg-background ${isChatRoute ? "h-[var(--chat-visual-viewport-height,100dvh)] overflow-hidden" : "min-h-screen"}`}
          >
            <AppSidebar />
            <div className="flex min-h-0 min-w-0 flex-1 flex-col">
              <header className="sticky top-0 z-30 flex h-12 items-center gap-2 border-b border-border bg-card/95 px-3.5 shadow-xs backdrop-blur supports-[backdrop-filter]:bg-card/80">
                <SidebarTrigger />
                <div className="ml-2 flex-1" />

                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="ghost" size="icon" className="relative" title="Notifications">
                      <Bell className="h-4 w-4" />
                      {unread > 0 && (
                        <span className="absolute right-1 top-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-destructive px-1 text-[10px] font-bold leading-none text-destructive-foreground">
                          {unread > 9 ? "9+" : unread}
                        </span>
                      )}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent
                    align="end"
                    className="w-[min(20rem,calc(100vw-1rem))] max-w-[calc(100vw-1rem)] p-0"
                  >
                    <div className="flex items-center justify-between border-b px-3 py-2">
                      <div className="font-display text-sm font-semibold">Notifications</div>
                      {unread > 0 && (
                        <button
                          onClick={markAllRead}
                          className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                          <CheckCheck className="h-3 w-3" /> Mark all read
                        </button>
                      )}
                    </div>
                    <div className="max-h-[min(20rem,60dvh)] overflow-y-auto">
                      {myNotifications.length === 0 ? (
                        <div className="px-3 py-8 text-center text-sm text-muted-foreground">
                          No notifications
                        </div>
                      ) : (
                        myNotifications.map((n) => (
                          <button
                            key={n.id}
                            onClick={() => openNotification(n)}
                            className={`flex w-full items-start gap-2 border-b px-3 py-2.5 text-left text-sm transition-colors hover:bg-accent ${
                              n.read ? "opacity-70" : ""
                            }`}
                          >
                            {!n.read && (
                              <span className="mt-1.5 h-2 w-2 shrink-0 rounded-full bg-primary" />
                            )}
                            <div className={n.read ? "ml-4 flex-1" : "flex-1"}>
                              <div className="font-medium">{n.title}</div>
                              <div className="text-xs text-muted-foreground">{n.body}</div>
                              <div className="mt-0.5 text-[10px] text-muted-foreground">
                                {formatNotificationDate(n.createdAt)}
                              </div>
                            </div>
                          </button>
                        ))
                      )}
                    </div>
                  </PopoverContent>
                </Popover>

                <div className="ml-1">
                  <UserMenu />
                </div>
              </header>
              {/* No overflow-x-hidden here on non-chat routes: setting only one axis
              forces the CSS spec to compute the other as "auto", silently turning
              <main> into its own scroll container - which breaks position:sticky
              for anything inside it (sticky binds to the nearest such container,
              and this one never actually scrolls, since the window does). Wide
              content should scope its own overflow-x-auto locally (tables already
              do this) rather than relying on this element. Chat routes still need
              their own overflow-hidden for internal scroll containers. */}
              <main
                className={`min-h-0 flex-1 ${
                  isChatRoute ? "overflow-hidden p-0 sm:p-4 lg:p-6" : "p-3 sm:p-4 lg:p-6"
                }`}
              >
                <Outlet />
              </main>
            </div>
          </div>
        </GroupCallProvider>
      </DirectCallProvider>
    </SidebarProvider>
  );
}
