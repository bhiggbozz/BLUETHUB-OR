import type { ReactNode } from "react";
import { Link, useLocation, useNavigate, useOutletContext } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, RotateCw, TriangleAlert, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { TeacherMobileHeader } from "@/layouts/teacher/shell/top-bar";
import { PageHeader as PortalPageHeader } from "@/component/page-header";

/*
 * Shared building blocks for teacher pages, on the "Chestnut Prism" tokens in
 * pages/teacher/theme/teacher.css (--tc-*). Keep page chrome consistent:
 * one header component, one panel surface, one set of states and buttons.
 */

// ── Buttons (class recipes, so they work on <button>, <Link> and <a>) ────────
const btnBase =
  "inline-flex h-10 shrink-0 items-center justify-center gap-2 rounded-xl px-4 text-sm font-semibold outline-none transition-all focus-visible:ring-2 focus-visible:ring-[var(--tc-glow)]/60 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0";

export const tcBtn = {
  primary: cn(btnBase, "bg-[var(--tc-brand)] text-white shadow-[0_10px_24px_-14px_rgba(41,35,130,0.9)] hover:bg-[var(--tc-brand-hover)]"),
  secondary: cn(btnBase, "border border-[var(--tc-line)] bg-white text-[var(--tc-ink)] hover:border-[var(--tc-brand)]/40 hover:text-[var(--tc-brand)]"),
  ghost: cn(btnBase, "text-[var(--tc-muted)] hover:bg-[var(--tc-brand-softer)] hover:text-[var(--tc-ink)]"),
  accent: cn(btnBase, "bg-[var(--tc-accent)] text-[var(--tc-brand-deep)] hover:brightness-105"),
  danger: cn(btnBase, "bg-rose-600 text-white hover:bg-rose-700"),
  sm: "h-8 rounded-lg px-3 text-xs",
};

/** Text inputs / textareas / native-like fields. */
export const tcInput =
  "h-11 w-full rounded-xl border border-[var(--tc-line)] bg-white px-3.5 text-sm text-[var(--tc-ink)] outline-none transition-colors placeholder:text-[var(--tc-subtle)] focus:border-[var(--tc-brand)]/50 focus:ring-2 focus:ring-[var(--tc-brand)]/15 disabled:bg-[var(--tc-sunken)] disabled:opacity-60";

/** Trigger classes for <FormSelect> so selects match tcInput. */
export const tcSelect = "h-11 rounded-xl border-[var(--tc-line)] text-[var(--tc-ink)] focus:border-[var(--tc-brand)]/50 focus:ring-2 focus:ring-[var(--tc-brand)]/15";

const backCls =
  "mb-1 inline-flex items-center gap-1 text-xs font-semibold text-[var(--tc-muted)] transition-colors hover:text-[var(--tc-brand)]";

// ── Page header ───────────────────────────────────────────────────────────────
interface PageHeaderProps {
  title: string;
  eyebrow?: string;
  description?: ReactNode;
  icon?: LucideIcon;
  /** Right-hand actions (buttons/links). Wraps under the title on small screens. */
  actions?: ReactNode;
  /** Optional back step shown above the title: a route, or a handler (e.g. navigate(-1)). */
  back?: { to?: string; onClick?: () => void; label: string };
  className?: string;
}

/**
 * Every teacher page's title block. On phones/tablets it also renders the
 * shell's TeacherMobileHeader (menu button + title), since the shell's own top
 * bar is desktop-only.
 */
export function TeacherPageHeader({ title, eyebrow, description, icon: Icon, actions, back, className }: PageHeaderProps) {
  const ctx = useOutletContext<{ openMobileNav?: () => void } | null>();
  const { pathname } = useLocation();
  const navigate = useNavigate();

  // The teacher and admin shells share the Chestnut Prism tokens, so both get
  // this header (teacher pages like question bank / quiz are also mounted in
  // the admin console). Any other portal falls back to the plain brand header.
  const path = pathname.toLowerCase();
  if (!path.startsWith("/teacher") && !path.startsWith("/admin")) {
    return (
      <div className={cn("mb-5 overflow-hidden rounded-2xl", className)}>
        <PortalPageHeader
          title={title}
          description={typeof description === "string" ? description : undefined}
          icon={Icon}
          onMenu={ctx?.openMobileNav}
          onBack={back ? back.onClick ?? (() => back.to && navigate(back.to)) : undefined}
          actions={actions}
        />
      </div>
    );
  }

  return (
    <div className={cn("mb-6 space-y-4", className)}>
      <TeacherMobileHeader title={title} onOpenNav={ctx?.openMobileNav} />
      <header className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="flex min-w-0 items-start gap-3.5">
          {Icon && (
            <span className="hidden size-12 shrink-0 items-center justify-center rounded-2xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)] ring-1 ring-[var(--tc-brand)]/10 sm:flex">
              <Icon className="size-[22px]" />
            </span>
          )}
          <div className="min-w-0">
            {back &&
              (back.to ? (
                <Link to={back.to} className={backCls}>
                  <ArrowLeft className="size-3.5" />
                  {back.label}
                </Link>
              ) : (
                <button type="button" onClick={back.onClick} className={backCls}>
                  <ArrowLeft className="size-3.5" />
                  {back.label}
                </button>
              ))}
            {eyebrow && <p className="tc-eyebrow mb-1">{eyebrow}</p>}
            <h1 className="tc-display hidden text-2xl font-semibold leading-tight text-[var(--tc-ink)] sm:text-[28px] lg:block">{title}</h1>
            {description && <p className="mt-1 max-w-2xl text-sm leading-relaxed text-[var(--tc-muted)]">{description}</p>}
          </div>
        </div>
        {actions && <div className="flex flex-wrap items-center gap-2 lg:shrink-0 lg:flex-nowrap">{actions}</div>}
      </header>
    </div>
  );
}

