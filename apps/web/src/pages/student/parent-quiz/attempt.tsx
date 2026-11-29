import { useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@bluethub/ui-kit";
import { AlertTriangle, ArrowLeft, ArrowRight, Clock, FileQuestion, Loader2, Send } from "lucide-react";
import parentQuizService, {
  type ParentQuizOptionDto,
  type ParentQuizResultDto,
  type StartParentQuizDto,
} from "@/services/parent-quiz";
import { RichContent } from "@/component/rich-content";
import { loadSavedAnswers, saveAnswers, clearSavedAnswers } from "./answer-storage";
import { useDeadlineTimer } from "./use-deadline-timer";
import { ParentQuizResultView } from "./components/result-view";

type Phase = "loading" | "quiz" | "submitting" | "result" | "blocked" | "error";

function extractMessage(err: unknown, fallback: string): string {
  if (err instanceof AxiosError) {
    const data = err.response?.data as { responseMessage?: string; message?: string } | undefined;
    return data?.responseMessage || data?.message || err.message || fallback;
  }
  if (err instanceof Error && err.message) return err.message;
  return fallback;
}

const StudentParentQuizAttempt = () => {
  const { quizId } = useParams<{ quizId: string }>();
  const navigate = useNavigate();

  const [phase, setPhase] = useState<Phase>("loading");
  const [start, setStart] = useState<StartParentQuizDto | null>(null);
  const [answers, setAnswers] = useState<Record<string, string | null>>({});
  const [currentIndex, setCurrentIndex] = useState(0);
  const [result, setResult] = useState<ParentQuizResultDto | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const submittedRef = useRef(false);

  useEffect(() => {
    if (!quizId) return;
    let cancelled = false;
    setPhase("loading");
    parentQuizService
      .startQuiz(quizId)
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        if (!data) {
          setMessage(res.data?.responseMessage || "This quiz isn't available right now.");
          setPhase("error");
          return;
        }
        setStart(data);
        setAnswers(loadSavedAnswers(data.attemptId));
        setPhase("quiz");
      })
      .catch((err) => {
        if (cancelled) return;
        setMessage(extractMessage(err, "Couldn't start this quiz."));
        setPhase("blocked");
      });
    return () => {
      cancelled = true;
    };
  }, [quizId]);

  const handleAnswer = (questionId: string, optionId: string) => {
    setAnswers((prev) => {
      const next = { ...prev, [questionId]: optionId };
      if (start) saveAnswers(start.attemptId, next);
      return next;
    });
  };

  const handleSubmit = async () => {
    if (!start || !quizId || submittedRef.current) return;
    submittedRef.current = true;
    setPhase("submitting");
    setConfirmOpen(false);
    try {
      const res = await parentQuizService.submitQuiz(quizId, {
        answers: start.questions.map((q) => ({ questionId: q.questionId, selectedOptionId: answers[q.questionId] ?? null })),
      });
      const data = res.data?.data;
      clearSavedAnswers(start.attemptId);
      if (data) {
        setResult(data);
        setPhase("result");
      } else {
        throw new Error(res.data?.responseMessage || "Failed to submit.");
      }
    } catch (err) {
      if (err instanceof AxiosError && err.response?.status === 409) {
        // Already submitted — fetch and show the result instead of erroring.
        try {
          const res = await parentQuizService.getMyQuizResult(quizId);
          if (res.data?.data) {
            setResult(res.data.data);
            setPhase("result");
            return;
          }
        } catch {
          // fall through to generic error below
        }
      }
      submittedRef.current = false;
      toast.error(extractMessage(err, "Couldn't submit your answers. Please try again."));
      setPhase("quiz");
    }
  };

  const { secondsLeft, formatted: timerDisplay, announcement } = useDeadlineTimer(
    start?.startedAt ?? null,
    start?.timeLimitMinutes ?? null,
    () => {
      toast.error("Time is up! Submitting your answers now.");
      void handleSubmit();
    },
  );

  const questions = start?.questions ?? [];
  const totalCount = questions.length;
  const answeredCount = useMemo(() => questions.filter((q) => answers[q.questionId]).length, [questions, answers]);
  const unansweredCount = totalCount - answeredCount;
  const currentQuestion = questions[currentIndex];

  if (phase === "loading") {
    return (
      <div className="flex min-h-[50vh] items-center justify-center gap-2 text-sm text-[var(--st-subtle)]">
        <Loader2 className="size-5 animate-spin text-[var(--st-brand-fg)]" />
        Loading your quiz…
      </div>
    );
  }

  if (phase === "blocked" || phase === "error") {
    return (
      <div className="mx-auto max-w-lg">
        <div className="st-card flex flex-col items-center gap-3 p-8 text-center">
          <span className="flex size-12 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
            <AlertTriangle className="size-6" />
          </span>
          <p className="text-sm text-[var(--st-muted)]">{message}</p>
          <div className="mt-2 flex gap-2">
            <button type="button" onClick={() => navigate("/student/parent-quiz")} className="inline-flex h-10 items-center rounded-xl border border-[var(--st-line)] bg-white px-4 text-sm font-semibold text-[var(--st-text)] hover:border-[#4F61E8]/40">
              Back to list
            </button>
            {phase === "blocked" && quizId && (
              <button
                type="button"
                onClick={async () => {
                  try {
                    const res = await parentQuizService.getMyQuizResult(quizId);
                    if (res.data?.data) {
                      setResult(res.data.data);
                      setPhase("result");
                    }
                  } catch (err) {
                    toast.error(extractMessage(err, "The result isn't ready yet."));
                  }
                }}
                className="inline-flex h-10 items-center rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white hover:bg-[#3246C5]"
              >
                See result
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  if (phase === "result" && result) {
    return <ParentQuizResultView result={result} />;
  }

  if (!currentQuestion) return null;

  const options = sortOptions(currentQuestion.options, currentQuestion.questionType);
  const selected = answers[currentQuestion.questionId];
  const isLast = currentIndex === totalCount - 1;
  const submitting = phase === "submitting";

  return (
    <div className="mx-auto max-w-3xl">
      <p aria-live="polite" className="sr-only">
        {announcement}
      </p>

      <div className="st-topbar sticky top-16 z-20 -mx-3 -mt-4 mb-5 border-b border-[var(--st-line)] px-3 py-3 sm:-mx-5 sm:-mt-6 sm:px-5 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="flex items-center gap-1.5 text-sm font-semibold text-[var(--st-text)]">
              <FileQuestion className="size-4 text-pink-500" />
              Question <span className="st-num">{currentIndex + 1}</span> of <span className="st-num">{totalCount}</span>
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--st-brand-soft)]">
                <div className="h-full rounded-full bg-[#4F61E8] transition-[width] duration-300" style={{ width: `${(answeredCount / totalCount) * 100}%` }} />
              </div>
              <span className="st-num shrink-0 text-[11px] text-[var(--st-subtle)]">
                {answeredCount}/{totalCount} answered
              </span>
            </div>
          </div>
          {timerDisplay && (
            <span
              role="timer"
              className={`st-num inline-flex h-10 items-center gap-1.5 rounded-xl px-3 text-base font-semibold ring-1 ${
                secondsLeft !== null && secondsLeft < 60 ? "animate-pulse bg-rose-50 text-rose-600 ring-rose-200" : "bg-white text-[var(--st-text)] ring-[var(--st-line)]"
              }`}
            >
              <Clock className="size-4" /> {timerDisplay}
            </span>
          )}
        </div>
      </div>

      <div className="st-card mb-4 p-3">
        <div className="flex flex-wrap gap-1.5" role="group" aria-label="Jump to question">
          {questions.map((q, i) => {
            const isAnswered = Boolean(answers[q.questionId]);
            return (
              <button
                key={q.questionId}
                type="button"
                onClick={() => setCurrentIndex(i)}
                aria-current={i === currentIndex}
                aria-label={`Question ${i + 1}${isAnswered ? ", answered" : ", not answered"}`}
                className={`st-num size-9 rounded-lg text-xs font-semibold transition-all ${
                  i === currentIndex
                    ? "bg-[#4F61E8] text-white"
                    : isAnswered
                      ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200"
                      : "bg-white text-[var(--st-subtle)] ring-1 ring-[var(--st-line)] hover:ring-[#4F61E8]/40"
                }`}
              >
                {i + 1}
              </button>
            );
          })}
        </div>
      </div>

      <article className="st-card p-5 sm:p-6">
        <RichContent
          text={currentQuestion.title}
          html={currentQuestion.questionHtml}
          contentParts={currentQuestion.contentParts}
          className="mb-1 block text-base font-semibold leading-relaxed text-[var(--st-text)]"
        />
        {currentQuestion.textContent && !currentQuestion.questionHtml && (
          <RichContent text={currentQuestion.textContent} className="mb-5 block text-sm leading-relaxed text-[var(--st-muted)]" />
        )}
        {currentQuestion.imageUrl && (
          <img
            src={currentQuestion.imageUrl}
            alt="Question illustration"
            className="mb-5 max-h-72 max-w-full rounded-xl border border-[var(--st-line)] object-contain"
            onError={(e) => {
              (e.target as HTMLImageElement).style.display = "none";
            }}
          />
        )}

        <div role="radiogroup" aria-label="Answer options" className="space-y-2.5">
          {options.map((opt) => {
            const isSelected = selected === opt.optionId;
            return (
              <button
                key={opt.optionId}
                type="button"
                role="radio"
                aria-checked={isSelected}
                onClick={() => handleAnswer(currentQuestion.questionId, opt.optionId)}
                className={`flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-all ${
                  isSelected ? "border-[#4F61E8] bg-[var(--st-brand-softer)] ring-2 ring-[#4F61E8]/20" : "border-[var(--st-line)] bg-white hover:border-[#4F61E8]/40 hover:bg-[var(--st-brand-softer)]"
                }`}
              >
                <span className={`st-num flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold ${isSelected ? "bg-[#4F61E8] text-white" : "bg-[var(--st-sunken)] text-[var(--st-muted)]"}`}>
                  {opt.optionLabel}
                </span>
                <RichContent text={opt.optionText} html={opt.optionHtml} contentParts={opt.contentParts} className={`text-sm ${isSelected ? "font-medium text-[var(--st-brand-ink)]" : "text-[var(--st-text)]"}`} />
              </button>
            );
          })}
        </div>

        <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--st-line)] pt-4">
          <button
            type="button"
            onClick={() => setCurrentIndex((i) => Math.max(0, i - 1))}
            disabled={currentIndex === 0}
            className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--st-line)] bg-white px-4 text-sm font-semibold text-[var(--st-text)] hover:border-[#4F61E8]/40 disabled:cursor-not-allowed disabled:opacity-40"
          >
            <ArrowLeft className="size-4" /> Previous
          </button>
          {isLast ? (
            <button type="button" onClick={() => setConfirmOpen(true)} disabled={submitting} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white hover:bg-[#3246C5] disabled:opacity-50">
              <Send className="size-4" /> {submitting ? "Submitting…" : "Review & submit"}
            </button>
          ) : (
            <button type="button" onClick={() => setCurrentIndex((i) => Math.min(totalCount - 1, i + 1))} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white hover:bg-[#3246C5]">
              Next <ArrowRight className="size-4" />
            </button>
          )}
        </div>
      </article>

      {!isLast && (
        <button
          type="button"
          onClick={() => setConfirmOpen(true)}
          disabled={submitting}
          className="mt-4 inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--st-solid)] text-sm font-semibold text-[var(--st-solid-fg)] hover:bg-[var(--st-solid-hover)] disabled:opacity-50"
        >
          <Send className="size-4" /> {submitting ? "Submitting…" : "Submit quiz"}
        </button>
      )}

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Submit your answers?</AlertDialogTitle>
            <AlertDialogDescription>
              {unansweredCount > 0
                ? `You still have ${unansweredCount} question${unansweredCount === 1 ? "" : "s"} unanswered. You can go back and finish them, or submit as is.`
                : "You've answered every question."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Go back</AlertDialogCancel>
            <AlertDialogAction onClick={() => void handleSubmit()}>Submit</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

function sortOptions(options: ParentQuizOptionDto[], questionType: number): ParentQuizOptionDto[] {
  if (options && options.length > 0) {
    return [...options].sort((a, b) => a.orderIndex - b.orderIndex);
  }
  if (questionType === 4) {
    return [
      { optionId: "true", optionLabel: "A", optionText: "True", optionHtml: null, contentParts: null, hasLatex: false, orderIndex: 1 },
      { optionId: "false", optionLabel: "B", optionText: "False", optionHtml: null, contentParts: null, hasLatex: false, orderIndex: 2 },
    ];
  }
  return [];
}

export default StudentParentQuizAttempt;
