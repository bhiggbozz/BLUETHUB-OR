import { useMemo } from "react";
import { LineChart } from "lucide-react";
import { useAuthContext } from "@/contexts/auth-context";
import { cn } from "@/lib/utils";
import type { PerformanceAttemptDto } from "@/services/performance";
import { fetchPerformanceList } from "./data";
import { EmptyState, Panel, PanelError, ScoreRing, SkeletonRows } from "../ui/primitives";
import { useLoad } from "../ui/use-load";

function AttemptRow({ a }: { a: PerformanceAttemptDto }) {
  const pending = a.status !== "FullyGraded" && a.status !== "Submitted";
  const tone = pending ? "text-amber-600" : a.isPassed ? "text-emerald-600" : "text-rose-600";
  return (
    <li className="flex items-center gap-3 py-2.5">
      <div className="min-w-0 flex-1">
        <p className="truncate text-[13px] font-medium text-[var(--st-text)]">{a.lessonTitle}</p>
        <p className="truncate text-[11px] text-[var(--st-subtle)]">
          {a.subjectName}
          {a.submittedAt && ` · ${new Date(a.submittedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" })}`}
        </p>
      </div>
      <div className="shrink-0 text-right">
        <p className={cn("st-num text-sm font-semibold", tone)}>{a.finalScorePercent.toFixed(0)}%</p>
        <p className="text-[10.5px] text-[var(--st-subtle)]">{pending ? "Pending review" : a.isPassed ? "Passed" : "Not passed"}</p>
      </div>
    </li>
  );
}

/** Pass rate, averages and the three most recent attempts. */
export function PerformancePanel({ className }: { className?: string }) {
  const { user } = useAuthContext();
  const perf = useLoad(fetchPerformanceList);
  const mine = useMemo(() => perf.data?.find((s) => s.studentId === user?.id) ?? perf.data?.[0] ?? null, [perf.data, user?.id]);

  return (
    <Panel title="Performance" description="Across every quiz and assessment you've taken." action={{ label: "Details", to: "/student/Grades-Progress" }} className={className}>
      {perf.loading ? (
        <div className="space-y-5">
          <div className="flex items-center gap-5">
            <div className="st-skeleton size-28 rounded-full" />
            <div className="flex-1 space-y-2">
              <div className="st-skeleton h-8 w-full" />
              <div className="st-skeleton h-8 w-full" />
            </div>
          </div>
          <SkeletonRows rows={2} />
        </div>
      ) : perf.error ? (
        <PanelError message="We couldn't load your scores." onRetry={perf.reload} />
      ) : !mine || mine.totalAttempts === 0 ? (
        <EmptyState icon={LineChart} title="No scores yet" hint="Take your first quiz or assessment and your progress will show up here." />
      ) : (
        <div className="space-y-4">
          <div className="flex items-center gap-5">
            <ScoreRing value={mine.passRate ?? 0} label="pass rate" />
            <dl className="grid flex-1 grid-cols-2 gap-2">
              {[
                { k: "Average", v: `${(mine.averageScorePercent ?? 0).toFixed(0)}%` },
                { k: "Best", v: `${(mine.bestScorePercent ?? 0).toFixed(0)}%` },
                { k: "Attempts", v: mine.totalAttempts ?? 0 },
                { k: "Completed", v: mine.completedAttempts ?? 0 },
              ].map((s) => (
                <div key={s.k} className="rounded-xl bg-[var(--st-sunken)] px-3 py-2">
                  <dt className="text-[10.5px] font-medium text-[var(--st-subtle)]">{s.k}</dt>
                  <dd className="st-num text-base font-semibold text-[var(--st-text)]">{s.v}</dd>
                </div>
              ))}
            </dl>
          </div>

          {mine.recentAttempts?.length > 0 && (
            <div>
              <p className="st-eyebrow mb-1">Recent</p>
              <ul className="divide-y divide-[var(--st-line)]">
                {mine.recentAttempts.slice(0, 3).map((a) => (
                  <AttemptRow key={a.attemptId} a={a} />
                ))}
              </ul>
            </div>
          )}
        </div>
      )}
    </Panel>
  );
}
