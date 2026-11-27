import { useCallback, useEffect, useRef, useState } from "react";
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Clock3,
  Loader2,
  RefreshCw,
  ShieldCheck,
  UserRound,
  X,
} from "lucide-react";
import { getToken } from "@/lib/api/client";
import { API_BASE_URL } from "@/lib/config";
import { useTheme } from "@/lib/theme";

type OtpRequest = {
  id: string;
  managerStatus: string;
  requestStatus: string;
  message: string;
  requesterName?: string | null;
  createdAt?: string;
  updatedAt?: string;
};

type OtpSnapshot = { pending: OtpRequest[]; resolved: OtpRequest[] };

const headers = () => ({ Authorization: `Bearer ${getToken() ?? ""}` });

const formatDate = (value?: string) => {
  if (!value) return "";
  const date = new Date(value);
  return Number.isNaN(date.getTime())
    ? ""
    : new Intl.DateTimeFormat(undefined, {
        month: "short",
        day: "numeric",
        hour: "numeric",
        minute: "2-digit",
      }).format(date);
};

const normalized = (value?: string) => value?.trim().toLowerCase() || "";

const newestFirst = (items: OtpRequest[]) =>
  [...items].sort((a, b) => {
    const aTime = Date.parse(a.createdAt ?? "");
    const bTime = Date.parse(b.createdAt ?? "");
    return (Number.isFinite(bTime) ? bTime : 0) - (Number.isFinite(aTime) ? aTime : 0);
  });

