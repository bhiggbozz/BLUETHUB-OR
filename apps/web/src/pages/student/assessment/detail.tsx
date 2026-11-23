import { useCallback, useEffect, useMemo, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import toast from "react-hot-toast";
import {
  BookOpen,
  CalendarClock,
  Check,
  Clock,
  FileQuestion,
  Hash,
  Loader2,
  PlayCircle,
  SearchX,
  Shuffle,
  Target,
  TimerOff,
  Zap,
} from "lucide-react";
import { assessmentService, type AssessmentDetail } from "@/services/assessment";
import { cn } from "@/lib/utils";
import { BackLink, EmptyState, PanelError } from "../component/ui/primitives";

const DIFFICULTY = [
  { label: "Easy", dot: "bg-emerald-500", text: "text-emerald-700" },
  { label: "Medium", dot: "bg-amber-500", text: "text-amber-700" },
  { label: "Hard", dot: "bg-orange-500", text: "text-orange-700" },
  { label: "Expert", dot: "bg-rose-500", text: "text-rose-700" },
];

const AssessmentDetailPage = () => {
  const { assessmentId } = useParams<{ assessmentId: string }>();
  const navigate = useNavigate();
  const [detail, setDetail] = useState<AssessmentDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);
  const [starting, setStarting] = useState(false);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!assessmentId) return;
    let cancelled = false;
    setLoading(true);
    setFailed(false);
    assessmentService
      .getDetail(assessmentId)
      .then((res) => {
        if (!cancelled) setDetail(res.data?.data ?? null);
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
  }, [assessmentId, nonce]);

  const retry = useCallback(() => setNonce((n) => n + 1), []);
  const [now] = useState(() => Date.now());
  const isExpired = detail?.expiresAt ? new Date(detail.expiresAt).getTime() < now : false;

  const difficultyBreakdown = useMemo(() => {
    if (!detail?.questions?.length) return [];
    const groups: Record<number, { count: number; totalMarks: number }> = {};
    for (const q of detail.questions) {
      if (!groups[q.difficultyLevel]) groups[q.difficultyLevel] = { count: 0, totalMarks: 0 };
      groups[q.difficultyLevel].count++;
      groups[q.difficultyLevel].totalMarks += q.marksAllocation;
    }
    return Object.entries(groups)
      .map(([level, data]) => ({
        level: Number(level),
        meta: DIFFICULTY[Number(level) - 1] ?? { label: `Level ${level}`, dot: "bg-slate-400", text: "text-slate-700" },
        ...data,
      }))
      .sort((a, b) => a.level - b.level);
  }, [detail?.questions]);

  const handleStart = async () => {
    if (!assessmentId) return;
    setStarting(true);
    try {
      const res = await assessmentService.startAttempt(assessmentId);
      const data = res.data?.data;
      if (data) {
        navigate(`/student/assessment/${assessmentId}/attempt/${data.attemptId}`, {
          state: { attemptData: data },
        });
      }
    } catch (err: unknown) {
      const e = err as { response?: { data?: { responseMessage?: string } }; message?: string };
      const msg = e?.response?.data?.responseMessage ?? e?.message ?? "";
      if (msg.toLowerCase().includes("expired")) {
        toast.error("This assessment has expired and can no longer be attempted.");
      } else {
        toast.error(msg || "Failed to start assessment.");
      }
    } finally {
      setStarting(false);
    }
  };

  if (loading) {
    return (
      <div className="mx-auto max-w-5xl">
        <div className="st-skeleton mb-4 h-5 w-40" />
        <div className="grid gap-6 lg:grid-cols-[1fr_320px]">
          <div className="st-card space-y-4 p-6">
            <div className="st-skeleton h-3 w-24" />
            <div className="st-skeleton h-7 w-2/3" />
            <div className="st-skeleton h-4 w-full" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="st-skeleton h-20" />
              ))}
            </div>
          </div>
          <div className="st-card st-skeleton h-56" />
        </div>
      </div>
    );
  }

  if (failed || !detail) {
    return (
      <div className="mx-auto max-w-xl">
        <BackLink to="/student/assessment" label="Back to assessments" />
        <div className="st-card p-5">
          {failed ? (
            <PanelError message="We couldn't load this assessment." onRetry={retry} />
          ) : (
            <EmptyState icon={SearchX} title="Assessment not found" hint="It may have been removed, or the link is wrong." />
          )}
        </div>
      </div>
    );
  }

  const facts = [
    { label: "Questions", value: detail.questionCount, icon: FileQuestion },
    { label: "Time limit", value: `${detail.timeLimitMinutes} min`, icon: Clock },
    { label: "Pass mark", value: `${detail.passMarkPercent}%`, icon: Target },
    { label: "Total marks", value: detail.totalMarks, icon: BookOpen },
  ];

  const rules = [
    { icon: Clock, text: <>You have <strong>{detail.timeLimitMinutes} minutes</strong>. The timer starts when you press Start and submits automatically when it runs out.</> },
    { icon: Target, text: <>You need <strong>{detail.passMarkPercent}%</strong> to pass.</> },
    { icon: Shuffle, text: detail.shuffleQuestions ? "Questions appear in a shuffled order." : "Questions appear in a fixed order." },
    ...(detail.showResultImmediately ? [{ icon: Zap, text: "You'll see your result as soon as you submit." }] : []),
    { icon: Check, text: "You can move between questions freely and change answers until you submit." },
  ];

  return (
    <div className="mx-auto max-w-5xl">
      <BackLink to="/student/assessment" label="Back to assessments" />

      <div className="grid items-start gap-6 lg:grid-cols-[1fr_320px]">
        <article className="st-card overflow-hidden">
          <div className="border-b border-[var(--st-line)] bg-gradient-to-br from-[var(--st-brand-softer)] to-[var(--st-surface)] p-6">
            <span className="inline-flex items-center gap-0.5 font-mono text-xs text-[var(--st-subtle)]">
              <Hash className="size-3.5" />
              {detail.code}
            </span>
            <h1 className="st-display mt-1 text-2xl font-semibold text-[var(--st-text)]">{detail.title}</h1>
            {detail.description && <p className="mt-2 text-sm leading-relaxed text-[var(--st-muted)]">{detail.description}</p>}

            <dl className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
              {facts.map((f) => (
                <div key={f.label} className="rounded-2xl border border-[var(--st-line)] bg-white p-3.5">
                  <dt className="flex items-center gap-1.5 text-[11px] font-medium text-[var(--st-subtle)]">
                    <f.icon className="size-3.5 text-[var(--st-brand-fg)]" />
                    {f.label}
                  </dt>
                  <dd className="st-num mt-1 text-xl font-semibold text-[var(--st-text)]">{f.value}</dd>
                </div>
              ))}
            </dl>
          </div>

          <div className="space-y-6 p-6">
            <section>
              <h2 className="mb-3 text-sm font-semibold text-[var(--st-text)]">Before you begin</h2>
              <ul className="space-y-2.5">
                {rules.map((r, i) => (
                  <li key={i} className="flex items-start gap-3 text-sm text-[var(--st-muted)]">
                    <span className="mt-0.5 flex size-6 shrink-0 items-center justify-center rounded-lg bg-[var(--st-brand-soft)] text-[var(--st-brand-fg)]">
                      <r.icon className="size-3.5" />
                    </span>
                    <span>{r.text}</span>
                  </li>
                ))}
              </ul>
            </section>

            {difficultyBreakdown.length > 0 && (
              <section>
                <h2 className="mb-3 text-sm font-semibold text-[var(--st-text)]">Marks by difficulty</h2>
                <div className="mb-3 flex h-2.5 overflow-hidden rounded-full bg-[var(--st-brand-soft)]">
                  {difficultyBreakdown.map((d) => (
                    <span
                      key={d.level}
                      className={d.meta.dot}
                      style={{ width: `${(d.totalMarks / Math.max(detail.totalMarks, 1)) * 100}%` }}
                      title={`${d.meta.label}: ${d.totalMarks} marks`}
                    />
                  ))}
                </div>
                <ul className="divide-y divide-[var(--st-line)] rounded-xl border border-[var(--st-line)]">
                  {difficultyBreakdown.map(({ level, meta, count, totalMarks }) => (
                    <li key={level} className="flex items-center justify-between gap-3 px-3.5 py-2.5 text-sm">
                      <span className="flex items-center gap-2">
                        <span className={cn("size-2.5 rounded-full", meta.dot)} />
                        <span className={cn("font-medium", meta.text)}>{meta.label}</span>
                      </span>
                      <span className="text-[var(--st-muted)]">
                        {count} question{count > 1 ? "s" : ""} · <strong className="st-num text-[var(--st-text)]">{totalMarks}</strong> marks
                      </span>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        </article>

        <aside className="st-card space-y-4 p-5 lg:sticky lg:top-24">
          <div>
            <p className="text-sm font-semibold text-[var(--st-text)]">{isExpired ? "This assessment is closed" : "Ready when you are"}</p>
            <p className="mt-1 text-xs text-[var(--st-subtle)]">
              {isExpired ? "The deadline has passed, so it can no longer be attempted." : "Find a quiet spot and make sure your connection is stable before starting."}
            </p>
          </div>

          {detail.expiresAt && (
            <div
              className={cn(
                "flex items-start gap-2.5 rounded-xl border px-3.5 py-3 text-sm",
                isExpired ? "border-rose-200 bg-rose-50 text-rose-700" : "border-amber-200 bg-amber-50 text-amber-800"
              )}
            >
              {isExpired ? <TimerOff className="mt-0.5 size-4 shrink-0" /> : <CalendarClock className="mt-0.5 size-4 shrink-0" />}
              <span>
                {isExpired ? "Closed " : "Closes "}
                <strong>
                  {new Date(detail.expiresAt).toLocaleString(undefined, { weekday: "short", month: "short", day: "numeric", hour: "numeric", minute: "2-digit" })}
                </strong>
              </span>
            </div>
          )}

          <button
            type="button"
            onClick={handleStart}
            disabled={starting || isExpired}
            className="inline-flex h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#4F61E8] text-sm font-semibold text-white shadow-[0_12px_28px_-12px_rgba(79,97,232,0.9)] transition-all hover:-translate-y-0.5 hover:bg-[#3246C5] disabled:translate-y-0 disabled:cursor-not-allowed disabled:opacity-50 disabled:shadow-none"
          >
            {starting ? <Loader2 className="size-4 animate-spin" /> : <PlayCircle className="size-4" />}
            {starting ? "Starting…" : isExpired ? "Closed" : "Start assessment"}
          </button>
        </aside>
      </div>
    </div>
  );
};

export default AssessmentDetailPage;
