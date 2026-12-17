import {
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type FormEvent,
  type ReactNode,
} from "react";
import { Download, FileSpreadsheet, Loader2, Search, Upload, UsersRound, X } from "lucide-react";
import * as XLSX from "xlsx";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog";
import { Button } from "@/components/ui/button";
import { getBuddyEmail, getBuddyName, getBuddySendId, getImageUrl } from "../chatHealper";
import { getInitial } from "../sidebar/chatSidebarUtils";
import { AvatarImg, BuddyRow } from "./GroupDialogParts";

const idOf = (buddy: any) => String(getBuddySendId(buddy));
const inputClass =
  "h-10 w-full rounded-md border border-input bg-background px-3 text-sm text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring";

type ImportColumn = {
  index: number;
  label: string;
  values: string[];
};

/* ------------------------------------------------------------------ */
/*  Shared pieces                                                      */
/* ------------------------------------------------------------------ */

function ErrorMessage({ error }: { error: string | null }) {
  if (!error) return null;
  return (
    <div
      role="alert"
      className="rounded-lg border border-destructive/30 bg-destructive/10 px-4 py-2.5 text-sm text-destructive"
    >
      {error}
    </div>
  );
}

function SearchField({
  value,
  onChange,
  id,
  loading = false,
}: {
  value: string;
  onChange: (value: string) => void;
  id: string;
  loading?: boolean;
}) {
  return (
    <div className="relative">
      {loading ? (
        <Loader2
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 animate-spin text-primary"
          aria-label="Searching people"
        />
      ) : (
        <Search
          className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground"
          aria-hidden="true"
        />
      )}
      <input
        id={id}
        type="search"
        aria-label="Search people"
        placeholder="Search people"
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`${inputClass} pl-9`}
      />
    </div>
  );
}

