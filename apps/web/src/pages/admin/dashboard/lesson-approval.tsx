import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import toast from "react-hot-toast";
import {
  AlertCircle,
  BookOpen,
  CheckCircle2,
  ChevronRight,
  Clock,
  FileText,
  GraduationCap,
  Inbox,
  Menu,
  Paperclip,
  RefreshCw,
  Search,
  ShieldCheck,
  X,
  XCircle,
} from "lucide-react";
import { Button, Card, Input, Label, Skeleton } from "@bluethub/ui-kit";
import { lessonService, type ApprovalItemDto } from "@/services/lesson";
import LessonReviewModal, { StatusBadge, buildLessonTitle } from "./lesson-review-modal";

type FilterTab = "pending" | "approved" | "rejected" | "all";

const DAY_MS = 86_400_000;

const timeAgo = (iso: string) => {
  const diff = Math.floor((Date.now() - new Date(iso).getTime()) / 1000);
  if (diff < 60) return "just now";
  if (diff < 3600) return `${Math.floor(diff / 60)}m ago`;
  if (diff < 86400) return `${Math.floor(diff / 3600)}h ago`;
  return `${Math.floor(diff / 86400)}d ago`;
};

/** "Expires in 2d" / "Expires today" / "Expired", plus whether it's urgent (< 2 days). */
const expiryInfo = (iso?: string | null): { label: string; urgent: boolean } | null => {
  if (!iso) return null;
  const ms = new Date(iso).getTime() - Date.now();
  if (Number.isNaN(ms)) return null;
  if (ms <= 0) return { label: "Expired", urgent: true };
  const days = Math.floor(ms / DAY_MS);
  return { label: days === 0 ? "Expires today" : `Expires in ${days}d`, urgent: ms < 2 * DAY_MS };
};

