import { useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { motion } from "framer-motion";
import {
  CalendarClock,
  CheckCircle2,
  ChevronRight,
  ClipboardList,
  Clock,
  FileQuestion,
  Hash,
  Loader2,
  PlayCircle,
  RotateCcw,
  TimerOff,
  XCircle,
} from "lucide-react";
import { Badge, Tabs, TabsList, TabsTrigger } from "@bluethub/ui-kit";
import { assessmentService, type StudentAssessmentItem } from "@/services/assessment";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, PageHeader, PanelError, SkeletonRows, StatChip } from "../component/ui/primitives";
import { useLoad } from "../component/ui/use-load";

type Effective = StudentAssessmentItem["status"] | "Expired";
type Filter = "all" | "todo" | "InProgress" | "Completed" | "Expired";

const fetchAssessments = async () => (await assessmentService.getStudentList()).data?.data ?? [];

const effectiveStatus = (a: StudentAssessmentItem, now: number): Effective =>
  a.status === "NotStarted" && a.expiresAt && new Date(a.expiresAt).getTime() < now ? "Expired" : a.status;

const STATUS: Record<Effective, { label: string; variant: "outline" | "warning" | "success"; badge?: string; rail: string }> = {
  NotStarted: { label: "To do", variant: "outline", badge: "border-transparent bg-[var(--st-brand-soft)] text-[var(--st-brand-ink)]", rail: "bg-[#4F61E8]" },
  InProgress: { label: "In progress", variant: "warning", rail: "bg-amber-400" },
  Completed: { label: "Completed", variant: "success", rail: "bg-emerald-500" },
  Expired: { label: "Expired", variant: "outline", badge: "border-rose-200 bg-rose-50 text-rose-600", rail: "bg-rose-300" },
};

/** "Due in 3 days" / "Due in 5 hours" — only for upcoming deadlines within two weeks. */
function dueHint(expiresAt: string | null | undefined, now: number): string | null {
  if (!expiresAt) return null;
  const ms = new Date(expiresAt).getTime() - now;
  if (ms <= 0 || ms > 14 * 86_400_000) return null;
  const hours = Math.round(ms / 3_600_000);
  if (hours < 1) return "Due in under an hour";
  if (hours < 48) return `Due in ${hours} hour${hours === 1 ? "" : "s"}`;
  const days = Math.round(hours / 24);
  return `Due in ${days} days`;
}

