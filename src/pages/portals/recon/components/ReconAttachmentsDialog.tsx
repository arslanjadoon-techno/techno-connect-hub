import { Fragment, useRef, useState, type RefObject } from "react";
import { ExternalLink, Loader2, Paperclip, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { reconAdminService } from "@/services/portals/recon";
import type { ReconManualEntry } from "@/services/portals/recon/types";

export const attachmentKeys = (entry: ReconManualEntry | null | undefined): string[] => {
  try {
    return entry?.attachments ? JSON.parse(entry.attachments) : [];
  } catch {
    return [];
  }
};

export async function openAttachment(entryId: number, key: string) {
  try {
    window.open(await reconAdminService.getManualEntryAttachmentUrl(entryId, key), "_blank", "noopener");
  } catch (error) {
    toast.error(error instanceof Error ? error.message : "Failed to open file.");
  }
}

export function ReconAttachmentList({ entry, canEdit, onChanged }: { entry: ReconManualEntry; canEdit: boolean; onChanged: () => Promise<void> | void }) {
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const keys = attachmentKeys(entry);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      await reconAdminService.uploadManualEntryAttachments(entry.id, Array.from(files));
      toast.success(`${files.length} file(s) attached.`);
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to upload files.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  const remove = async (key: string) => {
    setBusy(true);
    try {
      await reconAdminService.deleteManualEntryAttachment(entry.id, key);
      toast.success("File removed.");
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to remove file.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="space-y-1.5">
      <AttachHeader count={keys.length} canEdit={canEdit} busy={busy} inputRef={inputRef} onFiles={upload} />
      {keys.length > 0 && (
        <ul className="divide-y rounded-md border bg-background">
          {keys.map((key) => (
            <li key={key} className="flex items-center justify-between gap-2 px-2.5 py-1 text-sm">
              <button type="button" onClick={() => void openAttachment(entry.id, key)} className="flex min-w-0 cursor-pointer items-center gap-2 text-primary hover:underline">
                <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                <span className="truncate">{key.split("/").pop()}</span>
              </button>
              {canEdit && <Button type="button" variant="ghost" size="icon" className="h-6 w-6 text-destructive" disabled={busy} onClick={() => void remove(key)}><Trash2 className="h-3.5 w-3.5" /></Button>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

function AttachHeader({ count, canEdit, busy, inputRef, onFiles }: { count: number; canEdit: boolean; busy: boolean; inputRef: RefObject<HTMLInputElement | null>; onFiles: (files: FileList | null) => void }) {
  return (
    <div className="flex items-center justify-between gap-2">
      <p className="flex items-center gap-1.5 text-sm font-medium">
        <Paperclip className="h-4 w-4 text-muted-foreground" /> Attachments
        <span className="text-xs font-normal text-muted-foreground">{count ? `(${count})` : "· none"}</span>
      </p>
      {canEdit && (
        <>
          <input ref={inputRef} type="file" multiple accept="image/*,application/pdf" className="hidden" onChange={(e) => onFiles(e.target.files)} />
          <Button type="button" variant="outline" size="sm" className="h-7 px-2.5 text-xs" onClick={() => inputRef.current?.click()} disabled={busy}>
            {busy ? <Loader2 className="mr-1 h-3.5 w-3.5 animate-spin" /> : <Paperclip className="mr-1 h-3.5 w-3.5" />} Attach files
          </Button>
        </>
      )}
    </div>
  );
}

export function ReconAttachNew({ storeCode, salesDate, market, canEdit, onChanged }: { storeCode: string; salesDate: string; market: string; canEdit: boolean; onChanged: () => Promise<void> | void }) {
  const [busy, setBusy] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);

  const upload = async (files: FileList | null) => {
    if (!files?.length) return;
    setBusy(true);
    try {
      const entry = await reconAdminService.addManualEntry({ entryType: 2, entryDate: salesDate, storeCode, market });
      await reconAdminService.uploadManualEntryAttachments(entry.id, Array.from(files));
      toast.success(`${files.length} file(s) attached.`);
      await onChanged();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Failed to upload files.");
    } finally {
      setBusy(false);
      if (inputRef.current) inputRef.current.value = "";
    }
  };

  return <AttachHeader count={0} canEdit={canEdit} busy={busy} inputRef={inputRef} onFiles={upload} />;
}

export function ReconAttachmentsDialog({ title, entries, canEdit, onChanged, onClose }: { title: string | null; entries: ReconManualEntry[]; canEdit: boolean; onChanged: () => Promise<void> | void; onClose: () => void }) {
  return (
    <Dialog open={title != null} onOpenChange={(open) => !open && onClose()}>
      <DialogContent className="max-h-[85vh] overflow-y-auto sm:max-w-lg">
        <DialogHeader>
          <DialogTitle>Attachments – {title}</DialogTitle>
        </DialogHeader>
        {entries.length === 0 ? <p className="py-6 text-center text-sm text-muted-foreground">No envelope entry found.</p> : entries.map((entry) => (
          <Fragment key={entry.id}>
            {entries.length > 1 && <p className="text-xs font-semibold text-muted-foreground">Envelope {Number(entry.actualAmount ?? entry.amount ?? 0).toLocaleString("en-US", { minimumFractionDigits: 2 })}</p>}
            <ReconAttachmentList entry={entry} canEdit={canEdit} onChanged={onChanged} />
          </Fragment>
        ))}
        <DialogFooter>
          <Button variant="outline" onClick={onClose}>Close</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
