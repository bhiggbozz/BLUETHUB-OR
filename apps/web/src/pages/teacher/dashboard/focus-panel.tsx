import { Link } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { CalendarClock, ChevronRight, ClipboardCheck, CloudUpload, Hourglass, PartyPopper, Video, type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";
import { formatBytes, usePendingUploads } from "@/layouts/teacher/shell/pending-uploads";
import { fadeUp, stagger } from "@/utils/motion";
import type { TeacherNavbarDto } from "./activity";

type Tone = "danger" | "warn" | "brand" | "calm";

interface FocusItem {
  key: string;
  label: string;
  detail: string;
  count: number;
  icon: LucideIcon;
  path: string;
  tone: Tone;
  /** Counts toward "needs attention" (vs. purely informational). */
  actionable: boolean;
}

const toneStyles: Record<Tone, { icon: string; badge: string }> = {
  danger: { icon: "bg-rose-50 text-rose-600", badge: "bg-rose-600 text-white" },
  warn: { icon: "bg-amber-50 text-amber-600", badge: "bg-[var(--tc-accent)] text-[var(--tc-brand-deep)]" },
  brand: { icon: "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]", badge: "bg-[var(--tc-brand)] text-white" },
  calm: { icon: "bg-[var(--tc-sunken)] text-[var(--tc-subtle)]", badge: "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]" },
};

interface FocusPanelProps {
  stats: TeacherNavbarDto | null;
  loading: boolean;
}

/** What needs the teacher today — every row is a real count that links to where it's handled. */
export function FocusPanel({ stats, loading }: FocusPanelProps) {
  const uploads = usePendingUploads();
  const u = uploads.stats;

  const pendingApprovals =
    stats?.pendingApprovals ?? (stats as { pendingApprovalsCount?: number } | null)?.pendingApprovalsCount ?? 0;

  const items: FocusItem[] = [
    {
      key: "uploads",
      label: u.failed > 0 ? "Uploads failed" : "Recordings to upload",
      detail:
        u.sessions > 0
          ? `${u.sessions} session${u.sessions === 1 ? "" : "s"} · ${formatBytes(u.bytesWaiting)} waiting${u.failed ? ` · ${u.failed} failed` : ""}`
          : "Everything recorded here is uploaded",
      count: u.failed > 0 ? u.failed : u.sessions,
      icon: CloudUpload,
      path: "/teacher/pending-uploads",
      tone: u.failed > 0 ? "danger" : "warn",
      actionable: true,
    },
    {
      key: "grading",
      label: "Submissions to grade",
      detail: stats?.pendingGradingItems ? "Students are waiting on marks" : "No answers waiting for marks",
      count: stats?.pendingGradingItems ?? 0,
      icon: ClipboardCheck,
      path: "/teacher/assessment/pending-grading",
      tone: "warn",
      actionable: true,
    },
    {
      key: "approvals",
      label: "Lessons awaiting review",
      detail: pendingApprovals ? "Submitted, not yet approved" : "No lessons in the review queue",
      count: pendingApprovals,
      icon: Hourglass,
      path: "/teacher/my-lessons",
      tone: "brand",
      actionable: true,
    },
    {
      key: "today",
      label: "Classes today",
      detail: stats?.classesToday ? "Scheduled for today" : "Nothing scheduled today",
      count: stats?.classesToday ?? 0,
      icon: CalendarClock,
      path: "/teacher/live-class",
      tone: "brand",
      actionable: true,
    },
    {
      key: "week",
      label: "Lessons this week",
      detail: "Recorded classes so far",
      count: stats?.lessonsThisWeek ?? 0,
      icon: Video,
      path: "/teacher/my-lessons",
      tone: "calm",
      actionable: false,
    },
  ];

  // Things that need doing first; informational rows last.
  const sorted = [...items].sort((a, b) => {
    const score = (i: FocusItem) => (i.actionable && i.count > 0 ? 0 : i.actionable ? 2 : 1);
    return score(a) - score(b);
  });
  const attention = items.filter((i) => i.actionable && i.count > 0).length;
  const isLoading = loading || uploads.loading;

  return (
    <section aria-labelledby="tc-focus" className="tc-card flex h-full flex-col overflow-hidden">
      <header className="flex items-center justify-between gap-2 border-b border-[var(--tc-line)] px-4 py-3.5">
        <div>
          <h2 id="tc-focus" className="tc-display text-[15px] font-semibold text-[var(--tc-ink)]">
            Needs your attention
          </h2>
          <p className="text-[11.5px] text-[var(--tc-subtle)]">
            {isLoading ? "Checking…" : attention > 0 ? `${attention} area${attention === 1 ? "" : "s"} to look at` : "You're all caught up"}
          </p>
        </div>
        {!isLoading && attention > 0 && (
          <span className="relative flex size-2.5">
            <span className="absolute inline-flex size-full animate-ping rounded-full bg-[var(--tc-accent)] opacity-60 motion-reduce:hidden" />
            <span className="relative inline-flex size-2.5 rounded-full bg-[var(--tc-accent)]" />
          </span>
        )}
      </header>

      {isLoading ? (
        <ul className="space-y-1 p-2">
          {Array.from({ length: 5 }, (_, i) => (
            <li key={i} className="flex items-center gap-3 px-2 py-2.5">
              <div className="tc-skeleton size-9 rounded-xl" />
              <div className="flex-1 space-y-1.5">
                <div className="tc-skeleton h-3 w-32" />
                <div className="tc-skeleton h-2.5 w-44" />
              </div>
            </li>
          ))}
        </ul>
      ) : (
        <>
          <AnimatePresence>
            {attention === 0 && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: "auto" }}
                className="mx-3 mt-3 flex items-center gap-2.5 rounded-xl bg-emerald-50 px-3 py-2.5 text-[12.5px] text-emerald-800"
              >
                <PartyPopper className="size-4 shrink-0 text-emerald-600" />
                Nothing is waiting on you right now.
              </motion.div>
            )}
          </AnimatePresence>
          <motion.ul variants={stagger(0.05)} initial="hidden" animate="show" className="flex-1 space-y-0.5 p-2">
            {sorted.map((item) => {
              const live = item.count > 0;
              const tone = toneStyles[live ? item.tone : "calm"];
              return (
                <motion.li key={item.key} variants={fadeUp}>
                  <Link
                    to={item.path}
                    className={cn(
                      "group flex items-center gap-3 rounded-xl px-2 py-2.5 outline-none transition-colors hover:bg-[var(--tc-brand-softer)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                      !live && "opacity-75 hover:opacity-100",
                    )}
                  >
                    <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", tone.icon)}>
                      <item.icon className="size-[18px]" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13px] font-semibold text-[var(--tc-ink)]">{item.label}</span>
                      <span className="block truncate text-[11.5px] text-[var(--tc-subtle)]">{item.detail}</span>
                    </span>
                    <span
                      className={cn(
                        "tc-num min-w-7 rounded-full px-2 py-0.5 text-center text-[12px] font-bold",
                        live ? tone.badge : "text-[var(--tc-subtle)]",
                      )}
                    >
                      {item.count}
                    </span>
                    <ChevronRight className="size-4 shrink-0 text-[var(--tc-subtle)] transition-transform group-hover:translate-x-0.5" />
                  </Link>
                </motion.li>
              );
            })}
          </motion.ul>
        </>
      )}
    </section>
  );
}
