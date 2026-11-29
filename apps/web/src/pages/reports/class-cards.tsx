import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Hammer, Loader2, Printer, RefreshCw, Send } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Progress, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, toast } from "@bluethub/ui-kit";
import { useAuthContext } from "@/contexts/auth-context";
import { useReportCardFeature } from "@/hooks/useReportCardFeature";
import { getErrorMessage } from "@/utils/errors";
import { reportCardService, submitAllReadyCards, type BuildJobDto, type ClassCardListItemDto, type ReportCardStatus } from "@/services/report-card";
import { AccessDeniedCard, FeatureOffCard, FilterSelect, GENERATOR_ROLES, NoCalendarBanner, StatusBadge, useClassroomOptions, useCurrentTerms } from "./shared";

const STATUS_FILTERS: { value: "All" | ReportCardStatus; label: string }[] = [
  { value: "All", label: "All statuses" },
  { value: "NotBuilt", label: "Not built" },
  { value: "Draft", label: "Draft" },
  { value: "PendingApproval", label: "Pending approval" },
  { value: "Approved", label: "Approved" },
  { value: "Published", label: "Published" },
];

const ClassCardsPage = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user } = useAuthContext();
  const isGenerator = GENERATOR_ROLES.includes(user?.roleName ?? "");
  const { loading: featureLoading, enabled: featureEnabled } = useReportCardFeature();
  const { classrooms, loading: classroomsLoading } = useClassroomOptions(user);
  const { terms, hasCalendar, loading: termsLoading, currentTermId } = useCurrentTerms();

  const [classroomId, setClassroomId] = useState("");
  const [termId, setTermId] = useState("");
  const [statusFilter, setStatusFilter] = useState<"All" | ReportCardStatus>("All");

  // Default to the running term of the current academic session — teachers
  // can still switch terms manually afterwards.
  useEffect(() => {
    if (!termId && currentTermId) setTermId(currentTermId);
  }, [currentTermId]);

  const [cards, setCards] = useState<ClassCardListItemDto[]>([]);
  const [loadingCards, setLoadingCards] = useState(false);
  const [showPosition, setShowPosition] = useState(false);
  const [togglingPosition, setTogglingPosition] = useState(false);

  const [job, setJob] = useState<BuildJobDto | null>(null);
  const [building, setBuilding] = useState(false);
  const [submittingAll, setSubmittingAll] = useState(false);
  const elapsedRef = useRef(0);

  const scope = classroomId && termId ? { classroomId, termId } : null;

  const loadCards = () => {
    if (!scope) return;
    setLoadingCards(true);
    reportCardService
      .getClassCards(scope)
      .then((res) => {
        setCards(res.data.data);
        setShowPosition(res.data.data[0]?.showPosition ?? false);
      })
      .catch((err) => toast.error(getErrorMessage(err, "Failed to load class cards.")))
      .finally(() => setLoadingCards(false));
  };

  useEffect(() => {
    setCards([]);
    setJob(null);
    if (scope) loadCards();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, termId]);

  // Poll the build job — 2s while fresh, back off to 5s after 30s elapsed —
  // same gated-interval shape as question-bank/index.tsx, different cadence.
  useEffect(() => {
    if (!job || job.status === "Done" || job.status === "Failed") return;
    elapsedRef.current = 0;
    const tick = () => {
      elapsedRef.current += 1;
      reportCardService
        .getBuildJob(job.jobId)
        .then((res) => {
          setJob(res.data.data);
          if (res.data.data.status === "Done") loadCards();
        })
        .catch(() => undefined);
    };
    const interval = setInterval(tick, elapsedRef.current < 15 ? 2000 : 5000);
    return () => clearInterval(interval);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [job?.jobId, job?.status]);

  const handleBuild = async () => {
    if (!scope) return;
    setBuilding(true);
    try {
      const res = await reportCardService.buildClassCards(scope);
      setJob(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to start the build."));
    } finally {
      setBuilding(false);
    }
  };

  const handleTogglePosition = async (next: boolean) => {
    if (!scope) return;
    setShowPosition(next);
    setTogglingPosition(true);
    try {
      await reportCardService.setShowPosition(scope.classroomId, scope.termId, next);
      loadCards();
    } catch (err) {
      setShowPosition(!next);
      toast.error(getErrorMessage(err, "Failed to update position visibility."));
    } finally {
      setTogglingPosition(false);
    }
  };

  const filtered = useMemo(
    () => (statusFilter === "All" ? cards : cards.filter((c) => c.status === statusFilter)),
    [cards, statusFilter]
  );

  const noneGenerated = cards.length > 0 && cards.every((c) => c.subjectsGenerated === 0);

  const handleSubmitAll = async () => {
    const ready = cards.filter((c) => c.status === "Draft" && c.cardId && c.hasRemark);
    if (ready.length === 0) {
      toast.error("No draft cards with a remark are ready to submit.");
      return;
    }
    setSubmittingAll(true);
    try {
      const result = await submitAllReadyCards(ready.map((c) => ({ cardId: c.cardId as string, name: c.name })));
      toast.success(`Submitted ${result.succeeded} card${result.succeeded === 1 ? "" : "s"}.` + (result.failed > 0 ? ` ${result.failed} failed: ${result.failedNames.join(", ")}` : ""));
      loadCards();
    } finally {
      setSubmittingAll(false);
    }
  };

  if (!isGenerator) {
    return (
      <AccessDeniedCard
        title="Only admins and class/head teachers generate report cards"
        line="Ask a head teacher or admin if you need access to this page."
        backTo="/"
      />
    );
  }

  if (featureLoading) return null;
  if (featureEnabled === false) return <FeatureOffCard />;

  return (
    <div className="font-poppins w-full space-y-4 p-3 md:p-4">
      <h1 className="text-lg font-bold text-gray-900">Class Cards</h1>
      {!termsLoading && !hasCalendar && <NoCalendarBanner />}

      <Card>
        <CardContent className="grid gap-3 pt-6 sm:grid-cols-2">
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
        </CardContent>
      </Card>

      {!scope ? (
        <p className="text-sm text-muted-foreground">Pick a classroom and term to build or view cards.</p>
      ) : (
        <>
          {noneGenerated && (
            <p className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
              <AlertTriangle className="size-3.5" /> No subjects have generated results yet — set those up in Subject Scores before building.
            </p>
          )}

          <Card>
            <CardContent className="flex flex-wrap items-center justify-between gap-3 pt-6">
              <div className="flex items-center gap-2">
                <Button onClick={handleBuild} disabled={building || (!!job && job.status !== "Done" && job.status !== "Failed")} className="gap-2 bg-chestnut text-white hover:bg-chestnut/90">
                  {building ? <Loader2 className="size-3.5 animate-spin" /> : <Hammer className="size-3.5" />}
                  Build class cards
                </Button>
                {job && (
                  <div className="flex items-center gap-2">
                    {job.status === "Failed" ? (
                      <>
                        <span className="text-xs font-medium text-rose-600">{job.error ?? "Build failed."}</span>
                        <Button size="sm" variant="outline" onClick={handleBuild} className="gap-1.5">
                          <RefreshCw className="size-3.5" /> Retry
                        </Button>
                      </>
                    ) : job.status === "Done" ? (
                      <span className="text-xs font-medium text-emerald-700">Build complete ({job.total}/{job.total}).</span>
                    ) : (
                      <div className="flex w-40 items-center gap-2">
                        <Progress value={job.total > 0 ? (job.done / job.total) * 100 : 0} />
                        <span className="text-xs text-muted-foreground">{job.done}/{job.total}</span>
                      </div>
                    )}
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-sm">
                <Switch checked={showPosition} disabled={togglingPosition} onCheckedChange={handleTogglePosition} />
                Show class position on the cards
              </label>
            </CardContent>
          </Card>

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Students</CardTitle>
              <div className="flex items-center gap-2">
                <Select value={statusFilter} onValueChange={(v) => setStatusFilter(v as typeof statusFilter)}>
                  <SelectTrigger className="w-44"><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {STATUS_FILTERS.map((f) => (
                      <SelectItem key={f.value} value={f.value}>{f.label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Button size="sm" variant="outline" onClick={handleSubmitAll} disabled={submittingAll} className="gap-1.5">
                  {submittingAll ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                  Submit all ready
                </Button>
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!cards.length}
                  onClick={() =>
                    navigate(
                      `${location.pathname.replace(/\/class-cards\/?$/, "/class-print")}?classroomId=${classroomId}&termId=${termId}`
                    )
                  }
                  className="gap-1.5"
                >
                  <Printer className="size-3.5" /> Print class
                </Button>
              </div>
            </CardHeader>
            <CardContent>
              {loadingCards ? (
                <div className="flex justify-center py-10"><Loader2 className="size-6 animate-spin text-chestnut" /></div>
              ) : filtered.length === 0 ? (
                <p className="py-6 text-center text-sm text-muted-foreground">No students match this filter.</p>
              ) : (
                <div className="divide-y divide-border">
                  {filtered.map((c) => (
                    <button
                      key={c.studentId}
                      type="button"
                      disabled={!c.cardId}
                      onClick={() => c.cardId && navigate(`${location.pathname}/${c.cardId}`)}
                      className="flex w-full items-center justify-between gap-3 py-2.5 text-left disabled:cursor-not-allowed disabled:opacity-60"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-sm font-medium text-foreground">{c.name}</p>
                        <p className="text-xs text-muted-foreground">
                          {c.subjectsGenerated} subject{c.subjectsGenerated === 1 ? "" : "s"} generated
                          {c.subjectsPendingGrading > 0 && ` · ${c.subjectsPendingGrading} pending grading`}
                          {c.averageScore != null && ` · avg ${c.averageScore.toFixed(1)}%`}
                        </p>
                      </div>
                      <StatusBadge status={c.status} />
                    </button>
                  ))}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default ClassCardsPage;
