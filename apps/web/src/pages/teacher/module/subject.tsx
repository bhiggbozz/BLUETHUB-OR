import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import { questionService, type TopicSummary } from "@/services/question";
import { moduleService, type ModuleStudent } from "@/services/module";
import {
  quizService,
  type StudentQuizPerformanceScopedDto,
} from "@/services/quiz";
import {
  Loader2,
  Search,
  Target,
  Trophy,
  ClipboardCheck,
  BarChart3,
  CheckCircle2,
  XCircle,
  Clock,
  GraduationCap,
  BookOpen,
} from "lucide-react";
import { useEffect, useMemo, useState } from "react";
import { TeacherPageHeader } from "../component/ui/primitives";
import { FormSelect } from "@/component/shared/form-select";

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

type Scope = "subject" | "subtopic";

const STATUS_STYLES: Record<string, string> = {
  InProgress: "bg-amber-50 text-amber-600 border-amber-200",
  Submitted: "bg-blue-50 text-blue-600 border-blue-200",
  PartiallyGraded: "bg-purple-50 text-purple-600 border-purple-200",
  FullyGraded: "bg-green-50 text-green-600 border-green-200",
};

const fmtScore = (val: number | null | undefined) => {
  if (val == null || isNaN(val)) return "---";
  return `${Math.round(val)}%`;
};

// The raw /api/User/teacher/students response doesn't come back as a flat
// ModuleStudent — className/subjects live under roleData with inconsistent
// casing, so this reshapes it the same way module/quiz.tsx does.
const normalizeStudent = (s: any): ModuleStudent => ({
  id: String(s?.id ?? s?.Id ?? ""),
  firstName: String(s?.firstName ?? s?.FirstName ?? ""),
  lastName: String(s?.lastName ?? s?.LastName ?? ""),
  userName: String(s?.userName ?? s?.UserName ?? ""),
  emailAddress: String(s?.emailAddress ?? s?.EmailAddress ?? ""),
  className: (() => {
    const c =
      s?.roleData?.classroom ??
      s?.roleData?.Classroom ??
      s?.roleData?.classrooms?.[0] ??
      s?.roleData?.Classrooms?.[0] ??
      null;
    return String(c?.className ?? c?.ClassName ?? c?.name ?? c?.Name ?? "");
  })(),
  subjectNames: (() => {
    const raw = s?.roleData?.majorSubjects ?? s?.roleData?.MinorSubjects ?? s?.roleData?.subjects ?? [];
    return (Array.isArray(raw) ? raw : [])
      .map((sub: any) => sub.subjectName ?? sub.SubjectName ?? "")
      .filter(Boolean)
      .join(", ");
  })(),
  isActive: s?.isActive ?? s?.IsActive ?? true,
});

const scoreColor = (val: number | null | undefined) => {
  if (val == null) return "text-[var(--tc-subtle)]";
  return val >= 50 ? "text-green-600" : "text-red-600";
};

