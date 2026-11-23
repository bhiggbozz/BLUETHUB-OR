import { useEffect, useMemo, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { motion } from "framer-motion";
import { CheckCircle2, Clock, FileQuestion, ListChecks, PlayCircle, RotateCcw, Target, Trophy } from "lucide-react";
import { quizService, type SubjectQuizItemDto } from "@/services/quiz";
import { studentService } from "@/services/student";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, SkeletonCards, StatChip, scoreTone } from "../component/ui/primitives";
import { subjectHue } from "../component/ui/subject-visual";
import { useStudentIdentity } from "../component/shell/use-student-identity";

type Filter = "all" | "todo" | "done";

const isDone = (q: SubjectQuizItemDto) => q.attemptStatus.completedAttempts > 0;

const StudentQuizMenu = () => {
  const [searchParams, setSearchParams] = useSearchParams();
  const { subjects } = useStudentIdentity();

  // ?subject=<name> (from dashboard links) wins; otherwise the first subject.
  const requested = searchParams.get("subject")?.toLowerCase();
  const initial = subjects.find((s) => s.subjectName.toLowerCase() === requested)?.subjectId ?? subjects[0]?.subjectId ?? null;
  const [selectedSubject, setSelectedSubject] = useState<string | null>(initial);
  useEffect(() => {
    if (!selectedSubject && initial) setSelectedSubject(initial);
  }, [initial, selectedSubject]);

  const [quizzes, setQuizzes] = useState<SubjectQuizItemDto[]>([]);
  const [subtopicByQuiz, setSubtopicByQuiz] = useState<Record<string, string>>({});
  const [loading, setLoading] = useState(false);
  const [failed, setFailed] = useState(false);
  const [nonce, setNonce] = useState(0);
  const [filter, setFilter] = useState<Filter>("all");

  useEffect(() => {
    if (!selectedSubject) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    setQuizzes([]);
    setSubtopicByQuiz({});
    Promise.all([quizService.getSubjectQuizzes(selectedSubject), studentService.getLessonsBySubject(selectedSubject)])
      .then(([quizRes, lessonRes]) => {
        if (cancelled) return;
        setQuizzes(quizRes.data?.data ?? []);
        const map: Record<string, string> = {};
        for (const l of lessonRes.data?.data?.lessons ?? []) {
          if (l.quizCode) map[l.quizCode] = l.subTopic || l.topicName || "General";
        }
        setSubtopicByQuiz(map);
      })
      .catch(() => {
        if (!cancelled) setFailed(true);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedSubject, nonce]);

  const pickSubject = (id: string, name: string) => {
    setSelectedSubject(id);
    setFilter("all");
    setSearchParams({ subject: name }, { replace: true });
  };

  const done = quizzes.filter(isDone).length;
  const visible = quizzes.filter((q) => (filter === "all" ? true : filter === "done" ? isDone(q) : !isDone(q)));

  const groups = useMemo(() => {
    const g: Record<string, SubjectQuizItemDto[]> = {};
    for (const q of visible) (g[subtopicByQuiz[q.quizCode] || "General"] ??= []).push(q);
    return Object.entries(g).sort(([a], [b]) => a.localeCompare(b));
  }, [visible, subtopicByQuiz]);

  return (
    <div>
      <PageHeader eyebrow="Quizzes" title="Lesson quizzes" description="Quick checks attached to your lessons. Take them after watching to lock in what you learned.">
        {!loading && quizzes.length > 0 && (
          <>
            <StatChip label="to take" value={quizzes.length - done} tone="brand" />
            <StatChip label="taken" value={done} tone="good" />
          </>
        )}
      </PageHeader>

      {subjects.length === 0 ? (
        <div className="st-card">
          <EmptyState icon={ListChecks} title="No subjects yet" hint="Quizzes appear here once your school assigns you subjects." />
        </div>
      ) : (
        <>
          <nav aria-label="Subjects" className="-mx-3 mb-4 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
            <div className="flex gap-2 sm:flex-wrap">
              {subjects.map((s) => {
                const active = s.subjectId === selectedSubject;
                return (
                  <button
                    key={s.subjectId}
                    type="button"
                    onClick={() => pickSubject(s.subjectId, s.subjectName)}
                    aria-pressed={active}
                    className={cn(
                      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-medium transition-all",
                      active ? "bg-[#4F61E8] text-white shadow-[0_8px_18px_-10px_rgba(79,97,232,0.9)]" : "bg-white text-[var(--st-muted)] ring-1 ring-[var(--st-line)] hover:ring-[#4F61E8]/40"
                    )}
                  >
                    <span className={cn("size-2 rounded-full bg-gradient-to-br", subjectHue(s.subjectId))} />
                    {s.subjectName}
                  </button>
                );
              })}
            </div>
          </nav>

          {quizzes.length > 0 && (
            <div className="mb-5 flex gap-1.5">
              {(
                [
                  ["all", "All", quizzes.length],
                  ["todo", "To take", quizzes.length - done],
                  ["done", "Taken", done],
                ] as const
              ).map(([key, label, n]) => (
                <button
                  key={key}
                  type="button"
                  onClick={() => setFilter(key)}
                  aria-pressed={filter === key}
                  className={cn(
                    "inline-flex h-8 items-center gap-1.5 rounded-lg px-3 text-xs font-semibold transition-colors",
                    filter === key ? "bg-[var(--st-brand-soft)] text-[var(--st-brand-ink)]" : "text-[var(--st-muted)] hover:bg-white"
                  )}
                >
                  {label}
                  <span className="st-num opacity-70">{n}</span>
                </button>
              ))}
            </div>
          )}

          {loading ? (
            <SkeletonCards count={4} className="lg:grid-cols-2" />
          ) : failed ? (
            <div className="st-card p-5">
              <PanelError message="We couldn't load quizzes for this subject." onRetry={() => setNonce((n) => n + 1)} />
            </div>
          ) : quizzes.length === 0 ? (
            <div className="st-card">
              <EmptyState icon={FileQuestion} title="No quizzes in this subject yet" hint="When a teacher attaches a quiz to a lesson, it will show up here." />
            </div>
          ) : visible.length === 0 ? (
            <div className="st-card px-5 py-10 text-center text-sm text-[var(--st-subtle)]">
              {filter === "todo" ? "You've taken every quiz in this subject." : "You haven't taken any quizzes in this subject yet."}
            </div>
          ) : (
            <div className="space-y-7">
              {groups.map(([subtopic, items]) => (
                <section key={subtopic}>
                  <div className="mb-3 flex items-baseline justify-between px-1">
                    <h2 className="text-sm font-semibold text-[var(--st-text)] first-letter:uppercase">{subtopic}</h2>
                    <span className="text-xs text-[var(--st-subtle)]">
                      {items.length} quiz{items.length !== 1 ? "zes" : ""}
                    </span>
                  </div>
                  <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="grid gap-3 sm:grid-cols-2">
                    {items.map((q) => (
                      <QuizCard key={q.quizCode} q={q} />
                    ))}
                  </motion.ul>
                </section>
              ))}
            </div>
          )}
        </>
      )}
    </div>
  );
};

function QuizCard({ q }: { q: SubjectQuizItemDto }) {
  const taken = isDone(q);
  const { canStart, hasInProgressAttempt, maxAttemptsReached, completedAttempts } = q.attemptStatus;
  const playable = canStart || hasInProgressAttempt;
  const best = q.bestScorePercent;

  return (
    <motion.li variants={fadeUp} className="st-card flex flex-col p-4">
      <div className="mb-2 flex flex-wrap items-center gap-1.5">
        {hasInProgressAttempt ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
            <PlayCircle className="size-3" /> In progress
          </span>
        ) : taken ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-2 py-0.5 text-[11px] font-semibold text-emerald-700">
            <CheckCircle2 className="size-3" /> Taken
          </span>
        ) : (
          <span className="rounded-full bg-[var(--st-brand-soft)] px-2 py-0.5 text-[11px] font-semibold text-[var(--st-brand-ink)]">Not taken</span>
        )}
        {maxAttemptsReached && !hasInProgressAttempt && (
          <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-semibold text-slate-500">No attempts left</span>
        )}
      </div>

      <h3 className="truncate text-sm font-semibold text-[var(--st-text)]">{q.lessonTitle || q.quizCode}</h3>

      <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-[var(--st-subtle)]">
        <span className="inline-flex items-center gap-1">
          <FileQuestion className="size-3.5" />
          {q.totalQuestions} question{q.totalQuestions !== 1 ? "s" : ""}
        </span>
        <span className="inline-flex items-center gap-1">
          <Target className="size-3.5" />
          {q.totalMarks} mark{q.totalMarks !== 1 ? "s" : ""}
        </span>
        {q.config.timeLimitMinutes ? (
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3.5" />
            {q.config.timeLimitMinutes} min
          </span>
        ) : null}
      </div>

      <div className="mt-auto flex items-center justify-between gap-3 pt-4">
        {best != null ? (
          <span className="inline-flex items-center gap-1.5 text-xs text-[var(--st-subtle)]">
            <Trophy className="size-3.5 text-amber-500" />
            Best <span className={cn("st-num font-semibold", scoreTone(best).text)}>{best.toFixed(0)}%</span>
            {completedAttempts > 1 && <span>· {completedAttempts} attempts</span>}
          </span>
        ) : (
          <span />
        )}
        {playable ? (
          <Link
            to={`/student/quiz/${q.quizCode}`}
            className={cn(
              "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-sm font-semibold transition-colors",
              taken && !hasInProgressAttempt
                ? "border border-[var(--st-line)] bg-white text-[var(--st-text)] hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)]"
                : "bg-[#4F61E8] text-white hover:bg-[#3246C5]"
            )}
          >
            {hasInProgressAttempt ? <PlayCircle className="size-4" /> : taken ? <RotateCcw className="size-4" /> : <PlayCircle className="size-4" />}
            {hasInProgressAttempt ? "Resume" : taken ? "Retake" : "Start"}
          </Link>
        ) : null}
      </div>
    </motion.li>
  );
}

export default StudentQuizMenu;
