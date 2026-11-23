import { useEffect, useRef, useState } from "react";
import {
  BarChart3,
  CheckCircle2,
  Clock,
  FileQuestion,
  ListOrdered,
  Loader2,
  Lock,
  RotateCcw,
  Timer,
  Trophy,
  XCircle,
  Zap,
} from "lucide-react";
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
import { ScoreRing } from "./ui/primitives";
import MathText from "@/component/math-text";
import {
  quizService,
  type QuizAnswerSubmission,
  type QuizQuestionDetailDto,
  type QuizResultDto,
  type StartQuizResponse,
  type StudentQuizDisplayDto,
  type StudentQuizQuestionDto,
} from "@/services/quiz";
import toast from "react-hot-toast";
import { AxiosError } from "axios";

// ═══════════════════════════════════════════════════════════════════════════════
// Quiz Timer Hook
// ═══════════════════════════════════════════════════════════════════════════════

const useQuizTimer = (minutes: number | null, onTimeUp: () => void) => {
  const [secondsLeft, setSecondsLeft] = useState<number | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const onTimeUpRef = useRef(onTimeUp);
  onTimeUpRef.current = onTimeUp;

  // Reset timer when minutes prop changes
  useEffect(() => {
    if (intervalRef.current) {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    }
    setSecondsLeft(minutes ? minutes * 60 : null);
  }, [minutes]);

  // Run countdown when secondsLeft is positive
  useEffect(() => {
    if (secondsLeft === null || secondsLeft <= 0) return;
    if (intervalRef.current) return; // already running

    intervalRef.current = setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev === null || prev <= 1) {
          if (intervalRef.current) clearInterval(intervalRef.current);
          intervalRef.current = null;
          onTimeUpRef.current();
          return 0;
        }
        return prev - 1;
      });
    }, 1000);

    return () => {
      if (intervalRef.current) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    };
  }, [secondsLeft]);

  const fmt = (s: number) => {
    const m = Math.floor(s / 60);
    const sec = s % 60;
    return `${m.toString().padStart(2, "0")}:${sec.toString().padStart(2, "0")}`;
  };

  return { secondsLeft, formatted: secondsLeft !== null ? fmt(secondsLeft) : null };
};

// ═══════════════════════════════════════════════════════════════════════════════
// Quiz Attempt Panel
// ═══════════════════════════════════════════════════════════════════════════════

interface QuizAttemptPanelProps {
  lessonId?: string;
  quizCode?: string;
  onClose: () => void;
}

type QuizAnswerValue =
  | { type: "option"; optionId: string }
  | { type: "text"; text: string };

type Phase =
  | "preview"
  | "loading"
  | "quiz"
  | "submitting"
  | "result"
  | "blocked";

