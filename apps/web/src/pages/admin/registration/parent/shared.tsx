import type { ReactNode } from "react";
import { NavLink } from "react-router-dom";
import { AxiosError } from "axios";
import { AlertCircle, CheckCircle2, Info, Link2, Search, UserPlus, UsersRound } from "lucide-react";
import { cn } from "@/lib/utils";
import { WorkspacePageHeader } from "@/pages/teacher/component/ui/primitives";

/** Backend cap: active students linked to one parent account. */
export const MAX_STUDENTS_PER_PARENT = 10;

export function extractMsg(err: unknown, fallback: string): string {
  return err instanceof AxiosError
    ? err.response?.data?.responseMessage ?? err.response?.data?.message ?? err.message ?? fallback
    : (err as Error).message ?? fallback;
}

export function initials(first?: string, last?: string): string {
  return `${first?.[0] ?? ""}${last?.[0] ?? ""}`.toUpperCase() || "P";
}

const TABS = [
  { to: "/admin/registration/parent", label: "Register parent", icon: UserPlus, end: true },
  { to: "/admin/registration/parent/attach", label: "Attach students", icon: Link2, end: true },
  { to: "/admin/registration/parent/search", label: "Find & manage", icon: Search, end: true },
];

/**
 * Shell shared by the three parent pages: the workspace page header, then a
 * task switcher so every parent task is one click from the others.
 */
export function ParentPageShell({ title, description, children }: { title: string; description: string; children: ReactNode }) {
  return (
    <div className="font-poppins pb-6">
      <WorkspacePageHeader eyebrow="Parents" title={title} description={description} icon={UsersRound} />

      <nav aria-label="Parent tasks" className="mb-5 flex gap-1 overflow-x-auto rounded-2xl border border-[var(--tc-line)] bg-[var(--tc-surface)] p-1 shadow-[var(--tc-shadow-sm)] sm:inline-flex">
        {TABS.map((t) => (
          <NavLink
            key={t.to}
            to={t.to}
            end={t.end}
            className={({ isActive }) =>
              cn(
                "inline-flex shrink-0 items-center gap-2 rounded-xl px-4 py-2 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                isActive ? "bg-[var(--tc-brand)] text-white" : "text-[var(--tc-muted)] hover:bg-[var(--tc-brand-softer)] hover:text-[var(--tc-ink)]",
              )
            }
          >
            <t.icon className="size-4" />
            {t.label}
          </NavLink>
        ))}
      </nav>

      <div className="mx-auto max-w-5xl">{children}</div>
    </div>
  );
}

type Tone = "success" | "error" | "info";

const toneCls: Record<Tone, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-800",
  error: "border-rose-200 bg-rose-50 text-rose-700",
  info: "border-[var(--tc-brand)]/15 bg-[var(--tc-brand-softer)] text-[var(--tc-ink)]",
};
const toneIcon = { success: CheckCircle2, error: AlertCircle, info: Info };

/** Inline status message. Errors are announced to screen readers. */
export function Notice({ tone, title, children }: { tone: Tone; title?: ReactNode; children?: ReactNode }) {
  const Icon = toneIcon[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={cn("flex items-start gap-3 rounded-xl border px-4 py-3", toneCls[tone])}>
      <Icon className={cn("mt-0.5 size-4 shrink-0", tone === "info" && "text-[var(--tc-brand)]")} />
      <div className="min-w-0 text-[13px]">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={cn("text-[12.5px] opacity-90", title && "mt-1")}>{children}</div>}
      </div>
    </div>
  );
}

/** Initials avatar in the brand colour. */
export function ParentAvatar({ first, last, size = "md" }: { first?: string; last?: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden
      className={cn(
        "flex shrink-0 items-center justify-center rounded-full bg-[var(--tc-brand)] font-bold text-white",
        size === "sm" ? "size-8 text-[11px]" : "size-10 text-xs",
      )}
    >
      {initials(first, last)}
    </span>
  );
}

/** "3 of 10 slots used" meter for a parent's linked students. */
export function SlotMeter({ used }: { used: number }) {
  const pct = Math.min(100, (used / MAX_STUDENTS_PER_PARENT) * 100);
  const full = used >= MAX_STUDENTS_PER_PARENT;
  return (
    <div>
      <div className="flex items-center justify-between text-[11.5px] text-[var(--tc-subtle)]">
        <span>Linked students</span>
        <span className={cn("tc-num font-semibold", full ? "text-amber-600" : "text-[var(--tc-ink)]")}>
          {used} / {MAX_STUDENTS_PER_PARENT}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-[var(--tc-brand-soft)]">
        <div className={cn("h-full rounded-full transition-[width] duration-500", full ? "bg-amber-500" : "bg-[var(--tc-brand)]")} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