const ModuleSubject = () => {
  const { user } = useAuthContext();
  const roleData = user?.roleData;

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

  // ── Class / Subject selection ────────────────────────────────────────────
  const [selectedClassroomId, setSelectedClassroomId] = useState("");
  const [selectedSubjectId, setSelectedSubjectId] = useState("");

  useEffect(() => {
    if (classrooms.length > 0 && !selectedClassroomId) {
      setSelectedClassroomId(classrooms[0].classroomId);
    }
  }, [classrooms, selectedClassroomId]);

  const availableSubjects = useMemo(() => {
    return classrooms.find((c) => c.classroomId === selectedClassroomId)?.subjects ?? [];
  }, [classrooms, selectedClassroomId]);

  useEffect(() => {
    if (availableSubjects.length > 0 && !availableSubjects.some((s) => s.subjectId === selectedSubjectId)) {
      setSelectedSubjectId(availableSubjects[0].subjectId);
    }
  }, [availableSubjects, selectedSubjectId]);

  // ── Scope: whole subject vs a specific subtopic ──────────────────────────
  const [scope, setScope] = useState<Scope>("subject");
  const [topics, setTopics] = useState<TopicSummary[]>([]);
  const [selectedTopicId, setSelectedTopicId] = useState("");
  const [selectedSubTopicId, setSelectedSubTopicId] = useState("");
  const [loadingTopics, setLoadingTopics] = useState(false);

  useEffect(() => {
    setTopics([]);
    setSelectedTopicId("");
    setSelectedSubTopicId("");
    if (!selectedClassroomId || !selectedSubjectId) return;
    setLoadingTopics(true);
    questionService
      .getSubjectQuestionSummary(selectedClassroomId, selectedSubjectId)
      .then((res) => {
        const data = res.data?.data;
        setTopics(data?.topics ?? []);
      })
      .catch(() => setTopics([]))
      .finally(() => setLoadingTopics(false));
  }, [selectedClassroomId, selectedSubjectId]);

  useEffect(() => {
    if (topics.length > 0 && !topics.some((t) => t.topicId === selectedTopicId)) {
      setSelectedTopicId(topics[0].topicId);
    }
  }, [topics, selectedTopicId]);

  const subtopics = useMemo(() => {
    return topics.find((t) => t.topicId === selectedTopicId)?.subTopics ?? [];
  }, [topics, selectedTopicId]);

  useEffect(() => {
    if (subtopics.length > 0 && !subtopics.some((s) => s.subTopicId === selectedSubTopicId)) {
      setSelectedSubTopicId(subtopics[0].subTopicId);
    } else if (subtopics.length === 0) {
      setSelectedSubTopicId("");
    }
  }, [subtopics, selectedSubTopicId]);

  // ── Students ──────────────────────────────────────────────────────────────
  const [students, setStudents] = useState<ModuleStudent[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  const [selectedStudentId, setSelectedStudentId] = useState("");

  useEffect(() => {
    if (!selectedClassroomId) return;
    setLoadingStudents(true);
    moduleService
      .getTeacherStudents()
      .then((res) => {
        const all = ((res.data as any)?.data ?? []).map(normalizeStudent);
        const className = classrooms.find((c) => c.classroomId === selectedClassroomId)?.className;
        setStudents(className ? all.filter((s: ModuleStudent) => s.className === className) : all);
      })
      .catch(() => setStudents([]))
      .finally(() => setLoadingStudents(false));
  }, [selectedClassroomId, classrooms]);

  useEffect(() => {
    setSelectedStudentId("");
  }, [selectedClassroomId]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return students;
    return students.filter((s) =>
      [s.firstName, s.lastName, s.userName, s.emailAddress].join(" ").toLowerCase().includes(q),
    );
  }, [students, studentSearch]);

  // ── Performance fetch ─────────────────────────────────────────────────────
  const [performance, setPerformance] = useState<StudentQuizPerformanceScopedDto | null>(null);
  const [loadingPerformance, setLoadingPerformance] = useState(false);
  const [performanceError, setPerformanceError] = useState("");

  useEffect(() => {
    setPerformance(null);
    setPerformanceError("");

    if (!selectedStudentId) return;
    if (scope === "subject" && !selectedSubjectId) return;
    if (scope === "subtopic" && !selectedSubTopicId) return;

    setLoadingPerformance(true);
    const request =
      scope === "subject"
        ? quizService.getStudentQuizPerformanceBySubject(selectedStudentId, selectedSubjectId)
        : quizService.getStudentQuizPerformanceBySubtopic(selectedStudentId, selectedSubTopicId);

    request
      .then((res) => {
        setPerformance(res.data?.data ?? null);
      })
      .catch((err) => {
        const msg = err?.response?.data?.responseMessage ?? "Failed to load performance data.";
        setPerformanceError(msg);
      })
      .finally(() => setLoadingPerformance(false));
  }, [scope, selectedStudentId, selectedSubjectId, selectedSubTopicId]);

  const sortedQuizzes = useMemo(() => {
    const quizzes = performance?.quizzes ?? [];
    return [...quizzes].sort((a, b) => {
      const at = a.latestSubmittedAt ? new Date(a.latestSubmittedAt).getTime() : 0;
      const bt = b.latestSubmittedAt ? new Date(b.latestSubmittedAt).getTime() : 0;
      return bt - at;
    });
  }, [performance]);

  const selectedStudent = students.find((s) => s.id === selectedStudentId);

  return (
    <div>
      <TeacherPageHeader
        eyebrow="My classroom"
        title="Subject performance"
        description="See how a student is doing on quizzes in one subject, or drill into a single subtopic."
        icon={BookOpen}
      />
      <div className="space-y-5">
        <div className="tc-card p-4 sm:p-5">
          <div className="flex flex-col sm:flex-row gap-3">
            <div className="flex-1">
              <label className="tc-eyebrow">Class</label>
              <FormSelect
                value={selectedClassroomId}
                onValueChange={setSelectedClassroomId}
                placeholder="Select classroom"
                options={classrooms.map((c) => ({ value: String(c.classroomId), label: c.className }))}
                className="mt-1.5 h-11 rounded-xl border-[var(--tc-line)] text-[var(--tc-ink)] focus:border-[var(--tc-brand)]/50 focus:ring-2 focus:ring-[var(--tc-brand)]/15"
              />
            </div>
            <div className="flex-1">
              <label className="tc-eyebrow">Subject</label>
              <FormSelect
                value={selectedSubjectId}
                onValueChange={setSelectedSubjectId}
                placeholder="Select subject"
                options={availableSubjects.map((s) => ({ value: String(s.subjectId), label: s.subjectName }))}
                className="mt-1.5 h-11 rounded-xl border-[var(--tc-line)] text-[var(--tc-ink)] focus:border-[var(--tc-brand)]/50 focus:ring-2 focus:ring-[var(--tc-brand)]/15"
              />
            </div>
          </div>

          {/* Scope toggle */}
          <div className="mt-4 inline-flex items-center gap-1 bg-[var(--tc-brand-softer)] rounded-full p-1">
            <button
              type="button"
              onClick={() => setScope("subject")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                scope === "subject" ? "bg-[var(--tc-brand)] text-white shadow-sm" : "text-[var(--tc-subtle)] hover:text-[var(--tc-brand)]"
              }`}
            >
              By Subject
            </button>
            <button
              type="button"
              onClick={() => setScope("subtopic")}
              className={`px-3.5 py-1.5 rounded-full text-xs font-semibold transition-colors ${
                scope === "subtopic" ? "bg-[var(--tc-brand)] text-white shadow-sm" : "text-[var(--tc-subtle)] hover:text-[var(--tc-brand)]"
              }`}
            >
              By Subtopic
            </button>
          </div>

          {/* Topic / Subtopic selection */}
          {scope === "subtopic" && (
            <div className="flex flex-col sm:flex-row gap-3 mt-3">
              <div className="flex-1">
                <label className="tc-eyebrow flex items-center gap-1.5">
                  Topic
                  {loadingTopics && <Loader2 className="w-3 h-3 animate-spin text-[var(--tc-brand)]" />}
                </label>
                <FormSelect
                  value={selectedTopicId}
                  onValueChange={setSelectedTopicId}
                  disabled={loadingTopics || topics.length === 0}
                  placeholder={loadingTopics ? "Loading topics..." : topics.length === 0 ? "No topics found" : "Select topic"}
                  options={topics.map((t) => ({ value: String(t.topicId), label: t.topicName }))}
                  className="mt-1.5 h-11 rounded-xl border-[var(--tc-line)] text-[var(--tc-ink)] focus:border-[var(--tc-brand)]/50 focus:ring-2 focus:ring-[var(--tc-brand)]/15"
                />
              </div>
              <div className="flex-1">
                <label className="tc-eyebrow">Subtopic</label>
                <FormSelect
                  value={selectedSubTopicId}
                  onValueChange={setSelectedSubTopicId}
                  disabled={loadingTopics || subtopics.length === 0}
                  placeholder={loadingTopics ? "Loading subtopics..." : subtopics.length === 0 ? "No subtopics found" : "Select subtopic"}
                  options={subtopics.map((s) => ({ value: String(s.subTopicId), label: s.subTopicName }))}
                  className="mt-1.5 h-11 rounded-xl border-[var(--tc-line)] text-[var(--tc-ink)] focus:border-[var(--tc-brand)]/50 focus:ring-2 focus:ring-[var(--tc-brand)]/15"
                />
              </div>
            </div>
          )}
        </div>

        {/* Student picker */}
        <div className="tc-card overflow-hidden">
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

          {loadingStudents ? (
            <div className="flex items-center justify-center gap-2 py-10 text-[var(--tc-subtle)]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Loading students...</span>
            </div>
          ) : filteredStudents.length === 0 ? (
            <div className="py-10 text-center">
              <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-[var(--tc-brand-softer)] flex items-center justify-center">
                <GraduationCap className="w-6 h-6 text-[var(--tc-subtle)]" />
              </div>
              <p className="text-sm text-[var(--tc-subtle)] font-medium">No students found in this class.</p>
            </div>
          ) : (
            <div className="max-h-56 overflow-y-auto divide-y divide-[var(--tc-line)]">
              {filteredStudents.map((student) => {
                const isSelected = selectedStudentId === student.id;
                return (
                  <button
                    key={student.id}
                    type="button"
                    onClick={() => setSelectedStudentId(student.id)}
                    className={`w-full flex items-center gap-3 px-4 sm:px-5 py-3 text-left transition-colors ${
                      isSelected ? "bg-[var(--tc-brand)]/5" : "hover:bg-[var(--tc-sunken)]/80"
                    }`}
                  >
                    <div className="w-8 h-8 rounded-full bg-gradient-to-br from-[var(--tc-brand)] to-[var(--tc-brand-hover)] flex items-center justify-center text-white text-[11px] font-bold shrink-0">
                      {student.firstName?.[0]}
                      {student.lastName?.[0]}
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className={`text-sm font-semibold truncate ${isSelected ? "text-[var(--tc-brand)]" : "text-[var(--tc-muted)]"}`}>
                        {student.firstName} {student.lastName}
                      </p>
                      <p className="text-[11px] text-[var(--tc-subtle)] truncate">{student.userName}</p>
                    </div>
                    {isSelected && loadingPerformance && (
                      <Loader2 className="w-4 h-4 text-[var(--tc-brand)] shrink-0 animate-spin" />
                    )}
                    {isSelected && !loadingPerformance && (
                      <CheckCircle2 className="w-4 h-4 text-[var(--tc-brand)] shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>
          )}
        </div>

        {/* Performance results */}
        {selectedStudentId && (
          <div className="space-y-4">
            {loadingPerformance && (
              <div className="flex flex-col items-center justify-center py-16 gap-3">
                <Loader2 className="w-7 h-7 animate-spin text-[var(--tc-brand)]" />
                <span className="text-sm text-[var(--tc-subtle)]">Loading performance data...</span>
              </div>
            )}

            {!loadingPerformance && performanceError && (
              <div className="bg-red-50/80 backdrop-blur border border-red-200 rounded-2xl p-6 text-center">
                <p className="text-sm text-red-600 font-medium">{performanceError}</p>
              </div>
            )}

            {!loadingPerformance && !performanceError && performance && (
              <>
                <div className="tc-card p-4 sm:p-6">
                  <p className="text-sm font-semibold text-[var(--tc-brand)]">
                    {selectedStudent ? `${selectedStudent.firstName} ${selectedStudent.lastName}` : performance.studentName}
                  </p>
                  <p className="text-[11px] text-[var(--tc-subtle)] mt-0.5">
                    {scope === "subject"
                      ? performance.subjectName
                      : `${performance.subTopicName || "Subtopic"} · ${performance.subjectName}`}
                  </p>

                  <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 mt-4">
                    <div className="bg-[var(--tc-sunken)] rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5 mb-1">
                        <BarChart3 className="w-3.5 h-3.5 text-[var(--tc-subtle)]" />
                        <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Quizzes</p>
                      </div>
                      <p className="text-base font-bold text-[var(--tc-brand)]">{performance.totalQuizzes}</p>
                    </div>
                    <div className="bg-[var(--tc-sunken)] rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5 mb-1">
                        <Target className="w-3.5 h-3.5 text-[var(--tc-subtle)]" />
                        <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Avg Score</p>
                      </div>
                      <p className={`text-base font-bold ${scoreColor(performance.averageScorePercent)}`}>
                        {fmtScore(performance.averageScorePercent)}
                      </p>
                    </div>
                    <div className="bg-[var(--tc-sunken)] rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5 mb-1">
                        <ClipboardCheck className="w-3.5 h-3.5 text-[var(--tc-subtle)]" />
                        <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Pass Rate</p>
                      </div>
                      <p className={`text-base font-bold ${scoreColor(performance.passRate)}`}>
                        {fmtScore(performance.passRate)}
                      </p>
                    </div>
                    <div className="bg-[var(--tc-sunken)] rounded-xl border border-[var(--tc-line)]/80 p-3 text-center">
                      <div className="flex items-center justify-center gap-1.5 mb-1">
                        <Trophy className="w-3.5 h-3.5 text-amber-500" />
                        <p className="text-[11px] text-[var(--tc-subtle)] font-medium uppercase tracking-wider">Best</p>
                      </div>
                      <p className={`text-base font-bold ${scoreColor(performance.bestScorePercent)}`}>
                        {fmtScore(performance.bestScorePercent)}
                      </p>
                    </div>
                  </div>

                  <p className="text-[11px] text-[var(--tc-subtle)] mt-3">
                    {performance.completedAttempts} completed · {performance.inProgressAttempts} in progress ·{" "}
                    {performance.totalAttempts} total attempts
                  </p>
                </div>

                <div className="tc-card overflow-hidden">
                  <div className="px-4 sm:px-5 py-3 border-b border-[var(--tc-line)]">
                    <h2 className="text-sm font-semibold text-[var(--tc-brand)]">Quizzes</h2>
                  </div>

                  {sortedQuizzes.length === 0 ? (
                    <div className="py-12 text-center">
                      <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-[var(--tc-brand-softer)] flex items-center justify-center">
                        <Clock className="w-6 h-6 text-[var(--tc-subtle)]" />
                      </div>
                      <p className="text-sm text-[var(--tc-subtle)] font-medium">
                        No quiz attempts found for this {scope === "subject" ? "subject" : "subtopic"} yet.
                      </p>
                    </div>
                  ) : (
                    <div className="divide-y divide-[var(--tc-line)]">
                      {sortedQuizzes.map((q) => (
                        <div key={q.attemptId} className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-3">
                          <div className="min-w-0 flex-1">
                            <p className="text-sm font-medium text-[var(--tc-brand)] truncate">
                              {q.lessonTitle || `Quiz ${q.quizCode}`}
                            </p>
                            <p className="text-[11px] text-[var(--tc-subtle)] truncate">
                              {q.subjectName}
                              {q.classroomName ? ` · ${q.classroomName}` : ""}
                              {q.attemptCount ? ` · ${q.attemptCount} attempt${q.attemptCount !== 1 ? "s" : ""}` : ""}
                              {q.latestSubmittedAt ? ` · ${new Date(q.latestSubmittedAt).toLocaleDateString()}` : ""}
                            </p>
                          </div>
                          <div className="flex items-center gap-2 shrink-0">
                            <span
                              className={`text-[11px] font-semibold px-2 py-0.5 rounded-full border ${
                                STATUS_STYLES[q.latestStatus] ?? "bg-[var(--tc-sunken)] text-[var(--tc-subtle)] border-[var(--tc-line)]"
                              }`}
                            >
                              {q.latestStatus}
                            </span>
                            <span className={`text-sm font-bold ${scoreColor(q.bestScorePercent)}`}>
                              {fmtScore(q.bestScorePercent)}
                            </span>
                            {q.isPassed ? (
                              <CheckCircle2 className="w-4 h-4 text-green-500" />
                            ) : (
                              <XCircle className="w-4 h-4 text-red-400" />
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </>
            )}
          </div>
        )}
      </div>
    </div>
  );
};

export default ModuleSubject;
