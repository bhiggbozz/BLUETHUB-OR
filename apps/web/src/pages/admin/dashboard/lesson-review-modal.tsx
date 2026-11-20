import { useEffect, useState } from "react";
import {
  AlertTriangle,
  BookOpen,
  CalendarClock,
  CheckCircle2,
  ExternalLink,
  FileCheck,
  FileText,
  GraduationCap,
  Layers,
  Loader2,
  Mail,
  Paperclip,
  Target,
  XCircle,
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
  Badge,
  Button,
  Label,
  Sheet,
  SheetContent,
  SheetDescription,
  SheetFooter,
  SheetHeader,
  SheetTitle,
  Skeleton,
  Textarea,
} from "@bluethub/ui-kit";
import { lessonService, type ApprovalItemDto, type LessonForClassResponse, type LessonMediaDto } from "@/services/lesson";

interface LessonReviewModalProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  approval: ApprovalItemDto;
  onApprove: (approvalId: string) => void;
  onReject: (approvalId: string, reason: string) => void;
  isLoading?: boolean;
}

const REJECTION_REASONS = [
  { id: "incomplete", label: "Incomplete content", icon: FileText },
  { id: "unclear", label: "Unclear objectives", icon: Target },
  { id: "curriculum", label: "Off-curriculum", icon: BookOpen },
  { id: "media", label: "Wrong media files", icon: FileCheck },
  { id: "quality", label: "Low content quality", icon: AlertTriangle },
  { id: "other", label: "Other reason", icon: Mail },
];

const FEEDBACK_MAX = 500;

export const buildLessonTitle = (approval: ApprovalItemDto): string => {
  const lesson = approval.lesson;
  if (!lesson) return "Lesson submission";
  const parts = [lesson.subjectName, lesson.topicName, lesson.subTopic ?? lesson.subTopicName]
    .map((v) => (typeof v === "string" ? v.trim() : ""))
    .filter(Boolean);
  return parts.length > 0 ? parts.join(" · ") : "Lesson submission";
};

export const formatDateTime = (iso?: string | null) =>
  iso
    ? new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" })
    : "—";

const formatSize = (bytes: number) =>
  bytes >= 1024 * 1024 ? `${(bytes / (1024 * 1024)).toFixed(1)} MB` : `${Math.max(1, Math.round(bytes / 1024))} KB`;

export function StatusBadge({ status }: { status: string }) {
  if (status === "Approved") return <Badge variant="success">Approved</Badge>;
  if (status === "Rejected") return <Badge variant="destructive">Rejected</Badge>;
  return <Badge variant="warning">Pending</Badge>;
}

/**
 * Review panel for one lesson submission. Pending: full details, the lesson's
 * actual media (loaded from the lesson itself), then approve (confirmed) or
 * reject (reason + feedback required). Approved/rejected: read-only record.
 */