// ── Surfaces ──────────────────────────────────────────────────────────────────
export function TcPanel({
  title,
  description,
  action,
  className,
  bodyClassName,
  children,
}: {
  title?: ReactNode;
  description?: ReactNode;
  action?: ReactNode | { label: string; to: string };
  className?: string;
  bodyClassName?: string;
  children: ReactNode;
}) {
  const actionNode =
    action && typeof action === "object" && "to" in (action as object) && "label" in (action as object) ? (
      <Link
        to={(action as { to: string }).to}
        className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--tc-brand-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--tc-brand)] transition-colors hover:bg-[var(--tc-brand)]/15"
      >
        {(action as { label: string }).label}
        <ArrowUpRight className="size-3.5" />
      </Link>
    ) : (
      (action as ReactNode)
    );
  return (
    <section className={cn("tc-card flex flex-col", className)}>
      {(title || actionNode) && (
        <header className="flex items-start justify-between gap-3 border-b border-[var(--tc-line)] px-5 py-4">
          <div className="min-w-0">
            {title && <h2 className="text-[15px] font-semibold text-[var(--tc-ink)]">{title}</h2>}
            {description && <p className="mt-0.5 text-xs text-[var(--tc-subtle)]">{description}</p>}
          </div>
          {actionNode}
        </header>
      )}
      <div className={cn("flex-1 p-5", bodyClassName)}>{children}</div>
    </section>
  );
}

// ── States ────────────────────────────────────────────────────────────────────
export function TcEmpty({ icon: Icon, title, hint, action, className }: { icon: LucideIcon; title: string; hint?: ReactNode; action?: ReactNode; className?: string }) {
  return (
    <div className={cn("flex flex-col items-center gap-2 px-6 py-12 text-center", className)}>
      <span className="flex size-12 items-center justify-center rounded-2xl bg-[var(--tc-brand-softer)] text-[var(--tc-glow)] ring-1 ring-[var(--tc-line)]">
        <Icon className="size-5" />
      </span>
      <p className="text-sm font-semibold text-[var(--tc-ink)]">{title}</p>
      {hint && <p className="max-w-sm text-xs leading-relaxed text-[var(--tc-subtle)]">{hint}</p>}
      {action && <div className="mt-2">{action}</div>}
    </div>
  );
}

export function TcError({ message, onRetry, className }: { message: string; onRetry?: () => void; className?: string }) {
  return (
    <div role="alert" className={cn("flex flex-col items-center gap-2 rounded-2xl border border-dashed border-[var(--tc-line-strong)] px-6 py-10 text-center", className)}>
      <TriangleAlert className="size-5 text-amber-500" />
      <p className="text-sm text-[var(--tc-muted)]">{message}</p>
      {onRetry && (
        <button type="button" onClick={onRetry} className={cn(tcBtn.secondary, tcBtn.sm)}>
          <RotateCw />
          Try again
        </button>
      )}
    </div>
  );
}

export function TcSkeletonRows({ rows = 4, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-3", className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="tc-skeleton size-10 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-2">
            <div className="tc-skeleton h-3 w-3/5" />
            <div className="tc-skeleton h-2.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

// ── Data bits ─────────────────────────────────────────────────────────────────
type Tone = "neutral" | "brand" | "good" | "warn" | "bad" | "accent";

const TONE_CHIP: Record<Tone, string> = {
  neutral: "bg-slate-100 text-slate-600",
  brand: "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]",
  good: "bg-emerald-50 text-emerald-700",
  warn: "bg-amber-50 text-amber-700",
  bad: "bg-rose-50 text-rose-600",
  accent: "bg-[var(--tc-accent-soft)] text-[var(--tc-accent-ink)]",
};

export function TcBadge({ tone = "neutral", children, className }: { tone?: Tone; children: ReactNode; className?: string }) {
  return <span className={cn("inline-flex w-fit shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold [&_svg]:size-3", TONE_CHIP[tone], className)}>{children}</span>;
}

const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-[var(--tc-ink)]",
  brand: "text-[var(--tc-brand)]",
  good: "text-emerald-600",
  warn: "text-amber-600",
  bad: "text-rose-600",
  accent: "text-[var(--tc-accent-ink)]",
};

/** Small labelled number, for page headers and summary rows. */
export function TcStat({ label, value, tone = "neutral", icon: Icon }: { label: string; value: ReactNode; tone?: Tone; icon?: LucideIcon }) {
  return (
    <div className="flex items-center gap-3 rounded-2xl border border-[var(--tc-line)] bg-white px-4 py-3 shadow-[var(--tc-shadow-sm)]">
      {Icon && (
        <span className={cn("flex size-9 items-center justify-center rounded-xl", TONE_CHIP[tone])}>
          <Icon className="size-[18px]" />
        </span>
      )}
      <div className="min-w-0">
        <p className={cn("tc-num text-xl font-semibold leading-6", TONE_TEXT[tone])}>{value}</p>
        <p className="truncate text-[11px] font-medium text-[var(--tc-subtle)]">{label}</p>
      </div>
    </div>
  );
}

/** Score bands shared across teacher grading views: 70+ strong, 40–69 fair, below 40 weak. */
export function tcScoreTone(score: number): Tone {
  if (score >= 70) return "good";
  if (score >= 40) return "warn";
  return "bad";
}
export const tcToneText = TONE_TEXT;

/** Portal-neutral name for the staff page header (teacher + admin consoles). */
export { TeacherPageHeader as WorkspacePageHeader };
