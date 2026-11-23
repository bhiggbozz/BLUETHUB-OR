import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { ArrowUpRight, BarChart3, CheckCircle2, Hourglass, Layers, LineChart, XCircle } from "lucide-react";
import { useAuthContext } from "@/contexts/auth-context";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { fetchPerformanceList } from "./dashboard/data";
import { EmptyState, PageHeader, PanelError, ScoreRing, SkeletonRows, scoreTone } from "./ui/primitives";
import { useLoad } from "./ui/use-load";

const DRILL_DOWNS = [
  { to: "/student/assessment/assessment-score", label: "Assessment scores", hint: "Every assessment and how it was marked", icon: BarChart3 },
  { to: "/student/assessment/subject-scores", label: "Subject scores", hint: "Your average and class rank per subject", icon: LineChart },
  { to: "/student/assessment/subtopic-scores", label: "Subtopic scores", hint: "Find the exact areas to practise", icon: Layers },
];

/** Overall quiz performance plus the full recent-attempts list. */
const GradesProgress = () => {
  const { user } = useAuthContext();
  const perf = useLoad(fetchPerformanceList);
  const mine = useMemo(() => perf.data?.find((s) => s.studentId === user?.id) ?? perf.data?.[0] ?? null, [perf.data, user?.id]);
  const attempts = mine?.recentAttempts ?? [];

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <PageHeader eyebrow="Account" title="Grades & progress" description="How you're doing on quizzes overall, and where to look next." />

      {perf.loading ? (
        <div className="st-card p-6">
          <SkeletonRows rows={4} />
        </div>
      ) : perf.error ? (
        <div className="st-card p-5">
          <PanelError message="We couldn't load your grades." onRetry={perf.reload} />
        </div>
      ) : !mine || mine.totalAttempts === 0 ? (
        <div className="st-card">
          <EmptyState icon={LineChart} title="No grades yet" hint="Take a lesson quiz and your progress will start building up here." />
        </div>
      ) : (
        <>
          <section className="st-card flex flex-col items-center gap-6 p-6 sm:flex-row">
            <ScoreRing value={mine.passRate ?? 0} size={136} label="pass rate" />
            <dl className="grid w-full flex-1 grid-cols-2 gap-3 lg:grid-cols-4">
              {[
                { k: "Average score", v: `${(mine.averageScorePercent ?? 0).toFixed(0)}%`, tone: scoreTone(mine.averageScorePercent ?? 0).text },
                { k: "Best score", v: `${(mine.bestScorePercent ?? 0).toFixed(0)}%`, tone: "" },
                { k: "Attempts", v: mine.totalAttempts, tone: "" },
                { k: "Completed", v: mine.completedAttempts, tone: "" },
              ].map((x) => (
                <div key={x.k} className="rounded-2xl bg-[var(--st-sunken)] px-4 py-3">
                  <dt className="text-[11px] font-medium text-[var(--st-subtle)]">{x.k}</dt>
                  <dd className={cn("st-num text-2xl font-semibold text-[var(--st-text)]", x.tone)}>{x.v}</dd>
                </div>
              ))}
            </dl>
          </section>

          <section className="st-card p-5">
            <h2 className="mb-2 text-[15px] font-semibold text-[var(--st-text)]">Recent attempts</h2>
            {attempts.length === 0 ? (
              <p className="py-6 text-center text-sm text-[var(--st-subtle)]">No recent attempts.</p>
            ) : (
              <motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className="divide-y divide-[var(--st-line)]">
                {attempts.map((a) => {
                  const pending = a.status !== "FullyGraded" && a.status !== "Submitted";
                  const Icon = pending ? Hourglass : a.isPassed ? CheckCircle2 : XCircle;
                  return (
                    <motion.li key={a.attemptId} variants={fadeUp} className="flex items-center gap-3 py-3">
                      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", pending ? "bg-amber-50 text-amber-600" : a.isPassed ? "bg-emerald-50 text-emerald-600" : "bg-rose-50 text-rose-500")}>
                        <Icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="truncate text-[13.5px] font-medium text-[var(--st-text)]">{a.lessonTitle}</p>
                        <p className="truncate text-xs text-[var(--st-subtle)]">
                          {a.subjectName} · attempt {a.attemptNumber}
                          {a.submittedAt && ` · ${new Date(a.submittedAt).toLocaleDateString(undefined, { month: "short", day: "numeric", year: "numeric" })}`}
                        </p>
                      </div>
                      <div className="shrink-0 text-right">
                        <p className={cn("st-num text-sm font-semibold", pending ? "text-amber-600" : scoreTone(a.finalScorePercent).text)}>{a.finalScorePercent.toFixed(0)}%</p>
                        <p className="text-[10.5px] text-[var(--st-subtle)]">{pending ? "Pending review" : a.isPassed ? "Passed" : "Not passed"}</p>
                      </div>
                    </motion.li>
                  );
                })}
              </motion.ul>
            )}
          </section>
        </>
      )}

      <section className="grid gap-3 sm:grid-cols-3">
        {DRILL_DOWNS.map((d) => (
          <Link key={d.to} to={d.to} className="st-card st-card-interactive group flex items-start gap-3 p-4">
            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
              <d.icon className="size-[18px]" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-sm font-semibold text-[var(--st-text)]">{d.label}</span>
              <span className="block text-xs text-[var(--st-subtle)]">{d.hint}</span>
            </span>
            <ArrowUpRight className="size-4 shrink-0 text-[var(--st-faint)] group-hover:text-[var(--st-brand-fg)]" />
          </Link>
        ))}
      </section>
    </div>
  );
};

export default GradesProgress;
