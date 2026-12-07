import { useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { AxiosError } from "axios";
import { motion } from "framer-motion";
import { CheckCircle2, Hourglass, MessageSquareText, SkipForward, XCircle } from "lucide-react";
import { assessmentService, type AnswerResult, type AttemptResult } from "@/services/assessment";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { BackLink, PanelError, ScoreRing } from "../component/ui/primitives";

type Outcome = "correct" | "wrong" | "pending" | "skipped";

const outcomeOf = (a: AnswerResult): Outcome =>
  a.isSkipped ? "skipped" : a.isCorrect === true ? "correct" : a.isCorrect === false ? "wrong" : "pending";

const isObjective = (questionType: number) => questionType === 1 || questionType === 4;

const QUESTION_TYPE_LABEL: Record<number, string> = {
  1: "Multiple Choice",
  2: "Short Answer",
  3: "Essay",
  4: "True / False",
  5: "Fill in the Blank",
  6: "Image Based",
  7: "Board Based",
  8: "Mixed",
};

const OUTCOME: Record<Outcome, { label: string; icon: React.ElementType; chip: string; score: string }> = {
  correct: { label: "Correct", icon: CheckCircle2, chip: "bg-emerald-50 text-emerald-600", score: "text-emerald-600" },
  wrong: { label: "Incorrect", icon: XCircle, chip: "bg-rose-50 text-rose-600", score: "text-rose-600" },
  pending: { label: "Awaiting grading", icon: Hourglass, chip: "bg-amber-50 text-amber-600", score: "text-amber-600" },
  skipped: { label: "Skipped", icon: SkipForward, chip: "bg-slate-100 text-slate-500", score: "text-slate-400" },
};

const AssessmentResultPage = () => {
  const { attemptId } = useParams<{ attemptId: string }>();
  const [result, setResult] = useState<AttemptResult | null>(null);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!attemptId) return;
    let cancelled = false;
    const load = async () => {
      setLoading(true);
      setErrorMsg("");
      try {
        const res = await assessmentService.getResult(attemptId);
        if (!cancelled) setResult(res.data?.data ?? null);
      } catch (error) {
        if (cancelled) return;
        const body = error instanceof AxiosError ? error.response?.data : null;
        const message = body?.responseMessage as string | undefined;
        console.error("Failed to load assessment result:", error);
        setErrorMsg(message || "Couldn't load this result. Please try again.");
        setResult(null);
      } finally {
        if (!cancelled) setLoading(false);
      }
    };
    void load();
    return () => {
      cancelled = true;
    };
  }, [attemptId, nonce]);

  if (loading) {
    return (
      <div className="mx-auto max-w-3xl space-y-4">
        <div className="st-skeleton h-5 w-40" />
        <div className="st-card st-skeleton h-56" />
        <div className="st-card st-skeleton h-72" />
      </div>
    );
  }

  if (!result) {
    return (
      <div className="mx-auto max-w-xl">
        <BackLink to="/student/assessment" label="Back to assessments" />
        <div className="st-card p-5">
          <PanelError message={errorMsg || "Result not found."} onRetry={() => setNonce((n) => n + 1)} />
        </div>
      </div>
    );
  }

  const counts = result.answers.reduce(
    (acc, a) => {
      acc[outcomeOf(a)]++;
      return acc;
    },
    { correct: 0, wrong: 0, pending: 0, skipped: 0 } as Record<Outcome, number>
  );
  const awaiting = counts.pending > 0 && result.status !== "FullyGraded";
  const obtained = result.autoMarksObtained + result.manualMarksObtained;

  const verdict = awaiting
    ? { title: "Submitted — awaiting grading", tone: "from-amber-500 to-orange-500", note: "Your teacher still needs to mark some answers, so this score may go up." }
    : result.isPassed
      ? { title: "You passed", tone: "from-emerald-500 to-teal-500", note: "Well done. Review the breakdown below to see where you scored." }
      : { title: "Not passed this time", tone: "from-rose-500 to-pink-500", note: "Look through the breakdown to see which questions to revisit." };

  return (
    <div className="mx-auto max-w-3xl">
      <BackLink to="/student/assessment" label="Back to assessments" />

      <motion.div variants={stagger(0.06)} initial="hidden" animate="show" className="space-y-5">
        <motion.section variants={fadeUp} className="st-card overflow-hidden">
          <div className={cn("h-1.5 bg-gradient-to-r", verdict.tone)} />
          <div className="flex flex-col items-center gap-6 p-6 sm:flex-row sm:items-center">
            <ScoreRing value={result.finalScorePercent} size={132} label="score" />
            <div className="min-w-0 flex-1 text-center sm:text-left">
              <p className="font-mono text-xs text-[var(--st-subtle)]">
                {result.assessmentCode} · Attempt #{result.attemptNumber}
              </p>
              <h1 className="st-display mt-1 text-2xl font-semibold text-[var(--st-text)]">{verdict.title}</h1>
              <p className="mt-0.5 truncate text-sm font-medium text-[var(--st-muted)]">{result.title}</p>
              <p className="mt-2 text-sm text-[var(--st-subtle)]">{verdict.note}</p>
            </div>
          </div>
          <dl className="grid grid-cols-2 gap-px border-t border-[var(--st-line)] bg-[var(--st-line)] sm:grid-cols-4">
            {[
              { k: "Marks", v: `${obtained.toFixed(0)} / ${result.totalMarks.toFixed(0)}` },
              { k: "Auto-marked", v: result.autoMarksObtained.toFixed(0) },
              { k: "Teacher-marked", v: result.manualMarksObtained.toFixed(0) },
              result.position != null && result.totalStudents != null
                ? { k: "Class rank", v: `${result.position} / ${result.totalStudents}` }
                : { k: "Submitted", v: new Date(result.submittedAt).toLocaleDateString(undefined, { month: "short", day: "numeric" }) },
            ].map((s) => (
              <div key={s.k} className="bg-white px-5 py-3.5">
                <dt className="text-[11px] font-medium text-[var(--st-subtle)]">{s.k}</dt>
                <dd className="st-num text-lg font-semibold text-[var(--st-text)]">{s.v}</dd>
              </div>
            ))}
          </dl>
        </motion.section>

        <motion.section variants={fadeUp} className="st-card p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-[15px] font-semibold text-[var(--st-text)]">Question breakdown</h2>
            {result.answers.length > 0 && (
              <div className="flex flex-wrap gap-1.5 text-[11px] font-semibold">
                {(Object.keys(OUTCOME) as Outcome[])
                  .filter((k) => counts[k] > 0)
                  .map((k) => (
                    <span key={k} className={cn("rounded-full px-2.5 py-1", OUTCOME[k].chip)}>
                      {counts[k]} {OUTCOME[k].label.toLowerCase()}
                    </span>
                  ))}
              </div>
            )}
          </div>

          {result.answers.length === 0 ? (
            <p className="rounded-xl bg-[var(--st-sunken)] px-4 py-8 text-center text-sm text-[var(--st-subtle)]">
              Your teacher hasn't enabled a per-question breakdown for this assessment.
            </p>
          ) : (
            <ol className="grid gap-2">
              {result.answers.map((answer, i) => {
                const o = OUTCOME[outcomeOf(answer)];
                return (
                  <li key={answer.questionId} className="rounded-xl border border-[var(--st-line)] p-3">
                    <div className="flex items-center gap-3">
                      <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-lg", o.chip)}>
                        <o.icon className="size-4" />
                      </span>
                      <div className="min-w-0 flex-1">
                        <p className="text-[13.5px] font-semibold text-[var(--st-text)]">
                          {answer.questionTitle || `Question ${i + 1}`}
                        </p>
                        <p className="text-[11px] text-[var(--st-subtle)]">
                          {QUESTION_TYPE_LABEL[answer.questionType] ?? "Question"} · {o.label}
                        </p>
                      </div>
                      <span className={cn("st-num shrink-0 text-sm font-semibold", o.score)}>
                        {answer.isSkipped ? "—" : `${answer.marksObtained.toFixed(0)}/${answer.maxMarks.toFixed(0)}`}
                      </span>
                    </div>
                    {answer.questionText && answer.questionText.trim() !== (answer.questionTitle ?? "").trim() && (
                      <p className="mt-2 text-xs text-[var(--st-muted)]">{answer.questionText}</p>
                    )}
                    {isObjective(answer.questionType) ? (
                      <div className="mt-2.5 space-y-1 rounded-lg bg-[var(--st-sunken)] px-3 py-2 text-xs">
                        <p className="text-[var(--st-muted)]">
                          You answered:{" "}
                          <span className="font-semibold text-[var(--st-text)]">
                            {answer.selectedOptionText ? answer.selectedOptionText : "(not answered)"}
                          </span>
                          {answer.selectedOptionLabel && ` (${answer.selectedOptionLabel})`}
                        </p>
                        {answer.isCorrect !== true && answer.correctOptionText && (
                          <p className="text-emerald-700">
                            Correct answer:{" "}
                            <span className="font-semibold">{answer.correctOptionText}</span>
                            {answer.correctOptionLabel && ` (${answer.correctOptionLabel})`}
                          </p>
                        )}
                      </div>
                    ) : (
                      !answer.isSkipped &&
                      answer.typedAnswer && (
                        <div className="mt-2.5 rounded-lg bg-[var(--st-sunken)] px-3 py-2">
                          <p className="mb-1 text-[10px] font-semibold uppercase tracking-wider text-[var(--st-faint)]">Your answer</p>
                          <div
                            className="text-xs text-[var(--st-muted)] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1"
                            dangerouslySetInnerHTML={{ __html: answer.typedAnswer }}
                          />
                        </div>
                      )
                    )}
                    {answer.teacherFeedback && (
                      <p className="mt-2.5 flex gap-2 rounded-lg bg-[var(--st-brand-softer)] px-3 py-2 text-xs text-[var(--st-muted)]">
                        <MessageSquareText className="mt-0.5 size-3.5 shrink-0 text-[var(--st-brand-fg)]" />
                        <span>{answer.teacherFeedback}</span>
                      </p>
                    )}
                  </li>
                );
              })}
            </ol>
          )}
        </motion.section>

        <motion.div variants={fadeUp} className="flex flex-col gap-2 sm:flex-row">
          <Link
            to="/student/assessment/assessment-score"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[var(--st-line)] bg-white text-sm font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]"
          >
            All my scores
          </Link>
          <Link
            to="/student/assessment"
            className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#4F61E8] text-sm font-semibold text-white transition-colors hover:bg-[#3246C5]"
          >
            Back to assessments
          </Link>
        </motion.div>
      </motion.div>
    </div>
  );
};

export default AssessmentResultPage;
