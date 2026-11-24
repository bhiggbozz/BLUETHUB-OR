import { useEffect, useMemo, useState, type ReactNode } from "react";
import { ChevronLeft, ChevronRight, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";

/*
 * List/table building blocks for the staff workspaces (admin + teacher), on the
 * Chestnut Prism `--tc-*` tokens. They complement the page kit in
 * pages/teacher/component/ui/primitives.tsx (header, panel, states, stats).
 */

// ── Search ────────────────────────────────────────────────────────────────────
export function WsSearch({
  value,
  onChange,
  placeholder = "Search…",
  label = "Search",
  className,
}: {
  value: string;
  onChange: (v: string) => void;
  placeholder?: string;
  label?: string;
  className?: string;
}) {
  return (
    <label
      className={cn(
        "flex h-10 w-full items-center gap-2 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] px-3 transition-colors focus-within:border-[var(--tc-brand)]/40 focus-within:bg-[var(--tc-surface)]",
        className,
      )}
    >
      <Search className="size-4 shrink-0 text-[var(--tc-subtle)]" />
      <span className="sr-only">{label}</span>
      <input
        value={value}
        onChange={(e) => onChange(e.target.value)}
        placeholder={placeholder}
        className="w-full bg-transparent text-[13px] text-[var(--tc-ink)] outline-none placeholder:text-[var(--tc-subtle)]"
      />
      {value && (
        <button type="button" onClick={() => onChange("")} aria-label="Clear search" className="rounded-md p-0.5 text-[var(--tc-subtle)] hover:text-[var(--tc-ink)]">
          <X className="size-3.5" />
        </button>
      )}
    </label>
  );
}

// ── Filter pills (single choice, with counts) ─────────────────────────────────
export interface WsPillOption<T extends string> {
  value: T;
  label: string;
  count?: number;
}

export function WsFilterPills<T extends string>({
  options,
  value,
  onChange,
  label,
  className,
}: {
  options: WsPillOption<T>[];
  value: T;
  onChange: (v: T) => void;
  label: string;
  className?: string;
}) {
  return (
    <div role="radiogroup" aria-label={label} className={cn("flex flex-wrap gap-1.5", className)}>
      {options.map((o) => {
        const active = o.value === value;
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={cn(
              "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
              active
                ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white"
                : "border-[var(--tc-line)] bg-[var(--tc-surface)] text-[var(--tc-muted)] hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)]",
            )}
          >
            {o.label}
            {o.count != null && (
              <span className={cn("tc-num rounded-full px-1.5 text-[11px]", active ? "bg-white/20" : "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]")}>
                {o.count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

// ── Pagination ────────────────────────────────────────────────────────────────
/** Client-side paging over an already-filtered list; resets to page 1 when `resetKey` changes. */
export function usePaged<T>(items: T[], pageSize: number, resetKey?: unknown) {
  const [page, setPage] = useState(1);
  const totalPages = Math.max(1, Math.ceil(items.length / pageSize));

  useEffect(() => {
    setPage(1);
  }, [resetKey]);

  useEffect(() => {
    if (page > totalPages) setPage(totalPages);
  }, [page, totalPages]);

  const pageItems = useMemo(() => items.slice((page - 1) * pageSize, page * pageSize), [items, page, pageSize]);
  return { page, setPage, totalPages, pageItems, total: items.length, pageSize };
}

function pageNumbers(current: number, total: number): (number | "…")[] {
  const out: (number | "…")[] = [];
  for (let i = 1; i <= total; i++) {
    if (i === 1 || i === total || Math.abs(i - current) <= 1) out.push(i);
    else if (out[out.length - 1] !== "…") out.push("…");
  }
  return out;
}

export function WsPager({
  page,
  totalPages,
  total,
  pageSize,
  onPage,
  noun = "items",
  className,
}: {
  page: number;
  totalPages: number;
  total: number;
  pageSize: number;
  onPage: (p: number) => void;
  noun?: string;
  className?: string;
}) {
  if (total === 0) return null;
  const from = (page - 1) * pageSize + 1;
  const to = Math.min(total, page * pageSize);
  const btn =
    "flex size-8 items-center justify-center rounded-lg text-[12.5px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:pointer-events-none disabled:opacity-35";

  return (
    <nav aria-label="Pagination" className={cn("flex flex-col items-center justify-between gap-2 sm:flex-row", className)}>
      <p className="text-[12px] text-[var(--tc-subtle)]">
        Showing <span className="tc-num font-semibold text-[var(--tc-ink)]">{from}–{to}</span> of{" "}
        <span className="tc-num font-semibold text-[var(--tc-ink)]">{total}</span> {noun}
      </p>
      {totalPages > 1 && (
        <div className="flex items-center gap-1">
          <button type="button" onClick={() => onPage(page - 1)} disabled={page === 1} aria-label="Previous page" className={cn(btn, "text-[var(--tc-muted)] hover:bg-[var(--tc-brand-softer)]")}>
            <ChevronLeft className="size-4" />
          </button>
          {pageNumbers(page, totalPages).map((p, i) =>
            p === "…" ? (
              <span key={`e${i}`} className="px-1 text-[var(--tc-subtle)]">
                …
              </span>
            ) : (
              <button
                key={p}
                type="button"
                onClick={() => onPage(p)}
                aria-current={p === page ? "page" : undefined}
                className={cn(btn, "tc-num", p === page ? "bg-[var(--tc-brand)] text-white" : "text-[var(--tc-muted)] hover:bg-[var(--tc-brand-softer)]")}
              >
                {p}
              </button>
            ),
          )}
          <button type="button" onClick={() => onPage(page + 1)} disabled={page === totalPages} aria-label="Next page" className={cn(btn, "text-[var(--tc-muted)] hover:bg-[var(--tc-brand-softer)]")}>
            <ChevronRight className="size-4" />
          </button>
        </div>
      )}
    </nav>
  );
}

// ── Toolbar row (search + filters + count) ────────────────────────────────────
export function WsToolbar({ children, className }: { children: ReactNode; className?: string }) {
  return <div className={cn("flex flex-col gap-3 border-b border-[var(--tc-line)] p-4 lg:flex-row lg:items-center lg:justify-between", className)}>{children}</div>;
}

// ── Person cell: avatar initials + name + secondary line ──────────────────────
export function WsPerson({ name, sub, active }: { name: string; sub?: ReactNode; active?: boolean }) {
  const initials =
    name
      .split(/\s+/)
      .filter(Boolean)
      .slice(0, 2)
      .map((w) => w[0]!.toUpperCase())
      .join("") || "?";
  return (
    <div className="flex min-w-0 items-center gap-3">
      <span className="relative flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--tc-brand)] text-[11px] font-bold text-white">
        {initials}
        {active != null && (
          <span
            title={active ? "Active account" : "Inactive account"}
            className={cn("absolute -bottom-0.5 -right-0.5 size-2.5 rounded-full ring-2 ring-[var(--tc-surface)]", active ? "bg-emerald-500" : "bg-slate-400")}
          />
        )}
      </span>
      <div className="min-w-0">
        <p className="truncate text-[13.5px] font-semibold text-[var(--tc-ink)]">{name}</p>
        {sub && <p className="truncate text-[12px] text-[var(--tc-subtle)]">{sub}</p>}
      </div>
    </div>
  );
}
