import { quizService, type GradingDetailDto } from "@/services/quiz";
import { Loader2, Star, ChevronDown, ChevronRight, CheckCircle2, MessageSquare, PenLine } from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { TcEmpty, TcError, TcSkeletonRows, TcStat, TeacherPageHeader } from "../component/ui/primitives";

const DIFFICULTY_LABELS = ["", "Easy", "Medium", "Hard", "Expert"];

interface GradingItem extends GradingDetailDto {
  starCount: number;
  feedback: string;
  submitting: boolean;
  submitted: boolean;
  error: string;
}

function StarSelector({
  value,
  onChange,
  disabled,
  starValue,
}: {
  value: number;
  onChange: (v: number) => void;
  disabled: boolean;
  starValue: number;
}) {
  return (
    <div className="flex items-center gap-1">
      {[1, 2, 3, 4, 5].map((s) => (
        <button
          key={s}
          type="button"
          disabled={disabled}
          onClick={() => onChange(s)}
          className={`p-0.5 transition-all ${disabled ? "opacity-60 cursor-not-allowed" : "cursor-pointer hover:scale-110"}`}
        >
          <Star
            size={20}
            fill={s <= value ? "#f59e0b" : "none"}
            stroke={s <= value ? "#f59e0b" : "#d1d5db"}
            strokeWidth={1.5}
          />
        </button>
      ))}
      <span className="text-xs text-[var(--tc-subtle)] ml-1">
        {value > 0 ? `${value} × ${starValue} = ${value * starValue} marks` : "Select stars"}
      </span>
    </div>
  );
}