const LessonApproval = () => {
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const [approvals, setApprovals] = useState<ApprovalItemDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [filter, setFilter] = useState<FilterTab>("pending");
  const [query, setQuery] = useState("");
  const [reviewOpen, setReviewOpen] = useState(false);
  const [selectedApproval, setSelectedApproval] = useState<ApprovalItemDto | null>(null);
  const [actionLoading, setActionLoading] = useState(false);

  const fetchApprovals = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await lessonService.getPendingApprovals();
      const data = (res.data as any)?.data;
      setApprovals(data?.items ?? []);
    } catch (err) {
      setError("Approvals couldn't be loaded. Check your connection and try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void fetchApprovals();
  }, []);

  const counts = useMemo(
    () => ({
      pending: approvals.filter((a) => a.status === "Pending").length,
      approved: approvals.filter((a) => a.status === "Approved").length,
      rejected: approvals.filter((a) => a.status === "Rejected").length,
      all: approvals.length,
    }),
    [approvals]
  );

  // Pending: oldest first (waiting longest gets reviewed first). Others: newest first.
  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return approvals
      .filter((a) => (filter === "all" ? true : a.status.toLowerCase() === filter))
      .filter(
        (a) =>
          !q ||
          [a.requestedByName, a.requestedByEmail, a.lesson?.subjectName, a.lesson?.topicName, a.lesson?.subTopic, a.lesson?.subTopicName, a.lesson?.className]
            .join(" ")
            .toLowerCase()
            .includes(q)
      )
      .sort((a, b) => {
        const ta = new Date(a.createdAt).getTime();
        const tb = new Date(b.createdAt).getTime();
        return filter === "pending" ? ta - tb : tb - ta;
      });
  }, [approvals, filter, query]);

  const openReview = (approval: ApprovalItemDto) => {
    setSelectedApproval(approval);
    setReviewOpen(true);
  };

  const handleApprove = async (approvalId: string) => {
    setActionLoading(true);
    try {
      await lessonService.respondToApproval(approvalId, { approved: true });
      toast.success("Lesson approved and published");
      setReviewOpen(false);
      void fetchApprovals();
    } catch (err) {
      toast.error("The lesson couldn't be approved. Try again.");
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const handleReject = async (approvalId: string, reason: string) => {
    if (!reason.trim()) {
      toast.error("Add a reason before rejecting");
      return;
    }
    setActionLoading(true);
    try {
      await lessonService.respondToApproval(approvalId, { approved: false, rejectionReason: reason });
      toast.success("Rejection sent to the teacher");
      setReviewOpen(false);
      void fetchApprovals();
    } catch (err) {
      toast.error("The rejection couldn't be sent. Try again.");
      console.error(err);
    } finally {
      setActionLoading(false);
    }
  };

  const tiles: { key: FilterTab; label: string; hint: string; icon: typeof Clock; tone: string }[] = [
    { key: "pending", label: "Pending", hint: "Waiting for review", icon: Clock, tone: "text-amber-600 dark:text-amber-400" },
    { key: "approved", label: "Approved", hint: "Published to students", icon: CheckCircle2, tone: "text-emerald-600 dark:text-emerald-400" },
    { key: "rejected", label: "Rejected", hint: "Sent back to teacher", icon: XCircle, tone: "text-red-500 dark:text-red-400" },
    { key: "all", label: "All", hint: "Every submission", icon: FileText, tone: "text-chestnut" },
  ];

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        {/* ── Header ── */}
        <header className="flex items-center justify-between gap-3 bg-chestnut px-4 py-4 sm:px-6 sm:py-5 dark:bg-chestnut/20">
          <div className="flex min-w-0 items-center gap-3">
            <button type="button" onClick={openMobileNav} className="shrink-0 text-white lg:hidden" aria-label="Open navigation">
              <Menu className="h-5 w-5" />
            </button>
            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white lg:flex">
              <ShieldCheck className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-white">Lesson approval</h1>
              <p className="hidden truncate text-xs text-white/70 sm:block">
                Check each lesson teachers submit before students can see it.
              </p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => void fetchApprovals()}
            disabled={loading}
            className="shrink-0 border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          >
            <RefreshCw className={loading ? "animate-spin" : ""} /> Refresh
          </Button>
        </header>

        <div className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
          {/* ── Counts (also filters) ── */}
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
            {tiles.map((t) => {
              const active = filter === t.key;
              return (
                <button
                  key={t.key}
                  type="button"
                  onClick={() => setFilter(t.key)}
                  aria-pressed={active}
                  className={`rounded-xl border p-3 text-left transition-colors sm:p-4 ${
                    active ? "border-chestnut/40 bg-chestnut/5 ring-1 ring-chestnut/20" : "border-border bg-card hover:border-chestnut/25"
                  }`}
                >
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
                    <t.icon className={`h-3.5 w-3.5 ${t.tone}`} /> {t.label}
                  </span>
                  <span className="mt-1.5 block text-2xl font-semibold tabular-nums text-foreground">
                    {loading ? <span aria-hidden className="inline-block h-7 w-10 animate-pulse rounded-md bg-muted align-middle" /> : counts[t.key]}
                  </span>
                  <span className="mt-0.5 block text-[11px] text-muted-foreground">{t.hint}</span>
                </button>
              );
            })}
          </div>

          {/* ── Search ── */}
          <div className="relative">
            <Label htmlFor="approval-search" className="sr-only">
              Search submissions
            </Label>
            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <Input
              id="approval-search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by teacher, subject, topic or class"
              className="pr-9 pl-9"
              autoComplete="off"
            />
            {query && (
              <button
                type="button"
                onClick={() => setQuery("")}
                className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                aria-label="Clear search"
              >
                <X className="h-4 w-4" />
              </button>
            )}
          </div>

          {!loading && !error && (
            <p className="px-1 text-xs text-muted-foreground" aria-live="polite">
              {visible.length} {filter === "all" ? "" : filter} submission{visible.length === 1 ? "" : "s"}
              {query.trim() && ` matching "${query.trim()}"`}
              {filter === "pending" && visible.length > 1 && " · oldest first"}
            </p>
          )}

          {/* ── List ── */}
          {loading ? (
            <div className="space-y-3">
              {Array.from({ length: 3 }).map((_, i) => (
                <Card key={i} className="gap-3 p-5">
                  <Skeleton className="h-4 w-2/3" />
                  <Skeleton className="h-3 w-1/2" />
                  <Skeleton className="h-3 w-full" />
                </Card>
              ))}
            </div>
          ) : error ? (
            <Card className="items-center gap-3 px-6 py-12 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-destructive/10 text-destructive">
                <AlertCircle className="h-6 w-6" />
              </span>
              <p className="text-sm text-foreground">{error}</p>
              <Button size="sm" onClick={() => void fetchApprovals()}>
                Try again
              </Button>
            </Card>
          ) : visible.length === 0 ? (
            <Card className="items-center gap-2 px-6 py-14 text-center">
              <span className="flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
                <Inbox className="h-6 w-6" />
              </span>
              <p className="text-sm font-semibold text-foreground">
                {query.trim() ? "No submissions match" : filter === "pending" ? "All caught up" : `No ${filter === "all" ? "" : filter} submissions`}
              </p>
              <p className="text-xs text-muted-foreground">
                {query.trim()
                  ? "Try a different teacher, subject or class."
                  : filter === "pending"
                    ? "No lessons are waiting for your review."
                    : "Submissions in this group will appear here."}
              </p>
            </Card>
          ) : (
            <ul className="space-y-3">
              {visible.map((approval) => {
                const isPending = approval.status === "Pending";
                const expiry = isPending ? expiryInfo(approval.expiresAt) : null;
                const mediaCount = approval.lesson?.mediaCount ?? 0;
                return (
                  <li key={approval.id}>
                    <Card className="gap-0 py-0 transition-shadow hover:shadow-md">
                      <div className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
                        <div className="min-w-0 flex-1">
                          <div className="flex flex-wrap items-center gap-2">
                            <StatusBadge status={approval.status} />
                            {expiry && (
                              <span
                                className={`text-[11px] font-medium ${
                                  expiry.urgent ? "text-red-500 dark:text-red-400" : "text-muted-foreground"
                                }`}
                              >
                                {expiry.label}
                              </span>
                            )}
                          </div>
                          <h3 className="mt-2 truncate text-sm font-semibold text-foreground sm:text-base">{buildLessonTitle(approval)}</h3>
                          <p className="mt-1 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted-foreground">
                            <span className="font-medium text-foreground">{approval.requestedByName}</span>
                            <span className="inline-flex items-center gap-1">
                              <BookOpen className="h-3 w-3" /> {approval.lesson?.subjectName ?? "—"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <GraduationCap className="h-3 w-3" /> {approval.lesson?.className ?? "—"}
                            </span>
                            <span className="inline-flex items-center gap-1">
                              <Paperclip className="h-3 w-3" /> {mediaCount} file{mediaCount === 1 ? "" : "s"}
                            </span>
                          </p>
                          {approval.lesson?.aim && (
                            <p className="mt-2 line-clamp-2 text-xs text-muted-foreground">
                              <span className="font-semibold text-foreground">Aim: </span>
                              {approval.lesson.aim}
                            </p>
                          )}
                          {approval.status === "Rejected" && approval.rejectionReason && (
                            <p className="mt-2 line-clamp-1 text-xs text-red-600 dark:text-red-400">{approval.rejectionReason}</p>
                          )}
                        </div>

                        <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                          <span className="text-[11px] text-muted-foreground" title={new Date(approval.createdAt).toLocaleString()}>
                            Submitted {timeAgo(approval.createdAt)}
                          </span>
                          <Button size="sm" variant={isPending ? "default" : "outline"} onClick={() => openReview(approval)}>
                            {isPending ? "Review" : "View details"} <ChevronRight />
                          </Button>
                        </div>
                      </div>
                    </Card>
                  </li>
                );
              })}
            </ul>
          )}
        </div>
      </div>

      {/* Keyed by approval so each one opens fresh (no leftover reject form). */}
      {selectedApproval && (
        <LessonReviewModal
          key={selectedApproval.id}
          open={reviewOpen}
          onOpenChange={setReviewOpen}
          approval={selectedApproval}
          onApprove={handleApprove}
          onReject={handleReject}
          isLoading={actionLoading}
        />
      )}
    </div>
  );
};

export default LessonApproval;
