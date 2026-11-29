import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, FileQuestion, PlayCircle, Sparkles } from "lucide-react";
import type { ParentQuizSummaryDto } from "@/services/parent-quiz";
import { cn } from "@/lib/utils";
import { fadeUp } from "@/utils/motion";

/** One practice quiz a parent set, with the action that fits its status. */
export function QuizCard({ quiz }: { quiz: ParentQuizSummaryDto }) {
  const done = quiz.status === "Completed";
  const inProgress = quiz.status === "InProgress";

  return (
    <motion.li variants={fadeUp} className="st-card flex flex-col gap-4 p-4 sm:flex-row sm:items-center">
      <span
        className={cn(
          "flex size-11 shrink-0 items-center justify-center rounded-2xl",
          done ? "bg-emerald-50 text-emerald-600" : "bg-gradient-to-br from-[#e924a1] to-[#f472b6] text-white"
        )}
      >
        {done ? <CheckCircle2 className="size-5" /> : <FileQuestion className="size-5" />}
      </span>

      <div className="min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <p className="truncate text-sm font-semibold text-[var(--st-text)]">{quiz.title}</p>
          {quiz.status === "Pending" && (
            <span className="inline-flex items-center gap-1 rounded-full bg-pink-50 px-2 py-0.5 text-[10.5px] font-semibold text-pink-600">
              <Sparkles className="size-3" /> New
            </span>
          )}
          {inProgress && <span className="rounded-full bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-700">In progress</span>}
        </div>
        <p className="mt-0.5 truncate text-xs text-[var(--st-subtle)]">
          From {quiz.parentName} · {quiz.subjectName}
          {quiz.topicNames ? ` · ${quiz.topicNames}` : ""}
        </p>
        <p className="mt-1 flex items-center gap-3 text-[11px] text-[var(--st-subtle)]">
          <span>
            {quiz.questionCount} question{quiz.questionCount === 1 ? "" : "s"}
          </span>
          {quiz.timeLimitMinutes && (
            <span className="inline-flex items-center gap-1">
              <Clock className="size-3" /> {quiz.timeLimitMinutes} min
            </span>
          )}
          {done && quiz.scorePercent !== null && (
            <span className={cn("st-num font-semibold", quiz.isPassed ? "text-emerald-600" : "text-rose-600")}>
              {quiz.totalCorrect}/{quiz.questionCount} · {Math.round(quiz.scorePercent)}%
            </span>
          )}
        </p>
      </div>

      <Link
        to={done ? `/student/parent-quiz/${quiz.id}/result` : `/student/parent-quiz/${quiz.id}`}
        className={cn(
          "inline-flex h-10 shrink-0 items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-colors",
          done
            ? "border border-[var(--st-line)] bg-white text-[var(--st-text)] hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]"
            : inProgress
              ? "bg-amber-500 text-white hover:bg-amber-600"
              : "bg-[#4F61E8] text-white hover:bg-[#3246C5]"
        )}
      >
        {done ? <CheckCircle2 className="size-4" /> : <PlayCircle className="size-4" />}
        {done ? "See result" : inProgress ? "Continue" : "Start"}
      </Link>
    </motion.li>
  );
}

export default QuizCard;