function StatusPill({ label, value }: { label: string; value: string }) {
  const isApproved = normalized(value) === "approved";
  const isRejected = normalized(value) === "rejected";
  const tone = isApproved
    ? "bg-success/10 text-success ring-success/25"
    : isRejected
      ? "bg-destructive/10 text-destructive ring-destructive/25"
      : "bg-warning/10 text-warning-foreground ring-warning/25";

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ${tone}`}
    >
      <span className="text-muted-foreground">{label}</span>
      {value}
    </span>
  );
}

export default function OtpApprovalPage() {
  const { palette, theme } = useTheme();
  const isDark = theme === "dark";
  const [pending, setPending] = useState<OtpRequest[]>([]);
  const [resolved, setResolved] = useState<OtpRequest[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");
  const loadingRef = useRef(false);

  const load = useCallback(async (showSpinner = false) => {
    if (loadingRef.current) return;
    loadingRef.current = true;
    if (showSpinner) setRefreshing(true);

    try {
      // A single snapshot request replaces the old pending + resolved requests.
      const response = await fetch(`${API_BASE_URL}/api/v1/chat/otp-requests/manager`, {
        headers: headers(),
        cache: "no-store",
      });
      const body = await response.json().catch(() => null);
      if (!response.ok) throw new Error(body?.error || "Unable to load OTP requests");

      const snapshot = body as OtpSnapshot;
      setPending(newestFirst(Array.isArray(snapshot.pending) ? snapshot.pending : []));
      setResolved(newestFirst(Array.isArray(snapshot.resolved) ? snapshot.resolved : []));
    } finally {
      loadingRef.current = false;
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    setError("");
    setLoading(true);
    load().catch((e) => setError(e instanceof Error ? e.message : "Unable to load OTP requests"));

    const interval = window.setInterval(() => {
      load().catch(() => undefined);
    }, 10000);
    return () => window.clearInterval(interval);
  }, [load]);

  const readyCount = pending.length;

  const decide = async (id: string, decision: "approve" | "reject") => {
    if (decision === "reject" && !window.confirm("Reject this OTP request? This cannot be undone."))
      return;

    setBusy(id);
    setError("");
    setNotice("");
    try {
      const response = await fetch(
        `${API_BASE_URL}/api/v1/chat/otp-requests/${id}/manager/${decision}`,
        {
          method: "POST",
          headers: headers(),
        },
      );
      const body = await response.json().catch(() => null);
      if (!response.ok) {
        if (body?.decisionSaved) await load().catch(() => undefined);
        throw new Error(
          body?.error || `${decision === "approve" ? "Approval" : "Rejection"} failed`,
        );
      }

      setNotice(
        decision === "approve"
          ? "Approved. Notifications are queued for the requester and group."
          : "Rejected. Notifications are queued for the requester and group.",
      );
      try {
        await load(true);
      } catch {
        setError(
          "Decision saved, but the approval list could not refresh. Refresh the page to see the latest status.",
        );
      }
    } catch (e) {
      const message = e instanceof Error ? e.message : "Request failed";
      setError(message);
    } finally {
      setBusy(null);
    }
  };

  const portalTitle = "Managers Portal";
  const portalDescription = "Review OTP requests assigned to you.";

  return (
    <main
      className="relative isolate min-h-full overflow-hidden rounded-[1.5rem] p-4 sm:p-6 lg:p-8"
      style={{
        background: isDark
          ? `linear-gradient(145deg, color-mix(in srgb, var(--background) 88%, ${palette.sidebar} 12%), var(--background) 55%, color-mix(in srgb, var(--background) 82%, ${palette.primary} 18%))`
          : `linear-gradient(145deg, color-mix(in srgb, var(--background) 96%, ${palette.primary} 4%), var(--background) 55%, color-mix(in srgb, var(--background) 92%, ${palette.primaryGlow} 8%))`,
      }}
    >
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-0 -z-10 opacity-70"
        style={{
          backgroundImage:
            "linear-gradient(color-mix(in srgb, var(--primary) 7%, transparent) 1px, transparent 1px), linear-gradient(90deg, color-mix(in srgb, var(--primary) 7%, transparent) 1px, transparent 1px)",
          backgroundSize: "32px 32px",
          maskImage: "linear-gradient(to bottom, black, transparent 78%)",
        }}
      />
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -right-32 -top-32 -z-10 h-96 w-96 rounded-full blur-3xl"
        style={{
          background: `radial-gradient(circle, color-mix(in srgb, ${palette.primaryGlow} ${isDark ? "36%" : "24%"}, transparent), transparent 68%)`,
        }}
      />
      <div className="mx-auto max-w-6xl">
        <header className="mb-6 flex flex-col justify-between gap-5 sm:flex-row sm:items-end">
          <div>
            <div className="flex items-center gap-3">
              <div className="flex h-11 w-11 items-center justify-center rounded-2xl bg-primary/10 text-primary ring-1 ring-primary/20">
                <ShieldCheck size={24} />
              </div>
              <div>
                <div className="mb-1 flex items-center gap-2 text-[10px] font-bold uppercase tracking-[0.22em] text-primary/80">
                  <span className="h-1.5 w-1.5 rounded-full bg-primary shadow-[0_0_12px_var(--primary-glow)]" />
                  Secure operations
                </div>
                <h1 className="text-2xl font-bold tracking-tight text-foreground sm:text-3xl">
                  {portalTitle}
                </h1>
                <p className="mt-1 text-sm text-muted-foreground">{portalDescription}</p>
              </div>
            </div>
          </div>
          <button
            type="button"
            onClick={() =>
              load(true).catch((e) => setError(e instanceof Error ? e.message : "Refresh failed"))
            }
            disabled={refreshing || loading}
            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-border bg-card/80 px-4 py-2 text-sm font-semibold text-foreground shadow-sm backdrop-blur transition hover:border-primary hover:text-primary disabled:cursor-not-allowed disabled:opacity-50"
          >
            <RefreshCw className={refreshing ? "animate-spin" : ""} size={16} />
            Refresh
          </button>
        </header>

        <section className="grid gap-3 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Pending requests
            </p>
            <p className="mt-2 text-3xl font-bold text-foreground">{pending.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">Waiting for a decision</p>
          </div>
          <div className="rounded-2xl border border-primary/25 bg-primary/8 p-4 shadow-sm shadow-primary/10 backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-wide text-primary">
              Ready for action
            </p>
            <p className="mt-2 text-3xl font-bold text-primary">{readyCount}</p>
            <p className="mt-1 text-xs text-primary/80">Assigned to you</p>
          </div>
          <div className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm backdrop-blur">
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              Resolved
            </p>
            <p className="mt-2 text-3xl font-bold text-foreground">{resolved.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">Latest decisions</p>
          </div>
        </section>

        {error && (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-destructive/25 bg-destructive/10 p-4 text-sm text-destructive">
            <AlertCircle className="mt-0.5 shrink-0" size={17} />
            <span>{error}</span>
          </div>
        )}
        {notice && (
          <div className="mt-5 flex items-start gap-2 rounded-xl border border-success/25 bg-success/10 p-4 text-sm text-success">
            <CheckCircle2 className="mt-0.5 shrink-0" size={17} />
            <span>{notice}</span>
          </div>
        )}

        <section className="mt-8">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <Clock3 className="text-primary" size={18} /> Pending
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Review each request before taking action.
              </p>
            </div>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
              {pending.length}
            </span>
          </div>

          {loading ? (
            <div className="flex items-center justify-center rounded-2xl border border-border bg-card/80 p-12 text-sm text-muted-foreground shadow-sm backdrop-blur">
              <Loader2 className="mr-2 animate-spin" size={18} /> Loading requests...
            </div>
          ) : pending.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 p-10 text-center text-sm text-muted-foreground shadow-sm backdrop-blur">
              No pending OTP requests.
            </div>
          ) : (
            <div className="space-y-3">
              {pending.map((item) => {
                return (
                  <article
                    key={item.id}
                    className="overflow-hidden rounded-2xl border border-border bg-card/80 shadow-sm backdrop-blur transition hover:border-primary/45 hover:shadow-lg hover:shadow-primary/10"
                  >
                    <div className="border-l-4 border-primary p-4 sm:p-5">
                      <div className="flex flex-col gap-4 lg:flex-row lg:items-start lg:justify-between">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="rounded-full bg-primary/10 px-2.5 py-1 text-xs font-bold text-primary ring-1 ring-primary/15">
                              OTP Request
                            </span>
                            <span className="inline-flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                              <UserRound size={13} /> {item.requesterName || "Requester"}
                            </span>
                            {item.createdAt && (
                              <span className="text-xs text-muted-foreground/70">
                                {formatDate(item.createdAt)}
                              </span>
                            )}
                          </div>
                          <p className="mt-3 whitespace-pre-wrap break-words text-sm leading-6 text-foreground/85">
                            {item.message}
                          </p>
                          <div className="mt-3 flex flex-wrap gap-2">
                            <StatusPill label="Manager" value={item.managerStatus} />
                          </div>
                        </div>
                        <div className="flex shrink-0 flex-col gap-2 sm:flex-row lg:flex-col">
                          <button
                            type="button"
                            disabled={busy === item.id}
                            onClick={() => void decide(item.id, "approve")}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground shadow-sm transition hover:bg-primary/90 hover:shadow-lg hover:shadow-primary/20 disabled:cursor-not-allowed disabled:bg-muted disabled:text-muted-foreground"
                          >
                            {busy === item.id ? (
                              <Loader2 className="animate-spin" size={16} />
                            ) : (
                              <Check size={16} />
                            )}
                            {busy === item.id ? "Saving..." : "Approve"}
                          </button>
                          <button
                            type="button"
                            disabled={busy === item.id}
                            onClick={() => void decide(item.id, "reject")}
                            className="inline-flex min-h-10 items-center justify-center gap-2 rounded-lg border border-destructive/25 bg-transparent px-4 py-2.5 text-sm font-semibold text-destructive transition hover:bg-destructive/10 disabled:cursor-not-allowed disabled:opacity-50"
                          >
                            <X size={16} /> Reject
                          </button>
                        </div>
                      </div>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>

        <section className="mt-9 pb-8">
          <div className="mb-3 flex items-center justify-between">
            <div>
              <h2 className="flex items-center gap-2 text-lg font-bold text-foreground">
                <CheckCircle2 className="text-success" size={18} /> Resolved
              </h2>
              <p className="mt-1 text-xs text-muted-foreground">Approved and rejected requests.</p>
            </div>
            <span className="rounded-full bg-muted px-2.5 py-1 text-xs font-semibold text-muted-foreground">
              {resolved.length}
            </span>
          </div>
          {resolved.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card/70 p-8 text-center text-sm text-muted-foreground shadow-sm backdrop-blur">
              No resolved requests.
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {resolved.map((item) => (
                <article
                  key={item.id}
                  className="rounded-2xl border border-border bg-card/80 p-4 shadow-sm backdrop-blur"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <span
                          className={`rounded-full px-2.5 py-1 text-xs font-bold ${normalized(item.requestStatus) === "rejected" ? "bg-destructive/10 text-destructive" : "bg-success/10 text-success"}`}
                        >
                          {item.requestStatus}
                        </span>
                        <span className="text-xs text-muted-foreground">
                          {item.requesterName || "Requester"}
                        </span>
                      </div>
                      <p className="mt-3 line-clamp-3 whitespace-pre-wrap text-sm leading-6 text-foreground/75">
                        {item.message}
                      </p>
                    </div>
                    {item.updatedAt && (
                      <span className="shrink-0 text-xs text-muted-foreground/70">
                        {formatDate(item.updatedAt)}
                      </span>
                    )}
                  </div>
                  <div className="mt-3 flex flex-wrap gap-2">
                    <StatusPill label="Manager" value={item.managerStatus} />
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
