import { useEffect, useMemo, useRef, useState } from "react";
import { useLocation, useNavigate } from "react-router-dom";
import { AlertTriangle, Hammer, Loader2, Printer, RefreshCw, Send } from "lucide-react";
import { Button, Card, CardContent, CardHeader, CardTitle, Progress, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch, toast } from "@bluethub/ui-kit";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import { useReportCardFeature } from "@/hooks/useReportCardFeature";
import { getErrorMessage } from "@/utils/errors";
import { reportCardService, submitAllReadyCards, type BuildJobDto, type ClassCardListItemDto, type ReportCardStatus, type ReportCardType } from "@/services/report-card";
import { CardTypeToggle, FeatureOffCard, FilterSelect, GENERATOR_ROLES, NoCalendarBanner, StatusBadge, useClassroomOptions, useCurrentTerms } from "./shared";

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
  /** Everyone else on the teacher/admin trees (chiefly SubjectTeacher) can
   * still look at cards for their classes — just not build/submit/toggle them. */
  const isGenerator = GENERATOR_ROLES.includes(user?.roleName ?? "");
  const { loading: featureLoading, enabled: featureEnabled } = useReportCardFeature();
  const { classrooms, loading: classroomsLoading } = useClassroomOptions(user);
  const { terms, hasCalendar, loading: termsLoading, currentTermId } = useCurrentTerms();

  const [classroomId, setClassroomId] = useState("");
  const [termId, setTermId] = useState("");
  const [cardType, setCardType] = useState<ReportCardType>("Term");
  const [statusFilter, setStatusFilter] = useState<"All" | ReportCardStatus>("All");

  // A SubjectTeacher can teach several subjects across several classrooms —
  // this page's classroom list has no subject dimension of its own (a class
  // card combines every subject), so a Subject picker here is purely a
  // navigation aid: pick a subject first to narrow the Classroom dropdown
  // down to just the classrooms they teach it in.
  const isSubjectTeacher = user?.roleName === "SubjectTeacher";
  const [subjectFilter, setSubjectFilter] = useState("");

  const mySubjects = useMemo(() => {
    const roleData = user?.roleData;
    if (!isSubjectTeacher || !roleData || !isTeacherRoleData(roleData)) return [];
    const byId = new Map<string, string>();
    roleData.classrooms.forEach((c) => c.subjects.forEach((s) => byId.set(s.subjectId, s.subjectName)));
    return Array.from(byId, ([subjectId, subjectName]) => ({ subjectId, subjectName }));
  }, [isSubjectTeacher, user]);

  const visibleClassrooms = useMemo(() => {
    if (!isSubjectTeacher || !subjectFilter) return classrooms;
    const roleData = user?.roleData;
    if (!roleData || !isTeacherRoleData(roleData)) return classrooms;
    const allowedIds = new Set(
      roleData.classrooms.filter((c) => c.subjects.some((s) => s.subjectId === subjectFilter)).map((c) => c.classroomId)
    );
    return classrooms.filter((c) => allowedIds.has(c.classroomId));
  }, [isSubjectTeacher, subjectFilter, classrooms, user]);

  // If the chosen subject no longer covers the previously-picked classroom,
  // clear it rather than silently keep showing cards outside the filter.
  useEffect(() => {
    if (classroomId && !visibleClassrooms.some((c) => c.classroomId === classroomId)) {
      setClassroomId("");
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visibleClassrooms]);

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

  const scope = classroomId && termId ? { classroomId, termId, cardType } : null;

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
  }, [classroomId, termId, cardType]);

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

  if (featureLoading) return null;
  if (featureEnabled === false) return <FeatureOffCard />;

  return (
    <div className="font-poppins w-full space-y-4 p-3 md:p-4">
      <h1 className="text-lg font-bold text-gray-900">Class Cards</h1>
      {!isGenerator && (
        <p className="text-xs text-muted-foreground">Viewing only — ask a head teacher or admin to build or submit cards.</p>
      )}
      {!termsLoading && !hasCalendar && <NoCalendarBanner />}

      <Card>
        <CardContent className={`grid gap-3 pt-6 ${isSubjectTeacher ? "sm:grid-cols-4" : "sm:grid-cols-3"}`}>
          {isSubjectTeacher && (
            <FilterSelect
              label="Subject"
              value={subjectFilter}
              onChange={setSubjectFilter}
              options={mySubjects.map((s) => ({ id: s.subjectId, name: s.subjectName }))}
              placeholder="Any subject"
              disabled={classroomsLoading}
            />
          )}
          <FilterSelect
            label="Classroom"
            value={classroomId}
            onChange={setClassroomId}
            options={visibleClassrooms.map((c) => ({ id: c.classroomId, name: c.className }))}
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

      {!scope ? (
        <p className="text-sm text-muted-foreground">Pick a classroom and term to build or view cards.</p>
      ) : (
        <>
          {noneGenerated && (
            <p className="flex items-center gap-1.5 rounded-lg bg-amber-50 px-3 py-2 text-xs font-medium text-amber-700">
              <AlertTriangle className="size-3.5" /> No subjects have generated results yet — set those up in Subject Scores before building.
            </p>
          )}

          {isGenerator && (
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

              {cardType === "Term" && (
                <label className="flex items-center gap-2 text-sm">
                  <Switch checked={showPosition} disabled={togglingPosition} onCheckedChange={handleTogglePosition} />
                  Show class position on the cards
                </label>
              )}
            </CardContent>
          </Card>
          )}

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
                {isGenerator && (
                  <Button size="sm" variant="outline" onClick={handleSubmitAll} disabled={submittingAll} className="gap-1.5">
                    {submittingAll ? <Loader2 className="size-3.5 animate-spin" /> : <Send className="size-3.5" />}
                    Submit all ready
                  </Button>
                )}
                <Button
                  size="sm"
                  variant="outline"
                  disabled={!cards.length}
                  onClick={() =>
                    navigate(
                      `${location.pathname.replace(/\/class-cards\/?$/, "/class-print")}?classroomId=${classroomId}&termId=${termId}&cardType=${cardType}`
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
