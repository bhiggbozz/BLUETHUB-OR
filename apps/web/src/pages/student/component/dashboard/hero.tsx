import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowRight, BookOpen, CircleCheckBig, ClipboardCheck, ListChecks, MonitorPlay, School, Sparkles } from "lucide-react";
import { fadeUp, stagger } from "@/utils/motion";
import type { StudentSummaryDto } from "@/services/performance";
import type { StudentIdentity } from "../shell/use-student-identity";
import { pickNextAction, type NextAction } from "./data";
import type { LoadState } from "../ui/use-load";

const greeting = (d: Date) => {
  const h = d.getHours();
  if (h < 12) return "Good morning";
  if (h < 17) return "Good afternoon";
  return "Good evening";
};

const NEXT_META: Record<Exclude<NextAction["kind"], "clear">, { icon: React.ElementType; cta: string; label: string }> = {
  assessment: { icon: ClipboardCheck, cta: "Open assessment", label: "Assessment waiting" },
  quiz: { icon: ListChecks, cta: "Take quiz", label: "Quiz to try" },
  lesson: { icon: MonitorPlay, cta: "Go to lessons", label: "Lesson to watch" },
};

function NextUp({ summary }: { summary: LoadState<StudentSummaryDto> }) {
  if (summary.loading) {
    return <div className="st-glass h-[92px] animate-pulse rounded-2xl" aria-busy="true" aria-label="Loading your next step" />;
  }
  if (summary.error || !summary.data) {
    return (
      <div className="st-glass rounded-2xl px-4 py-3.5 text-sm text-white/80">
        We couldn't load your pending work right now. Your classes and courses are still in the menu.
      </div>
    );
  }

  const next = pickNextAction(summary.data);
  if (next.kind === "clear") {
    return (
      <div className="st-glass flex items-center gap-3 rounded-2xl px-4 py-3.5">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-emerald-400/20 text-emerald-200">
          <CircleCheckBig className="size-5" />
        </span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-semibold">You're all caught up</p>
          <p className="text-xs text-white/70">No pending assessments, quizzes or lessons. Revise a subject while it's quiet.</p>
        </div>
        <Link
          to="/student/my-course"
          className="hidden shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[var(--st-brand-ink)] transition-transform hover:-translate-y-0.5 sm:inline-flex"
        >
          My courses <ArrowRight className="size-3.5" />
        </Link>
      </div>
    );
  }

  const meta = NEXT_META[next.kind];
  const Icon = meta.icon;
  return (
    <Link
      to={next.to}
      className="st-glass group flex items-center gap-3 rounded-2xl px-4 py-3.5 transition-colors hover:bg-white/20"
    >
      <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white text-[var(--st-brand-fg)] shadow-lg shadow-black/10">
        <Icon className="size-5" />
      </span>
      <div className="min-w-0 flex-1">
        <p className="flex items-center gap-1.5 text-[10.5px] font-semibold uppercase tracking-[0.14em] text-white/65">
          <Sparkles className="size-3" /> Next up · {meta.label}
        </p>
        <p className="truncate text-sm font-semibold sm:text-[15px]">{next.title}</p>
        <p className="truncate text-xs text-white/65">{next.meta}</p>
      </div>
      <span className="hidden shrink-0 items-center gap-1.5 rounded-xl bg-white px-3.5 py-2 text-xs font-semibold text-[var(--st-brand-ink)] transition-transform group-hover:-translate-y-0.5 sm:inline-flex">
        {meta.cta} <ArrowRight className="size-3.5" />
      </span>
      <ArrowRight className="size-4 shrink-0 text-white/80 sm:hidden" />
    </Link>
  );
}

function Counter({ label, hint, value, to, icon: Icon }: { label: string; hint: string; value: number | null; to: string; icon: React.ElementType }) {
  return (
    <Link
      to={to}
      aria-label={value === null ? `${label} ${hint}` : `${value} ${label.toLowerCase()} ${hint}`}
      className="st-glass flex min-w-0 flex-col items-start gap-2 rounded-2xl px-3 py-3 transition-colors hover:bg-white/20 sm:px-3.5"
    >
      <span className="flex size-8 items-center justify-center rounded-lg bg-white/15">
        <Icon className="size-4" />
      </span>
      <div className="w-full min-w-0">
        {value === null ? (
          <span className="block h-7 w-8 animate-pulse rounded bg-white/20" />
        ) : (
          <span className="st-num block text-2xl font-semibold leading-7">{value}</span>
        )}
        <span className="block truncate text-[11.5px] font-medium text-white/85">{label}</span>
        <span className="block truncate text-[10.5px] text-white/60">{hint}</span>
      </div>
    </Link>
  );
}

export function DashboardHero({ me, summary }: { me: StudentIdentity; summary: LoadState<StudentSummaryDto> }) {
  const now = new Date();
  const counts = summary.data?.counts;
  const showCounters = summary.loading || (!summary.error && !!summary.data);

  return (
    <motion.section variants={stagger(0.06)} initial="hidden" animate="show" className="st-hero p-5 sm:p-7">
      <div className="grid gap-6 lg:grid-cols-[1fr_auto] lg:items-end">
        <div className="min-w-0 space-y-4">
          <motion.p variants={fadeUp} className="text-[11px] font-semibold uppercase tracking-[0.18em] text-white/65">
            {now.toLocaleDateString(undefined, { weekday: "long", month: "long", day: "numeric" })}
          </motion.p>
          <motion.div variants={fadeUp}>
            <h1 className="st-display text-[26px] font-semibold leading-tight sm:text-[32px]">
              {greeting(now)}, <span className="capitalize">{me.firstName}</span>
            </h1>
            <div className="mt-2.5 flex flex-wrap gap-2 text-xs">
              {me.className && (
                <span className="st-glass inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                  <School className="size-3.5" /> {me.className}
                </span>
              )}
              <span className="st-glass inline-flex items-center gap-1.5 rounded-full px-2.5 py-1">
                <BookOpen className="size-3.5" /> {me.subjects.length} subject{me.subjects.length === 1 ? "" : "s"}
              </span>
            </div>
          </motion.div>
          <motion.div variants={fadeUp} className="max-w-2xl">
            <NextUp summary={summary} />
          </motion.div>
        </div>

        {showCounters && (
          <motion.div variants={fadeUp} className="grid grid-cols-3 gap-2 lg:w-[380px]">
            <Counter label="Assessments" hint="to do" value={counts?.unattemptedAssessments ?? null} to="/student/assessment" icon={ClipboardCheck} />
            <Counter label="Quizzes" hint="to take" value={counts?.unattemptedQuizzes ?? null} to="/student/Quizzes" icon={ListChecks} />
            <Counter label="Lessons" hint="to watch" value={counts?.unwatchedLessons ?? null} to="/student/recorded-class" icon={MonitorPlay} />
          </motion.div>
        )}
      </div>
    </motion.section>
  );
}
