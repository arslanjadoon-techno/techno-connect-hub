import { useState, type ReactNode, useEffect } from "react";
import { useAuth } from "@/lib/auth";
import { isAdmin } from "@/lib/permissions";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog";
import { Plus, Pencil, Trash2, Loader2 } from "lucide-react";
import { DataTable, type Column } from "./data-table";

export function AdminGuard({ children }: { children: ReactNode }) {
  const { user } = useAuth();
  if (!user) return null;
  if (!isAdmin(user)) {
    return (
      <div className="mx-auto max-w-md py-20 text-center">
        <h2 className="font-display text-xl font-semibold">Admins only</h2>
        <p className="mt-2 text-sm text-muted-foreground">You don't have access to this page.</p>
      </div>
    );
  }
  return <>{children}</>;
}

interface CrudPageProps<T> {
  title?: string;
  subtitle?: string;
  rows: T[];
  columns: Column<T>[];
  rowKey: (row: T) => string;
  renderForm: (initial: T | null, close: () => void) => ReactNode;
  onDelete: (row: T) => void;
  createLabel?: string;
  headerActions?: ReactNode;
  extraToolbar?: ReactNode;
  pageSize?: number;
  isSaving?: boolean;
  isLoading?: boolean;
  onRowClick?: (row: T) => void;
  rowClassName?: (row: T, index: number) => string | undefined;
  subHeaderRow?: ReactNode;
  footerRow?: ReactNode;
  /** When set, the Edit pencil button calls this handler instead of opening the inline dialog form. */
  onEditClick?: (row: T) => void;
  /** Async hook called before opening the edit modal, e.g. to fetch full details by ID */
  onBeforeEdit?: (row: T) => Promise<T | void>;
  extraRowActions?: (row: T) => ReactNode;
  hideEdit?: boolean;
  hideDelete?: boolean;
  /** Function to dynamically check if delete is disabled for a row, and provide an optional tooltip message */
  isDeleteDisabled?: (
    row: T,
  ) => boolean | { disabled: boolean; tooltip?: string } | string | undefined;
  searchPlaceholder?: string;

  // Backend sync parameters
  rowCount?: number;
  page?: number;
  onPageChange?: (newPage: number) => void;
  onPageSizeChange?: (newSize: number) => void;

  // Controlled / server search
  searchValue?: string;
  onSearchChange?: (val: string) => void;
  serverSearch?: boolean;
  isSearching?: boolean;

  /** Opens the Add dialog automatically once (e.g. a caller deep-linking here with `?add=1`) - skips the extra click otherwise needed to open it manually. */
  autoOpenAdd?: boolean;
  /** Opens the Edit dialog automatically for the row whose rowKey matches this, once that row is present in `rows` (e.g. a caller deep-linking here with `?edit=<id>`). */
  autoEditRowKey?: string;
  /** Called once the auto-open-add/edit above has actually happened, so the caller can clear whatever flag triggered it (e.g. the `?add=1`/`?edit=` query param) and avoid reopening on a later re-render. */
  onAutoOpenHandled?: () => void;
}

