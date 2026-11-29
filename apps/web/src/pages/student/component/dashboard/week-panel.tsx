import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ClipboardCheck, FileClock, ListChecks, MonitorPlay } from "lucide-react";
import { fadeUp, stagger } from "@/utils/motion";
import { cn } from "@/lib/utils";
import { fetchWeekStats } from "./data";
import { PanelError } from "../ui/primitives";
import { useLoad } from "../ui/use-load";

interface Tile {
  label: string;
  value: number;
  icon: React.ElementType;
  tint: string;
  /** No route for assignments yet, so that tile is informational only. */
  to?: string;
}

/** "This week" activity counts from /student/dashboard/stats. */
export function WeekPanel() {
  const stats = useLoad(fetchWeekStats);

  if (stats.error) {
    return (
      <section className="st-card p-5">
        <PanelError message="We couldn't load this week's activity." onRetry={stats.reload} />
      </section>
    );
  }

  const tiles: Tile[] = [
    { label: "Classes", value: stats.data?.classesThisWeek ?? 0, icon: MonitorPlay, tint: "bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]", to: "/student/recorded-class" },
    { label: "Quizzes", value: stats.data?.quizzesThisWeek ?? 0, icon: ListChecks, tint: "bg-sky-50 text-sky-600", to: "/student/Quizzes" },
    { label: "Assessments", value: stats.data?.assessmentsThisWeek ?? 0, icon: ClipboardCheck, tint: "bg-emerald-50 text-emerald-600", to: "/student/assessment" },
    { label: "Assignments pending", value: stats.data?.pendingAssignments ?? 0, icon: FileClock, tint: "bg-amber-50 text-amber-600" },
  ];

  return (
    <section aria-labelledby="st-week-heading">
      <div className="mb-3 flex items-baseline justify-between">
        <h2 id="st-week-heading" className="text-[15px] font-semibold text-[var(--st-text)]">
          This week
        </h2>
        <p className="text-xs text-[var(--st-subtle)]">Activity across your subjects</p>
      </div>
      <motion.div variants={stagger(0.05)} initial="hidden" animate="show" className="grid grid-cols-2 gap-3 lg:grid-cols-4">
        {tiles.map((t) => {
          const Icon = t.icon;
          const body = (
            <>
              <span className={cn("flex size-9 items-center justify-center rounded-xl", t.tint)}>
                <Icon className="size-[18px]" />
              </span>
              {stats.loading ? (
                <span className="st-skeleton mt-3 block h-7 w-10" />
              ) : (
                <span className={cn("st-num mt-3 block text-[28px] font-semibold leading-8", t.value > 0 ? "text-[var(--st-text)]" : "text-[var(--st-faint)]")}>
                  {t.value}
                </span>
              )}
              <span className="mt-0.5 block text-xs font-medium text-[var(--st-muted)]">{t.label}</span>
            </>
          );
          return (
            <motion.div key={t.label} variants={fadeUp}>
              {t.to ? (
                <Link to={t.to} className="st-card st-card-interactive block h-full p-4">
                  {body}
                </Link>
              ) : (
                <div className="st-card block h-full p-4">{body}</div>
              )}
            </motion.div>
          );
        })}
      </motion.div>
    </section>
  );
}