const LessonReviewModal = ({ open, onOpenChange, approval, onApprove, onReject, isLoading = false }: LessonReviewModalProps) => {
  const isPending = approval.status === "Pending";
  const lesson = approval.lesson;
  const title = buildLessonTitle(approval);

  const [mode, setMode] = useState<"review" | "reject">("review");
  const [reason, setReason] = useState("");
  const [feedback, setFeedback] = useState("");
  const [confirmApprove, setConfirmApprove] = useState(false);

  // Full lesson (media URLs, schedule, approver). The approval list only
  // carries a summary, so the admin would otherwise approve unseen content.
  const [detail, setDetail] = useState<LessonForClassResponse | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState(false);

  useEffect(() => {
    if (!open || !lesson?.lessonId) return;
    let cancelled = false;
    setDetailLoading(true);
    setDetailError(false);
    lessonService
      .getLessonForClass(lesson.lessonId)
      .then((res) => {
        if (!cancelled) setDetail((res.data as any)?.data ?? null);
      })
      .catch(() => {
        if (!cancelled) setDetailError(true);
      })
      .finally(() => {
        if (!cancelled) setDetailLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [open, lesson?.lessonId]);

  const reasonLabel = REJECTION_REASONS.find((r) => r.id === reason)?.label ?? "";
  const canReject = !!reason && feedback.trim().length > 0 && !isLoading;

  const sendRejection = () => {
    if (!canReject) return;
    onReject(approval.id, `${reasonLabel}: ${feedback.trim()}`);
  };

  const media = [...(detail?.media ?? [])].sort((a, b) => a.displayOrder - b.displayOrder);
  const info = detail?.lesson;

  return (
    <>
      <Sheet open={open} onOpenChange={(o) => !isLoading && onOpenChange(o)}>
        <SheetContent className="w-full gap-0 overflow-hidden p-0 sm:max-w-xl">
          {/* ── Header ── */}
          <SheetHeader className="border-b border-border bg-chestnut/5 p-5 pr-12">
            <div className="flex items-center gap-2">
              <StatusBadge status={approval.status} />
              {isPending && approval.expiresAt && (
                <span className="text-[11px] text-muted-foreground">Expires {formatDateTime(approval.expiresAt)}</span>
              )}
            </div>
            <SheetTitle className="text-base leading-snug">{mode === "reject" ? `Reject: ${title}` : title}</SheetTitle>
            <SheetDescription className="text-xs">
              Submitted by {approval.requestedByName} · {formatDateTime(approval.createdAt)}
            </SheetDescription>
          </SheetHeader>

          <div className="flex-1 space-y-5 overflow-y-auto p-5">
            {mode === "review" ? (
              <>
                {/* Outcome (decided submissions) */}
                {approval.status === "Approved" && (
                  <Outcome tone="success" title="Approved">
                    {approval.respondedAt ? `on ${formatDateTime(approval.respondedAt)}` : "Decision date not recorded"}
                    {info?.approvedByName && ` by ${info.approvedByName}`}. Students can see this lesson.
                  </Outcome>
                )}
                {approval.status === "Rejected" && (
                  <Outcome tone="error" title={`Rejected${approval.respondedAt ? ` on ${formatDateTime(approval.respondedAt)}` : ""}`}>
                    {approval.rejectionReason?.trim() || "No reason was recorded. The teacher can resubmit after making corrections."}
                  </Outcome>
                )}

                {/* Teacher */}
                <section className="flex items-center gap-3 rounded-xl border border-border p-3">
                  <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-chestnut/10 text-xs font-semibold text-chestnut">
                    {approval.requestedByName
                      .split(" ")
                      .filter(Boolean)
                      .slice(0, 2)
                      .map((w) => w[0]?.toUpperCase())
                      .join("") || "T"}
                  </span>
                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-foreground">{approval.requestedByName}</p>
                    <p className="truncate text-xs text-muted-foreground">{approval.requestedByEmail}</p>
                  </div>
                </section>

                {/* Where the lesson sits */}
                <section className="grid grid-cols-2 gap-2">
                  <Fact icon={BookOpen} label="Subject" value={lesson?.subjectName} />
                  <Fact icon={GraduationCap} label="Class" value={lesson?.className} />
                  <Fact icon={Layers} label="Topic" value={lesson?.topicName} />
                  <Fact icon={Layers} label="Sub-topic" value={lesson?.subTopic ?? lesson?.subTopicName} />
                </section>

                {/* Schedule, when the lesson has one */}
                {info && (info.accessDate || info.durationMinutes) && (
                  <section className="flex items-start gap-3 rounded-xl border border-border p-3">
                    <CalendarClock className="mt-0.5 h-4 w-4 shrink-0 text-chestnut" />
                    <div className="text-xs">
                      <p className="font-semibold text-foreground">Student access</p>
                      <p className="mt-0.5 text-muted-foreground">
                        {info.accessDate ? `Opens ${info.accessDate}${info.accessTime ? ` at ${info.accessTime}` : ""}` : "Opens when approved"}
                        {info.durationMinutes ? ` · ${info.durationMinutes} min` : ""}
                      </p>
                    </div>
                  </section>
                )}

                {/* Aim + description */}
                <TextBlock icon={Target} title="Aim & objectives" text={lesson?.aim} />
                <TextBlock icon={FileCheck} title="Lesson description" text={lesson?.description} />

                {/* Media — the actual files the students will get */}
                <section>
                  <div className="mb-2 flex items-center justify-between">
                    <h3 className="flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                      <Paperclip className="h-3.5 w-3.5" /> Lesson media
                    </h3>
                    <span className="text-[11px] text-muted-foreground">
                      {lesson?.mediaCount ?? 0} file{(lesson?.mediaCount ?? 0) === 1 ? "" : "s"}
                    </span>
                  </div>
                  {detailLoading ? (
                    <div className="grid grid-cols-2 gap-2">
                      <Skeleton className="h-28 rounded-lg" />
                      <Skeleton className="h-28 rounded-lg" />
                    </div>
                  ) : detailError ? (
                    <p className="rounded-lg border border-amber-200 bg-amber-50 px-3 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
                      The lesson's files couldn't be loaded, so they can't be previewed here. Check them before approving.
                    </p>
                  ) : media.length === 0 ? (
                    <p className="rounded-lg border border-dashed border-border px-3 py-4 text-center text-xs text-muted-foreground">
                      No media attached to this lesson.
                    </p>
                  ) : (
                    <ul className="space-y-2">
                      {media.map((m) => (
                        <li key={m.id}>
                          <MediaPreview media={m} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              </>
            ) : (
              /* ── Reject form ── */
              <>
                <section>
                  <Label className="mb-2 block text-xs font-semibold">
                    Reason <span className="text-destructive">*</span>
                  </Label>
                  <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Rejection reason">
                    {REJECTION_REASONS.map((r) => {
                      const active = reason === r.id;
                      return (
                        <button
                          key={r.id}
                          type="button"
                          role="radio"
                          aria-checked={active}
                          onClick={() => setReason(r.id)}
                          className={`flex items-center gap-2 rounded-lg border px-3 py-2.5 text-left text-xs font-medium transition-colors ${
                            active ? "border-chestnut bg-chestnut/5 text-chestnut" : "border-border text-foreground hover:border-chestnut/30"
                          }`}
                        >
                          <r.icon className={`h-3.5 w-3.5 shrink-0 ${active ? "text-chestnut" : "text-muted-foreground"}`} />
                          {r.label}
                        </button>
                      );
                    })}
                  </div>
                </section>

                <section>
                  <Label htmlFor="reject-feedback" className="mb-2 block text-xs font-semibold">
                    Feedback to the teacher <span className="text-destructive">*</span>
                  </Label>
                  <Textarea
                    id="reject-feedback"
                    value={feedback}
                    onChange={(e) => setFeedback(e.target.value.slice(0, FEEDBACK_MAX))}
                    placeholder="What should the teacher change before resubmitting?"
                    rows={5}
                  />
                  <div className="mt-1.5 flex justify-between text-[11px] text-muted-foreground">
                    <span>The teacher sees this with the reason.</span>
                    <span className={feedback.length > FEEDBACK_MAX - 50 ? "text-destructive" : ""}>
                      {feedback.length}/{FEEDBACK_MAX}
                    </span>
                  </div>
                </section>

                {reason && feedback.trim() && (
                  <section className="rounded-lg border border-border bg-muted/40 p-3 text-xs">
                    <p className="font-semibold text-foreground">The teacher will see</p>
                    <p className="mt-1 text-muted-foreground">
                      {reasonLabel}: {feedback.trim()}
                    </p>
                  </section>
                )}
              </>
            )}
          </div>

          {/* ── Footer ── */}
          <SheetFooter className="border-t border-border p-4">
            {!isPending ? (
              <Button variant="outline" onClick={() => onOpenChange(false)}>
                Close
              </Button>
            ) : mode === "review" ? (
              <div className="flex gap-2">
                <Button variant="outline" className="flex-1 text-destructive hover:text-destructive" onClick={() => setMode("reject")} disabled={isLoading}>
                  <XCircle /> Reject
                </Button>
                <Button className="flex-1" onClick={() => setConfirmApprove(true)} disabled={isLoading}>
                  {isLoading ? <Loader2 className="animate-spin" /> : <CheckCircle2 />} Approve lesson
                </Button>
              </div>
            ) : (
              <div className="space-y-2">
                {!canReject && !isLoading && (
                  <p className="text-[11px] text-muted-foreground">Choose a reason and write feedback to send the rejection.</p>
                )}
                <div className="flex gap-2">
                  <Button variant="outline" className="flex-1" onClick={() => setMode("review")} disabled={isLoading}>
                    Back
                  </Button>
                  <Button variant="destructive" className="flex-1" onClick={sendRejection} disabled={!canReject}>
                    {isLoading ? <Loader2 className="animate-spin" /> : <XCircle />} Send rejection
                  </Button>
                </div>
              </div>
            )}
          </SheetFooter>
        </SheetContent>
      </Sheet>

      <AlertDialog open={confirmApprove} onOpenChange={setConfirmApprove}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve this lesson?</AlertDialogTitle>
            <AlertDialogDescription>
              {title} will be published to {lesson?.className ?? "the class"}
              {detail?.lesson?.accessDate ? ` and open to students on ${detail.lesson.accessDate}` : " straight away"}.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                setConfirmApprove(false);
                onApprove(approval.id);
              }}
            >
              Approve
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </>
  );
};

function Fact({ icon: Icon, label, value }: { icon: typeof BookOpen; label: string; value?: string | null }) {
  return (
    <div className="min-w-0 rounded-lg border border-border p-2.5">
      <p className="flex items-center gap-1.5 text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">
        <Icon className="h-3 w-3" /> {label}
      </p>
      <p className="mt-1 truncate text-xs font-medium text-foreground" title={value ?? undefined}>
        {value?.trim() || "—"}
      </p>
    </div>
  );
}

function TextBlock({ icon: Icon, title, text }: { icon: typeof Target; title: string; text?: string | null }) {
  return (
    <section>
      <h3 className="mb-1.5 flex items-center gap-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
        <Icon className="h-3.5 w-3.5" /> {title}
      </h3>
      {text?.trim() ? (
        <p className="text-sm leading-relaxed whitespace-pre-line text-foreground">{text}</p>
      ) : (
        <p className="text-xs text-muted-foreground italic">Not provided.</p>
      )}
    </section>
  );
}

function Outcome({ tone, title, children }: { tone: "success" | "error"; title: string; children: React.ReactNode }) {
  const cls =
    tone === "success"
      ? "border-emerald-200 bg-emerald-50 text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/60 dark:text-emerald-300"
      : "border-red-200 bg-red-50 text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300";
  const Icon = tone === "success" ? CheckCircle2 : AlertTriangle;
  return (
    <div className={`flex items-start gap-3 rounded-xl border p-3 ${cls}`}>
      <Icon className="mt-0.5 h-4 w-4 shrink-0" />
      <div className="text-xs">
        <p className="font-semibold">{title}</p>
        <p className="mt-0.5 opacity-90">{children}</p>
      </div>
    </div>
  );
}

/** Inline preview by type: image / video / audio play in place; anything else opens in a new tab. */
function MediaPreview({ media }: { media: LessonMediaDto }) {
  const kind = `${media.mediaType} ${media.fileExtension}`.toLowerCase();
  const name = media.originalFileName || media.fileName || "Media file";
  const url = media.cloudinaryUrl;
  const header = (
    <div className="flex items-center justify-between gap-2 px-3 py-2">
      <span className="min-w-0 truncate text-xs font-medium text-foreground" title={name}>
        {name}
      </span>
      <span className="flex shrink-0 items-center gap-2 text-[11px] text-muted-foreground">
        {media.fileSizeBytes > 0 && formatSize(media.fileSizeBytes)}
        {url && (
          <a href={url} target="_blank" rel="noreferrer noopener" className="inline-flex items-center gap-1 font-semibold text-chestnut hover:underline">
            Open <ExternalLink className="h-3 w-3" />
            <span className="sr-only">{name} in a new tab</span>
          </a>
        )}
      </span>
    </div>
  );

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      {url && /image|png|jpe?g|gif|webp|svg/.test(kind) && (
        <img src={url} alt={name} loading="lazy" className="max-h-56 w-full bg-muted object-contain" />
      )}
      {url && /video|mp4|webm|mov/.test(kind) && <video src={url} controls preload="metadata" className="max-h-56 w-full bg-black" />}
      {url && /audio|mp3|wav|m4a|ogg/.test(kind) && (
        <div className="px-3 pt-3">
          <audio src={url} controls preload="metadata" className="h-8 w-full" />
        </div>
      )}
      {header}
    </div>
  );
}

export default LessonReviewModal;
