import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { ClipboardList, FileText } from "lucide-react";
import { Card, Skeleton } from "@bluethub/ui-kit";
import { performanceService, type ClassroomAssessmentPerformanceDto } from "@/services/performance";
import PageHeader from "@/component/page-header";
import { EmptyCard, FilterSelect, PASS_MARK, Stat, fmtPercent, scoreTone, useClassrooms } from "./shared";

/** Every assessment given to a class, with how the class did on each. */
const AssessmentByClass = () => {
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const { classrooms, loading: loadingClasses, selectedId, setSelectedId } = useClassrooms();
  const [assessments, setAssessments] = useState<ClassroomAssessmentPerformanceDto[]>([]);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoading(true);
    performanceService
      .getClassroomAssessmentPerformance(selectedId)
      .then((res) => {
        const data = (res.data as any)?.data ?? [];
        if (!cancelled) setAssessments(Array.isArray(data) ? data : []);
      })
      .catch(() => !cancelled && setAssessments([]))
      .finally(() => !cancelled && setLoading(false));
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const className = classrooms.find((c) => c.classroomId === selectedId)?.className ?? "";

  // Class-wide summary across the assessments that have attempts.
  const summary = useMemo(() => {
    const withAttempts = assessments.filter((a) => a.totalAttempts > 0);
    const avg = (key: "averageScorePercent" | "passRate") =>
      withAttempts.length ? withAttempts.reduce((s, a) => s + (a[key] ?? 0), 0) / withAttempts.length : null;
    return {
      count: assessments.length,
      attempted: withAttempts.length,
      avgScore: avg("averageScorePercent"),
      avgPass: avg("passRate"),
      inProgress: assessments.reduce((s, a) => s + (a.inProgressAttempts ?? 0), 0),
    };
  }, [assessments]);

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        <PageHeader title="Results by class" description="How a class did on each assessment it was given." icon={ClipboardList} onMenu={openMobileNav} />
        <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
          <Card className="p-4 sm:p-5">
            <div className="sm:max-w-xs">
              <FilterSelect
                label="Class"
                value={selectedId}
                onChange={setSelectedId}
                options={classrooms.map((c) => ({ id: c.classroomId, name: c.className }))}
                placeholder={loadingClasses ? "Loading classes…" : "Choose a class"}
                disabled={loadingClasses}
              />
            </div>
          </Card>

          {loading || loadingClasses ? (
            <div className="space-y-3">
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <Skeleton key={i} className="h-20 rounded-xl" />
                ))}
              </div>
              <Skeleton className="h-36 w-full rounded-xl" />
            </div>
          ) : assessments.length === 0 ? (
            <EmptyCard icon={FileText} title={`No assessments for ${className || "this class"} yet`} line="Assessments given to this class will appear here." />
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Stat label="Assessments" value={summary.count} hint={`${summary.attempted} with attempts`} />
                <Stat label="Average score" value={fmtPercent(summary.avgScore)} tone={scoreTone(summary.avgScore)} hint="Across attempted assessments" />
                <Stat label="Average pass rate" value={fmtPercent(summary.avgPass)} tone={scoreTone(summary.avgPass)} />
                <Stat label="In progress" value={summary.inProgress} hint="Attempts not yet submitted" />
              </div>

              <ul className="space-y-3">
                {assessments.map((a) => {
                  const notStarted = Math.max(0, a.totalStudents - a.totalAttempts);
                  return (
                    <li key={a.assessmentId}>
                      <Card className="gap-0 overflow-hidden py-0">
                        <div className="flex items-start justify-between gap-3 border-b border-border px-4 py-3 sm:px-5">
                          <div className="min-w-0">
                            <h3 className="truncate text-sm font-semibold text-foreground">{a.title}</h3>
                            <p className="mt-0.5 font-mono text-[11px] text-muted-foreground">{a.code}</p>
                          </div>
                          <div className="text-right">
                            <p className={`text-lg font-semibold tabular-nums ${scoreTone(a.totalAttempts ? a.averageScorePercent : null)}`}>
                              {a.totalAttempts ? fmtPercent(a.averageScorePercent) : "—"}
                            </p>
                            <p className="text-[10px] text-muted-foreground">average</p>
                          </div>
                        </div>

                        {a.totalAttempts === 0 ? (
                          <p className="px-4 py-5 text-center text-xs text-muted-foreground sm:px-5">
                            None of the {a.totalStudents} student{a.totalStudents === 1 ? "" : "s"} have started this yet.
                          </p>
                        ) : (
                          <div className="space-y-3 px-4 py-4 sm:px-5">
                            <div className="grid grid-cols-2 gap-2 text-xs sm:grid-cols-5">
                              <Mini label="Students" value={a.totalStudents} />
                              <Mini label="Submitted" value={`${a.completedAttempts}/${a.totalAttempts}`} />
                              <Mini label="Passed" value={a.passedCount} tone="text-emerald-600 dark:text-emerald-400" />
                              <Mini label="Failed" value={a.failedCount} tone="text-red-600 dark:text-red-400" />
                              <Mini label="Not started" value={notStarted} tone={notStarted > 0 ? "text-amber-600 dark:text-amber-400" : undefined} />
                            </div>
                            <div>
                              <div className="flex justify-between text-[11px] text-muted-foreground">
                                <span>Pass rate (pass mark {PASS_MARK}%)</span>
                                <span className={`font-semibold ${scoreTone(a.passRate)}`}>{fmtPercent(a.passRate)}</span>
                              </div>
                              <div className="mt-1 h-2 overflow-hidden rounded-full bg-chestnut/10">
                                <div
                                  className={`h-full rounded-full ${(a.passRate ?? 0) >= PASS_MARK ? "bg-emerald-500" : "bg-red-500"}`}
                                  style={{ width: `${Math.min(100, Math.max(0, a.passRate ?? 0))}%` }}
                                />
                              </div>
                            </div>
                            {a.inProgressAttempts > 0 && (
                              <p className="text-[11px] text-amber-700 dark:text-amber-400">{a.inProgressAttempts} still in progress</p>
                            )}
                          </div>
                        )}
                      </Card>
                    </li>
                  );
                })}
              </ul>
            </>
          )}
        </div>
      </div>
    </div>
  );
};

function Mini({ label, value, tone }: { label: string; value: React.ReactNode; tone?: string }) {
  return (
    <div className="rounded-lg border border-border px-2.5 py-2">
      <p className="text-[10px] text-muted-foreground">{label}</p>
      <p className={`mt-0.5 text-sm font-semibold tabular-nums ${tone ?? "text-foreground"}`}>{value}</p>
    </div>
  );
}

export default AssessmentByClass;