const QuizGrading = () => {
  const [items, setItems] = useState<GradingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [expandedQuiz, setExpandedQuiz] = useState<string | null>(null);
  const [expandedAnswer, setExpandedAnswer] = useState<string | null>(null);
  const [retryKey, setRetryKey] = useState(0);

  useEffect(() => {
    setLoading(true);
    setError("");

    quizService.getGradingDetail()
      .then((res) => {
        const data = res.data.data ?? [];
        setItems(data.map((d) => ({
          ...d,
          starCount: 0,
          feedback: "",
          submitting: false,
          submitted: false,
          error: "",
        })));
      })
      .catch((e) => {
        console.warn("getGradingDetail failed", e);
        setError("Failed to load grading items. Please try again.");
      })
      .finally(() => setLoading(false));
  }, [retryKey]);

  const quizGroups = useMemo(() => {
    const map = new Map<string, GradingItem[]>();
    for (const item of items) {
      const group = map.get(item.quizCode);
      if (group) group.push(item);
      else map.set(item.quizCode, [item]);
    }
    return Array.from(map.entries())
      .map(([quizCode, answers]) => ({
        quizCode,
        lessonTitle: answers[0].lessonTitle,
        studentCount: new Set(answers.map((a) => a.studentId)).size,
        answerCount: answers.length,
        pendingCount: answers.filter((a) => !a.submitted).length,
        gradedCount: answers.filter((a) => a.submitted).length,
        answers,
      }))
      .sort((a, b) => b.pendingCount - a.pendingCount);
  }, [items]);

  const handleStarChange = (answerId: string, starCount: number) => {
    setItems((prev) => prev.map((i) => i.answerId === answerId ? { ...i, starCount } : i));
  };

  const handleFeedbackChange = (answerId: string, feedback: string) => {
    setItems((prev) => prev.map((i) => i.answerId === answerId ? { ...i, feedback } : i));
  };

  const handleGrade = async (item: GradingItem) => {
    if (item.starCount < 1) return;
    setItems((prev) => prev.map((i) => i.answerId === item.answerId ? { ...i, submitting: true, error: "" } : i));
    const starMarks = [0, item.starMarkEasy, item.starMarkMedium, item.starMarkHard, item.starMarkExpert, item.starMarkExpert];
    const marks = item.starCount * starMarks[item.difficultyLevel];

    try {
      await quizService.gradeAnswer(item.answerId, {
        starCount: item.starCount,
        manualMarksObtained: marks,
        teacherFeedback: item.feedback || undefined,
      });
      setItems((prev) => prev.map((i) => i.answerId === item.answerId ? { ...i, submitting: false, submitted: true } : i));
    } catch (e) {
      setItems((prev) => prev.map((i) => i.answerId === item.answerId ? { ...i, submitting: false, error: "Failed to submit grade" } : i));
    }
  };

  const pendingCount = items.filter((i) => !i.submitted).length;
  const gradedCount = items.filter((i) => i.submitted).length;

  return (
    <div>
      <TeacherPageHeader
        eyebrow="Quiz"
        title="Quiz grading"
        description="Mark the quiz answers that need a teacher's judgement, grouped by quiz."
        icon={PenLine}
      />
      <div className="mx-auto max-w-4xl space-y-5">
        {!loading && !error && items.length > 0 && (
          <div className="grid grid-cols-3 gap-3">
            <TcStat label="Waiting for you" value={pendingCount} tone={pendingCount > 0 ? "warn" : "good"} />
            <TcStat label="Graded this session" value={gradedCount} tone="good" />
            <TcStat label="Total answers" value={items.length} tone="brand" />
          </div>
        )}

        {/* Loading */}
        {loading && (
          <div className="tc-card p-5">
            <TcSkeletonRows rows={4} />
          </div>
        )}

        {/* Error */}
        {error && !loading && (
          <div className="tc-card p-5">
            <TcError message={error} onRetry={() => setRetryKey((k) => k + 1)} />
          </div>
        )}

        {/* No items */}
        {!loading && !error && items.length === 0 && (
          <div className="tc-card">
            <TcEmpty icon={CheckCircle2} title="All caught up" hint="No quiz answers are waiting for manual grading." />
          </div>
        )}

        {/* Grading Items — Grouped by Quiz */}
        {!loading && !error && items.length > 0 && (
          <div className="space-y-4">
            {quizGroups.map((group) => {
              const isQuizOpen = expandedQuiz === group.quizCode;

              return (
                <div key={group.quizCode} className="tc-card overflow-hidden">
                  {/* ── Quiz Group Header ──────────────────────────────────── */}
                  <button
                    type="button"
                    onClick={() => setExpandedQuiz(isQuizOpen ? null : group.quizCode)}
                    className="w-full flex items-center justify-between p-4 hover:bg-[var(--tc-sunken)] transition-colors"
                  >
                    <div className="flex items-center gap-3 flex-1 min-w-0">
                      {isQuizOpen ? <ChevronDown className="w-4 h-4 text-[var(--tc-subtle)] shrink-0" /> : <ChevronRight className="w-4 h-4 text-[var(--tc-subtle)] shrink-0" />}
                      <div className="text-left min-w-0 flex-1">
                        <p className="text-sm font-semibold text-[var(--tc-brand)] truncate">{group.lessonTitle}</p>
                        <p className="text-xs text-[var(--tc-subtle)]">
                          Code: {group.quizCode} · {group.studentCount} student{group.studentCount !== 1 ? "s" : ""} · {group.answerCount} answer{group.answerCount !== 1 ? "s" : ""}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        {group.pendingCount > 0 && (
                          <span className="text-xs font-semibold text-amber-600 bg-amber-50 px-2 py-0.5 rounded-full">
                            {group.pendingCount} pending
                          </span>
                        )}
                        {group.gradedCount > 0 && (
                          <span className="text-xs font-semibold text-green-600 bg-green-50 px-2 py-0.5 rounded-full">
                            {group.gradedCount} graded
                          </span>
                        )}
                      </div>
                    </div>
                  </button>

                  {/* ── Answers within Quiz ───────────────────────────────── */}

                  {isQuizOpen && (
                    <div className="border-t border-[var(--tc-line)] divide-y divide-[var(--tc-line)]">
                      {group.answers.map((item) => {
                        const isAnswerOpen = expandedAnswer === item.answerId;
                        const marks = [0, item.starMarkEasy, item.starMarkMedium, item.starMarkHard, item.starMarkExpert, item.starMarkExpert];

                        if (item.submitted) {
                          return (
                            <div key={item.answerId} className="bg-green-50/50 px-4 py-3">
                              <div className="flex items-center gap-3">
                                <CheckCircle2 className="w-4 h-4 text-green-500 shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-sm font-medium text-green-800 truncate">{item.studentName}</p>
                                  <p className="text-xs text-green-600">{item.questionTitle}</p>
                                </div>
                                <span className="text-xs text-green-700 font-semibold shrink-0">{item.starCount} stars · {item.starCount * marks[item.difficultyLevel]} marks</span>
                              </div>
                            </div>
                          );
                        }

                        return (
                          <div key={item.answerId}>
                            {/* Answer header */}
                            <button
                              type="button"
                              onClick={() => setExpandedAnswer(isAnswerOpen ? null : item.answerId)}
                              className="w-full flex items-center justify-between px-4 py-3 hover:bg-[var(--tc-sunken)] transition-colors"
                            >
                              <div className="flex items-center gap-3 flex-1 min-w-0">
                                {isAnswerOpen ? <ChevronDown className="w-3.5 h-3.5 text-[var(--tc-subtle)] shrink-0" /> : <ChevronRight className="w-3.5 h-3.5 text-[var(--tc-subtle)] shrink-0" />}
                                <div className="text-left min-w-0 flex-1">
                                  <p className="text-sm font-medium text-[var(--tc-brand)] truncate">{item.studentName}</p>
                                  <p className="text-xs text-[var(--tc-subtle)] truncate">{item.questionTitle}</p>
                                </div>
                                <span className={`text-[11px] font-medium px-2 py-0.5 rounded-full shrink-0 ${
                                  item.difficultyLevel <= 2 ? "bg-green-100 text-green-700" :
                                  item.difficultyLevel === 3 ? "bg-amber-100 text-amber-700" :
                                  "bg-red-100 text-red-700"
                                }`}>
                                  {DIFFICULTY_LABELS[item.difficultyLevel] ?? "Unknown"}
                                </span>
                              </div>
                            </button>

                            {/* Expanded answer detail + grading */}
                            {isAnswerOpen && (
                              <div className="border-t border-[var(--tc-line)] bg-[var(--tc-sunken)]/50">
                                <div className="p-4 space-y-4">
                                  {/* Question */}
                                  <div>
                                    <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase tracking-wider mb-1">Question</p>
                                    <div className="bg-white rounded-lg border border-[var(--tc-line)] p-3">
                                      <p className="text-sm font-medium text-[var(--tc-brand)]">{item.questionTitle}</p>
                                      <p className="text-sm text-[var(--tc-muted)] mt-1">{item.questionTextContent}</p>
                                    </div>
                                  </div>

                                  {/* Student's answer */}
                                  <div>
                                    <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase tracking-wider mb-1">Student's Answer</p>
                                    <textarea
                                      readOnly
                                      value={item.typedAnswer || "(no typed answer)"}
                                      rows={Math.max(3, (item.typedAnswer?.match(/\n/g)?.length ?? 0) + 2)}
                                      className="w-full text-sm text-[var(--tc-ink)] bg-blue-50 border border-blue-100 rounded-lg px-3 py-2.5 resize-none focus:outline-none"
                                    />
                                    {item.audioUrl && (
                                      <div className="mt-2">
                                        <audio controls src={item.audioUrl} className="w-full h-8" />
                                      </div>
                                    )}
                                  </div>

                                  {/* Grading controls */}
                                  <div>
                                    <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase tracking-wider mb-2">
                                      Grade · Max {item.maxMarks} marks · {DIFFICULTY_LABELS[item.difficultyLevel]} difficulty
                                    </p>
                                    <StarSelector
                                      value={item.starCount}
                                      onChange={(v) => handleStarChange(item.answerId, v)}
                                      disabled={item.submitting}
                                      starValue={marks[item.difficultyLevel]}
                                    />
                                  </div>

                                  {/* Feedback */}
                                  <div>
                                    <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase tracking-wider mb-1">
                                      <MessageSquare className="w-3 h-3 inline-block mr-1" />
                                      Feedback (optional)
                                    </p>
                                    <textarea
                                      value={item.feedback}
                                      onChange={(e) => handleFeedbackChange(item.answerId, e.target.value)}
                                      placeholder="Add feedback for the student..."
                                      rows={2}
                                      disabled={item.submitting}
                                      className="w-full text-sm border border-[var(--tc-line-strong)] rounded-lg px-3 py-2 focus:outline-none focus:ring-2 focus:ring-[var(--tc-brand)]/20 resize-none"
                                    />
                                  </div>

                                  {/* Error */}
                                  {item.error && (
                                    <p className="text-xs text-red-600">{item.error}</p>
                                  )}

                                  {/* Submit */}
                                  <button
                                    type="button"
                                    disabled={item.starCount < 1 || item.submitting}
                                    onClick={() => handleGrade(item)}
                                    className="w-full text-sm font-semibold text-white bg-[var(--tc-brand)] rounded-lg py-2.5 hover:bg-[#1f1d6e] disabled:opacity-50 disabled:cursor-not-allowed transition-all"
                                  >
                                    {item.submitting ? (
                                      <span className="flex items-center justify-center gap-2">
                                        <Loader2 className="w-4 h-4 animate-spin" /> Submitting...
                                      </span>
                                    ) : (
                                      `Submit Grade${item.starCount > 0 ? ` (${item.starCount} stars · ${item.starCount * marks[item.difficultyLevel]} marks)` : ""}`
                                    )}
                                  </button>
                                </div>
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};

export default QuizGrading;
