import { useState, useRef, useEffect, useMemo } from "react";

type Department = {
  id: string;
  name: string;
};

type DepartmentMultiSelectProps = {
  departments: Department[];
  disabled?: boolean;
  selectedDepartmentIds: string[];
  onChange: (ids: string[]) => void;
  placeholder?: string;
};

export function DepartmentMultiSelect({
  departments,
  disabled = false,
  selectedDepartmentIds,
  onChange,
  placeholder = "Select departments",
}: DepartmentMultiSelectProps) {
  const [open, setOpen] = useState(false);
  const [query, setQuery] = useState("");
  const dropdownRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const handleClickOutside = (event: MouseEvent) => {
      if (
        dropdownRef.current &&
        !dropdownRef.current.contains(event.target as Node)
      ) {
        setOpen(false);
      }
    };

    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", handleClickOutside);
    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("mousedown", handleClickOutside);
      document.removeEventListener("keydown", handleKeyDown);
    };
  }, []);

  const selectedSet = useMemo(
    () => new Set(selectedDepartmentIds),
    [selectedDepartmentIds]
  );

  const selectedDepartments = useMemo(
    () => departments.filter((d) => selectedSet.has(d.id)),
    [departments, selectedSet]
  );

  const filteredDepartments = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return departments;
    return departments.filter((d) => d.name.toLowerCase().includes(q));
  }, [departments, query]);

  const toggleDepartment = (id: string) => {
    const updated = selectedSet.has(id)
      ? selectedDepartmentIds.filter((x) => x !== id)
      : [...selectedDepartmentIds, id];
    onChange(updated);
  };

  const allSelected =
    departments.length > 0 && departments.every((department) => selectedSet.has(department.id));

  const summaryLabel =
    selectedDepartments.length === 0
      ? placeholder
      : selectedDepartments.length === 1
      ? selectedDepartments[0].name
      : `${selectedDepartments.length} selected`;

  return (
    <div className="relative w-full max-w-[450px]" ref={dropdownRef}>
      {/* Compact trigger */}
      <button
        id="new-group-department"
        type="button"
        disabled={disabled}
        aria-expanded={open}
        aria-haspopup="listbox"
        onClick={() => setOpen((prev) => !prev)}
        className={`group flex h-9 w-full items-center justify-between gap-2 rounded-lg border border-input bg-background px-3 text-left text-[13px] text-foreground transition-all duration-150 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50 ${
          open
            ? "border-primary"
            : "hover:border-primary/50"
        }`}
      >
        <span
          className={`truncate ${
            selectedDepartments.length === 0
              ? "text-muted-foreground"
              : "font-medium text-foreground"
          }`}
        >
          {summaryLabel}
        </span>

        <span className="flex items-center gap-1.5 shrink-0">
          {selectedDepartments.length > 0 && (
            <span className="rounded border border-primary/20 bg-primary/10 px-1.5 py-0.5 text-[10px] font-semibold leading-none text-primary">
              Selected
            </span>
          )}
          <svg
            className={`h-3.5 w-3.5 text-muted-foreground transition-transform duration-150 ${
              open ? "rotate-180 text-primary" : "group-hover:text-foreground"
            }`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeWidth={2}
              d="m6 9 6 6 6-6"
            />
          </svg>
        </span>
      </button>

      {/* Popover */}
      {open && (
        <div
          role="listbox"
          aria-multiselectable="true"
          className="absolute left-0 right-0 top-full z-50 mt-1.5 overflow-hidden rounded-xl border border-border bg-popover text-popover-foreground shadow-xl"
        >
          {/* Search + Select all / Clear */}
          <div className="space-y-1.5 border-b border-border p-2">
            <input
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Filter..."
              className="h-7 w-full rounded-md border border-input bg-background px-2.5 text-xs text-foreground placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring"
            />

            <div className="flex items-center justify-between px-1 text-[11px]">
              <button
                type="button"
                disabled={disabled || departments.length === 0}
                onClick={() =>
                  onChange(allSelected ? [] : departments.map((d) => d.id))
                }
                className="font-medium text-primary hover:text-primary/80 disabled:opacity-40"
              >
                {allSelected ? "Deselect all" : "Select all"}
              </button>

              <button
                type="button"
                disabled={disabled || selectedDepartmentIds.length === 0}
                onClick={() => onChange([])}
                className="font-medium text-muted-foreground hover:text-foreground disabled:opacity-40"
              >
                Clear
              </button>
            </div>
          </div>

          {/* Options */}
          <div className="max-h-48 space-y-0.5 overflow-y-auto p-1">
            {filteredDepartments.length === 0 ? (
              <div className="py-5 text-center text-xs text-muted-foreground">
                {query ? `No matches for "${query}"` : "No departments"}
              </div>
            ) : (
              filteredDepartments.map((department) => {
                const checked = selectedSet.has(department.id);

                return (
                  <button
                    key={department.id}
                    type="button"
                    disabled={disabled}
                    role="option"
                    aria-selected={checked}
                    onClick={() => toggleDepartment(department.id)}
                    className={`flex w-full items-center gap-2 rounded-lg px-2.5 py-1.5 text-left text-xs transition-colors hover:bg-accent ${
                      checked ? "font-medium text-primary" : "text-foreground"
                    }`}
                  >
                    <span
                      className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border ${
                        checked
                          ? "border-primary bg-primary text-primary-foreground"
                          : "border-input bg-background"
                      }`}
                    >
                      {checked && (
                        <svg
                          className="w-2.5 h-2.5"
                          viewBox="0 0 12 12"
                          fill="none"
                          stroke="currentColor"
                          strokeWidth="2.2"
                        >
                          <path d="M2.5 6.2 4.8 8.5 9.6 3.5" />
                        </svg>
                      )}
                    </span>

                    <span className="truncate">{department.name}</span>

                    {checked && (
                      <span className="ml-auto shrink-0 text-[10px] text-primary">
                        Selected
                      </span>
                    )}
                  </button>
                );
              })
            )}
          </div>
        </div>
      )}
    </div>
  );
}
