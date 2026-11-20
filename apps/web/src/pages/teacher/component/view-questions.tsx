import { useNavigate, useOutletContext } from "react-router-dom";
import { useAuthContext } from "@/contexts/auth-context";
import { authService } from "@/services/auth";
import { schoolService } from "@/services/school";
import { questionService, type QuestionSummaryDto } from "@/services/question";
import {
  Badge,
  Button,
  Card,
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@bluethub/ui-kit";
import {
  ArrowLeft,
  BookOpen,
  Check,
  ChevronLeft,
  ChevronRight,
  Eye,
  Library,
  Loader2,
  Lock,
  Menu,
  Search,
  X,
} from "lucide-react";
import { useEffect, useRef, useState } from "react";
import toast from "react-hot-toast";

// ═══════════════════════════════════════════════════════════════════════════════
// Types
// ═══════════════════════════════════════════════════════════════════════════════

interface ApiItem {
  id: string;
  name: string;
}

interface TeacherAssignment {
  classroomId: string;
  className: string;
  subjectId: string;
  subjectName: string;
}

interface CurriculumTopic {
  id: string;
  name: string;
  subTopics: { id: string; name: string }[];
}

const ADMIN_ROLES = ["SuperAdministrator", "Administrator"];
const PAGE_SIZE = 30;
/** Select needs a non-empty value for "no filter". */
const ALL = "__all__";

// ═══════════════════════════════════════════════════════════════════════════════
// Difficulty (backend levels 1-4: Easy, Medium, Hard, Expert)
// ═══════════════════════════════════════════════════════════════════════════════
const DIFFICULTY = [
  null,
  { label: "Easy", cls: "bg-emerald-500" },
  { label: "Medium", cls: "bg-amber-400" },
  { label: "Hard", cls: "bg-orange-500" },
  { label: "Expert", cls: "bg-red-500" },
];

const Difficulty = ({ level }: { level: number }) => {
  const d = DIFFICULTY[level];
  if (!d) return <span className="text-xs text-muted-foreground">—</span>;
  return (
    <span className="inline-flex items-center gap-2" title={`${d.label} (${level} of 4)`}>
      <span className="flex gap-0.5" aria-hidden>
        {[1, 2, 3, 4].map((n) => (
          <span key={n} className={`h-2.5 w-1.5 rounded-sm ${n <= level ? d.cls : "bg-muted"}`} />
        ))}
      </span>
      <span className="text-xs text-foreground">{d.label}</span>
    </span>
  );
};

const formatDate = (value?: string) => {
  if (!value) return "—";
  const d = new Date(value);
  return Number.isNaN(d.getTime()) ? value : d.toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
};

// ═══════════════════════════════════════════════════════════════════════════════
// Main Component
// ═══════════════════════════════════════════════════════════════════════════════

const ViewQuestions = () => {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const isAdmin = ADMIN_ROLES.includes(user?.roleName ?? "");

  // ── Teacher context ───────────────────────────────────────────────────────
  const [classrooms, setClassrooms] = useState<ApiItem[]>([]);
  const [subjects, setSubjects] = useState<ApiItem[]>([]);
  const [selectedClassId, setSelectedClassId] = useState<string | undefined>();
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | undefined>();
  const [teacherAssignments, setTeacherAssignments] = useState<TeacherAssignment[]>([]);

  // ── Curriculum data ───────────────────────────────────────────────────────
  const [topics, setTopics] = useState<CurriculumTopic[]>([]);
  const [selectedTopicIds, setSelectedTopicIds] = useState<Set<string>>(new Set());
  const [selectedSubtopicIds, setSelectedSubtopicIds] = useState<Set<string>>(new Set());

  // ── Questions ─────────────────────────────────────────────────────────────
  const [questions, setQuestions] = useState<QuestionSummaryDto[]>([]);
  const [questionsLoading, setQuestionsLoading] = useState(false);
  const [questionsTotal, setQuestionsTotal] = useState(0);
  const [page, setPage] = useState(1);
  const [searchText, setSearchText] = useState("");
  // Debounced copy drives the request, so typing doesn't fire one per key.
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [selectedQuestion, setSelectedQuestion] = useState<QuestionSummaryDto | null>(null);
  // Admin-only question filter — ignored server-side for non-admins, so this
  // control is never rendered for teachers (see isAdmin below).
  const [adminOnly, setAdminOnly] = useState(false);

  const searchRef = useRef<HTMLInputElement>(null);

  const totalPages = Math.ceil(questionsTotal / PAGE_SIZE);
  const hasContext = !!selectedClassId && !!selectedSubjectId;

  useEffect(() => {
    const t = setTimeout(() => setDebouncedSearch(searchText.trim()), 300);
    return () => clearTimeout(t);
  }, [searchText]);

  // ── Load teacher assignments (non-admin) ──────────────────────────────────
  useEffect(() => {
    if (isAdmin || !user?.id) return;
    authService
      .getUserById(user.id)
      .then((res) => {
        const roleData = (res.data as any)?.data?.roleData;
        const roleClassrooms: any[] = roleData?.classrooms ?? [];
        const pairs: TeacherAssignment[] = [];
        const uniqueClassrooms = new Map<string, ApiItem>();
        for (const [index, c] of roleClassrooms.entries()) {
          if (!c?.classroomId) continue;
          const classroomName = String(c.className ?? `Classroom ${index + 1}`);
          uniqueClassrooms.set(c.classroomId, { id: c.classroomId, name: classroomName });
          for (const s of c.subjects ?? []) {
            if (!s?.subjectId || !s?.subjectName) continue;
            pairs.push({ classroomId: c.classroomId, className: classroomName, subjectId: s.subjectId, subjectName: s.subjectName });
          }
        }
        setTeacherAssignments(pairs);
        setClassrooms(Array.from(uniqueClassrooms.values()));
      })
      .catch(() => toast.error("Your classes couldn't be loaded"));
  }, [isAdmin, user?.id]);

  // ── Fetch classrooms for admin ────────────────────────────────────────────
  useEffect(() => {
    if (!isAdmin) return;
    schoolService
      .getAllClassRooms()
      .then((res) => {
        // Accept { classrooms: [...] } or a flat list.
        const payload = (res.data as any)?.data;
        const raw: any[] = Array.isArray(payload) ? payload : (payload?.classrooms ?? payload?.Classrooms ?? []);
        setClassrooms(raw.map((c) => ({ id: String(c.id ?? c.Id), name: String(c.name ?? c.Name ?? c.className ?? "") })).filter((c) => c.id));
      })
      .catch(() => toast.error("Classes couldn't be loaded"));
  }, [isAdmin]);

  // ── Fetch subjects when class changes (admin) ────────────────────────────
  useEffect(() => {
    if (!isAdmin || !selectedClassId) return;
    setSelectedSubjectId(undefined);
    setSubjects([]);
    schoolService
      .getSubjectsByClassroomId(selectedClassId)
      .then((res) => {
        const data = (res.data as any)?.data;
        const flat = [...(data?.majorSubjects ?? []), ...(data?.minorSubjects ?? [])];
        setSubjects(flat.map((s: any) => ({ id: String(s.subjectId ?? s.id), name: String(s.subjectName ?? s.subject ?? s.name) })));
      })
      .catch(() => toast.error("Subjects couldn't be loaded"));
  }, [isAdmin, selectedClassId]);

  // ── Filter subjects by class (teacher flow) ───────────────────────────────
  useEffect(() => {
    if (isAdmin || !selectedClassId) return;
    const classSubjects = teacherAssignments
      .filter((a) => a.classroomId === selectedClassId)
      .reduce<ApiItem[]>((acc, a) => {
        if (!acc.some((x) => x.id === a.subjectId)) acc.push({ id: a.subjectId, name: a.subjectName });
        return acc;
      }, []);
    setSubjects(classSubjects);
    if (!classSubjects.some((s) => s.id === selectedSubjectId)) setSelectedSubjectId(undefined);
  }, [isAdmin, selectedClassId, teacherAssignments, selectedSubjectId]);

  // ── Fetch curriculum topics when subject changes ──────────────────────────
  // Resets use the "bail out if already empty" form so they return the SAME
  // Set reference and don't re-trigger the questions fetch a second time.
  useEffect(() => {
    if (!selectedSubjectId) {
      setTopics([]);
      setSelectedTopicIds((prev) => (prev.size === 0 ? prev : new Set()));
      setSelectedSubtopicIds((prev) => (prev.size === 0 ? prev : new Set()));
      return;
    }
    schoolService
      .getSubjectCurriculum(selectedSubjectId, selectedClassId)
      .then((res) => {
        const raw = (res.data as any)?.data ?? (res.data as any)?.Data ?? {};
        const rawTopics: any[] = raw.Topics ?? raw.topics ?? [];
        setTopics(
          rawTopics.map((t: any) => ({
            id: String(t.Id ?? t.id ?? t.topicId),
            name: String(t.Name ?? t.name ?? t.topicName ?? ""),
            subTopics: (t.SubTopics ?? t.subTopics ?? []).map((s: any) => ({
              id: String(s.Id ?? s.id ?? s.subTopicId),
              name: String(s.Name ?? s.name ?? s.subTopicName ?? ""),
            })),
          }))
        );
        setSelectedTopicIds((prev) => (prev.size === 0 ? prev : new Set()));
        setSelectedSubtopicIds((prev) => (prev.size === 0 ? prev : new Set()));
      })
      .catch(() => toast.error("Topics couldn't be loaded"));
  }, [selectedSubjectId]);

  // ── Fetch questions when filters change ───────────────────────────────────
  useEffect(() => {
    if (!selectedClassId || !selectedSubjectId) return;
    const topicIds = Array.from(selectedTopicIds);
    const subtopicIds = Array.from(selectedSubtopicIds);
    setQuestionsLoading(true);
    questionService
      .getQuestionsByClassroom(selectedClassId, {
        page,
        pageSize: PAGE_SIZE,
        subjectId: selectedSubjectId,
        topicId: topicIds.length === 1 ? topicIds[0] : undefined,
        subTopicIds: subtopicIds.length > 0 ? subtopicIds : undefined,
        searchText: debouncedSearch || undefined,
        adminOnly: isAdmin && adminOnly ? true : undefined,
      })
      .then((res) => {
        const body = res.data as any;
        const data = body?.data;
        setQuestions(body?.questions ?? data?.questions ?? []);
        setQuestionsTotal(body?.totalCount ?? data?.totalCount ?? 0);
      })
      .catch(() => toast.error("Questions couldn't be loaded"))
      .finally(() => setQuestionsLoading(false));
  }, [selectedClassId, selectedSubjectId, selectedTopicIds, selectedSubtopicIds, page, debouncedSearch, isAdmin, adminOnly]);

  // Back to page 1 when the search text settles on something new.
  useEffect(() => setPage(1), [debouncedSearch]);

  // ── Helpers ───────────────────────────────────────────────────────────────
  const currentSubject = subjects.find((s) => s.id === selectedSubjectId);
  const currentClassName = classrooms.find((c) => c.id === selectedClassId)?.name;
  const selectedTopicId = selectedTopicIds.size === 1 ? Array.from(selectedTopicIds)[0] : undefined;
  const selectedTopic = topics.find((t) => t.id === selectedTopicId);
  const selectedSubtopicId = selectedSubtopicIds.size === 1 ? Array.from(selectedSubtopicIds)[0] : undefined;
  const hasFilters = !!selectedTopicId || !!selectedSubtopicId || !!searchText || adminOnly;

  const clearFilters = () => {
    setSelectedTopicIds(new Set());
    setSelectedSubtopicIds(new Set());
    setSearchText("");
    setAdminOnly(false);
    setPage(1);
  };

  const firstShown = (page - 1) * PAGE_SIZE + 1;
  const lastShown = Math.min(page * PAGE_SIZE, questionsTotal);

  // ── Render ────────────────────────────────────────────────────────────────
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
              <Library className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-white">Question bank</h1>
              <p className="hidden truncate text-xs text-white/70 sm:block">Browse saved questions by class, subject and topic.</p>
            </div>
          </div>
          <Button
            variant="outline"
            size="sm"
            onClick={() => (isAdmin ? navigate(-1) : navigate("/teacher/assessment"))}
            className="shrink-0 border-white/30 bg-white/10 text-white hover:bg-white/20 hover:text-white"
          >
            <ArrowLeft /> Back
          </Button>
        </header>

        <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
          {/* ── Filters ── */}
          <Card className="gap-4 p-4 sm:p-5">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
              <FilterField label="Class" required>
                <Select
                  value={selectedClassId ?? ""}
                  onValueChange={(v) => {
                    setSelectedClassId(v || undefined);
                    setSelectedSubjectId(undefined);
                    setSelectedTopicIds(new Set());
                    setSelectedSubtopicIds(new Set());
                    setPage(1);
                  }}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={classrooms.length ? "Choose a class" : "Loading classes…"} />
                  </SelectTrigger>
                  <SelectContent>
                    {classrooms.map((c) => (
                      <SelectItem key={c.id} value={c.id}>
                        {c.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Subject" required>
                <Select
                  value={selectedSubjectId ?? ""}
                  onValueChange={(v) => {
                    setSelectedSubjectId(v || undefined);
                    setSelectedTopicIds(new Set());
                    setSelectedSubtopicIds(new Set());
                    setPage(1);
                  }}
                  disabled={!selectedClassId}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={selectedClassId ? "Choose a subject" : "Choose a class first"} />
                  </SelectTrigger>
                  <SelectContent>
                    {subjects.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Topic">
                <Select
                  value={selectedTopicId ?? ALL}
                  onValueChange={(v) => {
                    setSelectedTopicIds(v === ALL ? new Set() : new Set([v]));
                    setSelectedSubtopicIds(new Set());
                    setPage(1);
                  }}
                  disabled={!selectedSubjectId}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={selectedSubjectId ? "All topics" : "Choose a subject first"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All topics</SelectItem>
                    {topics.map((t) => (
                      <SelectItem key={t.id} value={t.id}>
                        {t.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>

              <FilterField label="Sub-topic">
                <Select
                  value={selectedSubtopicId ?? ALL}
                  onValueChange={(v) => {
                    setSelectedSubtopicIds(v === ALL ? new Set() : new Set([v]));
                    setPage(1);
                  }}
                  disabled={!selectedTopic}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue placeholder={selectedTopic ? "All sub-topics" : "Choose a topic first"} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value={ALL}>All sub-topics</SelectItem>
                    {selectedTopic?.subTopics.map((st) => (
                      <SelectItem key={st.id} value={st.id}>
                        {st.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </FilterField>
            </div>

            {hasContext && (
              <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center">
                <div className="relative flex-1 sm:max-w-md">
                  <Label htmlFor="qb-search" className="sr-only">
                    Search questions
                  </Label>
                  <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                  <Input
                    id="qb-search"
                    ref={searchRef}
                    value={searchText}
                    onChange={(e) => setSearchText(e.target.value)}
                    placeholder="Search question text"
                    className="pr-9 pl-9"
                    autoComplete="off"
                  />
                  {searchText && (
                    <button
                      type="button"
                      onClick={() => {
                        setSearchText("");
                        searchRef.current?.focus();
                      }}
                      className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
                      aria-label="Clear search"
                    >
                      <X className="h-4 w-4" />
                    </button>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {isAdmin && (
                    <Button
                      variant={adminOnly ? "default" : "outline"}
                      size="sm"
                      aria-pressed={adminOnly}
                      onClick={() => {
                        setAdminOnly((v) => !v);
                        setPage(1);
                      }}
                    >
                      <Lock /> Admin-only questions
                    </Button>
                  )}
                  {hasFilters && (
                    <Button variant="ghost" size="sm" onClick={clearFilters}>
                      <X /> Clear filters
                    </Button>
                  )}
                </div>
              </div>
            )}
          </Card>

          {/* ── Results ── */}
          {!hasContext ? (
            <EmptyState
              title="Choose a class and subject"
              line="Their saved questions will show here. Add a topic or search to narrow them down."
            />
          ) : questionsLoading && questions.length === 0 ? (
            <Card className="gap-0 overflow-hidden py-0">
              {Array.from({ length: 6 }).map((_, i) => (
                <div key={i} className="flex items-center gap-3 border-b border-border px-4 py-3.5 last:border-0">
                  <Skeleton className="h-4 w-6" />
                  <Skeleton className="h-4 flex-1" />
                  <Skeleton className="h-4 w-24" />
                </div>
              ))}
            </Card>
          ) : questions.length === 0 ? (
            <EmptyState
              title={hasFilters ? "No questions match these filters" : "No questions saved yet"}
              line={
                hasFilters
                  ? "Try another topic or search, or clear the filters."
                  : `${currentSubject?.name ?? "This subject"}${currentClassName ? ` for ${currentClassName}` : ""} has no questions in the bank yet.`
              }
              action={
                hasFilters ? (
                  <Button size="sm" variant="outline" onClick={clearFilters}>
                    Clear filters
                  </Button>
                ) : undefined
              }
            />
          ) : (
            <>
              <div className="flex items-center justify-between px-1">
                <p className="text-xs text-muted-foreground" aria-live="polite">
                  {firstShown}–{lastShown} of {questionsTotal} question{questionsTotal === 1 ? "" : "s"}
                  {currentSubject && ` · ${currentSubject.name}${currentClassName ? `, ${currentClassName}` : ""}`}
                  {selectedTopic && ` · ${selectedTopic.name}`}
                </p>
                {questionsLoading && (
                  <span className="flex items-center gap-1.5 text-[11px] font-medium text-chestnut">
                    <Loader2 className="h-3 w-3 animate-spin" /> Updating…
                  </span>
                )}
              </div>

              <Card className={`gap-0 overflow-hidden py-0 transition-opacity ${questionsLoading ? "pointer-events-none opacity-50" : ""}`}>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="w-12 pl-4 text-[11px] font-semibold tracking-wider uppercase">#</TableHead>
                      <TableHead className="text-[11px] font-semibold tracking-wider uppercase">Question</TableHead>
                      <TableHead className="hidden text-[11px] font-semibold tracking-wider uppercase md:table-cell">Marks</TableHead>
                      <TableHead className="pr-4 text-[11px] font-semibold tracking-wider uppercase">Difficulty</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {questions.map((q, i) => (
                      <TableRow
                        key={q.id}
                        tabIndex={0}
                        onClick={() => setSelectedQuestion(q)}
                        onKeyDown={(e) => {
                          if (e.key === "Enter" || e.key === " ") {
                            e.preventDefault();
                            setSelectedQuestion(q);
                          }
                        }}
                        className="cursor-pointer focus-visible:bg-chestnut/5 focus-visible:outline-none"
                      >
                        <TableCell className="pl-4 font-mono text-xs text-muted-foreground">{firstShown + i}</TableCell>
                        <TableCell className="max-w-0 whitespace-normal">
                          <div className="flex items-center gap-3">
                            {(q.imageUrl || q.boardSnapshotUrl) && (
                              <img
                                src={q.imageUrl || q.boardSnapshotUrl || ""}
                                alt=""
                                loading="lazy"
                                className="h-10 w-10 shrink-0 rounded-lg border border-border bg-muted object-cover"
                              />
                            )}
                            <div className="min-w-0">
                              <p className="flex items-center gap-2 text-sm font-medium text-foreground">
                                <span className="line-clamp-1">{q.title || "Untitled question"}</span>
                                {q.isAdminOnly && (
                                  <Badge variant="outline" className="shrink-0 gap-1 text-[10px]">
                                    <Lock className="h-2.5 w-2.5" /> Admin only
                                  </Badge>
                                )}
                              </p>
                              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">
                                {[q.topicName || q.topic, q.subTopicName, q.questionTypeName].filter(Boolean).join(" · ") || "No topic"}
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden text-xs tabular-nums text-foreground md:table-cell">{q.marksAllocation}</TableCell>
                        <TableCell className="pr-4">
                          <Difficulty level={q.difficultyLevel} />
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>
              </Card>

              {totalPages > 1 && (
                <div className="flex items-center justify-center gap-2">
                  <Button variant="outline" size="icon-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1} aria-label="Previous page">
                    <ChevronLeft />
                  </Button>
                  <span className="px-2 text-xs tabular-nums text-muted-foreground">
                    Page {page} of {totalPages}
                  </span>
                  <Button
                    variant="outline"
                    size="icon-sm"
                    onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
                    disabled={page >= totalPages}
                    aria-label="Next page"
                  >
                    <ChevronRight />
                  </Button>
                </div>
              )}
            </>
          )}
        </div>
      </div>

      {/* ── Question detail ── */}
      <Dialog open={!!selectedQuestion} onOpenChange={(open) => !open && setSelectedQuestion(null)}>
        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-2xl">
          {selectedQuestion && (
            <>
              <DialogHeader>
                <div className="flex flex-wrap items-center gap-2">
                  {selectedQuestion.questionTypeName && <Badge variant="secondary">{selectedQuestion.questionTypeName}</Badge>}
                  {selectedQuestion.statusName && <Badge variant="outline">{selectedQuestion.statusName}</Badge>}
                  {selectedQuestion.isAdminOnly && (
                    <Badge variant="outline" className="gap-1">
                      <Lock className="h-3 w-3" /> Admin only
                    </Badge>
                  )}
                </div>
                <DialogTitle className="text-base leading-snug">{selectedQuestion.title || "Untitled question"}</DialogTitle>
                <DialogDescription className="text-xs">
                  {[selectedQuestion.subjectName ?? currentSubject?.name, selectedQuestion.topicName || selectedQuestion.topic, selectedQuestion.subTopicName]
                    .filter(Boolean)
                    .join(" · ")}
                </DialogDescription>
              </DialogHeader>

              {(selectedQuestion.imageUrl || selectedQuestion.boardSnapshotUrl) && (
                <figure className="overflow-hidden rounded-xl border border-border bg-muted/40">
                  <img
                    src={selectedQuestion.imageUrl || selectedQuestion.boardSnapshotUrl || ""}
                    alt={selectedQuestion.imageUrl ? "Question image" : "Board snapshot"}
                    className="mx-auto max-h-80 w-auto object-contain"
                  />
                  <figcaption className="border-t border-border px-3 py-1.5 text-[11px] text-muted-foreground">
                    {selectedQuestion.imageUrl ? "Attached image" : "Board snapshot"}
                  </figcaption>
                </figure>
              )}

              {/* Answer options, when the list includes them */}
              <section>
                <h3 className="mb-2 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Options</h3>
                {selectedQuestion.options && selectedQuestion.options.length > 0 ? (
                  <ul className="space-y-1.5">
                    {[...selectedQuestion.options]
                      .sort((a, b) => a.orderIndex - b.orderIndex)
                      .map((o) => (
                        <li
                          key={o.id}
                          className={`flex items-start gap-2.5 rounded-lg border px-3 py-2 text-sm ${
                            o.isCorrect ? "border-emerald-300 bg-emerald-50 dark:border-emerald-800 dark:bg-emerald-950/50" : "border-border"
                          }`}
                        >
                          <span className="font-semibold text-muted-foreground">{o.optionLabel}.</span>
                          <span className="flex-1 text-foreground">{o.optionText}</span>
                          {o.isCorrect && (
                            <span className="inline-flex shrink-0 items-center gap-1 text-[11px] font-semibold text-emerald-700 dark:text-emerald-400">
                              <Check className="h-3.5 w-3.5" /> Correct
                            </span>
                          )}
                        </li>
                      ))}
                  </ul>
                ) : (
                  <p className="rounded-lg border border-dashed border-border px-3 py-3 text-xs text-muted-foreground">
                    The question bank list doesn’t include answer options yet, so they can’t be shown here.
                  </p>
                )}
              </section>

              <dl className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                <Fact label="Difficulty">
                  <Difficulty level={selectedQuestion.difficultyLevel} />
                </Fact>
                <Fact label="Marks">{selectedQuestion.marksAllocation}</Fact>
                <Fact label="Added">{formatDate(selectedQuestion.creationDate)}</Fact>
                <Fact label="Media">
                  {[selectedQuestion.hasMedia && "Image", selectedQuestion.hasAudio && "Audio", selectedQuestion.hasBoardSession && "Board", selectedQuestion.isScanned && "Scanned"]
                    .filter(Boolean)
                    .join(", ") || "None"}
                </Fact>
              </dl>

              <div className="flex justify-end gap-2">
                <Button variant="outline" onClick={() => setSelectedQuestion(null)}>
                  Close
                </Button>
                {/* Teacher-only page; needs a topic, so it's offered when one is selected. */}
                {!isAdmin && selectedTopicId && (
                  <Button
                    onClick={() => {
                      setSelectedQuestion(null);
                      navigate(`/teacher/assessment/questionlist?subjectId=${selectedSubjectId}&topicId=${selectedTopicId}`);
                    }}
                  >
                    <Eye /> View topic list
                  </Button>
                )}
              </div>
            </>
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
};

function FilterField({ label, required, children }: { label: string; required?: boolean; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-semibold text-muted-foreground">
        {label} {required && <span className="text-destructive">*</span>}
      </Label>
      {children}
    </div>
  );
}

function Fact({ label, children }: { label: string; children: React.ReactNode }) {
  return (
    <div className="rounded-lg border border-border p-2.5">
      <dt className="text-[10px] font-semibold tracking-wider text-muted-foreground uppercase">{label}</dt>
      <dd className="mt-1 text-xs text-foreground">{children}</dd>
    </div>
  );
}

function EmptyState({ title, line, action }: { title: string; line: string; action?: React.ReactNode }) {
  return (
    <Card className="items-center gap-2 px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
        <BookOpen className="h-6 w-6" />
      </span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-xs text-muted-foreground">{line}</p>
      {action && <div className="mt-2">{action}</div>}
    </Card>
  );
}

export default ViewQuestions;