const QuizAttemptPanel = ({ lessonId, quizCode, onClose }: QuizAttemptPanelProps) => {
  const [phase, setPhase] = useState<Phase>("preview");
  const [preview, setPreview] = useState<StudentQuizDisplayDto | null>(null);
  const [startResponse, setStartResponse] = useState<StartQuizResponse | null>(null);
  const [answers, setAnswers] = useState<Record<string, QuizAnswerValue>>({});
  const [result, setResult] = useState<QuizResultDto | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [confirmSkip, setConfirmSkip] = useState(false);
  const [confirmLeave, setConfirmLeave] = useState(false);
  const startTimeRef = useRef<number>(0);

  const displayQuestionsById = useRef<Record<string, StudentQuizQuestionDto>>({});
  useEffect(() => {
    if (preview?.questions) {
      const map: Record<string, StudentQuizQuestionDto> = {};
      for (const q of preview.questions) {
        map[q.questionId] = q;
      }
      displayQuestionsById.current = map;
    }
  }, [preview?.questions]);

  // ── Load preview on mount ──────────────────────────────────────────────────
  useEffect(() => {
    let cancelled = false;
    const load = async () => {
      try {
        let res;
        if (quizCode) {
          res = await quizService.getStudentQuizDisplayByCode(quizCode);
        } else if (lessonId) {
          res = await quizService.getStudentQuizDisplay(lessonId);
        } else {
          throw new Error("No lessonId or quizCode provided.");
        }
        const data = res.data?.data;
        if (!data) {
          throw new Error(res.data?.responseMessage || "Quiz not available.");
        }
        if (cancelled) return;

        setPreview(data);

        if (!data.attemptStatus.canStart) {
          setPhase("blocked");
        }
      } catch (error) {
        const msg =
          error instanceof AxiosError
            ? error.response?.data?.responseMessage ??
            error.response?.data?.message ??
            error.message
            : (error as Error).message;
        setError(msg);
        toast.error(msg);
      }
    };
    void load();
    return () => { cancelled = true; };
  }, [lessonId, quizCode]);

  const timeLimitMinutes = startResponse?.timeLimitMinutes ?? preview?.config.timeLimitMinutes ?? null;
  const handleTimeUp = () => {
    toast.error("Time is up! Submitting your answers now.");
    void handleSubmit(); // submit existing answers; unanswered questions auto-skip
  };
  const { formatted: timerDisplay } = useQuizTimer(timeLimitMinutes, handleTimeUp);

  // ── Start / Resume Quiz ───────────────────────────────────────────────────
  const handleStart = async () => {
    if (!preview) return;
    try {
      setPhase("loading");
      setError(null);

      // Resume existing in-progress attempt if present
      if (preview.attemptStatus.hasInProgressAttempt && preview.attemptStatus.inProgressAttemptId) {
        const resultRes = await quizService.getQuizResult(preview.attemptStatus.inProgressAttemptId);
        const resultData = resultRes.data?.data;
        if (resultData && resultData.status !== "InProgress") {
          // Already finished somehow — treat as result
          setResult(resultData);
          setPhase("result");
          return;
        }
        // Otherwise we need to fetch the attempt's questions somehow.
        // Fallback: start a new attempt (backend should handle resume)
      }

      const res = await quizService.startQuizAttempt({ lessonId: preview.lessonId });
      const data = res.data?.data;
      if (!data) {
        throw new Error(res.data?.responseMessage || "Quiz not found for this lesson.");
      }
      setStartResponse(data);
      startTimeRef.current = Date.now();
      setPhase("quiz");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to start quiz.";
      setError(msg);
      toast.error(msg);
      setPhase(preview && !preview.attemptStatus.canStart ? "blocked" : "preview");
    }
  };

  const handleSelectOption = (questionId: string, optionId: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: { type: "option", optionId } }));
  };

  const handleTextChange = (questionId: string, text: string) => {
    setAnswers((prev) => ({ ...prev, [questionId]: { type: "text", text } }));
  };

  const handleSubmit = async (isSkipped = false) => {
    if (!startResponse) return;

    const payloadAnswers: QuizAnswerSubmission[] = startResponse.questions.map((q) => {
      const ans = answers[q.questionId];
      if (!ans || isSkipped) {
        return {
          questionId: q.questionId,
          selectedOptionId: null,
          typedAnswer: null,
          isSkipped: true,
        };
      }
      if (ans.type === "option") {
        return {
          questionId: q.questionId,
          selectedOptionId: ans.optionId,
          typedAnswer: null,
          isSkipped: false,
        };
      }
      return {
        questionId: q.questionId,
        selectedOptionId: null,
        typedAnswer: ans.text,
        isSkipped: false,
      };
    });

    const timeTakenSeconds = startTimeRef.current
      ? Math.round((Date.now() - startTimeRef.current) / 1000)
      : null;

    try {
      setPhase("submitting");
      const res = await quizService.submitQuizAttempt(startResponse.attemptId, {
        answers: payloadAnswers,
        timeTakenSeconds,
      });
      const data = res.data?.data;
      if (!data) {
        const resultRes = await quizService.getQuizResult(startResponse.attemptId);
        const resultData = resultRes.data?.data;
        if (resultData) {
          setResult(resultData);
          setPhase("result");
        } else {
          throw new Error(res.data?.responseMessage || "Failed to get quiz result.");
        }
      } else {
        setResult(data);
        setPhase("result");
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to submit quiz.";
      toast.error(msg);
      setPhase("quiz");
    }
  };

  const isTextQuestion = (q: QuizQuestionDetailDto | StudentQuizQuestionDto) =>
    q.questionType === 2 || q.questionType === 3;

  const handleRetake = async () => {
    try {
      setPhase("loading");
      setResult(null);
      setAnswers({});
      let res;
      if (quizCode) {
        res = await quizService.getStudentQuizDisplayByCode(quizCode);
      } else if (lessonId) {
        res = await quizService.getStudentQuizDisplay(lessonId);
      } else {
        throw new Error("No lessonId or quizCode provided.");
      }
      const data = res.data?.data;
      if (!data) {
        throw new Error(res.data?.responseMessage || "Quiz not available.");
      }
      setPreview(data);
      setPhase(data.attemptStatus.canStart ? "preview" : "blocked");
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Failed to reload quiz.";
      toast.error(msg);
      setPhase("preview");
    }
  };

  const isAnswered = (questionId: string) => {
    const a = answers[questionId];
    return !!a && (a.type === "option" || a.text.trim().length > 0);
  };

  const leaveDialog = (
    <AlertDialog open={confirmLeave} onOpenChange={setConfirmLeave}>
      <AlertDialogContent className="max-w-sm rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Leave this quiz?</AlertDialogTitle>
          <AlertDialogDescription>Your answers on this page won't be submitted. The attempt stays open, so you may be able to resume it later.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep going</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onClick={onClose}>
            Leave quiz
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  const skipDialog = (
    <AlertDialog open={confirmSkip} onOpenChange={setConfirmSkip}>
      <AlertDialogContent className="max-w-sm rounded-2xl">
        <AlertDialogHeader>
          <AlertDialogTitle>Skip this quiz?</AlertDialogTitle>
          <AlertDialogDescription>It will be recorded as skipped and counts as an attempt. You can only take it again if retakes are allowed.</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Keep going</AlertDialogCancel>
          <AlertDialogAction
            variant="destructive"
            onClick={() => {
              setConfirmSkip(false);
              void handleSubmit(true);
            }}
          >
            Skip quiz
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );

  const header = (
    <div className="flex items-center gap-3 border-b border-[var(--st-line)] p-5">
      <span className="flex size-11 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
        <FileQuestion className="size-5" />
      </span>
      <div className="min-w-0">
        <p className="text-[15px] font-semibold text-[var(--st-text)]">Lesson quiz</p>
        <p className="truncate font-mono text-xs text-[var(--st-subtle)]">{preview?.quizCode ?? quizCode ?? ""}</p>
      </div>
    </div>
  );

  // ═════════════════════════════════════════════════════════════════════════════
  // PREVIEW / START SCREEN
  // ═════════════════════════════════════════════════════════════════════════════
  if (phase === "preview" || phase === "blocked") {
    const cfg = preview?.config;
    const status = preview?.attemptStatus;
    const isBlocked = phase === "blocked";

    const facts = cfg
      ? [
          { icon: FileQuestion, label: "Questions", value: `${preview?.totalQuestions ?? 0}` },
          { icon: Trophy, label: "Pass mark", value: `${cfg.passMarkPercent}%` },
          { icon: Clock, label: "Time limit", value: cfg.timeLimitMinutes ? `${cfg.timeLimitMinutes} min` : "None" },
          { icon: RotateCcw, label: "Attempts used", value: `${status?.completedAttempts ?? 0} / ${cfg.maxAttempts}` },
        ]
      : [];

    return (
      <div className="st-card overflow-hidden">
        {header}
        <div className="space-y-5 p-5">
          {!preview && !error && (
            <div className="flex items-center gap-2 text-sm text-[var(--st-subtle)]">
              <Loader2 className="size-4 animate-spin" /> Loading quiz details…
            </div>
          )}

          {error && (
            <p role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-700">
              <XCircle className="mt-0.5 size-4 shrink-0" />
              {error}
            </p>
          )}

          {cfg && (
            <>
              <dl className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {facts.map((f) => (
                  <div key={f.label} className="rounded-xl bg-[var(--st-sunken)] px-3.5 py-3">
                    <dt className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--st-subtle)]">
                      <f.icon className="size-3.5 text-[var(--st-brand-fg)]" />
                      {f.label}
                    </dt>
                    <dd className="st-num mt-0.5 text-lg font-semibold text-[var(--st-text)]">{f.value}</dd>
                  </div>
                ))}
              </dl>

              <ul className="space-y-2 text-sm text-[var(--st-muted)]">
                {cfg.timeLimitMinutes ? (
                  <li className="flex items-start gap-2.5">
                    <Zap className="mt-0.5 size-4 shrink-0 text-[var(--st-brand-fg)]" />
                    {cfg.autoSubmitOnTimeout ? "When time runs out, your answers are submitted automatically." : "Try to finish before the timer runs out."}
                  </li>
                ) : null}
                {cfg.shuffleQuestions && (
                  <li className="flex items-start gap-2.5">
                    <ListOrdered className="mt-0.5 size-4 shrink-0 text-[var(--st-brand-fg)]" />
                    Questions are shuffled for each attempt.
                  </li>
                )}
                <li className="flex items-start gap-2.5">
                  <BarChart3 className="mt-0.5 size-4 shrink-0 text-[var(--st-brand-fg)]" />
                  <span>
                    Marks per question: easy <strong className="text-emerald-600">{cfg.easyMarks}</strong> · medium{" "}
                    <strong className="text-amber-600">{cfg.mediumMarks}</strong> · hard <strong className="text-rose-600">{cfg.hardMarks}</strong> · expert{" "}
                    <strong className="text-violet-600">{cfg.examLevelMarks}</strong>
                  </span>
                </li>
              </ul>
            </>
          )}

          {isBlocked && status ? (
            <div className="space-y-2">
              <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-medium text-amber-800">
                <Lock className="mt-0.5 size-4 shrink-0" />
                {status.maxAttemptsReached
                  ? "You've used all your attempts for this quiz."
                  : status.hasInProgressAttempt
                    ? "You have an attempt in progress. Resume to continue."
                    : "This quiz can't be started right now."}
              </p>
              <div className="flex flex-col gap-2 sm:flex-row">
                <button type="button" onClick={onClose} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[var(--st-line)] bg-white text-sm font-semibold text-[var(--st-text)] hover:border-[#4F61E8]/40">
                  Back
                </button>
                {status.hasInProgressAttempt && !status.maxAttemptsReached && (
                  <button type="button" onClick={() => void handleStart()} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#4F61E8] text-sm font-semibold text-white hover:bg-[#3246C5]">
                    Resume quiz
                  </button>
                )}
              </div>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => void handleStart()}
              disabled={!preview}
              className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#4F61E8] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(79,97,232,0.9)] transition-all hover:-translate-y-0.5 hover:bg-[#3246C5] disabled:translate-y-0 disabled:opacity-50 disabled:shadow-none"
            >
              Start quiz
            </button>
          )}
        </div>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // LOADING SCREEN
  // ═════════════════════════════════════════════════════════════════════════════
  if (phase === "loading") {
    return (
      <div className="st-card flex items-center justify-center gap-2 py-14 text-sm text-[var(--st-subtle)]">
        <Loader2 className="size-5 animate-spin text-[var(--st-brand-fg)]" />
        Loading quiz…
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // RESULT SCREEN
  // ═════════════════════════════════════════════════════════════════════════════
  if (phase === "result" && result) {
    const passed = result.isPassed;
    const didSkip = result.status === "Skipped";

    // Only count auto-graded answers; ungraded manual questions are excluded.
    let gradedTotal = 0;
    let obtained = 0;
    let pendingCount = 0;
    const hasAnswers = Array.isArray(result.answers) && result.answers.length > 0;
    if (hasAnswers) {
      for (const a of result.answers) {
        if (a.marksObtained !== null) {
          gradedTotal += a.maxMarks;
          obtained += a.marksObtained;
        } else {
          pendingCount++;
        }
      }
    }
    const useCorrected = hasAnswers && gradedTotal > 0;
    const displayTotal = useCorrected ? gradedTotal : result.totalMarks;
    const displayObtained = useCorrected ? obtained : result.autoMarksObtained + result.manualMarksObtained;
    const displayPercent = useCorrected ? (obtained / gradedTotal) * 100 : result.finalScorePercent;
    const allPending = hasAnswers && gradedTotal === 0 && pendingCount > 0;

    const tone = didSkip || allPending ? "from-amber-400 to-orange-500" : passed ? "from-emerald-400 to-teal-500" : "from-rose-400 to-pink-500";

    return (
      <div className="st-card overflow-hidden text-center">
        <div className={`h-1.5 bg-gradient-to-r ${tone}`} />
        <div className="flex flex-col items-center gap-4 p-6 sm:p-8">
          {didSkip ? (
            <>
              <span className="flex size-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <Clock className="size-8" />
              </span>
              <div>
                <p className="st-display text-2xl font-semibold text-[var(--st-text)]">Quiz skipped</p>
                <p className="mt-1 text-sm text-[var(--st-muted)]">You can take it again later if retakes are allowed.</p>
              </div>
            </>
          ) : allPending ? (
            <>
              <span className="flex size-16 items-center justify-center rounded-2xl bg-amber-50 text-amber-600">
                <Clock className="size-8" />
              </span>
              <div>
                <p className="st-display text-2xl font-semibold text-[var(--st-text)]">Awaiting your teacher</p>
                <p className="mt-1 max-w-sm text-sm text-[var(--st-muted)]">Your answers are in. This quiz needs to be marked by hand, so your score will appear once your teacher reviews it.</p>
              </div>
            </>
          ) : (
            <>
              <ScoreRing value={displayPercent} size={128} label="score" />
              <div>
                <p className="st-display text-2xl font-semibold text-[var(--st-text)]">{passed ? "You passed" : "Not passed this time"}</p>
                <p className="mt-1 text-sm text-[var(--st-muted)]">
                  <span className="st-num font-semibold text-[var(--st-text)]">
                    {displayObtained} / {displayTotal}
                  </span>{" "}
                  marks
                  {pendingCount > 0 && <span className="text-amber-600"> · {pendingCount} awaiting review</span>}
                </p>
              </div>
            </>
          )}
          <div className="mt-2 flex w-full max-w-sm flex-col gap-2 sm:flex-row">
            <button type="button" onClick={onClose} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[var(--st-line)] bg-white text-sm font-semibold text-[var(--st-text)] hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]">
              Done
            </button>
            {preview?.config.allowRetakes && (
              <button type="button" onClick={() => void handleRetake()} className="inline-flex h-11 flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#4F61E8] text-sm font-semibold text-white hover:bg-[#3246C5]">
                <RotateCcw className="size-4" />
                Try again
              </button>
            )}
          </div>
        </div>
      </div>
    );
  }

  // ═════════════════════════════════════════════════════════════════════════════
  // QUIZ SCREEN
  // ═════════════════════════════════════════════════════════════════════════════
  if (!startResponse) return null;

  const questions = startResponse.questions;
  const totalCount = questions.length;
  const answeredCount = questions.filter((q) => isAnswered(q.questionId)).length;
  const submitting = phase === "submitting";

  return (
    <div className="space-y-4">
      {/* Status bar pinned under the shell top bar */}
      <div className="st-topbar sticky top-16 z-20 -mx-3 border-b border-[var(--st-line)] px-3 py-3 sm:-mx-5 sm:px-5 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-3xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[var(--st-text)]">
              <span className="st-num">{answeredCount}</span> of <span className="st-num">{totalCount}</span> answered
            </p>
            <div className="mt-1.5 h-1.5 overflow-hidden rounded-full bg-[var(--st-brand-soft)]">
              <div className="h-full rounded-full bg-[#4F61E8] transition-[width] duration-300" style={{ width: `${totalCount ? (answeredCount / totalCount) * 100 : 0}%` }} />
            </div>
          </div>
          {timerDisplay && (
            <span role="timer" className="st-num inline-flex h-10 items-center gap-1.5 rounded-xl bg-white px-3 text-base font-semibold text-[var(--st-text)] ring-1 ring-[var(--st-line)]">
              <Timer className="size-4 text-amber-600" />
              {timerDisplay}
            </span>
          )}
        </div>
      </div>

      <ol className="space-y-4">
        {questions.map((question, qIdx) => {
          const ans = answers[question.questionId];
          const isTrueFalse = question.questionType === 4;
          // Backend shuffles options per attempt and returns them in shuffled
          // order; sorting by label only fixes the display order (A, B, C…).
          const options =
            question.options && question.options.length > 0
              ? [...question.options].sort((a, b) => a.optionLabel.localeCompare(b.optionLabel))
              : isTrueFalse
                ? [
                    { optionId: "true", optionLabel: "A", optionText: "True" },
                    { optionId: "false", optionLabel: "B", optionText: "False" },
                  ]
                : [];
          const hasOptions = options.length > 0;
          const isText = isTextQuestion(question);
          const extra = question as unknown as { questionTypeName?: string; difficultyName?: string; resolvedMaxMarks?: number; imageUrl?: string | null };
          const marks = extra.resolvedMaxMarks ?? question.marksAllocation;
          const imgUrl = displayQuestionsById.current[question.questionId]?.imageUrl ?? extra.imageUrl ?? null;
          const done = isAnswered(question.questionId);

          return (
            <li key={question.questionId} className="st-card p-5">
              <div className="mb-3 flex items-center gap-2">
                <span className={`st-num flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${done ? "bg-emerald-50 text-emerald-700" : "bg-[var(--st-brand-soft)] text-[var(--st-brand-ink)]"}`}>
                  {done ? <CheckCircle2 className="size-4" /> : qIdx + 1}
                </span>
                {extra.questionTypeName && <span className="rounded-full bg-[var(--st-sunken)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--st-muted)]">{extra.questionTypeName}</span>}
                {extra.difficultyName && <span className="rounded-full bg-[var(--st-sunken)] px-2 py-0.5 text-[10.5px] font-semibold text-[var(--st-muted)]">{extra.difficultyName}</span>}
                <span className="ml-auto text-[11px] text-[var(--st-subtle)]">
                  {marks} mark{marks !== 1 ? "s" : ""}
                </span>
              </div>

              <MathText text={question.title} className="block text-[15px] font-semibold leading-relaxed text-[var(--st-text)]" />
              {question.textContent && <MathText text={question.textContent} className="mt-1.5 block text-sm leading-relaxed text-[var(--st-muted)]" />}

              {imgUrl && (
                <img
                  src={imgUrl}
                  alt="Question illustration"
                  className="mt-3 max-h-64 w-full rounded-xl border border-[var(--st-line)] bg-[var(--st-sunken)] object-contain"
                  onError={(e) => {
                    (e.target as HTMLImageElement).style.display = "none";
                  }}
                />
              )}

              {isText || !hasOptions ? (
                <textarea
                  value={ans?.type === "text" ? ans.text : ""}
                  onChange={(e) => handleTextChange(question.questionId, e.target.value)}
                  placeholder="Type your answer here…"
                  aria-label={`Answer for question ${qIdx + 1}`}
                  rows={question.questionType === 3 ? 5 : 2}
                  className="mt-3 w-full resize-y rounded-xl border border-[var(--st-line)] bg-[var(--st-sunken)] px-3.5 py-3 text-sm text-[var(--st-text)] outline-none placeholder:text-[var(--st-faint)] focus:border-[#4F61E8]/50 focus:bg-white focus:ring-2 focus:ring-[#4F61E8]/15"
                />
              ) : (
                <div role="radiogroup" aria-label={`Options for question ${qIdx + 1}`} className="mt-3 space-y-2">
                  {options.map((option) => {
                    const selected = isTrueFalse ? ans?.type === "text" && ans.text === option.optionText : ans?.type === "option" && ans.optionId === option.optionId;
                    return (
                      <button
                        key={option.optionId}
                        type="button"
                        role="radio"
                        aria-checked={selected}
                        onClick={() => (isTrueFalse ? handleTextChange(question.questionId, option.optionText) : handleSelectOption(question.questionId, option.optionId))}
                        className={`flex w-full items-center gap-3 rounded-xl border p-3 text-left text-sm transition-all ${
                          selected ? "border-[#4F61E8] bg-[var(--st-brand-softer)] ring-2 ring-[#4F61E8]/20" : "border-[var(--st-line)] bg-white hover:border-[#4F61E8]/40 hover:bg-[var(--st-brand-softer)]"
                        }`}
                      >
                        <span className={`st-num flex size-7 shrink-0 items-center justify-center rounded-lg text-xs font-semibold ${selected ? "bg-[#4F61E8] text-white" : "bg-[var(--st-sunken)] text-[var(--st-muted)]"}`}>
                          {option.optionLabel}
                        </span>
                        <MathText text={option.optionText} className={`flex-1 ${selected ? "font-medium text-[var(--st-brand-ink)]" : "text-[var(--st-text)]"}`} />
                      </button>
                    );
                  })}
                </div>
              )}
            </li>
          );
        })}
      </ol>

      <div className="st-card flex flex-col-reverse gap-2 p-4 sm:flex-row sm:items-center">
        <div className="flex gap-2">
          <button type="button" onClick={() => setConfirmLeave(true)} disabled={submitting} className="inline-flex h-10 items-center rounded-xl px-3 text-sm font-medium text-[var(--st-muted)] hover:bg-[var(--st-sunken)] disabled:opacity-50">
            Leave
          </button>
          <button type="button" onClick={() => setConfirmSkip(true)} disabled={submitting} className="inline-flex h-10 items-center rounded-xl px-3 text-sm font-medium text-[var(--st-muted)] hover:bg-[var(--st-sunken)] disabled:opacity-50">
            Skip quiz
          </button>
        </div>
        <div className="flex flex-1 items-center justify-end gap-3">
          {answeredCount < totalCount && !submitting && (
            <span className="hidden text-xs text-[var(--st-subtle)] sm:block">
              Answer all {totalCount} to submit
            </span>
          )}
          <button
            type="button"
            onClick={() => void handleSubmit()}
            disabled={submitting || answeredCount < totalCount}
            className="inline-flex h-11 w-full items-center justify-center gap-1.5 rounded-xl bg-[#4F61E8] px-6 text-sm font-semibold text-white transition-colors hover:bg-[#3246C5] disabled:opacity-50 sm:w-auto"
          >
            {submitting ? (
              <>
                <Loader2 className="size-4 animate-spin" /> Submitting…
              </>
            ) : (
              `Submit (${answeredCount}/${totalCount})`
            )}
          </button>
        </div>
      </div>

      {leaveDialog}
      {skipDialog}
    </div>
  );
};

export default QuizAttemptPanel;
