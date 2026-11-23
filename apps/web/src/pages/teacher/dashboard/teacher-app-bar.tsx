import type { ReactNode } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { Library, Plus } from "lucide-react";
import { useTeacherIdentity } from "@/layouts/teacher/shell/use-teacher-identity";
import { ease } from "@/utils/motion";

function greeting(date: Date): string {
  const h = date.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
}

interface TeacherAppBarProps {
  /** One line under the greeting — e.g. what needs attention today. */
  summary?: ReactNode;
  /** Extra controls rendered after the default actions (e.g. a refresh button). */
  extraActions?: ReactNode;
}

/** Workspace hero: who/when, where you teach, and the two most common actions. */
const TeacherAppBar = ({ summary, extraActions }: TeacherAppBarProps) => {
  const me = useTeacherIdentity();
  const now = new Date();
  const dateLabel = now.toLocaleDateString(undefined, { weekday: "long", day: "numeric", month: "long" });

  return (
    <motion.section
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, ease }}
      className="tc-hero relative overflow-hidden rounded-[var(--tc-radius)] p-4 text-white sm:p-6"
    >
      <div aria-hidden className="tc-hero-grid pointer-events-none absolute inset-0" />
      <div aria-hidden className="pointer-events-none absolute -right-16 -top-20 size-56 rounded-full border border-white/10" />
      <div aria-hidden className="pointer-events-none absolute -right-4 -top-8 size-32 rounded-full border border-white/10" />

      <div className="relative flex flex-col gap-4 md:flex-row md:items-end md:justify-between">
        <div className="min-w-0 space-y-2">
          <p className="text-[11px] font-semibold uppercase tracking-[0.16em] text-white/60">{dateLabel}</p>
          <h1 className="tc-display text-2xl font-semibold leading-tight sm:text-[28px]">
            {greeting(now)}, {me.firstName}
          </h1>
          <p className="max-w-xl text-[13px] leading-relaxed text-white/75 sm:text-sm">
            {summary ?? "Here's your teaching workspace for today."}
          </p>
          <div className="flex flex-wrap items-center gap-1.5 pt-1">
            <span className="rounded-full bg-[var(--tc-accent)] px-2.5 py-0.5 text-[11px] font-bold text-[var(--tc-brand-deep)]">
              {me.roleLabel}
            </span>
            {me.classNames.slice(0, 4).map((c) => (
              <span key={c} className="rounded-full border border-white/15 bg-white/10 px-2.5 py-0.5 text-[11px] font-medium text-white/90">
                {c}
              </span>
            ))}
            {me.classNames.length > 4 && <span className="text-[11px] text-white/60">+{me.classNames.length - 4} more</span>}
            {me.classNames.length === 0 && <span className="text-[11px] text-white/60">No class assigned yet</span>}
          </div>
        </div>

        <div className="flex shrink-0 flex-wrap items-center gap-2">
          <Link
            to="/teacher/assessment/view-questions"
            className="inline-flex h-10 items-center gap-2 rounded-xl border border-white/20 bg-white/10 px-3.5 text-[13px] font-semibold text-white outline-none backdrop-blur transition-colors hover:bg-white/20 focus-visible:ring-2 focus-visible:ring-white/70"
          >
            <Library className="size-4" aria-hidden />
            Question Bank
          </Link>
          <Link
            to="/teacher/submit-lesson"
            className="inline-flex h-10 items-center gap-2 rounded-xl bg-white px-3.5 text-[13px] font-semibold text-[var(--tc-brand)] shadow-[0_10px_30px_-12px_rgba(0,0,0,0.6)] outline-none transition-transform hover:-translate-y-0.5 focus-visible:ring-2 focus-visible:ring-white/70 active:translate-y-0"
          >
            <Plus className="size-4" aria-hidden />
            Submit New Lesson
          </Link>
          {extraActions}
        </div>
      </div>
    </motion.section>
  );
};

export default TeacherAppBar;
