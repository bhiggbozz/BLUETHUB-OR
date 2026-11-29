import { Link } from "react-router-dom";
import type { ParentQuizResultDto } from "@/services/parent-quiz";
import { QuizResultQuestion } from "@/component/quiz-result-question";
import { ScoreRing } from "../../component/ui/primitives";

export function ParentQuizResultView({ result }: { result: ParentQuizResultDto }) {
  const passed = result.quiz.isPassed;
  return (
    <div className="mx-auto max-w-3xl space-y-5">
      <section className="st-card overflow-hidden">
        <div className={`h-1.5 bg-gradient-to-r ${passed ? "from-emerald-400 to-teal-500" : "from-amber-400 to-pink-500"}`} />
        <div className="flex flex-col items-center gap-5 p-6 text-center sm:flex-row sm:text-left">
          <ScoreRing value={result.quiz.scorePercent ?? 0} size={124} label="score" />
          <div>
            <p className="text-xs font-semibold text-pink-600">Practice quiz from {result.quiz.parentName ?? "your parent"}</p>
            <h1 className="st-display mt-0.5 text-2xl font-semibold text-[var(--st-text)]">{passed ? "Well done, you passed" : "Good try"}</h1>
            <p className="mt-1 text-sm text-[var(--st-muted)]">
              <span className="st-num font-semibold text-[var(--st-text)]">
                {result.totalCorrect}/{result.totalQuestions}
              </span>{" "}
              correct. {passed ? "Review the answers below to lock it in." : "Look at the ones you missed, then try again with your parent."}
            </p>
          </div>
        </div>
      </section>

      <div className="space-y-4">
        {result.questions.map((q) => (
          <QuizResultQuestion key={q.questionId} question={q} perspective="student" />
        ))}
      </div>

      <div className="flex justify-center">
        <Link to="/student/parent-quiz" className="inline-flex h-11 items-center rounded-xl bg-[#4F61E8] px-6 text-sm font-semibold text-white hover:bg-[#3246C5]">
          Back to practice quizzes
        </Link>
      </div>
    </div>
  );
}

export default ParentQuizResultView;
