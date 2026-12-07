import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TeacherPageHeader, tcBtn } from "../component/ui/primitives";
import {
  assessmentService,
  type TeacherAssessmentItem,
  type AssessmentAssignmentItem,
} from "@/services/assessment";
import {
  Search,
  Loader2,
  ClipboardCopy,
  Check,
  Clock,
  FileQuestion,
  Target,
  BookOpen,
  CalendarDays,
  Users,
  School,
  User,
  ChevronDown,
  ChevronUp,
  ExternalLink,
  AlertCircle,
  ClipboardList,
  Plus,
} from "lucide-react";
import toast from "react-hot-toast";
import AssessmentAnalyticsModal from "./assessment-analytics-modal";
import { useAuthContext } from "@/contexts/auth-context";

const ADMIN_ROLES = ["SuperAdministrator", "Administrator"];

const ManageAssessmentsPage = () => {
  const navigate = useNavigate();
  const { user } = useAuthContext();
  const isAdmin = ADMIN_ROLES.includes(user?.roleName ?? "");
  const basePath = isAdmin ? "/admin/assessment" : "/teacher/assessment";

  const [assessments, setAssessments] = useState<TeacherAssessmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // assignments per assessment
  const [assignmentsMap, setAssignmentsMap] = useState<Record<string, AssessmentAssignmentItem[]>>({});
  const [loadingAssignments, setLoadingAssignments] = useState<Record<string, boolean>>({});

  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [analyticsAssessmentId, setAnalyticsAssessmentId] = useState<string | null>(null);

  useEffect(() => {
    void loadAssessments();
  }, []);

  const loadAssessments = async () => {
    setLoading(true);
    try {
      const res = await assessmentService.getTeacherList();
      const data = res.data?.data ?? [];
      setAssessments(data);
    } catch {
      toast.error("Failed to load assessments.");
      setAssessments([]);
    } finally {
      setLoading(false);
    }
  };

  const loadAssignments = async (assessmentId: string) => {
    if (assignmentsMap[assessmentId]) return; // already loaded
    setLoadingAssignments((prev) => ({ ...prev, [assessmentId]: true }));
    try {
      const res = await assessmentService.getAssignments(assessmentId);
      const raw = res.data?.data;
      const data = Array.isArray(raw) ? raw : [];
      setAssignmentsMap((prev) => ({ ...prev, [assessmentId]: data }));
    } catch {
      toast.error("Failed to load assignment details.");
    } finally {
      setLoadingAssignments((prev) => ({ ...prev, [assessmentId]: false }));
    }
  };

  const toggleExpand = (id: string) => {
    if (expandedId === id) {
      setExpandedId(null);
    } else {
      setExpandedId(id);
      void loadAssignments(id);
    }
  };

  const handleCopyCode = async (code: string) => {
    try {
      await navigator.clipboard.writeText(code);
      setCopiedCode(code);
      setTimeout(() => setCopiedCode((prev) => (prev === code ? null : prev)), 2000);
    } catch {
      toast.error("Could not copy code");
    }
  };

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return assessments;
    const q = searchQuery.toLowerCase();
    return assessments.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.code.toLowerCase().includes(q) ||
        a.description?.toLowerCase().includes(q),
    );
  }, [assessments, searchQuery]);

  return (
    <div>
      <div>
        <TeacherPageHeader
          eyebrow="Assessments"
          title="Manage assessments"
          description="Every assessment you've created: edit settings, see who's assigned, and review results."
          icon={ClipboardList}
          back={{ label: "Back", onClick: () => navigate(-1) }}
          actions={
            <button type="button" onClick={() => navigate(`${basePath}/config`)} className={tcBtn.secondary}>
              <Plus />
              New assessment
            </button>
          }
        />

        <div className="space-y-5">
          {/* Search + stats */}
          <div className="flex flex-col sm:flex-row gap-3 items-stretch sm:items-center justify-between">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--tc-subtle)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by title or code…"
                className="h-10 w-full rounded-xl border border-[var(--tc-line)] bg-white pl-10 pr-3 text-sm text-[var(--tc-muted)] focus:outline-none focus:ring-2 focus:ring-chestnut/15 focus:border-chestnut"
              />
            </div>
            <div className="flex items-center gap-3">
              <div className="rounded-md border border-[var(--tc-line)] bg-white px-4 py-2 flex items-center gap-2">
                <BookOpen className="w-4 h-4 text-[var(--tc-subtle)]" />
                <span className="text-xs text-[var(--tc-subtle)]">
                  Total: <span className="font-bold text-[var(--tc-ink)]">{assessments.length}</span>
                </span>
              </div>
              <button
                onClick={() => void loadAssessments()}
                disabled={loading}
                className="h-10 px-4 rounded-md border border-[var(--tc-line)] text-[var(--tc-muted)] text-sm font-semibold hover:bg-[var(--tc-sunken)] transition-colors disabled:opacity-50 flex items-center gap-2"
              >
                <Loader2 className={`w-4 h-4 ${loading ? "animate-spin" : ""}`} />
                Refresh
              </button>
            </div>
          </div>

          {/* List */}
          {loading ? (
            <div className="flex items-center justify-center gap-2 py-20 text-[var(--tc-subtle)]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Loading assessments…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-14 h-14 rounded-full bg-[var(--tc-brand-softer)] flex items-center justify-center mb-3">
                <BookOpen className="w-7 h-7 text-slate-300" />
              </div>
              <p className="text-sm font-semibold text-[var(--tc-muted)]">
                {assessments.length === 0 ? "No assessments yet" : "No assessments match your search"}
              </p>
              <p className="text-xs text-[var(--tc-subtle)] mt-1 max-w-xs">
                {assessments.length === 0
                  ? "Create your first assessment to start assigning to students."
                  : "Try adjusting your search query."}
              </p>
              {assessments.length === 0 && (
                <button
                  onClick={() => navigate(`${basePath}/config`)}
                  className="mt-4 h-10 px-5 rounded-xl bg-chestnut hover:bg-chestnut/90 text-white text-sm font-semibold transition-colors"
                >
                  Create Assessment
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-3">
              {filtered.map((a) => {
                const isOpen = expandedId === a.assessmentId;
                const rawAssignments = assignmentsMap[a.assessmentId];
                const assignments = Array.isArray(rawAssignments) ? rawAssignments : [];
                const isLoadingAssignments = loadingAssignments[a.assessmentId];

                const studentAssignments = assignments.filter((x) => x.targetType === "Student");
                const classroomAssignments = assignments.filter((x) => x.targetType === "Classroom");
                const subjectAssignments = assignments.filter((x) => x.targetType === "Subject");

                return (
                  <div
                    key={a.assessmentId}
                    className="rounded-md border border-[var(--tc-line)] bg-white overflow-hidden transition-all"
                  >
                    {/* Summary row */}
                    <button
                      type="button"
                      onClick={() => toggleExpand(a.assessmentId)}
                      className="w-full text-left px-4 sm:px-5 py-4 flex flex-col sm:flex-row gap-3 sm:items-start sm:justify-between"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setAnalyticsAssessmentId(a.assessmentId);
                            }}
                            title="View question analytics"
                            className="text-[11px] font-mono text-chestnut bg-chestnut/10 hover:bg-chestnut/20 px-2 py-0.5 rounded-full transition-colors"
                          >
                            {a.code}
                          </button>
                          {(() => {
                            // The list endpoint doesn't always send a status; fall back to the expiry date.
                            const status =
                              a.status ||
                              (a.expiresAt ? (new Date(a.expiresAt).getTime() < Date.now() ? "Expired" : "Active") : "");
                            if (!status) return null;
                            return (
                              <span
                                className={`text-[11px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full ${
                                  status === "Active"
                                    ? "bg-emerald-50 text-emerald-600"
                                    : status === "Expired"
                                      ? "bg-[var(--tc-sunken)] text-[var(--tc-subtle)]"
                                      : "bg-amber-50 text-amber-600"
                                }`}
                              >
                                {status}
                              </span>
                            );
                          })()}
                        </div>
                        <h3 className="text-sm font-bold text-[var(--tc-ink)] mt-1 truncate">{a.title}</h3>
                        {a.description && (
                          <p className="text-xs text-[var(--tc-subtle)] mt-0.5 line-clamp-1">{a.description}</p>
                        )}
                        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-[11px] text-[var(--tc-subtle)]">
                          <span className="flex items-center gap-1">
                            <FileQuestion className="w-3 h-3 text-[var(--tc-subtle)]" />
                            {a.questionCount} questions
                          </span>
                          <span className="flex items-center gap-1">
                            <Clock className="w-3 h-3 text-[var(--tc-subtle)]" />
                            {a.timeLimitMinutes} min
                          </span>
                          <span className="flex items-center gap-1">
                            <Target className="w-3 h-3 text-[var(--tc-subtle)]" />
                            Pass {a.passMarkPercent}%
                          </span>
                          <span className="flex items-center gap-1">
                            <CalendarDays className="w-3 h-3 text-[var(--tc-subtle)]" />
                            {a.expiresAt
                              ? `Expires: ${new Date(a.expiresAt).toLocaleString()}`
                              : "No expiry"}
                          </span>
                        </div>
                      </div>

                      <div className="shrink-0 flex items-center gap-2">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void handleCopyCode(a.code);
                          }}
                          className="text-[var(--tc-subtle)] hover:text-chestnut transition-colors"
                          title="Copy code"
                        >
                          {copiedCode === a.code ? (
                            <Check className="w-4 h-4 text-emerald-500" />
                          ) : (
                            <ClipboardCopy className="w-4 h-4" />
                          )}
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            navigate(`${basePath}/assign-student?code=${a.code}`);
                          }}
                          className="text-[var(--tc-subtle)] hover:text-chestnut transition-colors"
                          title="Assign to students"
                        >
                          <Users className="w-4 h-4" />
                        </button>
                        {isOpen ? <ChevronUp className="w-4 h-4 text-[var(--tc-subtle)]" /> : <ChevronDown className="w-4 h-4 text-[var(--tc-subtle)]" />}
                      </div>
                    </button>

                    {/* Expanded details */}
                    {isOpen && (
                      <div className="border-t border-[var(--tc-line)] px-4 sm:px-5 py-4 bg-[var(--tc-sunken)]/50 space-y-4">
                        {/* Config grid */}
                        <div>
                          <p className="text-[11px] font-bold text-[var(--tc-subtle)] uppercase tracking-widest mb-2">
                            Configuration
                          </p>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                            <div className="rounded-md bg-white border border-[var(--tc-line)] p-3 text-center">
                              <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase">Questions</p>
                              <p className="text-base font-bold text-[var(--tc-ink)]">{a.questionCount}</p>
                            </div>
                            <div className="rounded-md bg-white border border-[var(--tc-line)] p-3 text-center">
                              <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase">Total Marks</p>
                              <p className="text-base font-bold text-[var(--tc-ink)]">{a.totalMarks}</p>
                            </div>
                            <div className="rounded-md bg-white border border-[var(--tc-line)] p-3 text-center">
                              <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase">Shuffle</p>
                              <p className="text-base font-bold text-[var(--tc-ink)]">{a.shuffleQuestions ? "Yes" : "No"}</p>
                            </div>
                            <div className="rounded-md bg-white border border-[var(--tc-line)] p-3 text-center">
                              <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase">Show Result</p>
                              <p className="text-base font-bold text-[var(--tc-ink)]">{a.showResultImmediately ? "Yes" : "No"}</p>
                            </div>
                            <div className="rounded-md bg-white border border-[var(--tc-line)] p-3 text-center">
                              <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase">Correct Answers</p>
                              <p className="text-base font-bold text-[var(--tc-ink)]">{a.showCorrectAnswers ? "Yes" : "No"}</p>
                            </div>
                          </div>
                        </div>

                        {/* Assignments */}
                        <div>
                          <div className="flex items-center justify-between mb-2">
                            <p className="text-[11px] font-bold text-[var(--tc-subtle)] uppercase tracking-widest">
                              Assignments
                            </p>
                            {assignments.length > 0 && (
                              <span className="text-[11px] font-semibold text-[var(--tc-subtle)] bg-white border border-[var(--tc-line)] px-2 py-0.5 rounded-full">
                                {assignments.length} total
                              </span>
                            )}
                          </div>

                          {isLoadingAssignments ? (
                            <div className="flex items-center gap-2 text-xs text-[var(--tc-subtle)] py-4">
                              <Loader2 className="w-4 h-4 animate-spin" />
                              Loading assignments…
                            </div>
                          ) : assignments.length === 0 ? (
                            <div className="rounded-md border border-[var(--tc-line)] bg-white p-4 flex items-center gap-3">
                              <AlertCircle className="w-5 h-5 text-amber-400 shrink-0" />
                              <div>
                                <p className="text-sm font-semibold text-[var(--tc-muted)]">Not assigned yet</p>
                                <p className="text-xs text-[var(--tc-subtle)]">Share the code or assign directly to students, subjects, or classrooms.</p>
                              </div>
                            </div>
                          ) : (
                            <div className="space-y-2">
                              {classroomAssignments.length > 0 && (
                                <div className="rounded-md border border-[var(--tc-line)] bg-white overflow-hidden">
                                  <div className="px-4 py-2.5 bg-indigo-50/50 border-b border-[var(--tc-line)] flex items-center gap-2">
                                    <School className="w-4 h-4 text-indigo-500" />
                                    <p className="text-xs font-semibold text-indigo-700">Classrooms ({classroomAssignments.length})</p>
                                  </div>
                                  <div className="divide-y divide-[var(--tc-line)]">
                                    {classroomAssignments.map((asg) => (
                                      <div key={asg.assignmentId} className="px-4 py-2 flex items-center justify-between">
                                        <p className="text-sm text-[var(--tc-muted)]">{asg.targetName}</p>
                                        <p className="text-[11px] text-[var(--tc-subtle)]">{new Date(asg.assignedAt).toLocaleDateString()}</p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {subjectAssignments.length > 0 && (
                                <div className="rounded-md border border-[var(--tc-line)] bg-white overflow-hidden">
                                  <div className="px-4 py-2.5 bg-emerald-50/50 border-b border-[var(--tc-line)] flex items-center gap-2">
                                    <BookOpen className="w-4 h-4 text-emerald-500" />
                                    <p className="text-xs font-semibold text-emerald-700">Subjects ({subjectAssignments.length})</p>
                                  </div>
                                  <div className="divide-y divide-[var(--tc-line)]">
                                    {subjectAssignments.map((asg) => (
                                      <div key={asg.assignmentId} className="px-4 py-2 flex items-center justify-between">
                                        <p className="text-sm text-[var(--tc-muted)]">{asg.targetName}</p>
                                        <p className="text-[11px] text-[var(--tc-subtle)]">{new Date(asg.assignedAt).toLocaleDateString()}</p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}

                              {studentAssignments.length > 0 && (
                                <div className="rounded-md border border-[var(--tc-line)] bg-white overflow-hidden">
                                  <div className="px-4 py-2.5 bg-amber-50/50 border-b border-[var(--tc-line)] flex items-center gap-2">
                                    <User className="w-4 h-4 text-amber-500" />
                                    <p className="text-xs font-semibold text-amber-700">Students ({studentAssignments.length})</p>
                                  </div>
                                  <div className="divide-y divide-[var(--tc-line)]">
                                    {studentAssignments.map((asg) => (
                                      <div key={asg.assignmentId} className="px-4 py-2 flex items-center justify-between">
                                        <p className="text-sm text-[var(--tc-muted)]">{asg.targetName}</p>
                                        <p className="text-[11px] text-[var(--tc-subtle)]">{new Date(asg.assignedAt).toLocaleDateString()}</p>
                                      </div>
                                    ))}
                                  </div>
                                </div>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Actions */}
                        <div className="flex items-center gap-2 pt-1">
                          <button
                            onClick={() => navigate(`${basePath}/assign-student?assessmentId=${a.assessmentId}&code=${a.code}`)}
                            className="inline-flex items-center gap-1.5 rounded-full bg-chestnut px-4 py-2 text-xs font-semibold text-white hover:bg-chestnut/90 transition-colors"
                          >
                            <Users className="w-3.5 h-3.5" />
                            Assign to Students
                          </button>
                          <button
                            onClick={() => {
                              const el = document.getElementById(`code-${a.assessmentId}`);
                              if (el) {
                                void navigator.clipboard.writeText(a.code);
                                toast.success("Code copied");
                              }
                            }}
                            className="inline-flex items-center gap-1.5 rounded-full border border-[var(--tc-line)] bg-white px-4 py-2 text-xs font-semibold text-[var(--tc-muted)] hover:bg-[var(--tc-sunken)] transition-colors"
                          >
                            <ExternalLink className="w-3.5 h-3.5" />
                            Copy Code
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>

      <AssessmentAnalyticsModal
        assessmentId={analyticsAssessmentId}
        onClose={() => setAnalyticsAssessmentId(null)}
      />
    </div>
  );
};

export default ManageAssessmentsPage;
