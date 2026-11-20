import type { ReactNode } from "react";
import { NavLink, useOutletContext } from "react-router-dom";
import { AxiosError } from "axios";
import { AlertCircle, CheckCircle2, Info, Link2, Menu, Search, UserPlus } from "lucide-react";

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
 * Shell shared by the three parent pages: the admin's chestnut header, then a
 * tab row so every parent task is one click away from the others.
 */
export function ParentPageShell({
  title,
  description,
  children,
}: {
  title: string;
  description: string;
  children: ReactNode;
}) {
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();

  return (
    <div className="font-poppins min-h-screen">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        <header className="bg-chestnut px-5 pt-5 pb-0 dark:bg-chestnut/20">
          <div className="flex items-start gap-3">
            <button type="button" onClick={openMobileNav} className="mt-0.5 text-white lg:hidden" aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <div className="min-w-0">
              <p className="text-[11px] font-semibold tracking-[0.14em] text-white/60 uppercase">Parents</p>
              <h1 className="mt-1 text-lg font-semibold text-white">{title}</h1>
              <p className="mt-1 max-w-2xl text-xs text-white/70">{description}</p>
            </div>
          </div>

          <nav aria-label="Parent tasks" className="-mx-1 mt-5 flex gap-1 overflow-x-auto">
            {TABS.map((t) => (
              <NavLink
                key={t.to}
                to={t.to}
                end={t.end}
                className={({ isActive }) =>
                  `inline-flex shrink-0 items-center gap-2 rounded-t-lg px-4 py-2.5 text-xs font-semibold transition-colors ${
                    isActive ? "bg-background text-foreground" : "text-white/70 hover:bg-white/10 hover:text-white"
                  }`
                }
              >
                <t.icon className="h-3.5 w-3.5" />
                {t.label}
              </NavLink>
            ))}
          </nav>
        </header>

        <div className="mx-auto max-w-5xl p-4 sm:p-6">{children}</div>
      </div>
    </div>
  );
}

type Tone = "success" | "error" | "info";

const toneCls: Record<Tone, string> = {
  success: "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300",
  error: "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300",
  info: "border-chestnut/15 bg-chestnut/5 text-foreground",
};
const toneIcon = { success: CheckCircle2, error: AlertCircle, info: Info };

/** Inline status message. Errors are announced to screen readers. */
export function Notice({ tone, title, children }: { tone: Tone; title?: ReactNode; children?: ReactNode }) {
  const Icon = toneIcon[tone];
  return (
    <div role={tone === "error" ? "alert" : "status"} className={`flex items-start gap-3 rounded-xl border px-4 py-3 ${toneCls[tone]}`}>
      <Icon className={`mt-0.5 h-4 w-4 shrink-0 ${tone === "info" ? "text-chestnut" : ""}`} />
      <div className="min-w-0 text-sm">
        {title && <p className="font-semibold">{title}</p>}
        {children && <div className={`text-xs ${title ? "mt-1" : ""} opacity-90`}>{children}</div>}
      </div>
    </div>
  );
}

/** Initials avatar in the brand colour. */
export function ParentAvatar({ first, last, size = "md" }: { first?: string; last?: string; size?: "sm" | "md" }) {
  return (
    <span
      aria-hidden
      className={`flex shrink-0 items-center justify-center rounded-full bg-chestnut/10 font-semibold text-chestnut ring-1 ring-chestnut/15 ${
        size === "sm" ? "h-8 w-8 text-[11px]" : "h-10 w-10 text-xs"
      }`}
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
      <div className="flex items-center justify-between text-[11px] text-muted-foreground">
        <span>Linked students</span>
        <span className={`tabular-nums font-semibold ${full ? "text-amber-600 dark:text-amber-400" : "text-foreground"}`}>
          {used} / {MAX_STUDENTS_PER_PARENT}
        </span>
      </div>
      <div className="mt-1.5 h-1.5 w-full overflow-hidden rounded-full bg-chestnut/10">
        <div className={`h-full rounded-full ${full ? "bg-amber-500" : "bg-chestnut"}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}
