import { useEffect, useMemo, useState } from "react";
import { AlertTriangle, Eye, Loader2, Play, Plus, RefreshCw, Trash2 } from "lucide-react";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  Checkbox,
  Input,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  toast,
} from "@bluethub/ui-kit";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import { useReportCardFeature } from "@/hooks/useReportCardFeature";
import { getErrorMessage } from "@/utils/errors";
import {
  reportCardService,
  type ReportCardAttemptRule,
  type ReportCardItemType,
  type ReportCardMissedRule,
  type SaveSubjectItemInput,
  type SubjectCandidatesDto,
  type SubjectItemDto,
  type SubjectSheetDto,
} from "@/services/report-card";
import { FeatureOffCard, FilterSelect, GENERATOR_ROLES, NoCalendarBanner, useClassroomOptions, useClassroomSubjects, useCurrentTerms } from "./shared";

const MAX_ITEMS = 20;

type DraftItem = SaveSubjectItemInput & { key: string; effectiveWeight?: number };

const toDraft = (items: SubjectItemDto[]): DraftItem[] =>
  items
    .slice()
    .sort((a, b) => a.displayOrder - b.displayOrder)
    .map((i) => ({
      key: i.id,
      id: i.id,
      itemType: i.itemType,
      sourceId: i.sourceId,
      name: i.name,
      fixedWeight: i.fixedWeight,
      isExam: i.isExam,
      attemptRule: i.attemptRule ?? "First",
      effectiveWeight: i.effectiveWeight,
    }));