function SelectedChips({
  selectedMembers,
  onRemove,
}: {
  selectedMembers: any[];
  onRemove: (userId: string) => void;
}) {
  if (selectedMembers.length === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Select at least one person to start the group.
      </p>
    );
  }
  return (
    <ul className="flex flex-wrap gap-1.5">
      {selectedMembers.map((buddy) => {
        const userId = idOf(buddy);
        const name = getBuddyName(buddy);
        return (
          <li
            key={userId}
            className="inline-flex items-center gap-1.5 rounded-full border bg-muted/50 py-1 pl-1.5 pr-1"
          >
            <AvatarImg src={getImageUrl(buddy)} fallback={getInitial(name)} size="sm" />
            <span className="max-w-[120px] truncate text-sm text-foreground">{name}</span>
            <button
              type="button"
              aria-label={`Remove ${name}`}
              onClick={() => onRemove(userId)}
              className="flex h-5 w-5 items-center justify-center rounded-full text-muted-foreground hover:bg-destructive/10 hover:text-destructive focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            >
              <X className="h-3 w-3" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}

function BuddyList({
  members,
  isChecked,
  onToggle,
  loading = false,
  emptyText = "No people found.",
  className = "max-h-[360px]",
}: {
  members: any[];
  isChecked: (userId: string) => boolean;
  onToggle: (userId: string) => void;
  loading?: boolean;
  emptyText?: string;
  className?: string;
}) {
  return (
    <div className={`overflow-y-auto rounded-lg border p-1 ${className}`}>
      {loading ? (
        <div className="flex justify-center py-8">
          <Loader2 className="h-5 w-5 animate-spin text-primary" aria-label="Loading people" />
        </div>
      ) : members.length === 0 ? (
        <p className="py-8 text-center text-sm text-muted-foreground">{emptyText}</p>
      ) : (
        members.map((buddy) => {
          const userId = idOf(buddy);
          return (
            <BuddyRow key={userId} buddy={buddy} checked={isChecked(userId)} onToggle={onToggle} />
          );
        })
      )}
    </div>
  );
}

function SubmitLabel({ busy, idle, working }: { busy: boolean; idle: string; working: string }) {
  return busy ? (
    <>
      <Loader2 className="mr-2 h-4 w-4 animate-spin" />
      {working}
    </>
  ) : (
    <>{idle}</>
  );
}

function uniqueCellValues(values: string[]) {
  const seen = new Set<string>();
  return values.filter((value) => {
    const normalized = value.toLowerCase();
    if (seen.has(normalized)) return false;
    seen.add(normalized);
    return true;
  });
}

function getColumnLabel(value: unknown, index: number) {
  const label = String(value ?? "").trim();
  return label || `Column ${index + 1}`;
}

function preferredColumnIndex(columns: ImportColumn[]) {
  const preferred = columns.findIndex(({ label }) => {
    const normalized = label.toLowerCase().replace(/[^a-z0-9]/g, "");
    return ["userid", "memberid", "employeeid", "staffid", "email", "ntid"].includes(normalized);
  });
  return preferred >= 0 ? preferred : 0;
}

interface MemberImportDialogProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (identifiers: string[]) => Promise<void>;
}

function MemberImportDialog({ open, onClose, onSubmit }: MemberImportDialogProps) {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [fileName, setFileName] = useState("");
  const [columns, setColumns] = useState<ImportColumn[]>([]);
  const [selectedColumnIndex, setSelectedColumnIndex] = useState<number | null>(null);
  const [parsing, setParsing] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const selectedColumn =
    selectedColumnIndex === null ? undefined : columns[selectedColumnIndex];

  const reset = () => {
    setFileName("");
    setColumns([]);
    setSelectedColumnIndex(null);
    setParsing(false);
    setSubmitting(false);
    setError(null);
    if (fileInputRef.current) fileInputRef.current.value = "";
  };

  const handleClose = () => {
    if (parsing || submitting) return;
    reset();
    onClose();
  };

  const handleFileChange = async (event: ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    if (!file) return;

    setFileName(file.name);
    setColumns([]);
    setSelectedColumnIndex(null);
    setError(null);
    setParsing(true);

    try {
      const workbook = XLSX.read(await file.arrayBuffer(), { type: "array" });
      const firstSheetName = workbook.SheetNames[0];
      if (!firstSheetName) throw new Error("The file does not contain a worksheet.");

      const worksheet = workbook.Sheets[firstSheetName];
      if (!worksheet) throw new Error("The first worksheet could not be read.");

      const rows = XLSX.utils.sheet_to_json<unknown[]>(worksheet, {
        header: 1,
        blankrows: false,
        defval: "",
        raw: false,
      });
      const headerRow = rows[0];
      if (!headerRow || headerRow.length === 0) {
        throw new Error("The file must have a header row.");
      }

      const parsedColumns = headerRow.map((header, index) => ({
        index,
        label: getColumnLabel(header, index),
        values: uniqueCellValues(
          rows
            .slice(1)
            .map((row) => String(row[index] ?? "").trim())
            .filter(Boolean),
        ),
      }));

      if (parsedColumns.every((column) => column.values.length === 0)) {
        throw new Error("The file does not contain any member values.");
      }

      setColumns(parsedColumns);
      setSelectedColumnIndex(preferredColumnIndex(parsedColumns));
    } catch (parseError) {
      setError(parseError instanceof Error ? parseError.message : "Unable to read this file.");
    } finally {
      setParsing(false);
    }
  };

  const downloadTemplate = () => {
    const blob = new Blob(["email\n<user-email-or-ntid>\n"], {
      type: "text/csv;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = "group-members-template.csv";
    link.click();
    URL.revokeObjectURL(url);
  };

  const submit = async () => {
    if (!selectedColumn || selectedColumn.values.length === 0) return;

    setSubmitting(true);
    setError(null);
    try {
      await onSubmit(selectedColumn.values);
      reset();
      onClose();
    } catch (submitError) {
      setError(submitError instanceof Error ? submitError.message : "Unable to match users.");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Dialog open={open} onOpenChange={(value) => !value && handleClose()}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle className="flex items-center gap-2 text-lg font-normal">
            <FileSpreadsheet className="h-5 w-5 text-primary" />
            Import members from file
          </DialogTitle>
          <DialogDescription>
            Upload a CSV or Excel file, then choose the column containing an email or NTID.
          </DialogDescription>
        </DialogHeader>

        <div className="space-y-4">
          <div className="rounded-lg border border-primary/20 bg-primary/5 p-3 text-sm">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="font-medium text-foreground">How to prepare the file</p>
                <ol className="mt-2 list-decimal space-y-1 pl-4 text-xs text-muted-foreground">
                  <li>Use CSV or Excel format with the first row as column headers.</li>
                  <li>Put each user&apos;s email or NTID in one column named <code>email</code> or <code>ntid</code>.</li>
                  <li>Upload the file, select the matching column tag, and click Submit.</li>
                  <li>Review the imported count, then click Create group.</li>
                </ol>
              </div>
              <Button type="button" variant="outline" size="sm" onClick={downloadTemplate}>
                <Download className="h-3.5 w-3.5" />
                Sample
              </Button>
            </div>
            <p className="mt-2 text-xs text-muted-foreground">
              No database ID is required. Values must exactly match the user&apos;s email or NTID; duplicate and blank values are removed automatically.
            </p>
          </div>

          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.xlsx,.xls"
            className="sr-only"
            onChange={handleFileChange}
          />
          <button
            type="button"
            className="flex w-full flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-primary/40 bg-primary/5 px-4 py-8 text-center transition-colors hover:bg-primary/10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            onClick={() => fileInputRef.current?.click()}
            disabled={parsing || submitting}
          >
            <Upload className="h-6 w-6 text-primary" />
            <span className="text-sm font-medium text-foreground">
              {fileName || "Choose a CSV or Excel file"}
            </span>
            <span className="text-xs text-muted-foreground">Supported: .csv, .xlsx, .xls</span>
          </button>

          {parsing && (
            <div className="flex items-center gap-2 text-sm text-muted-foreground" role="status">
              <Loader2 className="h-4 w-4 animate-spin" /> Reading file...
            </div>
          )}

          <ErrorMessage error={error} />

          {columns.length > 0 && (
            <div className="space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <p className="text-sm text-foreground">Columns found</p>
                  <p className="text-xs text-muted-foreground">Select one column to import.</p>
                </div>
                <span className="text-xs text-muted-foreground">
                  {selectedColumn?.values.length ?? 0} values
                </span>
              </div>

              <div className="flex flex-wrap gap-2" role="group" aria-label="File columns">
                {columns.map((column) => {
                  const selected = selectedColumnIndex === column.index;
                  return (
                    <button
                      key={`${column.index}-${column.label}`}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => setSelectedColumnIndex(column.index)}
                      className={`rounded-full border px-3 py-1.5 text-xs font-medium transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring ${
                        selected
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-border bg-muted/40 text-foreground hover:border-primary/50 hover:bg-accent"
                      }`}
                    >
                      {column.label} ({column.values.length})
                    </button>
                  );
                })}
              </div>

              {selectedColumn && (
                <div className="rounded-lg border bg-muted/20 p-3">
                  <p className="mb-2 text-xs font-medium text-muted-foreground">
                    Preview from "{selectedColumn.label}"
                  </p>
                  <div className="flex flex-wrap gap-1.5">
                    {selectedColumn.values.slice(0, 8).map((value) => (
                      <span
                        key={value}
                        className="max-w-full truncate rounded-md border bg-background px-2 py-1 text-xs text-foreground"
                        title={value}
                      >
                        {value}
                      </span>
                    ))}
                    {selectedColumn.values.length > 8 && (
                      <span className="px-1 py-1 text-xs text-muted-foreground">
                        +{selectedColumn.values.length - 8} more
                      </span>
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </div>

        <DialogFooter>
          <Button
            type="button"
            variant="ghost"
            onClick={handleClose}
            disabled={parsing || submitting}
          >
            Cancel
          </Button>
          <Button
            type="button"
            onClick={submit}
            disabled={
              parsing || submitting || !selectedColumn || selectedColumn.values.length === 0
            }
          >
            {submitting ? (
              <>
                <Loader2 className="h-4 w-4 animate-spin" /> Matching users...
              </>
            ) : (
              <>Submit{selectedColumn ? ` (${selectedColumn.values.length})` : ""}</>
            )}
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}

/* ------------------------------------------------------------------ */
/*  Group creation (shared form used by the dialog and the page)       */
/* ------------------------------------------------------------------ */

interface GroupCreationDialogProps {
  error: string | null;
  members: any[];
  departmentOptions?: { id: string; name: string }[];
  departmentLoading?: boolean;
  onClose: () => void;
  onCreate: () => void;
  onClearSelectedMembers?: () => void;
  onDepartmentChange?: (departmentId: string) => void;
  onSearchChange: (value: string) => void;
  onSelectMember: (userId: string) => void;
  onSelectAllMembers?: () => void | Promise<void>;
  open: boolean;
  search: string;
  selectedDepartmentId?: string;
  selectedMembers: any[];
  selectingAllMembers?: boolean;
  title: string;
  onTitleChange: (value: string) => void;
  onImportMemberIds: (memberIds: string[]) => void;
  onRemoveImportedMemberIds: (memberIds: string[]) => void;
  selectedMemberIds: string[];
  unmatchedMemberIdentifiers?: string[];
  creating: boolean;
  loading?: boolean;
  hasMoreMembers?: boolean;
  onLoadMoreMembers?: () => void;
  page?: boolean;
}

type GroupFormProps = Omit<GroupCreationDialogProps, "open" | "page"> & {
  listClassName?: string;
};

function GroupCreationForm({
  error,
  members,
  departmentOptions = [],
  departmentLoading = false,
  onClose,
  onCreate,
  onClearSelectedMembers,
  onDepartmentChange = () => undefined,
  onSearchChange,
  onSelectMember,
  onSelectAllMembers,
  search,
  selectedDepartmentId = "",
  selectedMembers,
  selectingAllMembers = false,
  selectedMemberIds = [],
  unmatchedMemberIdentifiers = [],
  title,
  onTitleChange,
  onImportMemberIds = async () => undefined,
  onRemoveImportedMemberIds = () => undefined,
  creating,
  loading = false,
  hasMoreMembers = false,
  onLoadMoreMembers,
  listClassName,
  header,
  footerClassName = "",
}: GroupFormProps & { header: ReactNode; footerClassName?: string }) {
  const [importDialogOpen, setImportDialogOpen] = useState(false);
  const [unmatchedConfirmOpen, setUnmatchedConfirmOpen] = useState(false);
  const canCreate = !creating && title.trim().length > 0 && selectedMemberIds.length > 0;
  const hint = !title.trim()
    ? "Enter a group name to continue."
    : selectedMemberIds.length === 0
      ? "Select at least one person."
      : "";

  const submit = (event: FormEvent) => {
    event.preventDefault();
    if (!canCreate) return;
    if (unmatchedMemberIdentifiers.length > 0) {
      setUnmatchedConfirmOpen(true);
      return;
    }
    onCreate();
  };

  const selectedMemberIdSet = new Set(selectedMembers.map((member) => idOf(member)));
  const importedMemberIds = selectedMemberIds.filter((memberId) => !selectedMemberIdSet.has(memberId));

  return (
    <form onSubmit={submit} className="space-y-5">
      {header}

      <div className="space-y-2">
        <label htmlFor="new-group-title" className="text-sm text-foreground">
          Group name
        </label>
        <input
          id="new-group-title"
          autoFocus
          type="text"
          maxLength={80}
          placeholder="Enter a group name"
          value={title}
          onChange={(event) => onTitleChange(event.target.value)}
          className={inputClass}
        />
      </div>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
        <div className="min-w-0 flex-1 space-y-2">
          <label htmlFor="new-group-department" className="text-sm text-foreground">
            Select department
          </label>
          <select
            id="new-group-department"
            value={selectedDepartmentId}
            onChange={(event) => onDepartmentChange(event.target.value)}
            disabled={creating || departmentLoading}
            className={inputClass}
          >
            <option value="">All departments</option>
            {departmentOptions.map((department) => (
              <option key={department.id} value={department.id}>
                {department.name}
              </option>
            ))}
          </select>
        </div>
        <span className="text-center text-sm text-muted-foreground sm:pb-2">or</span>
        <Button
          type="button"
          variant="outline"
          onClick={() => setImportDialogOpen(true)}
          disabled={creating}
          className="shrink-0"
        >
          <Upload className="h-3.5 w-3.5" />
          Import file
        </Button>
      </div>
      <p className="text-xs text-muted-foreground">
        Show users from a department or choose people below.
      </p>

      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm text-foreground">Members</h2>
          <div className="flex items-center gap-2">
            <span className="text-xs text-muted-foreground">
              {selectedMemberIds.length} selected
            </span>
            {selectedMemberIds.length > 0 && onClearSelectedMembers && (
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={onClearSelectedMembers}
                disabled={creating}
              >
                Clear all
              </Button>
            )}
            {selectedDepartmentId && onSelectAllMembers && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => void onSelectAllMembers()}
                disabled={creating || loading || selectingAllMembers}
              >
                {selectingAllMembers && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                {selectingAllMembers ? "Selecting..." : "Select all department users"}
              </Button>
            )}
          </div>
        </div>
        {(selectedMembers.length > 0 || importedMemberIds.length === 0) && (
          <SelectedChips selectedMembers={selectedMembers} onRemove={onSelectMember} />
        )}
        {importedMemberIds.length > 0 && (
          <div className="rounded-lg border border-primary/20 bg-primary/5 px-3 py-2">
            <div className="flex items-center justify-between gap-2">
              <p className="text-xs text-foreground">
                {importedMemberIds.length} member identifiers imported from file
              </p>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                className="h-7 px-2 text-xs"
                onClick={() => onRemoveImportedMemberIds(importedMemberIds)}
                disabled={creating}
              >
                Clear
              </Button>
            </div>
            <p
              className="mt-1 truncate text-xs text-muted-foreground"
              title={importedMemberIds.join(", ")}
            >
              {importedMemberIds.slice(0, 4).join(", ")}
              {importedMemberIds.length > 4 ? ` +${importedMemberIds.length - 4} more` : ""}
            </p>
          </div>
        )}
        {unmatchedMemberIdentifiers.length > 0 && (
          <div className="rounded-lg border border-destructive/50 bg-destructive/5 px-3 py-2">
            <p className="text-xs font-medium text-destructive">
              {unmatchedMemberIdentifiers.length} users were not found
            </p>
            <div className="mt-2 flex max-h-28 flex-wrap gap-1.5 overflow-y-auto">
              {unmatchedMemberIdentifiers.map((identifier, index) => (
                <span
                  key={`${identifier}-${index}`}
                  className="max-w-full truncate rounded-full border border-destructive/50 bg-destructive/10 px-2 py-1 text-xs text-destructive"
                  title={identifier}
                >
                  {identifier}
                </span>
              ))}
            </div>
            <p className="mt-2 text-xs text-destructive/80">
              Check that each value exactly matches the user&apos;s email or NTID.
            </p>
          </div>
        )}
        <SearchField
          id="new-group-search"
          loading={loading}
          value={search}
          onChange={onSearchChange}
        />
        <ErrorMessage error={error} />
        <BuddyList
          members={members}
          loading={loading}
          className={listClassName}
          isChecked={(userId) => selectedMembers.some((member) => idOf(member) === userId)}
          onToggle={onSelectMember}
        />
        {hasMoreMembers && onLoadMoreMembers && (
          <Button
            type="button"
            variant="outline"
            className="w-full"
            onClick={onLoadMoreMembers}
            disabled={loading}
          >
            Load more people
          </Button>
        )}
      </div>

      <MemberImportDialog
        open={importDialogOpen}
        onClose={() => setImportDialogOpen(false)}
        onSubmit={onImportMemberIds}
      />

      <Dialog open={unmatchedConfirmOpen} onOpenChange={setUnmatchedConfirmOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Some users were not matched</DialogTitle>
            <DialogDescription>
              {unmatchedMemberIdentifiers.length} uploaded user
              {unmatchedMemberIdentifiers.length === 1 ? " was" : "s were"} not found. You can add
              {unmatchedMemberIdentifiers.length === 1 ? " this user" : " them"} manually later.
            </DialogDescription>
          </DialogHeader>

          <div className="rounded-lg border border-destructive/50 bg-destructive/5 p-3">
            <p className="text-xs font-medium text-destructive">Unmatched users</p>
            <div className="mt-2 flex max-h-24 flex-wrap gap-1.5 overflow-y-auto">
              {unmatchedMemberIdentifiers.map((identifier, index) => (
                <span
                  key={`${identifier}-${index}`}
                  className="max-w-full truncate rounded-full border border-destructive/50 bg-destructive/10 px-2 py-1 text-xs text-destructive"
                  title={identifier}
                >
                  {identifier}
                </span>
              ))}
            </div>
          </div>

          <DialogFooter>
            <Button
              type="button"
              variant="ghost"
              onClick={() => setUnmatchedConfirmOpen(false)}
              disabled={creating}
            >
              Go back
            </Button>
            <Button
              type="button"
              onClick={() => {
                setUnmatchedConfirmOpen(false);
                onCreate();
              }}
              disabled={creating}
            >
              Create with matched users
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <div className={`flex items-center justify-end gap-2 ${footerClassName}`}>
        <span className="mr-auto text-xs text-muted-foreground" role="status">
          {hint}
        </span>
        <Button type="button" variant="ghost" onClick={onClose} disabled={creating}>
          Cancel
        </Button>
        <Button type="submit" disabled={!canCreate}>
          <SubmitLabel busy={creating} idle="Create group" working="Creating…" />
        </Button>
      </div>
    </form>
  );
}

export function GroupCreationDialog({ open, onClose, ...form }: GroupCreationDialogProps) {
  const { page: _page, ...rest } = form;
  return (
    <Dialog open={open} onOpenChange={(value) => !value && onClose()}>
      <DialogContent className="max-w-2xl">
        <GroupCreationForm
          {...rest}
          onClose={onClose}
          header={
            <div className="flex items-center gap-3">
              <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UsersRound className="h-5 w-5" />
              </span>
              <DialogHeader className="space-y-0.5 text-left">
                <DialogTitle className="text-xl font-normal">New group</DialogTitle>
                <DialogDescription>Create a space for your team and friends.</DialogDescription>
              </DialogHeader>
            </div>
          }
        />
      </DialogContent>
    </Dialog>
  );
}

/** The same group form rendered in the ChatSystem body instead of a modal. */
export function GroupCreationPage(props: Omit<GroupCreationDialogProps, "open" | "page">) {
  return (
    <section className="flex h-full min-h-0 min-w-0 flex-1 flex-col overflow-y-auto bg-background text-foreground">
      <div className="mx-auto w-full max-w-2xl p-4 sm:p-8">
        <GroupCreationForm
          {...props}
          listClassName="max-h-[420px]"
          footerClassName="border-t pt-4"
          header={
            <header className="flex items-center gap-3">
              <span className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                <UsersRound className="h-6 w-6" />
              </span>
              <div>
                <h1 className="font-display text-2xl font-normal">Create a group</h1>
                <p className="mt-0.5 text-sm text-muted-foreground">
                  Start a conversation with a team or group of people.
                </p>
              </div>
            </header>
          }
        />
      </div>
    </section>
  );
}

/* ------------------------------------------------------------------ */
/*  AddMembersDialog                                                   */
/* ------------------------------------------------------------------ */

interface AddMembersDialogProps {
  error: string | null;
  members: any[];
  onAdd: () => void;
  onClose: () => void;
  onSelect: (userId: string) => void;
  open: boolean;
  selectedIds: string[];
  adding: boolean;
  loading?: boolean;
  hasMoreMembers?: boolean;
  onLoadMoreMembers?: () => void;
  onSearchChange?: (value: string) => void;
}

export function AddMembersDialog({
  error,
  members,
  onAdd,
  onClose,
  onSelect,
  open,
  selectedIds,
  adding,
  onSearchChange,
  loading = false,
  hasMoreMembers = false,
  onLoadMoreMembers,
}: AddMembersDialogProps) {
  const [search, setSearch] = useState("");

  const filteredMembers = useMemo(() => {
    const query = search.trim().toLowerCase();
    if (!query) return members;
    return members.filter((buddy) =>
      [getBuddyName(buddy), getBuddyEmail(buddy), getBuddySendId(buddy)].some((value) =>
        String(value || "")
          .toLowerCase()
          .includes(query),
      ),
    );
  }, [members, search]);

  // Cancel, the X button and clicking outside all clear the search the same way.
  const handleClose = () => {
    setSearch("");
    onSearchChange?.("");
    onClose();
  };

  const emptyText =
    members.length === 0 ? "Everyone available is already in this group." : "No people found.";

  return (
    <Dialog open={open} onOpenChange={(value) => !value && handleClose()}>
      <DialogContent>
        <DialogHeader>
          <DialogTitle className="text-lg font-normal">Add people to group</DialogTitle>
          <DialogDescription>Choose who should join this conversation.</DialogDescription>
        </DialogHeader>

        <div className="space-y-3">
          <ErrorMessage error={error} />
          <SearchField
            id="add-members-search"
            loading={loading}
            value={search}
            onChange={(value) => {
              setSearch(value);
              onSearchChange?.(value);
            }}
          />
          <BuddyList
            members={filteredMembers}
            loading={loading}
            emptyText={emptyText}
            isChecked={(userId) => selectedIds.includes(userId)}
            onToggle={onSelect}
          />
          {hasMoreMembers && onLoadMoreMembers && (
            <Button
              type="button"
              variant="outline"
              className="w-full"
              onClick={onLoadMoreMembers}
              disabled={loading}
            >
              Load more people
            </Button>
          )}
        </div>

        <DialogFooter>
          <Button type="button" variant="ghost" onClick={handleClose} disabled={adding}>
            Cancel
          </Button>
          <Button type="button" onClick={onAdd} disabled={adding || selectedIds.length === 0}>
            <SubmitLabel
              busy={adding}
              idle={selectedIds.length > 0 ? `Add ${selectedIds.length}` : "Add"}
              working="Adding…"
            />
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