const StudentAssessmentList = () => {
  const navigate = useNavigate();
  const list = useLoad(fetchAssessments);
  const [filter, setFilter] = useState<Filter>("all");
  const [openingResult, setOpeningResult] = useState<string | null>(null);
  const [now] = useState(() => Date.now());

  const rows = useMemo(
    () => [...(list.data ?? [])].reverse().map((a) => ({ a, status: effectiveStatus(a, now) })),
    [list.data, now]
  );

  const counts = useMemo(() => {
    const c = { all: rows.length, todo: 0, InProgress: 0, Completed: 0, Expired: 0 };
    for (const r of rows) {
      if (r.status === "NotStarted") c.todo++;
      else c[r.status]++;
    }
    return c;
  }, [rows]);

  const visible = rows.filter((r) =>
    filter === "all" ? true : filter === "todo" ? r.status === "NotStarted" : r.status === filter
  );

  const handleViewResult = async (assessment: StudentAssessmentItem) => {
    setOpeningResult(assessment.assessmentId);
    try {
      const res = await assessmentService.getHistory(assessment.assessmentId);
      const attempts = res.data?.data ?? [];
      const latest = [...attempts].sort((x, y) => y.attemptNumber - x.attemptNumber)[0];
      if (latest?.attemptId) {
        navigate(`/student/assessment/${assessment.assessmentId}/result/${latest.attemptId}`);
      } else {
        toast.error("No attempt found for this assessment.");
      }
    } catch {
      toast.error("Failed to load attempt details.");
    } finally {
      setOpeningResult(null);
    }
  };

  const FILTERS: { key: Filter; label: string; count: number }[] = [
    { key: "all", label: "All", count: counts.all },
    { key: "todo", label: "To do", count: counts.todo },
    { key: "InProgress", label: "In progress", count: counts.InProgress },
    { key: "Completed", label: "Completed", count: counts.Completed },
    { key: "Expired", label: "Expired", count: counts.Expired },
  ];

  return (
    <div>
      <PageHeader eyebrow="Assessments" title="My assessments" description="Assessments your teachers have assigned to you. Start, resume, or review your results.">
        {list.data && list.data.length > 0 && (
          <>
            <StatChip label="to do" value={counts.todo} tone="brand" />
            <StatChip label="in progress" value={counts.InProgress} tone="warn" />
            <StatChip label="completed" value={counts.Completed} tone="good" />
          </>
        )}
      </PageHeader>

      {list.loading ? (
        <div className="st-card p-5">
          <SkeletonRows rows={5} />
        </div>
      ) : list.error ? (
        <div className="st-card p-5">
          <PanelError message="We couldn't load your assessments." onRetry={list.reload} />
        </div>
      ) : rows.length === 0 ? (
        <div className="st-card">
          <EmptyState icon={ClipboardList} title="No assessments yet" hint="When a teacher assigns you an assessment it will show up here." />
        </div>
      ) : (
        <>
          <Tabs value={filter} onValueChange={(v) => setFilter(v as Filter)} className="mb-4">
            <TabsList className="h-auto group-data-[orientation=horizontal]/tabs:h-auto w-full flex-wrap justify-start gap-1 rounded-xl bg-white p-1 shadow-[var(--st-shadow-sm)] ring-1 ring-[var(--st-line)] sm:w-fit">
              {FILTERS.filter((f) => f.key === "all" || f.count > 0).map((f) => (
                <TabsTrigger
                  key={f.key}
                  value={f.key}
                  className="h-8 flex-none rounded-lg px-3 text-[12.5px] data-[state=active]:bg-[var(--st-brand-soft)] data-[state=active]:text-[var(--st-brand-ink)] dark:data-[state=active]:bg-[var(--st-brand-soft)] dark:data-[state=active]:text-[var(--st-brand-ink)] dark:data-[state=active]:border-transparent data-[state=active]:shadow-none"
                >
                  {f.label}
                  <span className="st-num text-[11px] opacity-70">{f.count}</span>
                </TabsTrigger>
              ))}
            </TabsList>
          </Tabs>

          {visible.length === 0 ? (
            <div className="st-card px-5 py-10 text-center text-sm text-[var(--st-subtle)]">Nothing in this view.</div>
          ) : (
            <motion.ul key={filter} variants={stagger(0.04)} initial="hidden" animate="show" className="space-y-3">
              {visible.map(({ a, status }) => {
                const meta = STATUS[status];
                const due = status === "NotStarted" || status === "InProgress" ? dueHint(a.expiresAt, now) : null;
                return (
                  <motion.li key={a.assessmentId} variants={fadeUp} className="st-card relative overflow-hidden">
                    <span aria-hidden className={cn("absolute inset-y-0 left-0 w-1", meta.rail)} />
                    <div className="flex flex-col gap-4 p-4 pl-5 sm:flex-row sm:items-center sm:p-5 sm:pl-6">
                      <div className="min-w-0 flex-1">
                        <div className="mb-1.5 flex flex-wrap items-center gap-2">
                          <Badge variant={meta.variant} className={meta.badge}>
                            {meta.label}
                          </Badge>
                          <span className="inline-flex items-center gap-0.5 font-mono text-[11px] text-[var(--st-faint)]">
                            <Hash className="size-3" />
                            {a.code}
                          </span>
                          {due && (
                            <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-amber-700">
                              <CalendarClock className="size-3.5" />
                              {due}
                            </span>
                          )}
                        </div>
                        <h3 className="truncate text-[15px] font-semibold text-[var(--st-text)]">{a.title}</h3>
                        {a.description && <p className="mt-0.5 line-clamp-1 text-sm text-[var(--st-muted)]">{a.description}</p>}

                        <div className="mt-3 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-[var(--st-subtle)]">
                          <span className="inline-flex items-center gap-1">
                            <FileQuestion className="size-3.5" />
                            {a.questionCount} question{a.questionCount !== 1 ? "s" : ""}
                          </span>
                          <span className="inline-flex items-center gap-1">
                            <Clock className="size-3.5" />
                            {a.timeLimitMinutes} min
                          </span>
                          {a.attemptNumber != null && (
                            <span className="inline-flex items-center gap-1">
                              <RotateCcw className="size-3.5" />
                              Attempt {a.attemptNumber}
                            </span>
                          )}
                          {status === "Completed" && a.finalScorePercent != null && (
                            <span className={cn("st-num inline-flex items-center gap-1 font-semibold", a.isPassed ? "text-emerald-600" : "text-rose-600")}>
                              {a.isPassed ? <CheckCircle2 className="size-3.5" /> : <XCircle className="size-3.5" />}
                              {a.finalScorePercent.toFixed(0)}%
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="shrink-0">
                        {status === "Completed" ? (
                          <button
                            type="button"
                            onClick={() => handleViewResult(a)}
                            disabled={openingResult === a.assessmentId}
                            className="inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl border border-[var(--st-line)] bg-white px-4 text-sm font-semibold text-[var(--st-text)] transition-colors hover:border-[#4F61E8]/40 hover:text-[var(--st-brand-fg)] disabled:opacity-60 sm:w-auto"
                          >
                            {openingResult === a.assessmentId ? <Loader2 className="size-4 animate-spin" /> : null}
                            View result
                            <ChevronRight className="size-4" />
                          </button>
                        ) : status === "Expired" ? (
                          <span className="inline-flex h-10 items-center gap-1.5 px-1 text-sm font-medium text-rose-500">
                            <TimerOff className="size-4" />
                            Closed
                          </span>
                        ) : (
                          <Link
                            to={`/student/assessment/${a.assessmentId}`}
                            className={cn(
                              "inline-flex h-10 w-full items-center justify-center gap-1.5 rounded-xl px-4 text-sm font-semibold transition-all hover:-translate-y-0.5 sm:w-auto",
                              status === "InProgress"
                                ? "bg-amber-500 text-white shadow-[0_8px_20px_-10px_rgba(217,119,6,0.8)] hover:bg-amber-600"
                                : "bg-[#4F61E8] text-white shadow-[0_8px_20px_-10px_rgba(79,97,232,0.9)] hover:bg-[#3246C5]"
                            )}
                          >
                            <PlayCircle className="size-4" />
                            {status === "InProgress" ? "Resume" : "Start"}
                          </Link>
                        )}
                      </div>
                    </div>
                  </motion.li>
                );
              })}
            </motion.ul>
          )}
        </>
      )}
    </div>
  );
};

export default StudentAssessmentList;