const SubjectScoresPage = () => {
  const { user } = useAuthContext();
  const isGenerator = GENERATOR_ROLES.includes(user?.roleName ?? "");
  const { loading: featureLoading, enabled: featureEnabled } = useReportCardFeature();
  const { classrooms, loading: classroomsLoading } = useClassroomOptions(user);
  const { terms, hasCalendar, loading: termsLoading, currentTermId } = useCurrentTerms();

  const [classroomId, setClassroomId] = useState("");
  const { subjects, loading: subjectsLoading } = useClassroomSubjects(classroomId || null);
  const [subjectId, setSubjectId] = useState("");
  const [termId, setTermId] = useState("");

  // A SubjectTeacher picks items/CA-Exam assessments only for the subject(s)
  // they're actually assigned to teach in this classroom — they choose which
  // assessment IDs feed into CA vs Exam for their own subject, same as a
  // HeadTeacher/ClassTeacher/admin would for any subject. Outside their own
  // subject they're view-only, same as everyone else.
  const mySubjectIds = useMemo(() => {
    const roleData = user?.roleData;
    if (isGenerator || !roleData || !isTeacherRoleData(roleData)) return null;
    return new Set(roleData.classrooms.find((c) => c.classroomId === classroomId)?.subjects.map((s) => s.subjectId) ?? []);
  }, [isGenerator, user, classroomId]);

  // A ClassTeacher's job here is to fill the gaps a SubjectTeacher hasn't
  // covered yet — once a subject already has items/assessments configured
  // (by its SubjectTeacher, or anyone else), the ClassTeacher shouldn't be
  // able to pick it and override that setup. HeadTeacher/Administrator are
  // exempt — they can still touch any subject.
  const isClassTeacher = user?.roleName === "ClassTeacher";
  const [configuredSubjectIds, setConfiguredSubjectIds] = useState<Set<string> | null>(null);

  useEffect(() => {
    if (!isClassTeacher || !classroomId || !termId || subjects.length === 0) {
      setConfiguredSubjectIds(null);
      return;
    }
    let cancelled = false;
    Promise.all(
      subjects.map((s) =>
        reportCardService
          .getSubjectItems({ classroomId, subjectId: s.subjectId, termId })
          .then((res) => (res.data.data.items.length > 0 ? s.subjectId : null))
          .catch(() => null)
      )
    ).then((configured) => {
      if (!cancelled) setConfiguredSubjectIds(new Set(configured.filter((id): id is string => !!id)));
    });
    return () => {
      cancelled = true;
    };
  }, [isClassTeacher, classroomId, termId, subjects]);

  const visibleSubjects = mySubjectIds
    ? subjects.filter((s) => mySubjectIds.has(s.subjectId))
    : isClassTeacher && configuredSubjectIds
      ? subjects.filter((s) => !configuredSubjectIds.has(s.subjectId))
      : subjects;

  const canEdit =
    (isGenerator && !(isClassTeacher && configuredSubjectIds?.has(subjectId))) ||
    (!!mySubjectIds && mySubjectIds.has(subjectId));

  // Default to the running term of the current academic session — teachers
  // can still switch terms manually afterwards.
  useEffect(() => {
    if (!termId && currentTermId) setTermId(currentTermId);
  }, [currentTermId]);

  const [candidates, setCandidates] = useState<SubjectCandidatesDto | null>(null);
  const [missedRule, setMissedRule] = useState<ReportCardMissedRule>("Skip");
  const [draftItems, setDraftItems] = useState<DraftItem[]>([]);
  const [loadingItems, setLoadingItems] = useState(false);
  const [savingItems, setSavingItems] = useState(false);

  const [sheet, setSheet] = useState<SubjectSheetDto | null>(null);
  const [sheetLoading, setSheetLoading] = useState(false);
  const [generating, setGenerating] = useState(false);

  const scope = classroomId && subjectId && termId ? { classroomId, subjectId, termId } : null;

  useEffect(() => {
    setSubjectId("");
  }, [classroomId]);

  const loadItemsAndCandidates = () => {
    if (!scope) return;
    setLoadingItems(true);
    Promise.all([reportCardService.getSubjectItems(scope), reportCardService.getSubjectCandidates(scope)])
      .then(([itemsRes, candidatesRes]) => {
        setMissedRule(itemsRes.data.data.missedRule);
        setDraftItems(toDraft(itemsRes.data.data.items));
        setCandidates(candidatesRes.data.data);
      })
      .catch((err) => toast.error(getErrorMessage(err, "Failed to load subject items.")))
      .finally(() => setLoadingItems(false));
  };

  /** Read-only viewers (SubjectTeacher) can't trigger Preview/Generate — show
   * whatever's already been generated and saved, if anything. */
  const loadSavedSheet = () => {
    if (!scope) return;
    setSheetLoading(true);
    reportCardService
      .getSubjectSheet(scope)
      .then((res) => setSheet(res.data.data))
      .catch(() => setSheet(null))
      .finally(() => setSheetLoading(false));
  };

  useEffect(() => {
    setSheet(null);
    setDraftItems([]);
    if (!scope) return;
    if (canEdit) loadItemsAndCandidates();
    else loadSavedSheet();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [classroomId, subjectId, termId]);

  const usedSourceIds = useMemo(() => new Set(draftItems.map((i) => i.sourceId).filter(Boolean)), [draftItems]);
  // Only this term's own quizzes/assessments can be picked as CA/Exam items —
  // a report card must be built from work actually done within its own term.
  const availableQuizzes = candidates?.quizzes.filter((c) => c.inTerm && !usedSourceIds.has(c.sourceId)) ?? [];
  const availableAssessments = candidates?.assessments.filter((c) => c.inTerm && !usedSourceIds.has(c.sourceId)) ?? [];

  const examCount = draftItems.filter((i) => i.isExam).length;
  const caItems = draftItems.filter((i) => !i.isExam);
  const fixedTotal = caItems.filter((i) => i.fixedWeight != null).reduce((sum, i) => sum + (i.fixedWeight ?? 0), 0);
  const hasShared = caItems.some((i) => i.fixedWeight == null);
  const weightsValid = fixedTotal <= 100 && (hasShared || caItems.length === 0 || fixedTotal === 100);

  const addItem = (itemType: ReportCardItemType, sourceId: string | null, name: string) => {
    if (draftItems.length >= MAX_ITEMS) {
      toast.error("A subject can have at most 20 items.");
      return;
    }
    setDraftItems((prev) => [
      ...prev,
      {
        key: `new-${Date.now()}-${Math.random()}`,
        id: null,
        itemType,
        sourceId,
        name,
        fixedWeight: null,
        isExam: false,
        attemptRule: itemType === "Manual" ? undefined : "First",
      },
    ]);
  };

  const [manualName, setManualName] = useState("");

  const updateItem = (key: string, patch: Partial<DraftItem>) =>
    setDraftItems((prev) => prev.map((i) => (i.key === key ? { ...i, ...patch } : i)));
  const removeItem = (key: string) => setDraftItems((prev) => prev.filter((i) => i.key !== key));

  const toggleExam = (key: string) =>
    setDraftItems((prev) => prev.map((i) => (i.key === key ? { ...i, isExam: !i.isExam, fixedWeight: null } : { ...i, isExam: false })));

  const handleSaveItems = async () => {
    if (!scope) return;
    if (!weightsValid) {
      toast.error("Fixed item weights can't exceed 100%, and must total exactly 100% unless something shares the rest.");
      return;
    }
    setSavingItems(true);
    try {
      const res = await reportCardService.saveSubjectItems({
        ...scope,
        missedRule,
        items: draftItems.map(({ key: _key, effectiveWeight: _ew, ...rest }) => rest),
      });
      setDraftItems(toDraft(res.data.data.items));
      toast.success("Items saved.");
      // This subject now counts as "configured" — drop it out of this
      // ClassTeacher's pickable list from here on (next render).
      if (isClassTeacher && res.data.data.items.length > 0) {
        setConfiguredSubjectIds((prev) => new Set(prev).add(subjectId));
      }
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save items."));
    } finally {
      setSavingItems(false);
    }
  };

  const handlePreview = async () => {
    if (!scope) return;
    setSheetLoading(true);
    try {
      const res = await reportCardService.previewSubjectSheet(scope);
      setSheet(res.data.data);
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to preview."));
    } finally {
      setSheetLoading(false);
    }
  };

  const handleGenerate = async () => {
    if (!scope) return;
    setGenerating(true);
    try {
      const res = await reportCardService.generateSubjectSheet(scope);
      setSheet(res.data.data);
      toast.success("Generated and saved.");
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to generate — a card may already be submitted for this class/term."));
    } finally {
      setGenerating(false);
    }
  };

  const handleScoreChange = async (itemId: string, studentId: string, value: string) => {
    const scorePercent = value.trim() === "" ? null : Number(value);
    if (scorePercent != null && Number.isNaN(scorePercent)) return;
    try {
      await reportCardService.setSubjectScore({ itemId, studentId, scorePercent });
      await handleGenerate();
    } catch (err) {
      toast.error(getErrorMessage(err, "Failed to save score."));
    }
  };

  if (featureLoading) return null;
  if (featureEnabled === false) return <FeatureOffCard />;

  return (
    <div className="font-poppins w-full space-y-4 p-3 md:p-4">
      <h1 className="text-lg font-bold text-gray-900">Subject Scores</h1>
      {!canEdit && subjectId && (
        <p className="text-xs text-muted-foreground">
          Viewing only — ask the subject teacher, a head teacher or admin to change scores or items for this subject.
        </p>
      )}
      {isClassTeacher && classroomId && termId && (
        <p className="text-xs text-muted-foreground">
          Only subjects without items set up yet are shown here — once a subject's items are saved (by its subject
          teacher or anyone else), it drops off this list so you don't override their setup.
        </p>
      )}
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
            label="Subject"
            value={subjectId}
            onChange={setSubjectId}
            options={visibleSubjects.map((s) => ({ id: s.subjectId, name: s.subjectName }))}
            placeholder={subjectsLoading ? "Loading..." : "Select subject"}
            disabled={!classroomId || subjectsLoading}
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
        <p className="text-sm text-muted-foreground">
          {canEdit ? "Pick a classroom, subject and term to set up items." : "Pick a classroom, subject and term to view scores."}
        </p>
      ) : (canEdit ? loadingItems : sheetLoading) ? (
        <div className="flex justify-center py-10">
          <Loader2 className="size-6 animate-spin text-chestnut" />
        </div>
      ) : (
        <>
          {canEdit && (
          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Items ({draftItems.length}/{MAX_ITEMS})</CardTitle>
              <Select value={missedRule} onValueChange={(v) => setMissedRule(v as ReportCardMissedRule)}>
                <SelectTrigger className="w-40">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="Skip">Missed: Skip</SelectItem>
                  <SelectItem value="Zero">Missed: Zero</SelectItem>
                </SelectContent>
              </Select>
            </CardHeader>
            <CardContent className="space-y-3">
              <p className="text-xs text-muted-foreground">
                {missedRule === "Skip"
                  ? "Skip: a student's CA is averaged over the items they actually took. (e.g. items 1-4, student missed item 3 — their CA is based on 1, 2 and 4 only.)"
                  : "Zero: a missed item counts as a 0 toward the student's CA. (e.g. items 1-4, student missed item 3 — item 3 scores 0.)"}
              </p>

              {draftItems.map((item) => (
                <div key={item.key} className="grid grid-cols-1 gap-2 rounded-xl border border-border p-3 sm:grid-cols-[1fr_auto_auto_auto_auto]">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-[10px] font-semibold uppercase text-muted-foreground">{item.itemType}</span>
                    <span className="truncate text-sm font-medium text-foreground">{item.name}</span>
                  </div>

                  {item.itemType !== "Manual" && (
                    <Select
                      value={item.attemptRule}
                      onValueChange={(v) => updateItem(item.key, { attemptRule: v as ReportCardAttemptRule })}
                    >
                      <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
                      <SelectContent>
                        <SelectItem value="First">First</SelectItem>
                        <SelectItem value="Highest">Highest</SelectItem>
                        <SelectItem value="Latest">Latest</SelectItem>
                      </SelectContent>
                    </Select>
                  )}

                  {!item.isExam && (
                    <div className="flex items-center gap-1.5">
                      <Input
                        type="number"
                        min={0.01}
                        max={100}
                        placeholder="Shared"
                        className="w-20"
                        value={item.fixedWeight ?? ""}
                        onChange={(e) => updateItem(item.key, { fixedWeight: e.target.value === "" ? null : Number(e.target.value) })}
                      />
                      <span className="text-xs text-muted-foreground">%{item.effectiveWeight != null && ` (${item.effectiveWeight.toFixed(1)}% now)`}</span>
                    </div>
                  )}

                  <label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Checkbox checked={item.isExam} onCheckedChange={() => toggleExam(item.key)} disabled={!item.isExam && examCount >= 1} />
                    Exam
                  </label>

                  <Button type="button" variant="ghost" size="icon" className="text-muted-foreground hover:text-rose-600" onClick={() => removeItem(item.key)}>
                    <Trash2 className="size-4" />
                  </Button>
                </div>
              ))}

              {!weightsValid && (
                <p className="flex items-center gap-1.5 text-xs text-rose-600">
                  <AlertTriangle className="size-3.5" /> Fixed weights total {fixedTotal}% — must be ≤100%, and exactly 100% unless another item shares the rest.
                </p>
              )}

              <div className="grid gap-2 border-t border-border pt-3 sm:grid-cols-3">
                <Select onValueChange={(v) => {
                  const c = availableQuizzes.find((q) => q.sourceId === v);
                  if (c) addItem("Quiz", c.sourceId, c.name);
                }} value="">
                  <SelectTrigger disabled={availableQuizzes.length === 0}><SelectValue placeholder="Add a quiz" /></SelectTrigger>
                  <SelectContent>
                    {availableQuizzes.map((q) => (
                      <SelectItem key={q.sourceId} value={q.sourceId}>{q.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <Select onValueChange={(v) => {
                  const c = availableAssessments.find((a) => a.sourceId === v);
                  if (c) addItem("Assessment", c.sourceId, c.name);
                }} value="">
                  <SelectTrigger disabled={availableAssessments.length === 0}><SelectValue placeholder="Add an assessment" /></SelectTrigger>
                  <SelectContent>
                    {availableAssessments.map((a) => (
                      <SelectItem key={a.sourceId} value={a.sourceId}>{a.name}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <div className="flex gap-2">
                  <Input value={manualName} onChange={(e) => setManualName(e.target.value)} placeholder="Manual item name" />
                  <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                      if (!manualName.trim()) return;
                      addItem("Manual", null, manualName.trim());
                      setManualName("");
                    }}
                  >
                    <Plus className="size-4" />
                  </Button>
                </div>
              </div>

              <div className="flex justify-end">
                <Button onClick={handleSaveItems} disabled={savingItems} className="gap-2 bg-chestnut text-white hover:bg-chestnut/90">
                  {savingItems && <Loader2 className="size-3.5 animate-spin" />}
                  Save items
                </Button>
              </div>
            </CardContent>
          </Card>
          )}

          <Card>
            <CardHeader className="flex-row items-center justify-between">
              <CardTitle>Results</CardTitle>
              {canEdit && (
                <div className="flex gap-2">
                  <Button type="button" variant="outline" size="sm" onClick={handlePreview} disabled={sheetLoading} className="gap-1.5">
                    {sheetLoading ? <Loader2 className="size-3.5 animate-spin" /> : <Eye className="size-3.5" />} Preview
                  </Button>
                  <Button type="button" size="sm" onClick={handleGenerate} disabled={generating} className="gap-1.5 bg-chestnut text-white hover:bg-chestnut/90">
                    {generating ? <Loader2 className="size-3.5 animate-spin" /> : <Play className="size-3.5" />} Generate
                  </Button>
                </div>
              )}
            </CardHeader>
            <CardContent>
              {!sheet ? (
                <p className="text-sm text-muted-foreground">
                  {canEdit ? "Preview or generate to see results." : "Scores haven't been generated for this subject yet."}
                </p>
              ) : (
                <div className="overflow-x-auto">
                  <Table>
                    <TableHeader>
                      <TableRow>
                        <TableHead>Student</TableHead>
                        {sheet.items.map((i) => (
                          <TableHead key={i.id}>{i.name}{i.isExam && " (Exam)"}</TableHead>
                        ))}
                        <TableHead>CA</TableHead>
                        <TableHead>Exam</TableHead>
                        <TableHead>Total</TableHead>
                        <TableHead>Grade</TableHead>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {sheet.students.map((s) => (
                        <TableRow key={s.studentId}>
                          <TableCell className="font-medium">{s.name}</TableCell>
                          {sheet.items.map((item) => {
                            const entry = s.entries.find((e) => e.itemId === item.id);
                            if (!entry || !entry.taken) {
                              return (
                                <TableCell key={item.id} className="text-muted-foreground">
                                  — <span className="text-[10px] uppercase">Missed</span>
                                </TableCell>
                              );
                            }
                            return (
                              <TableCell key={item.id}>
                                <div className="flex items-center gap-1">
                                  {canEdit ? (
                                    <Input
                                      type="number"
                                      min={0}
                                      max={100}
                                      defaultValue={entry.score ?? ""}
                                      className="h-7 w-16"
                                      onBlur={(e) => handleScoreChange(item.id, s.studentId, e.target.value)}
                                    />
                                  ) : (
                                    <span>{entry.score ?? "—"}</span>
                                  )}
                                  {entry.source === "Override" && <span title="Overridden" className="text-[10px] text-amber-600">*</span>}
                                  {entry.pendingGrading && (
                                    <AlertTriangle className="size-3 text-amber-500" aria-label="Waiting for manual grading" />
                                  )}
                                </div>
                              </TableCell>
                            );
                          })}
                          <TableCell>{s.caPercent.toFixed(1)}%</TableCell>
                          <TableCell>{s.examMissed ? "Absent" : `${s.examPercent.toFixed(1)}%`}</TableCell>
                          <TableCell className="font-semibold">{s.total.toFixed(1)}</TableCell>
                          <TableCell>{s.grade}</TableCell>
                        </TableRow>
                      ))}
                    </TableBody>
                  </Table>
                  {canEdit && !sheet.saved && (
                    <p className="mt-2 flex items-center gap-1.5 text-xs text-amber-700">
                      <RefreshCw className="size-3.5" /> This is a preview — nothing is saved until you click Generate.
                    </p>
                  )}
                </div>
              )}
            </CardContent>
          </Card>
        </>
      )}
    </div>
  );
};

export default SubjectScoresPage;
