import { useMemo } from "react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { BarChart3, CheckCircle2, ChevronRight, Clock, FileQuestion, Hourglass, PlayCircle, RotateCcw, Timer, XCircle } from "lucide-react";
import { assessmentService, type StudentAssessmentScoreDto } from "@/services/assessment";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, ScoreBar, SkeletonRows, StatChip, scoreTone } from "../component/ui/primitives";
import { useLoad } from "../component/ui/use-load";

const fetchScores = async () => (await assessmentService.getStudentScores()).data?.data ?? [];

const SCORABLE = new Set<StudentAssessmentScoreDto["status"]>(["Submitted", "PartiallyGraded", "FullyGraded"]);

const GRADING_LABEL: Partial<Record<StudentAssessmentScoreDto["status"], string>> = {
  Submitted: "Awaiting grading",
  PartiallyGraded: "Partly graded",
  FullyGraded: "Fully graded",
};

const formatTime = (seconds: number) => `${Math.floor(seconds / 60)}m ${seconds % 60}s`;

function StatusBadge({ a }: { a: StudentAssessmentScoreDto }) {
  if (SCORABLE.has(a.status) && a.isPassed != null) {
    return (
      <span className={cn("inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold", a.isPassed ? "bg-emerald-50 text-emerald-700" : "bg-rose-50 text-rose-600")}>
        {a.isPassed ? <CheckCircle2 className="size-3" /> : <XCircle className="size-3" />}
        {a.isPassed ? "Passed" : "Not passed"}
      </span>
    );
  }
  if (SCORABLE.has(a.status)) {
    return (
      <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-700">
        <Hourglass className="size-3" />
        Pending
      </span>
    );
  }
  return (
    <span className="inline-flex items-center rounded-full bg-[var(--st-brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-brand-ink)]">
      {a.status === "NotStarted" ? "Not started" : "In progress"}
    </span>
  );
}

const AssessmentScore = () => {
  const scores = useLoad(fetchScores);

  const { attempted, average, passed, notPassed, sorted } = useMemo(() => {
    const list = scores.data ?? [];
    const att = list.filter((a) => SCORABLE.has(a.status));
    const avg = att.length ? att.reduce((s, a) => s + (a.finalScorePercent ?? 0), 0) / att.length : 0;
    // Most recent submissions first; unattempted ones after.
    const sortedList = [...list].sort((x, y) => {
      const tx = x.submittedAt ? new Date(x.submittedAt).getTime() : 0;
      const ty = y.submittedAt ? new Date(y.submittedAt).getTime() : 0;
      return ty - tx;
    });
    return {
      attempted: att,
      average: avg,
      passed: att.filter((a) => a.isPassed === true).length,
      notPassed: att.filter((a) => a.isPassed === false).length,
      sorted: sortedList,
    };
  }, [scores.data]);

  return (
    <div>
      <PageHeader eyebrow="Assessments" title="Assessment scores" description="Every assessment you've been given, with your latest score and how it was marked.">
        {attempted.length > 0 && (
          <>
            <StatChip label="average" value={`${average.toFixed(0)}%`} tone={scoreTone(average).tone} />
            <StatChip label="passed" value={passed} tone="good" />
            <StatChip label="not passed" value={notPassed} tone="bad" />
          </>
        )}
      </PageHeader>

      {scores.loading ? (
        <div className="st-card p-5">
          <SkeletonRows rows={5} />
        </div>
      ) : scores.error ? (
        <div className="st-card p-5">
          <PanelError message="We couldn't load your scores." onRetry={scores.reload} />
        </div>
      ) : sorted.length === 0 ? (
        <div className="st-card">
          <EmptyState icon={BarChart3} title="No scores yet" hint="Once you complete an assessment, your score will appear here." />
        </div>
      ) : (
        <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="grid gap-3 lg:grid-cols-2">
          {sorted.map((a) => {
            const hasScore = SCORABLE.has(a.status) && a.finalScorePercent != null;
            const tone = hasScore ? scoreTone(a.finalScorePercent!) : null;
            return (
              <motion.li key={a.assessmentId} variants={fadeUp} className="st-card flex flex-col p-5">
                <div className="mb-2 flex flex-wrap items-center gap-2">
                  <StatusBadge a={a} />
                  {GRADING_LABEL[a.status] && <span className="text-[11px] text-[var(--st-subtle)]">{GRADING_LABEL[a.status]}</span>}
                  <span className="ml-auto font-mono text-[11px] text-[var(--st-faint)]">{a.code}</span>
                </div>
                <h3 className="truncate text-[15px] font-semibold text-[var(--st-text)]">{a.title}</h3>
                {a.description && <p className="mt-0.5 line-clamp-1 text-sm text-[var(--st-muted)]">{a.description}</p>}

                <div className="mt-4">
                  {hasScore ? (
                    <>
                      <div className="mb-1.5 flex items-baseline justify-between">
                        <span className="text-xs text-[var(--st-subtle)]">
                          {a.autoMarksObtained != null && `${(a.autoMarksObtained + (a.manualMarksObtained ?? 0)).toFixed(0)} of ${a.totalMarks.toFixed(0)} marks`}
                        </span>
                        <span className={cn("st-num text-xl font-semibold", tone!.text)}>{a.finalScorePercent!.toFixed(0)}%</span>
                      </div>
                      <ScoreBar value={a.finalScorePercent!} />
                    </>
                  ) : (
                    <p className="rounded-lg bg-[var(--st-sunken)] px-3 py-2 text-xs text-[var(--st-subtle)]">
                      {a.status === "NotStarted" ? "Not attempted yet." : "Finish this attempt to get a score."}
                    </p>
                  )}
                </div>

                <div className="mt-4 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--st-subtle)]">
                  <span className="inline-flex items-center gap-1">
                    <FileQuestion className="size-3.5" />
                    {a.questionCount} question{a.questionCount !== 1 ? "s" : ""}
                  </span>
                  <span className="inline-flex items-center gap-1">
                    <Clock className="size-3.5" />
                    {a.timeLimitMinutes} min
                  </span>
                  {a.attemptNumber != null && (
                    <span className="inline-flex items-center gap-1">
                      <RotateCcw className="size-3.5" />
                      Attempt {a.attemptNumber}
                    </span>
                  )}
                  {a.timeTakenSeconds != null && (
                    <span className="inline-flex items-center gap-1">
                      <Timer className="size-3.5" />
                      {formatTime(a.timeTakenSeconds)}
                    </span>
                  )}
                </div>

                <div className="mt-4 flex justify-end border-t border-[var(--st-line)] pt-3">
                  {a.status === "NotStarted" || a.status === "InProgress" ? (
                    <Link
                      to={`/student/assessment/${a.assessmentId}`}
                      className="inline-flex items-center gap-1.5 text-sm font-semibold text-[var(--st-brand-fg)] hover:underline"
                    >
                      <PlayCircle className="size-4" />
                      {a.status === "NotStarted" ? "Start" : "Resume"}
                    </Link>
                  ) : a.attemptId ? (
                    <Link
                      to={`/student/assessment/${a.assessmentId}/result/${a.attemptId}`}
                      className="inline-flex items-center gap-1 text-sm font-semibold text-[var(--st-brand-fg)] hover:underline"
                    >
                      View breakdown
                      <ChevronRight className="size-4" />
                    </Link>
                  ) : null}
                </div>
              </motion.li>
            );
          })}
        </motion.ul>
      )}
    </div>
  );
};

export default AssessmentScore;
