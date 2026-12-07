import { useEffect, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { ArrowLeft, Loader2, Printer, Send } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Label,
  Textarea,
  toast,
} from "@bluethub/ui-kit";
import { useAuthContext } from "@/contexts/auth-context";
import { getErrorMessage } from "@/utils/errors";
import { reportCardService, type CardEditorDto, type SaveCardBehaviourInput } from "@/services/report-card";
import { GENERATOR_ROLES, StatusBadge } from "./shared";

const REMARK_MAX = 1000;
const COMMENT_MAX = 300;

const APPROVER_ROLES = ["HeadTeacher", "Administrator", "SuperAdministrator"];

const CardEditorPage = () => {
  const { cardId } = useParams<{ cardId: string }>();
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const isApprover = APPROVER_ROLES.includes(user?.roleName ?? "");
  /** Everyone else on the teacher/admin trees (chiefly SubjectTeacher) can
   * still open a card to look at it — just not edit remarks/ratings. */
  const isGenerator = GENERATOR_ROLES.includes(user?.roleName ?? "");

  const [card, setCard] = useState<CardEditorDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [remark, setRemark] = useState("");
  const [ratings, setRatings] = useState<Record<string, { rating: number | null; comment: string }>>({});
  /** Items currently showing a value pre-filled from the student's previous
   * card rather than typed this term — cleared the moment the teacher touches
   * that item. */
  const [carriedOverItems, setCarriedOverItems] = useState<Record<string, boolean>>({});
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const [approveOpen, setApproveOpen] = useState(false);
  const [approveRemark, setApproveRemark] = useState("");
  const [approving, setApproving] = useState(false);

  const [rejectOpen, setRejectOpen] = useState(false);
  const [rejectReason, setRejectReason] = useState("");
  const [rejecting, setRejecting] = useState(false);

  const load = () => {
    if (!cardId) return;
    setLoading(true);
    reportCardService
      .getCard(cardId)
      .then((res) => {
        const c = res.data.data;
        setCard(c);
        setRemark(c.classTeacherRemark ?? "");

        const prevByItem = new Map((c.previousTermBehaviour?.items ?? []).map((p) => [p.item, p]));
        const initialRatings: Record<string, { rating: number | null; comment: string }> = {};
        const carried: Record<string, boolean> = {};
        c.behaviour.forEach((b) => {
          if (b.rating != null) {
            initialRatings[b.item] = { rating: b.rating, comment: b.comment ?? "" };
            return;
          }
          const prev = prevByItem.get(b.item);
          if (prev?.rating != null) {
            initialRatings[b.item] = { rating: prev.rating, comment: prev.comment ?? "" };
            carried[b.item] = true;
          } else {
            initialRatings[b.item] = { rating: null, comment: "" };
          }
        });
        setRatings(initialRatings);
        setCarriedOverItems(carried);
      })
      .catch((err) => toast.error(getErrorMessage(err, "Failed to load this card.")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    load();
  }, [cardId]);

  if (loading) {
    return (
      <div className="flex justify-center py-20">
        <Loader2 className="size-8 animate-spin text-chestnut" />
      </div>
    );
  }
  if (!card) return null;

  const isCA = card.cardType === "CA";
  const isDraft = card.status === "Draft";
  const canSubmit = isDraft && (isCA || remark.trim().length > 0);

  const handleSave = async () => {
    setSaving(true);
    try {
      const behaviour: SaveCardBehaviourInput[] = card.behaviour.map((b) => ({
        itemName: b.item,
        rating: ratings[b.item]?.rating ?? null,
        comment: ratings[b.item]?.comment || null,
      }));
      await reportCardService.saveCard(card.cardId, { classTeacherRemark: remark, behaviour });
      toast.success("Saved.");
    } catch (err) {
      const status = (err as any)?.response?.status;
      if (status === 409) {
        toast.error("This card is no longer a draft — reloading.");
        load();
      } else {
        toast.error(getErrorMessage(err, "Failed to save."));
      }
    } finally {
      setSaving(false);
    }
  };

  const handleSubmit = async () => {
    setSubmitting(true);
    try {
      await reportCardService.submitCard(card.cardId);
      toast.success("Submitted for approval.");
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not submit this card."));
    } finally {
      setSubmitting(false);
    }
  };

  const handleApprove = async () => {
    setApproving(true);
    try {
      await reportCardService.approveCard(card.cardId, approveRemark.trim() ? { headTeacherRemark: approveRemark.trim() } : undefined);
      toast.success("Card approved.");
      setApproveOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not approve this card."));
    } finally {
      setApproving(false);
    }
  };

  const handleReject = async () => {
    if (!rejectReason.trim()) return;
    setRejecting(true);
    try {
      await reportCardService.rejectCard(card.cardId, { reason: rejectReason.trim() });
      toast.success("Card sent back to the class teacher.");
      setRejectOpen(false);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not reject this card."));
    } finally {
      setRejecting(false);
    }
  };

  return (
    <div className="font-poppins mx-auto w-full max-w-3xl space-y-4 p-3 md:p-4">
      <button onClick={() => navigate(-1)} className="flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
        <ArrowLeft className="size-4" /> Back
      </button>

      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-lg font-bold text-gray-900">{card.studentName}</h1>
          <p className="text-xs text-muted-foreground">{card.className} · {card.termName} · {card.sessionName}</p>
        </div>
        <div className="flex items-center gap-2">
          <StatusBadge status={card.status} />
          {(card.status === "Approved" || card.status === "Published") && (
            <Button type="button" size="sm" variant="outline" className="gap-1.5" onClick={() => navigate("print")}>
              <Printer className="size-3.5" /> Print
            </Button>
          )}
        </div>
      </div>

      {card.reviewNote && (
        <p className="rounded-lg bg-amber-50 px-3 py-2 text-sm text-amber-800">
          <span className="font-semibold">Sent back: </span>{card.reviewNote}
        </p>
      )}

      <Card>
        <CardHeader><CardTitle>Subjects</CardTitle></CardHeader>
        <CardContent className="space-y-1.5">
          {card.subjects.map((s) => (
            <div key={s.subject} className="flex items-center justify-between border-b border-border py-1.5 text-sm last:border-0">
              <span>{s.subject}{s.hasPendingGrading && <span className="ml-1.5 text-[10px] font-medium text-amber-600">waiting for grading</span>}</span>
              <span className="font-medium">
                {isCA ? s.caMarks.toFixed(1) : s.examMissed ? "Absent" : `${s.total.toFixed(1)} (${s.grade})`}
              </span>
            </div>
          ))}
          <div className="flex items-center justify-between pt-2 text-sm font-semibold">
            <span>{isCA ? "Average CA score" : "Average"}</span>
            <span>
              {card.averageScore != null ? `${card.averageScore.toFixed(1)}%` : "—"}
              {!isCA && card.showPosition && card.classPosition != null && ` · Position ${card.classPosition}/${card.classSize}`}
            </span>
          </div>
          <p className="text-xs text-muted-foreground">
            Attendance: {card.attendance.total === 0 ? "Not recorded" : `${card.attendance.present} of ${card.attendance.total}`}
          </p>
        </CardContent>
      </Card>

      {!isCA && (
        <Card>
          <CardHeader><CardTitle>Behaviour</CardTitle></CardHeader>
          <CardContent className="space-y-3">
            {card.behaviour.map((b) => {
              const row = ratings[b.item] ?? { rating: null, comment: "" };
              return (
                <div key={b.item} className="space-y-1.5 border-b border-border pb-3 last:border-0">
                  <Label className="text-sm">{b.item}</Label>
                  <div className="flex gap-1">
                    {Array.from({ length: card.ratingMax }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        disabled={!(isDraft && isGenerator)}
                        onClick={() => {
                          setRatings((prev) => ({ ...prev, [b.item]: { ...row, rating: row.rating === n ? null : n } }));
                          setCarriedOverItems((prev) => { const next = { ...prev }; delete next[b.item]; return next; });
                        }}
                        className={`flex size-7 items-center justify-center rounded-full border text-xs font-semibold transition-colors ${
                          row.rating != null && n <= row.rating ? "border-chestnut bg-chestnut text-white" : "border-border text-muted-foreground"
                        } disabled:cursor-not-allowed disabled:opacity-70`}
                      >
                        {n}
                      </button>
                    ))}
                  </div>
                  {carriedOverItems[b.item] && isDraft && isGenerator && (
                    <p className="text-[11px] italic text-muted-foreground">
                      Carried over from {card.previousTermBehaviour?.termName} — edit if this term is different.
                    </p>
                  )}
                  {isDraft && isGenerator ? (
                    <Textarea
                      value={row.comment}
                      maxLength={COMMENT_MAX}
                      placeholder="Comment (optional)"
                      onChange={(e) => {
                        setRatings((prev) => ({ ...prev, [b.item]: { ...row, comment: e.target.value } }));
                        setCarriedOverItems((prev) => { const next = { ...prev }; delete next[b.item]; return next; });
                      }}
                    />
                  ) : (
                    row.comment && <p className="text-sm text-muted-foreground">{row.comment}</p>
                  )}
                </div>
              );
            })}
          </CardContent>
        </Card>
      )}

      {!isCA && (
        <Card>
          <CardHeader><CardTitle>Class teacher's remark</CardTitle></CardHeader>
          <CardContent className="space-y-1.5">
            {isDraft && isGenerator ? (
              <>
                <Textarea value={remark} maxLength={REMARK_MAX} rows={4} onChange={(e) => setRemark(e.target.value)} placeholder="A hardworking pupil..." />
                <p className="text-right text-[11px] text-muted-foreground">{remark.length}/{REMARK_MAX}</p>
              </>
            ) : (
              <p className="text-sm text-foreground">{card.classTeacherRemark || "—"}</p>
            )}
          </CardContent>
        </Card>
      )}

      {!isCA && card.headTeacherRemark && (
        <Card>
          <CardHeader><CardTitle>Head teacher's remark</CardTitle></CardHeader>
          <CardContent><p className="text-sm text-foreground">{card.headTeacherRemark}</p></CardContent>
        </Card>
      )}

      {card.additionalInfo && (
        <Card>
          <CardHeader><CardTitle>Additional information</CardTitle></CardHeader>
          <CardContent>
            <p className="text-sm text-foreground">{card.additionalInfo}</p>
            <p className="mt-1 text-[11px] text-muted-foreground">Set school-wide in Report Card Settings — not editable per card.</p>
          </CardContent>
        </Card>
      )}

      {isDraft && isGenerator && (
        <div className="flex justify-end gap-2">
          {!isCA && (
            <Button variant="outline" onClick={handleSave} disabled={saving}>
              {saving && <Loader2 className="mr-1.5 size-3.5 animate-spin" />} Save
            </Button>
          )}
          <Button
            onClick={handleSubmit}
            disabled={!canSubmit || submitting}
            className="gap-2 bg-chestnut text-white hover:bg-chestnut/90"
            title={!canSubmit ? "Add a remark before submitting" : undefined}
          >
            {submitting ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />} Submit
          </Button>
        </div>
      )}

      {card.status === "PendingApproval" && isApprover && (
        <div className="flex justify-end gap-2">
          <Button variant="outline" className="text-rose-600 hover:text-rose-700" onClick={() => setRejectOpen(true)}>Reject</Button>
          <Button onClick={() => setApproveOpen(true)} className="bg-chestnut text-white hover:bg-chestnut/90">Approve</Button>
        </div>
      )}

      <AlertDialog open={approveOpen} onOpenChange={setApproveOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Approve this card?</AlertDialogTitle>
            <AlertDialogDescription>Optionally add a head teacher's remark. Once approved, no scores can be changed.</AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea value={approveRemark} maxLength={REMARK_MAX} onChange={(e) => setApproveRemark(e.target.value)} placeholder="Optional remark" />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={approving}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleApprove} disabled={approving}>
              {approving && <Loader2 className="mr-1.5 size-3.5 animate-spin" />} Approve
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <AlertDialog open={rejectOpen} onOpenChange={setRejectOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reject this card?</AlertDialogTitle>
            <AlertDialogDescription>It returns to Draft and the class teacher sees your reason.</AlertDialogDescription>
          </AlertDialogHeader>
          <Textarea value={rejectReason} maxLength={500} onChange={(e) => setRejectReason(e.target.value)} placeholder="Reason (required)" />
          <AlertDialogFooter>
            <AlertDialogCancel disabled={rejecting}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handleReject} disabled={rejecting || !rejectReason.trim()}>
              {rejecting && <Loader2 className="mr-1.5 size-3.5 animate-spin" />} Reject
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default CardEditorPage;
