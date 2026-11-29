import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import { performanceService, type StudentPerformanceDetailDto, type PerformanceAttemptDto } from "@/services/performance";
import { schoolService } from "@/services/school";
import { moduleService, type ModuleStudent } from "@/services/module";
import { quizService, type SubjectQuizPerformanceDto } from "@/services/quiz";
import { Loader2, ChevronDown, ChevronRight, Users, Target, ClipboardCheck, BarChart3, Search, CheckCircle2, XCircle, GraduationCap, Trophy, FileQuestion } from "lucide-react";
import { useEffect, useMemo, useRef, useState } from "react";
import { useSearchParams } from "react-router-dom";
import { FormSelect } from "@/component/shared/form-select";
import { cn } from "@/lib/utils";
import { TeacherPageHeader, tcSelect } from "../component/ui/primitives";

// ── Shared types ─────────────────────────────────────────────────────────────
interface SubjectInfo {
  subjectId: string;
  subjectName: string;
  subjectCategory: string;
}

interface ClassroomInfo {
  classroomId: string;
  className: string;
  subjects: SubjectInfo[];
}

// ── Topic view types ─────────────────────────────────────────────────────────
interface TopicPerformanceData {
  topicId: string;
  topicName: string;
  averageScorePercent: number | null;
  passRate: number | null;
  studentCount: number;
  totalAttempts: number;
  completedAttempts: number;
  loading: boolean;
}

// ── Student view helpers ─────────────────────────────────────────────────────
const normalizeStudent = (s: any): ModuleStudent => ({
  id: String(s?.id ?? s?.Id ?? ""),
  firstName: String(s?.firstName ?? s?.FirstName ?? ""),
  lastName: String(s?.lastName ?? s?.LastName ?? ""),
  userName: String(s?.userName ?? s?.UserName ?? ""),
  emailAddress: String(s?.emailAddress ?? s?.EmailAddress ?? ""),
  className: (() => {
    const c = s?.roleData?.classroom ?? s?.roleData?.Classroom ?? s?.roleData?.classrooms?.[0] ?? s?.roleData?.Classrooms?.[0] ?? null;
    return String(c?.className ?? c?.ClassName ?? c?.name ?? c?.Name ?? "");
  })(),
  subjectNames: (() => {
    const raw = s?.roleData?.majorSubjects ?? s?.roleData?.MinorSubjects ?? s?.roleData?.subjects ?? [];
    return (Array.isArray(raw) ? raw : []).map((sub: any) => sub.subjectName ?? sub.SubjectName ?? "").filter(Boolean).join(", ");
  })(),
  isActive: s?.isActive ?? s?.IsActive ?? true,
});

