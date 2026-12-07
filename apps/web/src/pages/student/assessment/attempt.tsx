import { useEffect, useMemo, useState, useCallback, useRef } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { assessmentService, type StartAttemptData } from "@/services/assessment";
import { studentBoardService } from "@/services/student-board";
import { useAuthContext } from "@/contexts/auth-context";
import { saveStudentBoardCache, loadStudentBoardCache, clearStudentBoardCache } from "@/utils/db";
import toast from "react-hot-toast";
import {
  Loader2, ArrowLeft, ArrowRight, CheckCircle2,
  Clock, AlertTriangle, Send, Pencil, Type, Hourglass,
} from "lucide-react";
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";
import { BackLink } from "../component/ui/primitives";
import StudentAnswerBoard, { type AnswerBoardMeta, type BoardState } from "./student-answer-board";
import RichTextEditor from "./rich-text-editor";
import MathText from "@/component/math-text";

const AttemptPage = () => {
  const { assessmentId, attemptId } = useParams<{ assessmentId: string; attemptId: string }>();
  const { user } = useAuthContext();
  const navigate = useNavigate();
  const [attemptData, setAttemptData] = useState<StartAttemptData | null>(null);
  const [loading, setLoading] = useState(true);
  const [currentIndex, setCurrentIndex] = useState(0);
  const [selectedOptions, setSelectedOptions] = useState<Record<string, string>>({});
  const [typedAnswers, setTypedAnswers] = useState<Record<string, string>>({});
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [timeLeft, setTimeLeft] = useState<number | null>(null);
  const [submitResult, setSubmitResult] = useState<any>(null);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);
  const [drawModeByQuestion, setDrawModeByQuestion] = useState<Record<string, boolean>>({});
  const [questionBoardMeta, setQuestionBoardMeta] = useState<Record<string, AnswerBoardMeta[]>>({});
  const [boardDataByQuestion, setBoardDataByQuestion] = useState<Record<string, Record<number, BoardState>>>({});
  const [savingBoard, setSavingBoard] = useState(false);
  const [confirmOpen, setConfirmOpen] = useState(false);
  const saveTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const studentId = user?.id ?? "unknown";

  // Load board cache from IndexedDB on mount
  useEffect(() => {
    if (!assessmentId || !attemptId) return;
    loadStudentBoardCache(assessmentId, studentId, attemptId).then((cache) => {
      if (cache) {
        setDrawModeByQuestion(cache.drawModeByQuestion);
        setQuestionBoardMeta(cache.questionBoardMeta);
        setBoardDataByQuestion(cache.boardDataByQuestion as any);
      }
    });
  }, [assessmentId, studentId, attemptId]);

  // Debounced auto-save board data to IndexedDB
  useEffect(() => {
    if (!assessmentId || !attemptId) return;
    if (saveTimerRef.current) clearTimeout(saveTimerRef.current);
    saveTimerRef.current = setTimeout(() => {
      saveStudentBoardCache({
        id: `${assessmentId}_${studentId}_${attemptId}`,
        assessmentId, studentId, attemptId,
        drawModeByQuestion, questionBoardMeta, boardDataByQuestion,
      });
    }, 1000);
    return () => { if (saveTimerRef.current) clearTimeout(saveTimerRef.current); };
  }, [boardDataByQuestion, drawModeByQuestion, questionBoardMeta, assessmentId, studentId, attemptId]);

  useEffect(() => {
    if (!attemptId) return;
    const state = (window.history.state?.usr as any)?.attemptData;
    if (state) {
      setAttemptData(state);
      if (state.timeLimitMinutes) setTimeLeft(state.timeLimitMinutes * 60);
      setLoading(false);
    } else setLoading(false);
  }, [attemptId]);

  useEffect(() => {
    if (timeLeft == null || timeLeft <= 0 || submitted) return;
    timerRef.current = setInterval(() => {
      setTimeLeft((prev) => {
        if (prev == null || prev <= 1) { clearInterval(timerRef.current!); handleSubmit(); return 0; }
        return prev - 1;
      });
    }, 1000);
    return () => { if (timerRef.current) clearInterval(timerRef.current); };
  }, [timeLeft, submitted]);

  const sessionId = assessmentId && studentId ? `${assessmentId}_${studentId}` : null;
  const questions = attemptData?.questions ?? [];
  const currentQuestion = questions[currentIndex];
  // The backend shuffles each attempt's options (anti-cheat — same content,
  // different label/position per student) but returns them in that shuffled
  // array order too, so the raw array renders as e.g. B,E,D,A,C. Sorting by
  // optionLabel just fixes the *display* order to A,B,C... — it doesn't
  // touch which content each label holds, so it can't undo the shuffle.
  const sortedOptions = useMemo(
    () => [...(currentQuestion?.options ?? [])].sort((a, b) => a.optionLabel.localeCompare(b.optionLabel)),
    [currentQuestion]
  );

  const { totalAutoMarks, hasManualQuestions } = useMemo(() => {
    let auto = 0, manual = false;
    for (const q of questions) {
      if (q.options.length > 0 || q.questionType === 4) auto += q.marksAllocation;
      else manual = true;
    }
    return { totalAutoMarks: auto, hasManualQuestions: manual };
  }, [questions]);

  const answeredCount = useMemo(() => {
    let count = 0;
    for (const q of questions) {
      if (q.options.length > 0 || q.questionType === 4) { if (selectedOptions[q.questionId]) count++; }
      else {
        const isDraw = drawModeByQuestion[q.questionId];
        const meta = questionBoardMeta[q.questionId] ?? [];
        if (isDraw) { if (meta.length > 0 || typedAnswers[q.questionId]?.trim()) count++; }
        else { if (typedAnswers[q.questionId]?.trim()) count++; }
      }
    }
    return count;
  }, [questions, selectedOptions, typedAnswers, drawModeByQuestion, questionBoardMeta]);

  const buildAllAnswers = useCallback(() => {
    if (!attemptId) return [];
    return questions.map((q) => {
      const isDraw = drawModeByQuestion[q.questionId];
      const meta = questionBoardMeta[q.questionId] ?? [];
      const hasBoard = meta.length > 0;
      const isSelectable = q.options.length > 0 || q.questionType === 4;
      const payload: any = {
        attemptId, questionId: q.questionId,
        selectedOptionId: isSelectable ? (selectedOptions[q.questionId] ?? null) : null,
        typedAnswer: !isSelectable && !isDraw ? (typedAnswers[q.questionId] ?? null) : null,
        isSkipped: isSelectable ? !selectedOptions[q.questionId] : isDraw ? !hasBoard && !typedAnswers[q.questionId]?.trim() : !typedAnswers[q.questionId]?.trim(),
      };
      if (isDraw && hasBoard) { if (sessionId) payload.boardSessionId = `${sessionId}_${q.questionId}`; }
      return payload;
    });
  }, [attemptId, questions, selectedOptions, typedAnswers, drawModeByQuestion, questionBoardMeta, sessionId]);

  const flushAllBoardsToServer = useCallback(async () => {
    const promises: Promise<void>[] = [];
    for (const [, boards] of Object.entries(boardDataByQuestion)) {
      for (const [idx, bs] of Object.entries(boards)) {
        const bi = Number(idx);
        if (!bs.sessionId || bs.strokes.length === 0) continue;
        const dtos = bs.strokes.filter(s => s.points.length >= 2).map((s, i) => {
          const now = Date.now();
          return {
            id: `${bs.sessionId}_stroke_${i}_${now}`, sessionId: bs.sessionId,
            type: s.isEraser ? "eraser" : "stroke",
            data: JSON.stringify(s.points.map(p => ({ x: Math.round(p.x), y: Math.round(p.y) }))),
            color: s.color, width: s.width, currentBoard: bi,
            timestamp: now, duration: 5000,
            startTime: new Date(now - 5000).toISOString(), endTime: new Date(now).toISOString(),
          };
        });
        if (dtos.length > 0) promises.push(studentBoardService.saveBatch({ sessionId: bs.sessionId, boardIndex: bi, strokes: dtos }).then(() => {}));
      }
    }
    await Promise.all(promises);
  }, [boardDataByQuestion]);

  const handleSaveBoard = useCallback(async () => {
    if (!assessmentId || !attemptId) return;
    setSavingBoard(true);
    await saveStudentBoardCache({ id: `${assessmentId}_${studentId}_${attemptId}`, assessmentId, studentId, attemptId, drawModeByQuestion, questionBoardMeta, boardDataByQuestion });
    setSavingBoard(false);
    toast.success("Board saved");
  }, [assessmentId, studentId, attemptId, drawModeByQuestion, questionBoardMeta, boardDataByQuestion]);

  const handleNext = async () => { if (currentIndex < questions.length - 1) setCurrentIndex(i => i + 1); };
  const handlePrev = async () => { if (currentIndex > 0) setCurrentIndex(i => i - 1); };

  const handleSubmit = async () => {
    if (!attemptId || submitting) return;
    setSubmitting(true);
    try {
      await flushAllBoardsToServer();
      const answers = buildAllAnswers();
      const res = await assessmentService.submitAll({ answers });
      setSubmitResult(res.data?.data ?? null);
      setSubmitted(true);
      if (timerRef.current) clearInterval(timerRef.current);
      if (assessmentId && attemptId) await clearStudentBoardCache(assessmentId, studentId, attemptId);
    } catch (err: unknown) {
      const e = err as { response?: { data?: { responseMessage?: string } } };
      toast.error(e?.response?.data?.responseMessage || "We couldn't submit your answers. Check your connection and try again; your answers are still here.");
    } finally { setSubmitting(false); }
  };

  const formatTime = (s: number) => `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;

  const isAnswered = (q: (typeof questions)[number]) => {
    if (q.options.length > 0 || q.questionType === 4) return !!selectedOptions[q.questionId];
    const isDraw = drawModeByQuestion[q.questionId];
    const meta = questionBoardMeta[q.questionId] ?? [];
    return isDraw ? meta.length > 0 || !!typedAnswers[q.questionId]?.trim() : !!typedAnswers[q.questionId]?.trim();
  };

  if (loading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <Loader2 className="size-6 animate-spin text-[var(--st-brand-fg)]" />
      </div>
    );
  }

  if (submitted) {
    const obtained = submitResult?.autoMarksObtained ?? submitResult?.marksObtained ?? 0;
    const autoPct: number | null = !submitResult
      ? null
      : hasManualQuestions && totalAutoMarks > 0
        ? (obtained / totalAutoMarks) * 100
        : submitResult.finalScorePercent ?? null;
    const statusLabel = hasManualQuestions ? "Pending" : submitResult?.isPassed ? "Passed" : "Not passed";
    const statusTone = hasManualQuestions ? "text-amber-600" : submitResult?.isPassed ? "text-emerald-600" : "text-rose-600";
    return (
      <div className="mx-auto max-w-2xl">
        <div className="st-card overflow-hidden">
          <div className="h-1.5 bg-gradient-to-r from-[#4F61E8] via-[#7b8af5] to-[#E924A1]" />
          <div className="p-6 text-center sm:p-8">
            <div className="mx-auto mb-4 flex size-16 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
              <CheckCircle2 className="size-8" />
            </div>
            <h2 className="st-display text-2xl font-semibold text-[var(--st-text)]">Answers submitted</h2>
            <p className="mt-1 text-sm text-[var(--st-muted)]">Your attempt has been recorded.</p>
          </div>
          {submitResult && (
            <dl className="grid grid-cols-2 gap-px border-t border-[var(--st-line)] bg-[var(--st-line)] sm:grid-cols-4">
              {[
                { k: hasManualQuestions ? "Auto score" : "Score", v: autoPct != null ? `${autoPct.toFixed(0)}%` : "—", tone: "" },
                { k: "Marks", v: obtained.toFixed(0), tone: "" },
                { k: "Out of", v: submitResult.totalMarks?.toFixed(0) ?? "—", tone: "" },
                { k: "Status", v: statusLabel, tone: statusTone },
              ].map((x) => (
                <div key={x.k} className="bg-white px-4 py-3.5 text-center">
                  <dt className="text-[11px] font-medium text-[var(--st-subtle)]">{x.k}</dt>
                  <dd className={cn("st-num text-lg font-semibold text-[var(--st-text)]", x.tone)}>{x.v}</dd>
                </div>
              ))}
            </dl>
          )}
          {hasManualQuestions && (
            <div className="flex items-start gap-3 border-t border-amber-200 bg-amber-50 px-6 py-4 text-left">
              <Hourglass className="mt-0.5 size-4 shrink-0 text-amber-600" />
              <div>
                <p className="text-sm font-semibold text-amber-800">Theory answers are waiting for your teacher</p>
                <p className="text-xs text-amber-700">Your final score may go up once they've been marked.</p>
              </div>
            </div>
          )}
          <div className="flex flex-col gap-2 border-t border-[var(--st-line)] p-5 sm:flex-row">
            <button type="button" onClick={() => navigate("/student/assessment")} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl border border-[var(--st-line)] bg-white text-sm font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]">
              Back to assessments
            </button>
            <button type="button" onClick={() => navigate(`/student/assessment/${assessmentId}/result/${attemptId}`)} className="inline-flex h-11 flex-1 items-center justify-center rounded-xl bg-[#4F61E8] text-sm font-semibold text-white transition-colors hover:bg-[#3246C5]">
              See my result
            </button>
          </div>
        </div>
      </div>
    );
  }

  if (!attemptData || questions.length === 0) return (
    <div className="mx-auto max-w-xl">
      <BackLink to={assessmentId ? `/student/assessment/${assessmentId}` : "/student/assessment"} label="Back to assessment" />
      <div className="st-card flex flex-col items-center gap-2 px-6 py-10 text-center">
        <AlertTriangle className="size-6 text-amber-500" />
        <p className="text-sm font-semibold text-[var(--st-text)]">We couldn't load the questions for this attempt</p>
        <p className="max-w-sm text-xs text-[var(--st-subtle)]">This can happen if the page was refreshed. Open the assessment again and press Start to continue.</p>
      </div>
    </div>
  );

  const unanswered = questions.length - answeredCount;
  const isLast = currentIndex === questions.length - 1;
  const timerTone =
    timeLeft == null
      ? ""
      : timeLeft < 60
        ? "bg-rose-50 text-rose-600 ring-rose-200 animate-pulse"
        : timeLeft < 300
          ? "bg-amber-50 text-amber-700 ring-amber-200"
          : "bg-white text-[var(--st-text)] ring-[var(--st-line)]";
  const kind = currentQuestion.questionType === 4 ? "True / False" : currentQuestion.options.length > 0 ? "Objective" : "Theory";
  const drawMode = !!drawModeByQuestion[currentQuestion.questionId];
  const openConfirm = () => setConfirmOpen(true);

  const navigator = (
    <div className="flex flex-wrap gap-1.5">
      {questions.map((q, i) => {
        const ans = isAnswered(q);
        return (
          <button
            key={q.questionId}
            type="button"
            onClick={() => setCurrentIndex(i)}
            aria-label={`Question ${i + 1}${ans ? ", answered" : ""}`}
            aria-current={i === currentIndex ? "step" : undefined}
            className={cn(
              "st-num size-9 rounded-lg text-xs font-semibold transition-all",
              i === currentIndex
                ? "bg-[#4F61E8] text-white shadow-[0_6px_16px_-8px_rgba(79,97,232,0.9)]"
                : ans
                  ? "bg-emerald-50 text-emerald-700 ring-1 ring-emerald-200 hover:ring-emerald-300"
                  : "bg-white text-[var(--st-subtle)] ring-1 ring-[var(--st-line)] hover:ring-[#4F61E8]/40"
            )}
          >
            {i + 1}
          </button>
        );
      })}
    </div>
  );

  const submitButton = (
    <button
      type="button"
      onClick={openConfirm}
      disabled={submitting}
      className="inline-flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-[var(--st-solid)] text-sm font-semibold text-[var(--st-solid-fg)] transition-colors hover:bg-[var(--st-solid-hover)] disabled:opacity-50"
    >
      {submitting ? <Loader2 className="size-4 animate-spin" /> : <Send className="size-4" />}
      {submitting ? "Submitting…" : "Submit assessment"}
    </button>
  );

  return (
    <div className="mx-auto max-w-6xl">
      {/* Exam status bar: pinned under the shell's top bar while scrolling */}
      <div className="st-topbar sticky top-16 z-20 -mx-3 -mt-4 mb-5 border-b border-[var(--st-line)] px-3 py-3 sm:-mx-5 sm:-mt-6 sm:px-5 lg:-mx-8 lg:px-8">
        <div className="mx-auto flex max-w-6xl items-center gap-3">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-semibold text-[var(--st-text)]">
              Question <span className="st-num">{currentIndex + 1}</span> of <span className="st-num">{questions.length}</span>
            </p>
            <div className="mt-1.5 flex items-center gap-2">
              <div className="h-1.5 flex-1 overflow-hidden rounded-full bg-[var(--st-brand-soft)]">
                <div className="h-full rounded-full bg-[#4F61E8] transition-[width] duration-300" style={{ width: `${(answeredCount / questions.length) * 100}%` }} />
              </div>
              <span className="st-num shrink-0 text-[11px] text-[var(--st-subtle)]">
                {answeredCount}/{questions.length} answered
              </span>
            </div>
          </div>
          {timeLeft != null && (
            <span role="timer" aria-label={`Time left ${formatTime(timeLeft)}`} className={cn("st-num inline-flex h-10 shrink-0 items-center gap-1.5 rounded-xl px-3 text-base font-semibold ring-1", timerTone)}>
              <Clock className="size-4" />
              {formatTime(timeLeft)}
            </span>
          )}
        </div>
      </div>

      <div className="grid items-start gap-5 lg:grid-cols-[1fr_280px]">
        <div className="min-w-0 space-y-4">
          <div className="st-card p-3 lg:hidden">{navigator}</div>

          <article className="st-card p-5 sm:p-6">
            <div className="mb-4 flex items-center justify-between gap-3">
              <span className="rounded-full bg-[var(--st-brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--st-brand-ink)]">{kind}</span>
              <span className="text-xs font-medium text-[var(--st-subtle)]">
                {currentQuestion.marksAllocation} mark{currentQuestion.marksAllocation !== 1 ? "s" : ""}
              </span>
            </div>
            <MathText text={currentQuestion.title} className="mb-1 block text-base font-semibold leading-relaxed text-[var(--st-text)]" />
            {currentQuestion.textContent && currentQuestion.textContent.trim() !== currentQuestion.title.trim() && (
              <MathText text={currentQuestion.textContent} className="mb-5 block text-sm leading-relaxed text-[var(--st-muted)]" />
            )}
            {currentQuestion.imageUrl && (
              <div className="mb-5">
                <img src={currentQuestion.imageUrl} alt="Question illustration" className="max-h-72 max-w-full rounded-xl border border-[var(--st-line)] object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              </div>
            )}
            {currentQuestion.boardSnapshotUrl && (
              <div className="mb-5">
                <img src={currentQuestion.boardSnapshotUrl} alt="Board snapshot" className="max-h-72 max-w-full rounded-xl border border-[var(--st-line)] object-contain" onError={(e) => { (e.target as HTMLImageElement).style.display = "none"; }} />
              </div>
            )}

            {currentQuestion.options.length > 0 || currentQuestion.questionType === 4 ? (
              <div role="radiogroup" aria-label="Answer options" className="space-y-2.5">
                {(sortedOptions.length > 0
                  ? sortedOptions
                  : [
                      { questionId: currentQuestion.questionId, optionId: "true", optionLabel: "A", optionText: "True" },
                      { questionId: currentQuestion.questionId, optionId: "false", optionLabel: "B", optionText: "False" },
                    ]
                ).map((opt) => {
                  const sel = selectedOptions[currentQuestion.questionId] === opt.optionId;
                  return (
                    <button
                      key={opt.optionId}
                      type="button"
                      role="radio"
                      aria-checked={sel}
                      onClick={() => setSelectedOptions((prev) => ({ ...prev, [currentQuestion.questionId]: opt.optionId }))}
                      className={cn(
                        "flex w-full items-center gap-3 rounded-xl border p-3.5 text-left transition-all",
                        sel ? "border-[#4F61E8] bg-[var(--st-brand-softer)] ring-2 ring-[#4F61E8]/20" : "border-[var(--st-line)] bg-white hover:border-[#4F61E8]/40 hover:bg-[var(--st-brand-softer)]"
                      )}
                    >
                      <span className={cn("st-num flex size-8 shrink-0 items-center justify-center rounded-lg text-sm font-semibold transition-colors", sel ? "bg-[#4F61E8] text-white" : "bg-[var(--st-sunken)] text-[var(--st-muted)]")}>
                        {opt.optionLabel}
                      </span>
                      <MathText text={opt.optionText} className={cn("text-sm", sel ? "font-medium text-[var(--st-brand-ink)]" : "text-[var(--st-text)]")} />
                      {sel && <CheckCircle2 className="ml-auto size-5 shrink-0 text-[var(--st-brand-fg)]" />}
                    </button>
                  );
                })}
              </div>
            ) : (
              <div className="space-y-3">
                <div role="tablist" aria-label="Answer format" className="flex w-fit items-center gap-1 rounded-xl bg-[var(--st-sunken)] p-1 ring-1 ring-[var(--st-line)]">
                  <button
                    type="button"
                    role="tab"
                    aria-selected={!drawMode}
                    onClick={() => setDrawModeByQuestion((prev) => ({ ...prev, [currentQuestion.questionId]: false }))}
                    className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all", !drawMode ? "bg-white text-[var(--st-brand-ink)] shadow-sm" : "text-[var(--st-subtle)] hover:text-[var(--st-text)]")}
                  >
                    <Type className="size-3.5" />
                    Type answer
                  </button>
                  <button
                    type="button"
                    role="tab"
                    aria-selected={drawMode}
                    onClick={() => setDrawModeByQuestion((prev) => ({ ...prev, [currentQuestion.questionId]: true }))}
                    className={cn("flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-xs font-semibold transition-all", drawMode ? "bg-white text-[var(--st-brand-ink)] shadow-sm" : "text-[var(--st-subtle)] hover:text-[var(--st-text)]")}
                  >
                    <Pencil className="size-3.5" />
                    Draw answer
                  </button>
                </div>
                {!drawMode ? (
                  <RichTextEditor
                    key={currentQuestion.questionId}
                    value={typedAnswers[currentQuestion.questionId] ?? ""}
                    onChange={(html) => setTypedAnswers((prev) => ({ ...prev, [currentQuestion.questionId]: html }))}
                  />
                ) : (
                  <StudentAnswerBoard
                    key={currentQuestion.questionId}
                    questionId={currentQuestion.questionId}
                    sessionId={sessionId ? `${sessionId}_${currentQuestion.questionId}` : undefined}
                    initialBoards={boardDataByQuestion[currentQuestion.questionId] ?? null}
                    onBoardsChange={(meta) => setQuestionBoardMeta((prev) => ({ ...prev, [currentQuestion.questionId]: meta }))}
                    onStrokesChange={(strokes) => setBoardDataByQuestion((prev) => ({ ...prev, [currentQuestion.questionId]: strokes }))}
                    onSaveBoard={handleSaveBoard}
                    saving={savingBoard}
                  />
                )}
              </div>
            )}

            <div className="mt-6 flex items-center justify-between gap-2 border-t border-[var(--st-line)] pt-4">
              <button
                type="button"
                onClick={handlePrev}
                disabled={currentIndex === 0}
                className="inline-flex h-10 items-center gap-1.5 rounded-xl border border-[var(--st-line)] bg-white px-4 text-sm font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 disabled:cursor-not-allowed disabled:opacity-40"
              >
                <ArrowLeft className="size-4" />
                Previous
              </button>
              {isLast ? (
                <button type="button" onClick={openConfirm} disabled={submitting} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#3246C5] disabled:opacity-50">
                  <Send className="size-4" />
                  Review & submit
                </button>
              ) : (
                <button type="button" onClick={handleNext} className="inline-flex h-10 items-center gap-1.5 rounded-xl bg-[#4F61E8] px-4 text-sm font-semibold text-white transition-colors hover:bg-[#3246C5]">
                  Next
                  <ArrowRight className="size-4" />
                </button>
              )}
            </div>
          </article>

          {/* Mobile: submit is always reachable without paging to the last question */}
          <div className="lg:hidden">{submitButton}</div>
        </div>

        <aside className="st-card hidden space-y-4 p-4 lg:sticky lg:top-40 lg:block">
          <div>
            <p className="mb-2.5 text-sm font-semibold text-[var(--st-text)]">Questions</p>
            {navigator}
          </div>
          <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] text-[var(--st-subtle)]">
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-emerald-100 ring-1 ring-emerald-300" />
              Answered
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="size-2.5 rounded-sm bg-white ring-1 ring-[var(--st-line-strong)]" />
              Not yet
            </span>
          </div>
          {submitButton}
        </aside>
      </div>

      <AlertDialog open={confirmOpen} onOpenChange={setConfirmOpen}>
        <AlertDialogContent className="max-w-md rounded-2xl">
          <AlertDialogHeader>
            <AlertDialogTitle>Submit your answers?</AlertDialogTitle>
            <AlertDialogDescription>You won't be able to change anything after you submit.</AlertDialogDescription>
          </AlertDialogHeader>
          {unanswered > 0 ? (
            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-sm text-amber-800">
              <AlertTriangle className="mt-0.5 size-4 shrink-0" />
              <span>
                You have <strong>{unanswered}</strong> unanswered question{unanswered === 1 ? "" : "s"}. They'll be marked as skipped.
              </span>
            </p>
          ) : (
            <p className="flex items-center gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3 py-2.5 text-sm text-emerald-800">
              <CheckCircle2 className="size-4 shrink-0" />
              All {questions.length} questions answered.
            </p>
          )}
          <AlertDialogFooter>
            <AlertDialogCancel>Keep working</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmOpen(false);
                void handleSubmit();
              }}
            >
              Submit now
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default AttemptPage;
