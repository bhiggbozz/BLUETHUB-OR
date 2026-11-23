import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, ArrowUpRight, RotateCw, TriangleAlert } from "lucide-react";
import { cn } from "@/lib/utils";

/** White dashboard surface with an optional titled header and "view all" link. */
export function Panel({
  title,
  description,
  action,
  className,
  children,
}: {
  title?: string;
  description?: string;
  action?: { label: string; to: string; state?: unknown };
  className?: string;
  children: ReactNode;
}) {
  return (
    <section className={cn("st-card flex flex-col", className)}>
      {title && (
        <header className="flex items-start justify-between gap-3 px-5 pt-5">
          <div className="min-w-0">
            <h2 className="text-[15px] font-semibold text-[var(--st-text)]">{title}</h2>
            {description && <p className="mt-0.5 text-xs text-[var(--st-subtle)]">{description}</p>}
          </div>
          {action && (
            <Link
              to={action.to}
              state={action.state}
              className="inline-flex shrink-0 items-center gap-1 rounded-full bg-[var(--st-brand-soft)] px-3 py-1.5 text-xs font-semibold text-[var(--st-brand-ink)] transition-colors hover:bg-[var(--st-brand-soft-hover)]"
            >
              {action.label}
              <ArrowUpRight className="size-3.5" />
            </Link>
          )}
        </header>
      )}
      <div className="flex-1 p-5">{children}</div>
    </section>
  );
}

export function PanelError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-[var(--st-line-strong)] px-4 py-8 text-center">
      <TriangleAlert className="size-5 text-amber-500" />
      <p className="text-sm text-[var(--st-muted)]">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="inline-flex items-center gap-1.5 rounded-full border border-[var(--st-line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]"
      >
        <RotateCw className="size-3.5" />
        Try again
      </button>
    </div>
  );
}

export function EmptyState({ icon: Icon, title, hint, action }: { icon: React.ElementType; title: string; hint: string; action?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 px-4 py-8 text-center">
      <div className="flex size-11 items-center justify-center rounded-2xl bg-[var(--st-brand-softer)] text-[#8a97ff]">
        <Icon className="size-5" />
      </div>
      <p className="text-sm font-semibold text-[var(--st-text)]">{title}</p>
      <p className="max-w-xs text-xs text-[var(--st-subtle)]">{hint}</p>
      {action}
    </div>
  );
}

export function SkeletonRows({ rows = 3, className }: { rows?: number; className?: string }) {
  return (
    <div className={cn("space-y-2.5", className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: rows }).map((_, i) => (
        <div key={i} className="flex items-center gap-3">
          <div className="st-skeleton size-10 shrink-0 rounded-xl" />
          <div className="flex-1 space-y-1.5">
            <div className="st-skeleton h-3 w-3/5" />
            <div className="st-skeleton h-2.5 w-2/5" />
          </div>
        </div>
      ))}
    </div>
  );
}

