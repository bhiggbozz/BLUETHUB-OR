import { useMemo } from "react";
import { Link } from "react-router-dom";
import { ArrowRight, CalendarDays, ListChecks, MonitorPlay, Play, Sparkles } from "lucide-react";
import { EmptyState, Panel, SkeletonRows } from "../../component/ui/primitives";
import { getQuizStatus } from "../interfaces";
import type { SubjectData } from "../use-subject-data";

type TabKey = "overview" | "topics" | "quizzes" | "materials";

/** Latest lessons + the next quiz to take, all from this subject's real data. */
function OverviewTab({ subjectId, data, onOpenTab }: { subjectId: string; data: SubjectData; onOpenTab: (t: TabKey) => void }) {
  const { lessons, quizzes, loading } = data;

  const latest = useMemo(
    () =>
      [...lessons]
        .sort((a, b) => new Date(b.approvedAt || b.createdAt || 0).getTime() - new Date(a.approvedAt || a.createdAt || 0).getTime())
        .slice(0, 4),
    [lessons]
  );

  const nextQuiz = useMemo(() => quizzes.find((q) => getQuizStatus(q) === "available"), [quizzes]);
  const retryQuiz = useMemo(
    () => quizzes.find((q) => getQuizStatus(q) === "fail" && q.attemptStatus.canStart),
    [quizzes]
  );
  const suggested = nextQuiz ?? retryQuiz;

  if (loading) {
    return (
      <div className="grid gap-5 lg:grid-cols-5">
        <div className="st-card p-5 lg:col-span-3">
          <SkeletonRows rows={4} />
        </div>
        <div className="st-card p-5 lg:col-span-2">
          <SkeletonRows rows={2} />
        </div>
      </div>
    );
  }

  return (
    <div className="grid items-start gap-5 lg:grid-cols-5">
      <Panel
        title="Latest lessons"
        description="Newest recordings first."
        className="lg:col-span-3"
        action={lessons.length > 0 ? { label: "All lessons", to: "/student/recorded-class", state: { subjectId } } : undefined}
      >
        {latest.length === 0 ? (
          <EmptyState icon={MonitorPlay} title="No lessons yet" hint="Lessons your teacher publishes for this subject will appear here." />
        ) : (
          <ul className="divide-y divide-[var(--st-line)]">
            {latest.map((lesson) => {
              const when = lesson.approvedAt || lesson.createdAt;
              return (
                <li key={lesson.id}>
                  <Link
                    to={`/student/recorded-class/${lesson.id}/watch`}
                    state={{ lesson }}
                    className="group -mx-2 flex items-center gap-3 rounded-xl px-2 py-3 transition-colors hover:bg-[var(--st-brand-softer)]"
                  >
                    <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)] transition-colors group-hover:bg-[#4F61E8] group-hover:text-white">
                      <Play className="ml-0.5 size-4 fill-current" />
                    </span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-[13.5px] font-semibold text-[var(--st-text)] first-letter:uppercase">{lesson.subTopic || lesson.topicName}</span>
                      <span className="flex items-center gap-2 truncate text-xs text-[var(--st-subtle)]">
                        {lesson.subTopic && <span className="truncate">{lesson.topicName}</span>}
                        {when && (
                          <span className="inline-flex shrink-0 items-center gap-1">
                            <CalendarDays className="size-3" />
                            {new Date(when).toLocaleDateString(undefined, { month: "short", day: "numeric" })}
                          </span>
                        )}
                      </span>
                    </span>
                    <ArrowRight className="size-4 shrink-0 text-[var(--st-faint)] transition-transform group-hover:translate-x-0.5 group-hover:text-[var(--st-brand-fg)]" />
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
      </Panel>

      <div className="space-y-5 lg:col-span-2">
        <Panel title="Up next">
          {suggested ? (
            <div className="space-y-3">
              <div className="flex items-start gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-amber-50 text-amber-600">
                  <ListChecks className="size-5" />
                </span>
                <div className="min-w-0">
                  <p className="flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.12em] text-amber-600">
                    <Sparkles className="size-3" />
                    {nextQuiz ? "Quiz you haven't taken" : "Worth another try"}
                  </p>
                  <p className="truncate text-sm font-semibold text-[var(--st-text)]">{suggested.lessonTitle}</p>
                  <p className="text-xs text-[var(--st-subtle)]">
                    {suggested.totalQuestions} questions
                    {suggested.config.timeLimitMinutes ? ` · ${suggested.config.timeLimitMinutes} min` : ""}
                    {!nextQuiz && suggested.bestScorePercent != null ? ` · best ${suggested.bestScorePercent}%` : ""}
                  </p>
                </div>
              </div>
              <Link
                to={`/student/quiz/${suggested.quizCode}`}
                className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl bg-[#4F61E8] text-sm font-semibold text-white transition-colors hover:bg-[#3246C5]"
              >
                {nextQuiz ? "Start quiz" : "Retry quiz"}
                <ArrowRight className="size-4" />
              </Link>
            </div>
          ) : (
            <p className="text-sm text-[var(--st-subtle)]">
              {quizzes.length > 0 ? "You've taken every quiz available in this subject." : "No quizzes in this subject yet."}
            </p>
          )}
        </Panel>

        <div className="grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => onOpenTab("topics")}
            className="st-card st-card-interactive p-4 text-left"
          >
            <p className="text-sm font-semibold text-[var(--st-text)]">Topics</p>
            <p className="text-xs text-[var(--st-subtle)]">See the curriculum</p>
          </button>
          <button
            type="button"
            onClick={() => onOpenTab("materials")}
            className="st-card st-card-interactive p-4 text-left"
          >
            <p className="text-sm font-semibold text-[var(--st-text)]">Materials</p>
            <p className="text-xs text-[var(--st-subtle)]">PDFs, images, videos</p>
          </button>
        </div>
      </div>
    </div>
  );
}

export default OverviewTab;