export function CrudPage<T>({
  title,
  subtitle,
  rows,
  columns,
  rowKey,
  renderForm,
  onDelete,
  createLabel = "Add new",
  headerActions,
  extraToolbar,
  pageSize = 10,
  isSaving = false,
  isLoading = false,
  onRowClick,
  rowClassName,
  subHeaderRow,
  footerRow,
  onEditClick,
  onBeforeEdit,
  extraRowActions,
  hideEdit = false,
  hideDelete = false,
  isDeleteDisabled,
  searchPlaceholder,
  rowCount,
  page,
  onPageChange,
  onPageSizeChange,
  searchValue,
  onSearchChange,
  serverSearch,
  isSearching,
  autoOpenAdd,
  autoEditRowKey,
  onAutoOpenHandled,
}: CrudPageProps<T>) {
  const [editing, setEditing] = useState<T | null>(null);
  const [open, setOpen] = useState(false);
  const [loadingEditKey, setLoadingEditKey] = useState<string | null>(null);

  const [activeDeleteKey, setActiveDeleteKey] = useState<string | null>(null);

  useEffect(() => {
    if (autoOpenAdd) {
      setEditing(null);
      setOpen(true);
      onAutoOpenHandled?.();
    }
    // Only ever meant to fire once, right when the caller's deep-link flag is
    // true - re-running on every `onAutoOpenHandled` identity change would
    // reopen the dialog right after the caller clears its own flag.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoOpenAdd]);

  useEffect(() => {
    if (!autoEditRowKey) return;
    const match = rows.find((r) => rowKey(r) === autoEditRowKey);
    if (!match) return;
    setEditing(match);
    setOpen(true);
    onAutoOpenHandled?.();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [autoEditRowKey, rows]);

  useEffect(() => {
    if (!isSaving) {
      setActiveDeleteKey(null);
    }
  }, [isSaving]);

  const showActions = !hideEdit || !hideDelete || Boolean(extraRowActions);

  const augmentedCols: Column<T>[] = showActions
    ? [
        ...columns,
        {
          key: "__actions",
          header: "Actions",
          className: "w-32 text-right pr-6",
          accessor: (row) => {
            const currentKey = rowKey(row);
            const isThisDeleting = isSaving && activeDeleteKey === currentKey;

            const deleteCheck = isDeleteDisabled?.(row);
            let isRowDeleteDisabled = isSaving;
            let rowDeleteTooltip = "Delete";

            if (typeof deleteCheck === "boolean") {
              if (deleteCheck) {
                isRowDeleteDisabled = true;
                rowDeleteTooltip = "Delete disabled";
              }
            } else if (typeof deleteCheck === "string" && deleteCheck) {
              isRowDeleteDisabled = true;
              rowDeleteTooltip = deleteCheck;
            } else if (deleteCheck && typeof deleteCheck === "object") {
              if (deleteCheck.disabled) {
                isRowDeleteDisabled = true;
                rowDeleteTooltip = deleteCheck.tooltip || "Delete disabled";
              }
            }

            return (
              <div className="flex justify-end gap-1" onClick={(e) => e.stopPropagation()}>
                {extraRowActions?.(row)}
                {!hideEdit && (
                  <Button
                    size="icon"
                    variant="ghost"
                    disabled={isSaving || loadingEditKey === currentKey}
                    onClick={async () => {
                      if (onEditClick) {
                        onEditClick(row);
                        return;
                      }
                      if (onBeforeEdit) {
                        try {
                          setLoadingEditKey(currentKey);
                          const detailedRow = await onBeforeEdit(row);
                          setEditing((detailedRow as T) || row);
                          setOpen(true);
                        } finally {
                          setLoadingEditKey(null);
                        }
                        return;
                      }
                      setEditing(row);
                      setOpen(true);
                    }}
                    title="Edit"
                  >
                    {loadingEditKey === currentKey ? (
                      <Loader2 className="h-4 w-4 animate-spin text-primary" />
                    ) : (
                      <Pencil className="h-4 w-4" />
                    )}
                  </Button>
                )}

                {!hideDelete && (
                  <AlertDialog
                    open={isRowDeleteDisabled ? false : activeDeleteKey === currentKey}
                    onOpenChange={(isOpen) => {
                      if (isRowDeleteDisabled || isSaving) return;
                      setActiveDeleteKey(isOpen ? currentKey : null);
                    }}
                  >
                    <div
                      title={rowDeleteTooltip}
                      className={
                        isRowDeleteDisabled ? "inline-flex cursor-not-allowed" : "inline-flex"
                      }
                    >
                      <AlertDialogTrigger asChild disabled={isRowDeleteDisabled}>
                        <Button
                          size="icon"
                          variant="ghost"
                          title={rowDeleteTooltip}
                          disabled={isRowDeleteDisabled}
                          onClick={(e) => {
                            if (isRowDeleteDisabled) {
                              e.preventDefault();
                              e.stopPropagation();
                              return;
                            }
                            setActiveDeleteKey(currentKey);
                          }}
                          className={
                            isRowDeleteDisabled
                              ? "pointer-events-none opacity-40 hover:bg-transparent"
                              : ""
                          }
                        >
                          <Trash2 className="h-4 w-4 text-destructive" />
                        </Button>
                      </AlertDialogTrigger>
                    </div>

                    <AlertDialogContent>
                      <AlertDialogHeader>
                        <AlertDialogTitle>Delete record?</AlertDialogTitle>
                        <AlertDialogDescription>
                          This action cannot be undone.
                        </AlertDialogDescription>
                      </AlertDialogHeader>
                      <AlertDialogFooter>
                        <AlertDialogCancel
                          disabled={isSaving}
                          onClick={() => setActiveDeleteKey(null)}
                        >
                          Cancel
                        </AlertDialogCancel>

                        <Button
                          variant="destructive"
                          className="flex items-center gap-2"
                          disabled={isSaving}
                          onClick={() => {
                            onDelete(row);
                          }}
                        >
                          {isThisDeleting && <Loader2 className="h-4 w-4 animate-spin" />}
                          Delete
                        </Button>
                      </AlertDialogFooter>
                    </AlertDialogContent>
                  </AlertDialog>
                )}
              </div>
            );
          },
        },
      ]
    : columns;

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          {title && <h1 className="font-display text-2xl font-semibold">{title}</h1>}
          {subtitle && <p className="text-sm text-muted-foreground">{subtitle}</p>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          {headerActions}
          <Dialog
            open={open}
            onOpenChange={(o) => {
              if (isSaving) return;
              setOpen(o);
              if (!o) setEditing(null);
            }}
          >
            <DialogTrigger asChild>
              <Button onClick={() => setEditing(null)}>
                <Plus className="mr-1 h-4 w-4" /> {createLabel}
              </Button>
            </DialogTrigger>
            <DialogContent className="max-w-lg" onCloseAutoFocus={(e) => e.preventDefault()}>
              <DialogHeader>
                <DialogTitle>{editing ? "Edit" : createLabel}</DialogTitle>
              </DialogHeader>
              {renderForm(editing, () => {
                setOpen(false);
                setEditing(null);
              })}
              <DialogFooter />
            </DialogContent>
          </Dialog>
        </div>
      </div>

      {extraToolbar && <div className="flex flex-wrap items-center gap-3">{extraToolbar}</div>}

      <DataTable
        rows={rows}
        columns={augmentedCols}
        rowKey={rowKey}
        searchPlaceholder={searchPlaceholder ?? `Search ${(title ?? "records").toLowerCase()}...`}
        pageSize={pageSize}
        isLoading={isLoading}
        onRowClick={onRowClick}
        rowClassName={rowClassName}
        subHeaderRow={subHeaderRow}
        footerRow={footerRow}
        searchValue={searchValue}
        onSearchChange={onSearchChange}
        serverSearch={serverSearch}
        isSearching={isSearching}

        {...(rowCount !== undefined && {
          rowCount,
          page,
          onPageChange,
          onPageSizeChange,
          paginationMode: "server",
        })}
      />
    </div>
  );
}
