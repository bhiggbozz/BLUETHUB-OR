import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, FileQuestion, Lock, RotateCcw, XCircle } from "lucide-react";
import { cn } from "@/lib/utils";
import { fadeUp } from "@/utils/motion";
import { getQuizStatus, type Quiz } from "../interfaces";

const STATUS = {
  available: { label: "Not taken yet", chip: "bg-[var(--st-brand-soft)] text-[var(--st-brand-ink)]", tile: "bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]", icon: FileQuestion },
  pass: { label: "Passed", chip: "bg-emerald-50 text-emerald-700", tile: "bg-emerald-50 text-emerald-600", icon: CheckCircle2 },
  fail: { label: "Not passed yet", chip: "bg-rose-50 text-rose-600", tile: "bg-rose-50 text-rose-500", icon: XCircle },
  locked: { label: "No questions yet", chip: "bg-slate-100 text-slate-500", tile: "bg-slate-100 text-slate-400", icon: Lock },
} as const;

function QuizRow({ quiz }: { quiz: Quiz }) {
  const status = getQuizStatus(quiz);
  const meta = STATUS[status];
  const { timeLimitMinutes, maxAttempts } = quiz.config;
  const { canStart, completedAttempts, hasInProgressAttempt } = quiz.attemptStatus;
  const attemptsLeft = maxAttempts > 0 ? Math.max(0, maxAttempts - completedAttempts) : null;

  const action =
    status === "locked" || !canStart
      ? null
      : hasInProgressAttempt
        ? { label: "Resume", primary: true }
        : status === "available"
          ? { label: "Start", primary: true }
          : status === "fail"
            ? { label: "Retry", primary: true }
            : { label: "Retake", primary: false };

  return (
    <motion.li variants={fadeUp} className="st-card flex items-center gap-3 p-4">
      <span className={cn("flex size-10 shrink-0 items-center justify-center rounded-xl", meta.tile)}>
        <meta.icon className="size-[18px]" />
      </span>

      <div className="min-w-0 flex-1">
        <p className="truncate text-sm font-semibold text-[var(--st-text)]">{quiz.lessonTitle}</p>
        <div className="mt-0.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--st-subtle)]">
          <span className="inline-flex items-center gap-1">
            <FileQuestion className="size-3" />
            {quiz.totalQuestions} questions
          </span>
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" />
            {timeLimitMinutes != null ? `${timeLimitMinutes} min` : "No time limit"}
          </span>
          {completedAttempts > 0 && attemptsLeft != null && (
            <span className="inline-flex items-center gap-1">
              <RotateCcw className="size-3" />
              {attemptsLeft} attempt{attemptsLeft === 1 ? "" : "s"} left
            </span>
          )}
        </div>
        <span className={cn("mt-1.5 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold", meta.chip)}>
          {(status === "pass" || status === "fail") && quiz.bestScorePercent != null && <span className="st-num">{quiz.bestScorePercent}% ·</span>}
          {meta.label}
        </span>
      </div>

      {action ? (
        <Link
          to={`/student/quiz/${quiz.quizCode}`}
          className={cn(
            "inline-flex h-9 shrink-0 items-center rounded-xl px-4 text-sm font-semibold transition-colors",
            action.primary ? "bg-[#4F61E8] text-white hover:bg-[#3246C5]" : "border border-[var(--st-line)] bg-white text-[var(--st-text)] hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]"
          )}
        >
          {action.label}
        </Link>
      ) : status === "fail" ? (
        <span className="shrink-0 text-xs text-[var(--st-faint)]">No attempts left</span>
      ) : null}
    </motion.li>
  );
}

export default QuizRow;