/** Percent ring for scores and pass rates. Colour tracks the value band. */
export function ScoreRing({ value, size = 112, label }: { value: number; size?: number; label: string }) {
  const clamped = Math.max(0, Math.min(100, value));
  const stroke = 10;
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const color = clamped >= 70 ? "#0c8f63" : clamped >= 40 ? "#d97706" : "#d61f4b";
  return (
    <div className="relative shrink-0" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90" role="img" aria-label={`${label}: ${clamped.toFixed(0)}%`}>
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" strokeWidth={stroke} style={{ stroke: "var(--st-brand-soft)" }} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - clamped / 100)}
          style={{ transition: "stroke-dashoffset 0.8s cubic-bezier(0.22,1,0.36,1)" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="st-num text-2xl font-semibold text-[var(--st-text)]">
          {clamped.toFixed(0)}
          <span className="text-sm text-[var(--st-subtle)]">%</span>
        </span>
        <span className="text-[10px] font-medium text-[var(--st-subtle)]">{label}</span>
      </div>
    </div>
  );
}

// ── Page-level building blocks ────────────────────────────────────────────

/** Title block for inner pages. `children` renders on the right (stats, actions). */
export function PageHeader({
  eyebrow,
  title,
  description,
  children,
}: {
  eyebrow?: string;
  title: string;
  description?: string;
  children?: ReactNode;
}) {
  return (
    <header className="mb-6 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
      <div className="min-w-0">
        {eyebrow && <p className="mb-1.5 text-[10.5px] font-semibold uppercase tracking-[0.16em] text-[var(--st-brand-fg)]">{eyebrow}</p>}
        <h1 className="st-display text-2xl font-semibold text-[var(--st-text)] sm:text-[28px]">{title}</h1>
        {description && <p className="mt-1 max-w-2xl text-sm text-[var(--st-muted)]">{description}</p>}
      </div>
      {children && <div className="flex flex-wrap items-center gap-2">{children}</div>}
    </header>
  );
}

export function BackLink({ to, label }: { to: string; label: string }) {
  return (
    <Link
      to={to}
      className="mb-4 inline-flex items-center gap-1.5 rounded-full py-1 pr-2 text-sm font-medium text-[var(--st-muted)] transition-colors hover:text-[var(--st-brand-fg)]"
    >
      <ArrowLeft className="size-4" />
      {label}
    </Link>
  );
}

type Tone = "neutral" | "brand" | "good" | "warn" | "bad";
const TONE_TEXT: Record<Tone, string> = {
  neutral: "text-[var(--st-text)]",
  brand: "text-[var(--st-brand-ink)]",
  good: "text-emerald-600",
  warn: "text-amber-600",
  bad: "text-rose-600",
};

/** Compact labelled number for page headers. */
export function StatChip({ label, value, tone = "neutral" }: { label: string; value: ReactNode; tone?: Tone }) {
  return (
    <div className="flex items-baseline gap-2 rounded-xl border border-[var(--st-line)] bg-white px-3.5 py-2 shadow-[var(--st-shadow-sm)]">
      <span className={cn("st-num text-lg font-semibold", TONE_TEXT[tone])}>{value}</span>
      <span className="text-[11px] font-medium text-[var(--st-subtle)]">{label}</span>
    </div>
  );
}

/** Score bands used across the student portal: 70+ strong, 40–69 fair, below 40 weak. */
export function scoreTone(score: number): { text: string; bar: string; tone: Tone } {
  if (score >= 70) return { text: "text-emerald-600", bar: "bg-emerald-500", tone: "good" };
  if (score >= 40) return { text: "text-amber-600", bar: "bg-amber-500", tone: "warn" };
  return { text: "text-rose-600", bar: "bg-rose-500", tone: "bad" };
}

export function ScoreBar({ value, className }: { value: number; className?: string }) {
  const v = Math.max(0, Math.min(100, value));
  return (
    <div
      role="progressbar"
      aria-valuenow={Math.round(v)}
      aria-valuemin={0}
      aria-valuemax={100}
      className={cn("h-2 w-full overflow-hidden rounded-full bg-[var(--st-brand-soft)]", className)}
    >
      <div className={cn("h-full rounded-full transition-[width] duration-700", scoreTone(v).bar)} style={{ width: `${v}%` }} />
    </div>
  );
}

/** 1st, 2nd, 3rd, 4th … 11th, 12th, 13th, 21st, 22nd … */
export function ordinal(n: number) {
  const mod100 = n % 100;
  if (mod100 >= 11 && mod100 <= 13) return `${n}th`;
  switch (n % 10) {
    case 1:
      return `${n}st`;
    case 2:
      return `${n}nd`;
    case 3:
      return `${n}rd`;
    default:
      return `${n}th`;
  }
}

/** Class position pill; podium places get a warmer treatment. */
export function RankBadge({ position, of }: { position: number; of?: number }) {
  const podium = position >= 1 && position <= 3;
  return (
    <span
      title={of ? `${ordinal(position)} of ${of} students` : undefined}
      className={cn(
        "st-num inline-flex shrink-0 items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold",
        podium ? "bg-amber-50 text-amber-700 ring-1 ring-amber-200" : "bg-[var(--st-brand-soft)] text-[var(--st-brand-ink)]"
      )}
    >
      {ordinal(position)}
      {of ? <span className="font-normal opacity-70">/ {of}</span> : null}
    </span>
  );
}

/** Skeleton for a grid of cards. */
export function SkeletonCards({ count = 6, className }: { count?: number; className?: string }) {
  return (
    <div className={cn("grid gap-4 sm:grid-cols-2 lg:grid-cols-3", className)} aria-busy="true" aria-label="Loading">
      {Array.from({ length: count }).map((_, i) => (
        <div key={i} className="st-card space-y-3 p-5">
          <div className="st-skeleton h-4 w-2/3" />
          <div className="st-skeleton h-3 w-1/3" />
          <div className="st-skeleton h-2 w-full" />
          <div className="st-skeleton h-3 w-1/2" />
        </div>
      ))}
    </div>
  );
}