const ModuleQuiz = () => {
  const { user } = useAuthContext();
  const roleData = user?.roleData;
  const [searchParams] = useSearchParams();
  const view = searchParams.get("view");
  // Three real sidebar entries, three real views: Quiz (default, per-quiz
  // performance), Topic (per-topic drill-down), Student (per-student browsing).
  const activeView: "quiz" | "topic" | "student" =
    view === "student" ? "student" : view === "topic" ? "topic" : "quiz";

  const classrooms = useMemo<ClassroomInfo[]>(() => {
    if (!roleData || !isTeacherRoleData(roleData)) return [];
    return (roleData.classrooms ?? []).map((c) => ({
      classroomId: c.classroomId,
      className: c.className,
      subjects: (c.subjects ?? []).map((s) => ({
        subjectId: s.subjectId,
        subjectName: s.subjectName,
        subjectCategory: s.subjectCategory,
      })),
    }));
  }, [roleData]);

  // ── Shared ─────────────────────────────────────────────────────────────────
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>("");
  const [retryKey, setRetryKey] = useState(0);
  const fetchedClassrooms = useRef(new Set<string>());

  useEffect(() => {
    if (classrooms.length > 0 && !selectedClassroomId) {
      setSelectedClassroomId(classrooms[0].classroomId);
    }
  }, [classrooms]);

  const fmtScore = (val: number | null | undefined) => {
    if (val == null || isNaN(val)) return "---";
    return `${Math.round(val)}%`;
  };

  const scoreColor = (val: number | null | undefined) => {
    if (val == null) return "text-[var(--tc-subtle)]";
    return val >= 50 ? "text-green-600" : "text-red-600";
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // TOPIC VIEW
  // ═══════════════════════════════════════════════════════════════════════════
  const [fetchedSubjects, setFetchedSubjects] = useState<SubjectInfo[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>("");
  const [expandedTopicId, setExpandedTopicId] = useState<string | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [topicNames, setTopicNames] = useState<{ id: string; name: string }[]>([]);
  const [topicPerformance, setTopicPerformance] = useState<Record<string, TopicPerformanceData>>({});

  const availableSubjects = useMemo(() => {
    if (!selectedClassroomId) return [];
    const fromRoleData = classrooms.find((c) => c.classroomId === selectedClassroomId)?.subjects;
    if (fromRoleData && fromRoleData.length > 0) return fromRoleData;
    return fetchedSubjects;
  }, [classrooms, selectedClassroomId, fetchedSubjects]);

  useEffect(() => {
    if (!selectedClassroomId) return;
    const hasRoleDataSubjects = classrooms.find((c) => c.classroomId === selectedClassroomId)?.subjects?.length;
    if (hasRoleDataSubjects) return;
    if (fetchedClassrooms.current.has(selectedClassroomId)) return;
    fetchedClassrooms.current.add(selectedClassroomId);
    schoolService.getSubjectsByClassroomId(selectedClassroomId)
      .then((res) => {
        const obj = (res.data as any)?.data ?? {};
        const major: any[] = obj.majorSubjects ?? obj.MajorSubjects ?? [];
        const minor: any[] = obj.minorSubjects ?? obj.MinorSubjects ?? [];
        const all = [...major, ...minor];
        const mapped: SubjectInfo[] = all.map((s: any) => ({
          subjectId: String(s.id ?? s.subjectId ?? ""),
          subjectName: String(s.subject ?? s.subjectName ?? s.name ?? ""),
          subjectCategory: String(s.category ?? s.subjectCategory ?? ""),
        }));
        setFetchedSubjects(mapped);
      })
      .catch(() => setFetchedSubjects([]));
  }, [selectedClassroomId, classrooms]);

  useEffect(() => {
    if (availableSubjects.length > 0 && !availableSubjects.some((s) => s.subjectId === selectedSubjectId)) {
      setSelectedSubjectId(availableSubjects[0].subjectId);
    }
  }, [availableSubjects, selectedSubjectId]);

  useEffect(() => {
    if (activeView !== "topic") return;
    if (!selectedSubjectId || !selectedClassroomId) return;
    setLoading(true);
    setError("");

    const timeout = setTimeout(() => {
      setLoading(false);
      setError("Request timed out. Please check your connection and try again.");
    }, 20000);

    Promise.all([
      schoolService.getSubjectCurriculum(selectedSubjectId, selectedClassroomId),
      performanceService.getSubjectTopicPerformance(selectedSubjectId, selectedClassroomId),
    ])
      .then(([curriculumRes, perfRes]) => {
        const curriculum = (curriculumRes.data as any)?.data ?? {};
        const rawTopics: any[] = curriculum.topics ?? curriculum.Topics ?? [];
        setTopicNames(rawTopics.map((t: any) => ({
          id: String(t.id ?? t.Id ?? t.topicId ?? ""),
          name: String(t.name ?? t.Name ?? t.topicName ?? ""),
        })));

        const perfTopics: any[] = perfRes.data.data ?? [];
        const perf: Record<string, TopicPerformanceData> = {};
        for (const t of perfTopics) {
          perf[t.topicId ?? ""] = {
            topicId: t.topicId ?? "",
            topicName: t.topicName ?? "",
            averageScorePercent: t.averageScorePercent ?? t.averageScore ?? null,
            passRate: t.passRate ?? null,
            studentCount: t.studentCount ?? 0,
            totalAttempts: t.totalAttempts ?? 0,
            completedAttempts: t.completedAttempts ?? 0,
            loading: false,
          };
        }
        setTopicPerformance(perf);
        setExpandedTopicId(null);
      })
      .catch((e) => { console.warn("load failed", e); setTopicNames([]); setTopicPerformance({}); })
      .finally(() => { clearTimeout(timeout); setLoading(false); });
  }, [activeView, selectedSubjectId, selectedClassroomId, retryKey]);

  const fetchTopicDetail = (topicId: string) => {
    if (!selectedSubjectId || !selectedClassroomId) return;
    setExpandedTopicId(topicId);
    if (topicPerformance[topicId]) return;
    setTopicPerformance((prev) => ({ ...prev, [topicId]: { topicId, topicName: "", averageScorePercent: null, passRate: null, studentCount: 0, totalAttempts: 0, completedAttempts: 0, loading: true } }));
    performanceService.getSubjectTopicPerformance(selectedSubjectId, selectedClassroomId)
      .then((res) => {
        const perfTopics: any[] = res.data.data ?? [];
        const t = perfTopics.find((p: any) => p.topicId === topicId);
        if (!t) return;
        setTopicPerformance((prev) => ({
          ...prev,
          [topicId]: {
            topicId: t.topicId ?? "",
            topicName: t.topicName ?? "",
            averageScorePercent: t.averageScorePercent ?? t.averageScore ?? null,
            passRate: t.passRate ?? null,
            studentCount: t.studentCount ?? 0,
            totalAttempts: t.totalAttempts ?? 0,
            completedAttempts: t.completedAttempts ?? 0,
            loading: false,
          },
        }));
      })
      .catch(() => { setTopicPerformance((prev) => ({ ...prev, [topicId]: { ...prev[topicId], loading: false } })); });
  };

  // ═══════════════════════════════════════════════════════════════════════════
  // STUDENT VIEW
  // ═══════════════════════════════════════════════════════════════════════════
  const [students, setStudents] = useState<ModuleStudent[]>([]);
  const [studentPerformanceRecords, setStudentPerformanceRecords] = useState<Map<string, StudentPerformanceDetailDto>>(new Map());
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [expandedStudentId, setExpandedStudentId] = useState<string | null>(null);

  useEffect(() => {
    if (view !== "student") return;
    if (!selectedClassroomId) return;
    setLoadingStudents(true);
    moduleService.getTeacherStudents()
      .then((res) => {
        const all: ModuleStudent[] = ((res.data as any)?.data ?? []).map(normalizeStudent);
        setStudents(all.filter((s) => s.className === classrooms.find((c) => c.classroomId === selectedClassroomId)?.className));
      })
      .catch(() => setStudents([]))
      .finally(() => setLoadingStudents(false));
  }, [view, selectedClassroomId]);

  const fetchStudentPerformance = async (studentId: string) => {
    if (studentPerformanceRecords.has(studentId)) {
      setExpandedStudentId(expandedStudentId === studentId ? null : studentId);
      return;
    }
    try {
      const res = await performanceService.getStudentQuizPerformance(studentId);
      const data = (res.data as any)?.data as StudentPerformanceDetailDto | undefined;
      setStudentPerformanceRecords((prev) => new Map(prev).set(studentId, data ?? {} as StudentPerformanceDetailDto));
      setExpandedStudentId(studentId);
    } catch {
      setStudentPerformanceRecords((prev) => new Map(prev).set(studentId, {} as StudentPerformanceDetailDto));
      setExpandedStudentId(studentId);
    }
  };

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      [s.firstName, s.lastName, s.userName, s.emailAddress].join(" ").toLowerCase().includes(q)
    );
  }, [students, studentSearch]);

  // ═══════════════════════════════════════════════════════════════════════════
  // QUIZ VIEW — flat per-quiz performance, distinct from the per-topic
  // drill-down in Topic view.
  // ═══════════════════════════════════════════════════════════════════════════
  const [quizPerformance, setQuizPerformance] = useState<SubjectQuizPerformanceDto[]>([]);
  const [loadingQuizzes, setLoadingQuizzes] = useState(false);
  const [quizError, setQuizError] = useState("");

  // A primitive, not the whole `classrooms` array — `classrooms` is a
  // useMemo keyed on `roleData`, which gets a fresh object reference every
  // time the user is re-hydrated (login, then again post-hydrate, possible
  // refreshUser calls...). Depending on the array itself re-fires this
  // effect — and re-hits the API — on every one of those, not just on an
  // actual class change.
  const selectedClassName = useMemo(
    () => classrooms.find((c) => c.classroomId === selectedClassroomId)?.className,
    [classrooms, selectedClassroomId],
  );

  useEffect(() => {
    if (activeView !== "quiz") return;
    if (!selectedSubjectId || !selectedClassroomId) return;
    setLoadingQuizzes(true);
    setQuizError("");
    quizService
      .getSubjectQuizPerformance(selectedSubjectId)
      .then((res) => {
        const all = res.data?.data ?? [];
        setQuizPerformance(selectedClassName ? all.filter((q) => q.classroomName === selectedClassName) : all);
      })
      .catch(() => {
        setQuizPerformance([]);
        setQuizError("Failed to load quiz performance.");
      })
      .finally(() => setLoadingQuizzes(false));
  }, [activeView, selectedSubjectId, selectedClassroomId, selectedClassName]);

  // ── Render ────────────────────────────────────────────────────────────────
  const isStudentView = activeView === "student";

  const viewMeta = {
    quiz: { title: "Quiz performance", description: "How each lesson quiz went for the class and subject you pick." },
    topic: { title: "Topic performance", description: "Average scores and pass rates topic by topic. Open a topic for the detail." },
    student: { title: "Student performance", description: "Pick a student to see their quiz average, best score and recent attempts." },
  }[activeView];

  return (
    <div>
      <TeacherPageHeader eyebrow="My classroom" title={viewMeta.title} description={viewMeta.description} icon={activeView === "student" ? GraduationCap : activeView === "topic" ? BarChart3 : FileQuestion} />
      <div className="space-y-5">
        <div className="tc-card grid gap-4 p-4 sm:grid-cols-2 sm:p-5">
          <div>
            <label className="tc-eyebrow">Class</label>
            <FormSelect
              value={selectedClassroomId}
              onValueChange={(v) => {
                setSelectedClassroomId(v);
                setSelectedSubjectId("");
              }}
              placeholder="Select classroom"
              aria-label="Class"
              options={classrooms.map((c) => ({ value: String(c.classroomId), label: c.className }))}
              className={cn("mt-1.5", tcSelect)}
            />
          </div>
          {!isStudentView && (
            <div>
              <label className="tc-eyebrow">Subject</label>
              <FormSelect
                value={selectedSubjectId}
                onValueChange={setSelectedSubjectId}
                placeholder="Select subject"
                aria-label="Subject"
                options={availableSubjects.map((s) => ({ value: String(s.subjectId), label: s.subjectName }))}
                className={cn("mt-1.5", tcSelect)}
              />
            </div>
          )}
        </div>

        {activeView === "student" ? (
          // ══════════════════════════════════════════════════════════════════
          // STUDENT VIEW
          // ══════════════════════════════════════════════════════════════════
          <>
            {loadingStudents && (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--tc-brand)]" />
                <span className="text-sm text-[var(--tc-subtle)]">Loading students...</span>
              </div>
            )}

            {!loadingStudents && (
              <div className="tc-card overflow-hidden">
                {/* Search */}
                <div className="p-4 sm:p-5 border-b border-[var(--tc-line)]">
                  <div className="relative">
                    <Search className="absolute left-3.5 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--tc-subtle)]" />
                    <input
                      type="text"
                      placeholder="Search students..."
                      value={studentSearch}
                      onChange={(e) => setStudentSearch(e.target.value)}
                      className="w-full pl-10 pr-4 py-2.5 text-sm border border-[var(--tc-line-strong)] rounded-xl focus:outline-none focus:ring-2 focus:ring-[var(--tc-brand)]/20 focus:border-transparent"
                    />
                  </div>
                </div>

                {/* Student count */}
                <div className="px-4 sm:px-5 py-2.5 bg-[var(--tc-sunken)]/50 border-b border-[var(--tc-line)]">
                  <p className="text-xs text-[var(--tc-subtle)]">
                    <span className="font-medium text-[var(--tc-brand)]">{filteredStudents.length}</span> student{filteredStudents.length !== 1 ? "s" : ""}
                    {studentSearch && ` matching "${studentSearch}"`}
                  </p>
                </div>

                {/* Student list */}
                <div className="divide-y divide-[var(--tc-line)]">
                  {filteredStudents.length === 0 && (
                    <div className="py-16 text-center">
                      <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-[var(--tc-brand-softer)] flex items-center justify-center">
                        <GraduationCap className="w-6 h-6 text-[var(--tc-subtle)]" />
                      </div>
                      <p className="text-sm text-[var(--tc-subtle)] font-medium">No students found in this class.</p>
                    </div>
                  )}
                  {filteredStudents.map((student) => {
                    const isOpen = expandedStudentId === student.id;
                    const record = studentPerformanceRecords.get(student.id);
                    const avgScore = record?.averageScorePercent ?? null;
                    const bestScore = record?.bestScorePercent ?? null;
                    const passRate = record?.passRate ?? null;
                    const recentAttempts: PerformanceAttemptDto[] = record?.recentAttempts ?? [];
                    const hasAttempts = (record?.totalAttempts ?? 0) > 0;

                    return (
                      <div key={student.id}>
                        <button
                          type="button"
                          onClick={() => fetchStudentPerformance(student.id)}
                          className="w-full flex items-center justify-between px-4 sm:px-5 py-3.5 hover:bg-[var(--tc-sunken)]/80 active:bg-[var(--tc-brand-softer)] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-9 h-9 rounded-full bg-gradient-to-br from-[var(--tc-brand)] to-[var(--tc-brand-hover)] flex items-center justify-center text-white text-xs font-bold shrink-0">
                              {student.firstName?.[0]}{student.lastName?.[0]}
                            </div>
                            <div className="text-left min-w-0">
                              <p className="text-sm font-semibold text-[var(--tc-brand)] truncate">
                                {student.firstName} {student.lastName}
                              </p>
                              <p className="text-[11px] text-[var(--tc-subtle)] truncate">{student.className || student.userName}</p>
                            </div>
                          </div>
                          <div className="flex items-center gap-2 shrink-0 ml-3">
                            {avgScore !== null && (
                              <span className={`text-sm font-bold ${scoreColor(avgScore)}`}>{avgScore}%</span>
                            )}
                            {bestScore !== null && bestScore > 0 && (
                              <Trophy className="w-3.5 h-3.5 text-amber-500" />
                            )}
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 text-[var(--tc-brand)]" />
                            ) : (
                              <ChevronRight className="w-4 h-4 text-[var(--tc-subtle)]" />
                            )}
                          </div>
                        </button>

                        {isOpen && (
                          <div className="border-t border-[var(--tc-line)] bg-[var(--tc-sunken)]/50 px-4 sm:px-5 py-4 space-y-3">
                            {!hasAttempts && (
                              <p className="text-sm text-[var(--tc-subtle)] text-center py-4">No quiz attempts yet.</p>
                            )}
                            {hasAttempts && (
                              <>
                                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                                  <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                                    <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider mb-0.5">Avg</p>
                                    <p className={`text-base font-bold ${scoreColor(avgScore)}`}>{fmtScore(avgScore)}</p>
                                  </div>
                                  <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                                    <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider mb-0.5">Best</p>
                                    <p className={`text-base font-bold ${bestScore != null && bestScore >= 50 ? "text-green-600" : "text-red-600"}`}>{fmtScore(bestScore)}</p>
                                  </div>
                                  <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                                    <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider mb-0.5">Pass</p>
                                    <p className={`text-base font-bold ${scoreColor(passRate)}`}>{fmtScore(passRate)}</p>
                                  </div>
                                  <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                                    <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider mb-0.5">Done</p>
                                    <p className="text-base font-bold text-[var(--tc-brand)]">{record?.completedAttempts ?? 0}/{record?.totalAttempts ?? 0}</p>
                                  </div>
                                </div>
                                <div className="space-y-2">
                                  {recentAttempts.map((a, i) => (
                                    <div key={a.attemptId || i} className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3.5 sm:p-4 flex items-center justify-between gap-3">
                                      <div className="min-w-0 flex-1">
                                        <p className="text-sm font-medium text-[var(--tc-brand)] truncate">{a.lessonTitle || `Quiz ${a.quizCode}`}</p>
                                        <p className="text-[11px] text-[var(--tc-subtle)]">
                                          {a.subjectName}{a.classroomName ? ` · ${a.classroomName}` : ""}
                                          {a.submittedAt ? ` · ${new Date(a.submittedAt).toLocaleDateString()}` : ""}
                                        </p>
                                      </div>
                                      <div className="flex items-center gap-2 shrink-0">
                                        <span className={`text-xs text-[var(--tc-subtle)]`}>#{a.attemptNumber}</span>
                                        <span className={`text-sm font-bold ${(a.finalScorePercent ?? 0) >= 50 ? "text-green-600" : "text-red-600"}`}>
                                          {a.finalScorePercent ?? 0}%
                                        </span>
                                        {a.isPassed === true && <CheckCircle2 className="w-4 h-4 text-green-500" />}
                                        {a.isPassed === false && <XCircle className="w-4 h-4 text-red-500" />}
                                        {a.isPassed === null && (
                                          <span className="text-[11px] text-amber-600 font-medium">Pending</span>
                                        )}
                                      </div>
                                    </div>
                                  ))}
                                </div>
                              </>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : activeView === "topic" ? (
          // ══════════════════════════════════════════════════════════════════
          // TOPIC VIEW
          // ══════════════════════════════════════════════════════════════════
          <>
            {loading && (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--tc-brand)]" />
                <span className="text-sm text-[var(--tc-subtle)]">Loading performance data...</span>
              </div>
            )}

            {error && !loading && (
              <div className="rounded-[var(--tc-radius)] border border-rose-200 bg-rose-50/70 p-8 text-center">
                <p className="text-sm text-red-600 font-medium">{error}</p>
                <button
                  type="button"
                  onClick={() => setRetryKey((k) => k + 1)}
                  className="mt-4 text-sm font-semibold text-red-700 hover:text-red-800 underline underline-offset-2"
                >
                  Retry
                </button>
              </div>
            )}

            {!loading && !error && (
              <div className="tc-card overflow-hidden">
                {topicNames.length === 0 && (
                  <div className="py-16 text-center">
                    <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-[var(--tc-brand-softer)] flex items-center justify-center">
                      <BarChart3 className="w-6 h-6 text-[var(--tc-subtle)]" />
                    </div>
                    <p className="text-sm text-[var(--tc-subtle)] font-medium">No topics found for this subject.</p>
                  </div>
                )}
                <div className="divide-y divide-[var(--tc-line)]">
                  {topicNames.map((topic) => {
                    const isOpen = expandedTopicId === topic.id;
                    const perf = topicPerformance[topic.id];

                    return (
                      <div key={topic.id}>
                        <button
                          type="button"
                          onClick={() => fetchTopicDetail(topic.id)}
                          className="w-full flex items-center justify-between px-4 sm:px-6 py-4 hover:bg-[var(--tc-sunken)]/80 active:bg-[var(--tc-brand-softer)] transition-colors"
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            {isOpen ? (
                              <ChevronDown className="w-4 h-4 shrink-0 text-[var(--tc-brand)]" />
                            ) : (
                              <ChevronRight className="w-4 h-4 shrink-0 text-[var(--tc-subtle)]" />
                            )}
                            <span className="text-sm font-semibold text-[var(--tc-brand)] truncate">{topic.name}</span>
                          </div>
                          {perf && !perf.loading && (
                            <span className={`text-sm font-bold shrink-0 ml-3 ${scoreColor(perf.averageScorePercent)}`}>
                              {fmtScore(perf.averageScorePercent)}
                            </span>
                          )}
                        </button>

                        {isOpen && (
                          <div className="border-t border-[var(--tc-line)] bg-[var(--tc-sunken)]/50 px-4 sm:px-6 py-4 sm:py-5">
                            {perf?.loading ? (
                              <div className="flex items-center justify-center py-6 gap-2">
                                <Loader2 className="w-5 h-5 animate-spin text-[var(--tc-brand)]" />
                                <span className="text-sm text-[var(--tc-subtle)]">Loading...</span>
                              </div>
                            ) : perf ? (
                              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 sm:gap-4">
                                <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 sm:p-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5 mb-1">
                                    <Target className="w-3.5 h-3.5 text-[var(--tc-subtle)]" />
                                    <p className="text-[11px] sm:text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Avg Score</p>
                                  </div>
                                  <p className={`text-base sm:text-lg font-bold ${scoreColor(perf.averageScorePercent)}`}>
                                    {fmtScore(perf.averageScorePercent)}
                                  </p>
                                </div>
                                <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 sm:p-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5 mb-1">
                                    <ClipboardCheck className="w-3.5 h-3.5 text-[var(--tc-subtle)]" />
                                    <p className="text-[11px] sm:text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Pass Rate</p>
                                  </div>
                                  <p className={`text-base sm:text-lg font-bold ${scoreColor(perf.passRate)}`}>
                                    {fmtScore(perf.passRate)}
                                  </p>
                                </div>
                                <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 sm:p-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5 mb-1">
                                    <Users className="w-3.5 h-3.5 text-[var(--tc-subtle)]" />
                                    <p className="text-[11px] sm:text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Students</p>
                                  </div>
                                  <p className="text-base sm:text-lg font-bold text-[var(--tc-brand)]">{perf.studentCount}</p>
                                </div>
                                <div className="bg-white rounded-xl border border-[var(--tc-line)]/80 p-3 sm:p-4 text-center">
                                  <div className="flex items-center justify-center gap-1.5 mb-1">
                                    <BarChart3 className="w-3.5 h-3.5 text-[var(--tc-subtle)]" />
                                    <p className="text-[11px] sm:text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Attempts</p>
                                  </div>
                                  <p className="text-base sm:text-lg font-bold text-[var(--tc-brand)]">{perf.completedAttempts}/{perf.totalAttempts}</p>
                                </div>
                              </div>
                            ) : (
                              <p className="text-sm text-[var(--tc-subtle)] text-center py-4">No performance data for this topic.</p>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </>
        ) : (
          // ══════════════════════════════════════════════════════════════════
          // QUIZ VIEW — flat per-quiz performance
          // ══════════════════════════════════════════════════════════════════
          <>
            {loadingQuizzes && (
              <div className="flex flex-col items-center justify-center py-20 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--tc-brand)]" />
                <span className="text-sm text-[var(--tc-subtle)]">Loading quiz performance...</span>
              </div>
            )}

            {quizError && !loadingQuizzes && (
              <div className="rounded-[var(--tc-radius)] border border-rose-200 bg-rose-50/70 p-8 text-center">
                <p className="text-sm text-red-600 font-medium">{quizError}</p>
              </div>
            )}

            {!loadingQuizzes && !quizError && (
              <div className="tc-card overflow-hidden">
                {quizPerformance.length === 0 ? (
                  <div className="py-16 text-center">
                    <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-[var(--tc-brand-softer)] flex items-center justify-center">
                      <FileQuestion className="w-6 h-6 text-[var(--tc-subtle)]" />
                    </div>
                    <p className="text-sm text-[var(--tc-subtle)] font-medium">No quizzes found for this subject.</p>
                  </div>
                ) : (
                  <div className="divide-y divide-[var(--tc-line)]">
                    {quizPerformance.map((q) => (
                      <div key={q.lessonId} className="px-4 sm:px-6 py-4">
                        <div className="flex items-start justify-between gap-3">
                          <div className="min-w-0">
                            <p className="text-sm font-semibold text-[var(--tc-brand)] break-words">{q.lessonTitle}</p>
                            <p className="text-[11px] text-[var(--tc-subtle)] mt-0.5 font-mono">{q.quizCode}</p>
                          </div>
                          <span className={`text-sm font-bold shrink-0 ${scoreColor(q.averageScorePercent)}`}>
                            {fmtScore(q.averageScorePercent)}
                          </span>
                        </div>
                        <div className="grid grid-cols-3 gap-2 mt-3">
                          <div className="bg-[var(--tc-sunken)] rounded-lg p-2.5 text-center">
                            <p className="text-[11px] font-medium text-[var(--tc-subtle)] uppercase tracking-wider mb-0.5">Pass Rate</p>
                            <p className={`text-sm font-bold ${scoreColor(q.passRate)}`}>{fmtScore(q.passRate)}</p>
                          </div>
                          <div className="bg-[var(--tc-sunken)] rounded-lg p-2.5 text-center">
                            <p className="text-[11px] font-medium text-[var(--tc-subtle)] uppercase tracking-wider mb-0.5">Students</p>
                            <p className="text-sm font-bold text-[var(--tc-brand)]">{q.totalStudents}</p>
                          </div>
                          <div className="bg-[var(--tc-sunken)] rounded-lg p-2.5 text-center">
                            <p className="text-[11px] font-medium text-[var(--tc-subtle)] uppercase tracking-wider mb-0.5">Attempts</p>
                            <p className="text-sm font-bold text-[var(--tc-brand)]">{q.completedAttempts}/{q.totalAttempts}</p>
                          </div>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        )}
      </div>
    </div>
  );
};

export default ModuleQuiz;
