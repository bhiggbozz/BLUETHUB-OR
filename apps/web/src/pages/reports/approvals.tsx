import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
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
  toast,
} from "@bluethub/ui-kit";
import { CheckCheck, Loader2, Send } from "lucide-react";
import { useAuthContext } from "@/contexts/auth-context";
import { useReportCardFeature } from "@/hooks/useReportCardFeature";
import { getErrorMessage } from "@/utils/errors";
import { approveAllPending, reportCardService, type ClassCardListItemDto, type ReportCardType } from "@/services/report-card";
import { AccessDeniedCard, CardTypeToggle, FeatureOffCard, FilterSelect, NoCalendarBanner, StatusBadge, useClassroomOptions, useCurrentTerms } from "./shared";

const APPROVER_ROLES = ["HeadTeacher", "Administrator", "SuperAdministrator"];

const ApprovalsPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  // This page is mounted at .../reports/approvals; the card editor lives at
  // the sibling .../reports/class-cards/:cardId — swap the last segment.
  const cardEditorBase = location.pathname.replace(/\/approvals\/?$/, "/class-cards");
  const { user } = useAuthContext();
  const isApprover = APPROVER_ROLES.includes(user?.roleName ?? "");
  const { loading: featureLoading, enabled: featureEnabled } = useReportCardFeature();
  const { classrooms, loading: classroomsLoading } = useClassroomOptions(user);
  const { terms, hasCalendar, loading: termsLoading, currentTermId } = useCurrentTerms();

  const [classroomId, setClassroomId] = useState("");
  const [termId, setTermId] = useState("");
  const [cardType, setCardType] = useState<ReportCardType>("Term");

  // Default to the running term of the current academic session — approvers
  // can still switch terms manually afterwards.
  useEffect(() => {
    if (!termId && currentTermId) setTermId(currentTermId);
  }, [currentTermId]);

  const [cards, setCards] = useState<ClassCardListItemDto[]>([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [approvingAll, setApprovingAll] = useState(false);
  const [publishOpen, setPublishOpen] = useState(false);
  const [publishing, setPublishing] = useState(false);

  const scope = classroomId && termId ? { classroomId, termId, cardType } : null;

  const loadCards = () => {
    if (!scope) return;
    setLoadingCards(true);
    reportCardService
      .getClassCards(scope)
      .then((res) => setCards(res.data.data))
      .catch((err) => toast.error(getErrorMessage(err, "Failed to load cards.")))
      .finally(() => setLoadingCards(false));
  };

  useEffect(() => {
    setCards([]);
    if (scope) loadCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, termId, cardType]);

  const pending = useMemo(() => cards.filter((c) => c.status === "PendingApproval"), [cards]);
  const approvedCount = useMemo(() => cards.filter((c) => c.status === "Approved").length, [cards]);

  if (!isApprover) {
    return <AccessDeniedCard title="Only approvers can review report cards" line="Ask a head teacher or admin if you need access." backTo="/" />;
  }
  if (featureLoading) return null;
  if (featureEnabled === false) return <FeatureOffCard />;

  const handleApproveAll = async () => {
    if (pending.length === 0) return;
    setApprovingAll(true);
    try {
      const result = await approveAllPending(pending.map((c) => ({ cardId: c.cardId as string, name: c.name })));
      toast.success(`Approved ${result.succeeded} card${result.succeeded === 1 ? "" : "s"}.` + (result.failed > 0 ? ` ${result.failed} failed: ${result.failedNames.join(", ")}` : ""));
      loadCards();
    } finally {
      setApprovingAll(false);
    }
  };

  const handlePublish = async () => {
    if (!scope) return;
    setPublishing(true);
    try {
      await reportCardService.publishClass(scope.classroomId, scope.termId, scope.cardType);
      toast.success("Published.");
      setPublishOpen(false);
      loadCards();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to publish."));
    } finally {
      setPublishing(false);
    }
  };

  return (
    <div className="font-poppins w-full space-y-4 p-3 md:p-4">
      <h1 className="text-lg font-bold text-gray-900">Approvals</h1>
      {!termsLoading && !hasCalendar && <NoCalendarBanner />}

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-3">
          <FilterSelect
            label="Classroom"
            value={classroomId}
            onChange={setClassroomId}
            options={classrooms.map((c) => ({ id: c.classroomId, name: c.className }))}
            placeholder={classroomsLoading ? "Loading..." : "Select classroom"}
            disabled={classroomsLoading}
          />
          <FilterSelect
            label="Term"
            value={termId}
            onChange={setTermId}
            options={terms.map((t) => ({ id: t.id, name: t.name }))}
            placeholder={termsLoading ? "Loading..." : !hasCalendar ? "Set up the academic calendar first" : "Select term"}
            disabled={termsLoading || !hasCalendar}
          />
          <CardTypeToggle value={cardType} onChange={setCardType} />
        </CardContent>
      </Card>

      {scope && (
        <Card>
          <CardHeader className="flex-row items-center justify-between">
            <CardTitle>Pending approval ({pending.length})</CardTitle>
            <div className="flex gap-2">
              <Button size="sm" variant="outline" onClick={handleApproveAll} disabled={approvingAll || pending.length === 0} className="gap-1.5">
                {approvingAll ? <Loader2 className="size-3.5 animate-spin" /> : <CheckCheck className="size-3.5" />}
                Approve all pending
              </Button>
              <Button size="sm" onClick={() => setPublishOpen(true)} disabled={approvedCount === 0} className="gap-1.5 bg-chestnut text-white hover:bg-chestnut/90">
                <Send className="size-3.5" /> Publish ({approvedCount})
              </Button>
            </div>
          </CardHeader>
          <CardContent>
            {loadingCards ? (
              <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-chestnut" /></div>
            ) : pending.length === 0 ? (
              <p className="py-6 text-center text-sm text-muted-foreground">Nothing waiting for approval.</p>
            ) : (
              <div className="divide-y divide-border">
                {pending.map((c) => (
                  <button
                    key={c.studentId}
                    type="button"
                    onClick={() => c.cardId && navigate(`${cardEditorBase}/${c.cardId}`)}
                    className="flex w-full items-center justify-between gap-3 py-2.5 text-left"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                      <p className="text-xs text-muted-foreground">{c.averageScore != null ? `avg ${c.averageScore.toFixed(1)}%` : "—"}</p>
                    </div>
                    <StatusBadge status={c.status} />
                  </button>
                ))}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <AlertDialog open={publishOpen} onOpenChange={setPublishOpen}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Publish this class's {cardType === "CA" ? "CA report cards" : "report cards"}?</AlertDialogTitle>
            <AlertDialogDescription>
              Students and parents will see these cards. Publish {approvedCount} {cardType === "CA" ? "CA " : ""}card{approvedCount === 1 ? "" : "s"}? Cards not yet approved are untouched.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={publishing}>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={handlePublish} disabled={publishing}>
              {publishing && <Loader2 className="mr-1.5 size-3.5 animate-spin" />} Publish
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default ApprovalsPage;
