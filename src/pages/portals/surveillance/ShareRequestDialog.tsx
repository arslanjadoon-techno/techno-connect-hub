import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Check, Loader2, Search, Share2, UserPlus, X } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import { surveillanceService } from "@/services/portals/surveillance/surveillance.service";
import type {
  SurveillanceRequestShare,
  SurveillanceShareCandidate,
  SurveillanceValidationItem,
} from "@/services/portals/surveillance/types";

function initials(name?: string): string {
  const parts = (name || "").trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

function formatShortDateTime(iso?: string): string {
  if (!iso) return "";
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleString([], {
    month: "short",
    day: "numeric",
    year: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

interface ShareRequestDialogProps {
  request: SurveillanceValidationItem | null;
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** Called with the new active-share count after a share or removal. */
  onSharesChanged?: (requestId: string, shareCount: number) => void;
}

/**
 * Google Drive-style sharing for a Completed surveillance request: pick one
 * or more Central Office people, add an optional note, and see / remove who
 * already has access. Recipients see the request read-only under
 * "Shared with me". All rules (Completed only, Central Office only, who may
 * share) are enforced by the API; this dialog just reflects them.
 */
export default function ShareRequestDialog({
  request,
  open,
  onOpenChange,
  onSharesChanged,
}: ShareRequestDialogProps) {
  const [shares, setShares] = useState<SurveillanceRequestShare[]>([]);
  const [loadingShares, setLoadingShares] = useState(false);
  const [pickerOpen, setPickerOpen] = useState(false);
  const [query, setQuery] = useState("");
  const [results, setResults] = useState<SurveillanceShareCandidate[]>([]);
  const [searching, setSearching] = useState(false);
  const [selected, setSelected] = useState<SurveillanceShareCandidate[]>([]);
  const [message, setMessage] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [removingId, setRemovingId] = useState<string | null>(null);

  // Fresh state every time the dialog opens for a request.
  useEffect(() => {
    if (!open || !request) return;
    setSelected([]);
    setMessage("");
    setQuery("");
    setResults([]);
    setLoadingShares(true);
    surveillanceService
      .getRequestShares(request.id)
      .then(setShares)
      .catch((error) => toast.error(`Could not load sharing: ${(error as Error).message}`))
      .finally(() => setLoadingShares(false));
  }, [open, request]);

  // Debounced search-as-you-type, same pattern as the agent picker.
  useEffect(() => {
    if (!pickerOpen) return;
    const term = query.trim();
    if (term.length < 2) {
      setResults([]);
      return;
    }
    setSearching(true);
    const timer = setTimeout(() => {
      surveillanceService
        .getShareCandidates(term)
        .then(setResults)
        .catch((error) => toast.error(`Search failed: ${(error as Error).message}`))
        .finally(() => setSearching(false));
    }, 300);
    return () => clearTimeout(timer);
  }, [query, pickerOpen]);

  const sharedUserIds = new Set(shares.map((s) => s.sharedWithUserId));
  const selectedIds = new Set(selected.map((s) => s.id));

  const toggleCandidate = (candidate: SurveillanceShareCandidate) => {
    if (sharedUserIds.has(candidate.id)) return;
    setSelected((prev) =>
      prev.some((p) => p.id === candidate.id)
        ? prev.filter((p) => p.id !== candidate.id)
        : [...prev, candidate],
    );
  };

  const handleShare = async () => {
    if (!request || selected.length === 0) return;
    setSubmitting(true);
    try {
      const updated = await surveillanceService.shareRequest(
        request.id,
        selected.map((s) => s.id),
        message.trim() || undefined,
      );
      setShares(updated);
      onSharesChanged?.(request.id, updated.length);
      toast.success(
        `Shared with ${selected.length} ${selected.length === 1 ? "person" : "people"}.`,
      );
      setSelected([]);
      setMessage("");
    } catch (error) {
      toast.error(`Share failed: ${(error as Error).message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleRemove = async (share: SurveillanceRequestShare) => {
    if (!request) return;
    setRemovingId(share.id);
    try {
      const updated = await surveillanceService.revokeRequestShare(request.id, share.id);
      setShares(updated);
      onSharesChanged?.(request.id, updated.length);
      toast.success(`Removed access for ${share.sharedWithName || "user"}.`);
    } catch (error) {
      toast.error(`Could not remove access: ${(error as Error).message}`);
    } finally {
      setRemovingId(null);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(next) => !submitting && onOpenChange(next)}>
      <DialogContent className="sm:max-w-xl max-h-[90vh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2">
            <Share2 className="h-4 w-4 text-blue-600" />
            Share Surveillance Request
          </DialogTitle>
          <DialogDescription>
            {request
              ? `${request.storeName}${request.marketName ? ` · ${request.marketName}` : ""} - shared people can view the request details, summary and report (read-only).`
              : ""}
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-5 py-1">
          {/* Add people */}
          <div className="space-y-1.5">
            <Label className="text-xs font-semibold">Add people from Central Office</Label>
            <Popover open={pickerOpen} onOpenChange={setPickerOpen}>
              <PopoverTrigger asChild>
                <button
                  type="button"
                  className="flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-background px-2.5 py-1.5 text-xs text-left hover:bg-accent/40"
                >
                  <Search className="h-3.5 w-3.5 text-muted-foreground shrink-0" />
                  {selected.length === 0 ? (
                    <span className="text-muted-foreground">Search by name or email...</span>
                  ) : (
                    selected.map((person) => (
                      <Badge
                        key={person.id}
                        variant="secondary"
                        className="gap-1 pr-1 text-[11px] font-medium"
                      >
                        {person.fullName}
                        <span
                          role="button"
                          tabIndex={0}
                          aria-label={`Remove ${person.fullName}`}
                          onClick={(e) => {
                            e.stopPropagation();
                            toggleCandidate(person);
                          }}
                          onKeyDown={(e) => {
                            if (e.key === "Enter" || e.key === " ") {
                              e.stopPropagation();
                              toggleCandidate(person);
                            }
                          }}
                          className="rounded-full p-0.5 hover:bg-muted-foreground/20"
                        >
                          <X className="h-3 w-3" />
                        </span>
                      </Badge>
                    ))
                  )}
                </button>
              </PopoverTrigger>
              <PopoverContent
                className="w-(--radix-popover-trigger-width) min-w-(--radix-popover-trigger-width) p-0"
                align="start"
              >
                <Command shouldFilter={false}>
                  <CommandInput
                    placeholder="Type 2+ characters..."
                    value={query}
                    onValueChange={setQuery}
                  />
                  <CommandList>
                    <CommandEmpty>
                      {searching
                        ? "Searching..."
                        : query.trim().length < 2
                          ? "Type at least 2 characters to search."
                          : "No Central Office members match."}
                    </CommandEmpty>
                    <CommandGroup>
                      {results.map((candidate) => {
                        const hasAccess = sharedUserIds.has(candidate.id);
                        const isSelected = selectedIds.has(candidate.id);
                        return (
                          <CommandItem
                            key={candidate.id}
                            value={candidate.id}
                            disabled={hasAccess}
                            onSelect={() => toggleCandidate(candidate)}
                            className="flex items-center justify-between gap-2 py-2"
                          >
                            <div className="min-w-0 flex-1">
                              <div className="truncate text-xs font-medium text-foreground">
                                {candidate.fullName}
                              </div>
                              <div className="truncate text-[11px] text-muted-foreground">
                                {[candidate.email, candidate.department].filter(Boolean).join(" · ")}
                              </div>
                            </div>
                            {hasAccess ? (
                              <span className="shrink-0 text-[10px] font-medium text-muted-foreground">
                                Has access
                              </span>
                            ) : (
                              isSelected && <Check className="h-3.5 w-3.5 shrink-0 text-primary" />
                            )}
                          </CommandItem>
                        );
                      })}
                    </CommandGroup>
                  </CommandList>
                </Command>
              </PopoverContent>
            </Popover>
          </div>

          {selected.length > 0 && (
            <div className="space-y-1.5">
              <Label className="text-xs font-semibold">Message (optional)</Label>
              <Textarea
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1000}
                rows={2}
                placeholder="Add a note for the people you're sharing with..."
                className="resize-none text-xs"
              />
            </div>
          )}

          {/* People with access */}
          <div className="space-y-2">
            <Label className="text-xs font-semibold">
              Shared with{shares.length > 0 ? ` (${shares.length})` : ""}
            </Label>
            {loadingShares ? (
              <div className="flex items-center gap-2 text-xs text-muted-foreground">
                <Loader2 className="h-3.5 w-3.5 animate-spin" /> Loading...
              </div>
            ) : shares.length === 0 ? (
              <p className="text-xs text-muted-foreground">
                Not shared with anyone yet. Admins and Surveillance Managers always have access.
              </p>
            ) : (
              <ul className="divide-y rounded-lg border">
                {shares.map((share) => (
                  <li key={share.id} className="flex items-center gap-3 px-3 py-2.5">
                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-blue-50 text-[11px] font-semibold text-blue-700 dark:bg-blue-950/50 dark:text-blue-300">
                      {initials(share.sharedWithName)}
                    </div>
                    <div className="min-w-0 flex-1">
                      <div className="truncate text-xs font-medium text-foreground">
                        {share.sharedWithName || "Unknown user"}
                        {share.sharedWithEmail && (
                          <span className="font-normal text-muted-foreground">
                            {" "}
                            · {share.sharedWithEmail}
                          </span>
                        )}
                      </div>
                      <div className="truncate text-[11px] text-muted-foreground">
                        Shared by {share.sharedByName || "—"} · {formatShortDateTime(share.sharedAt)}
                        {" · "}
                        {share.lastViewedAt
                          ? `Viewed ${formatShortDateTime(share.lastViewedAt)}`
                          : "Not opened yet"}
                      </div>
                    </div>
                    <Button
                      type="button"
                      variant="ghost"
                      size="sm"
                      disabled={removingId === share.id}
                      onClick={() => handleRemove(share)}
                      className="h-8 w-8 shrink-0 p-0 text-muted-foreground hover:bg-rose-50 hover:text-rose-600 dark:hover:bg-rose-950/30"
                      title="Remove access"
                    >
                      {removingId === share.id ? (
                        <Loader2 className="h-3.5 w-3.5 animate-spin" />
                      ) : (
                        <X className="h-4 w-4" />
                      )}
                    </Button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={() => onOpenChange(false)} disabled={submitting}>
            Done
          </Button>
          <Button onClick={handleShare} disabled={submitting || selected.length === 0} className="gap-1.5">
            {submitting ? (
              <Loader2 className="h-4 w-4 animate-spin" />
            ) : (
              <UserPlus className="h-4 w-4" />
            )}
            Share{selected.length > 0 ? ` with ${selected.length}` : ""}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
