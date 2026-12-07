import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TcEmpty, TcSkeletonRows, TeacherPageHeader, tcBtn } from "../component/ui/primitives";
import {
  assessmentService,
  type PendingGradeItem,
} from "@/services/assessment";
import {
  Search,
  Loader2,
  CheckCircle2,
  SkipForward,
  BookOpen,
  AlertCircle,
  MessageSquare,
  Star,
  ChevronDown,
  ChevronRight,
  FileQuestion,
  Users,
  ClipboardCheck,
  RefreshCw,
} from "lucide-react";
import toast from "react-hot-toast";
import BoardViewerModal from "../component/board-viewer";

const questionTypeLabels: Record<number, string> = {
  2: "Short Answer",
  3: "Essay",
  5: "Fill in the Blank",
  6: "Image Based",
  7: "Board Based",
  8: "Mixed",
};

const getTypeLabel = (t: number) => questionTypeLabels[t] ?? `Type ${t}`;

interface AssessmentGroup {
  assessmentId: string;
  assessmentCode: string;
  assessmentTitle: string;
  items: PendingGradeItem[];
}

interface GradedRecord {
  answerId: string;
  studentId: string;
  studentLabel: string;
  questionTitle: string;
  assessmentCode: string;
  marks: number;
  maxMarks: number;
  feedback: string;
  gradedAt: number;
}

const PendingGradingPage = () => {
  const navigate = useNavigate();

  const [items, setItems] = useState<PendingGradeItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [selectedStudent, setSelectedStudent] = useState("");
  const [gradingId, setGradingId] = useState<string | null>(null);
  const [gradeModal, setGradeModal] = useState<PendingGradeItem | null>(null);
  const [marksInput, setMarksInput] = useState<string>("0");
  const [feedback, setFeedback] = useState("");
  const [boardViewItem, setBoardViewItem] = useState<PendingGradeItem | null>(null);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());
  const [recentlyGraded, setRecentlyGraded] = useState<GradedRecord[]>([]);

  useEffect(() => {
    void fetchPending();
  }, []);

  const fetchPending = async () => {
    setLoading(true);
    try {
      const res = await assessmentService.getPendingGradings();
      const data = res.data?.data ?? [];
      setItems(Array.isArray(data) ? data : []);
    } catch {
      toast.error("Failed to load pending gradings.");
      setItems([]);
    } finally {
      setLoading(false);
    }
  };

  const toggleGroup = (id: string) => {
    setExpandedGroups((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const openGradeModal = (item: PendingGradeItem) => {
    setGradeModal(item);
    setMarksInput("0");
    setFeedback("");
  };

  const handleGrade = async () => {
    if (!gradeModal) return;
    const marks = Number(marksInput);
    if (marksInput.trim() === "" || Number.isNaN(marks) || marks < 0 || marks > gradeModal.maxMarks) {
      toast.error(`Marks must be between 0 and ${gradeModal.maxMarks}`);
      return;
    }
    setGradingId(gradeModal.answerId);
    try {
      await assessmentService.gradeAnswer(gradeModal.answerId, {
        manualMarksObtained: marks,
        teacherFeedback: feedback.trim() || "No feedback provided.",
      });
      toast.success("Answer graded successfully");
      setRecentlyGraded((prev) => [
        {
          answerId: gradeModal.answerId,
          studentId: gradeModal.studentId,
          studentLabel: gradeModal.studentLabel,
          questionTitle: gradeModal.questionTitle,
          assessmentCode: gradeModal.assessmentCode,
          marks,
          maxMarks: gradeModal.maxMarks,
          feedback: feedback.trim() || "No feedback provided.",
          gradedAt: Date.now(),
        },
        ...prev,
      ]);
      setGradeModal(null);
      setItems((prev) => prev.filter((i) => i.answerId !== gradeModal.answerId));
    } catch (error: any) {
      const msg =
        error?.response?.data?.responseMessage ??
        error?.message ??
        "Failed to grade answer";
      toast.error(msg);
    } finally {
      setGradingId(null);
    }
  };

  const students = useMemo(() => {
    const map = new Map<string, string>();
    for (const i of items) map.set(i.studentId, i.studentLabel);
    return Array.from(map.entries()).sort((a, b) => a[1].localeCompare(b[1], undefined, { numeric: true }));
  }, [items]);

  const filtered = useMemo(() => {
    if (!selectedStudent) return [];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((i) => {
      if (i.studentId !== selectedStudent) return false;
      if (!q) return true;
      return (
        i.assessmentTitle.toLowerCase().includes(q) ||
        i.assessmentCode.toLowerCase().includes(q) ||
        i.questionTitle.toLowerCase().includes(q)
      );
    });
  }, [items, searchQuery, selectedStudent]);

  const groups = useMemo(() => {
    const map = new Map<string, AssessmentGroup>();
    for (const item of filtered) {
      const key = item.assessmentId;
      if (!map.has(key)) {
        map.set(key, {
          assessmentId: item.assessmentId,
          assessmentCode: item.assessmentCode,
          assessmentTitle: item.assessmentTitle,
          items: [],
        });
      }
      map.get(key)!.items.push(item);
    }
    return Array.from(map.values());
  }, [filtered]);

  return (
    <div>
      <div>
        <TeacherPageHeader
          eyebrow="Assessments"
          title="Assessment grading"
          description="Theory and board answers waiting for a mark, grouped by assessment."
          icon={ClipboardCheck}
          back={{ label: "Back", onClick: () => navigate(-1) }}
          actions={
            <button type="button" onClick={() => void fetchPending()} disabled={loading} className={tcBtn.secondary}>
              <RefreshCw className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          }
        />

        <div className="space-y-5">
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
            <div className="relative flex-1 max-w-md">
              <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--tc-subtle)]" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Search by assessment or question…"
                className="h-10 w-full rounded-xl border border-[var(--tc-line)] bg-white pl-10 pr-3 text-sm text-[var(--tc-muted)] focus:outline-none focus:ring-2 focus:ring-chestnut/15 focus:border-chestnut"
              />
            </div>
            <div className="relative sm:w-56">
              <Users className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--tc-subtle)]" />
              <select
                value={selectedStudent}
                onChange={(e) => setSelectedStudent(e.target.value)}
                className="h-10 w-full rounded-xl border border-[var(--tc-line)] bg-white pl-10 pr-3 text-sm text-[var(--tc-muted)] focus:outline-none focus:ring-2 focus:ring-chestnut/15 focus:border-chestnut appearance-none"
              >
                <option value="" disabled>
                  Select a student…
                </option>
                {students.map(([id, label]) => (
                  <option key={id} value={id}>
                    {label}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {loading ? (
            <div className="tc-card p-5" aria-busy>
              <TcSkeletonRows rows={4} />
            </div>
          ) : !selectedStudent ? (
            <div className="tc-card">
              <TcEmpty
                icon={Users}
                title="Pick a student"
                hint={
                  items.length === 0
                    ? "Theory and board answers that need a manual mark will appear here after students submit."
                    : "Choose a student from the dropdown above to see their pending answers."
                }
              />
            </div>
          ) : filtered.length === 0 ? (
            <div className="tc-card">
              <TcEmpty
                icon={CheckCircle2}
                title="No pending answers for this student"
                hint="Try a different student, or a different assessment/question search."
              />
            </div>
          ) : (
            <div className="space-y-4">
              {groups.map((group) => {
                const isOpen = expandedGroups.has(group.assessmentId);
                const studentCount = new Set(group.items.map((i) => i.studentId)).size;
                return (
                  <div key={group.assessmentId} className="rounded-2xl border border-[var(--tc-line)] bg-white overflow-hidden transition-all hover:shadow-sm">
                    <button
                      type="button"
                      onClick={() => toggleGroup(group.assessmentId)}
                      className="w-full flex items-center justify-between gap-3 px-5 py-4 text-left hover:bg-[var(--tc-sunken)] transition-colors"
                    >
                      <div className="min-w-0 flex-1">
                        <div className="flex items-center gap-2 mb-0.5">
                          <span className="text-[11px] font-mono text-chestnut bg-chestnut/10 px-2 py-0.5 rounded-full">
                            {group.assessmentCode}
                          </span>
                          <span className="text-[11px] text-[var(--tc-subtle)] font-medium">{group.items.length} pending answer{group.items.length > 1 ? "s" : ""}</span>
                        </div>
                        <h3 className="text-sm font-bold text-[var(--tc-ink)]">{group.assessmentTitle}</h3>
                        <div className="flex items-center gap-3 mt-1 text-xs text-[var(--tc-subtle)]">
                          <span className="flex items-center gap-1">
                            <FileQuestion className="w-3.5 h-3.5" />
                            {group.items.length} question{group.items.length > 1 ? "s" : ""}
                          </span>
                          <span className="flex items-center gap-1">
                            <Users className="w-3.5 h-3.5" />
                            {studentCount} student{studentCount > 1 ? "s" : ""}
                          </span>
                        </div>
                      </div>
                      <div className="shrink-0 text-[var(--tc-subtle)]">
                        {isOpen ? <ChevronDown className="w-5 h-5" /> : <ChevronRight className="w-5 h-5" />}
                      </div>
                    </button>

                    {isOpen && (
                      <div className="border-t border-[var(--tc-line)] divide-y divide-[var(--tc-line)]">
                        {group.items.map((item) => (
                          <div key={item.answerId} className="p-4 sm:p-5 hover:bg-[var(--tc-sunken)]/50 transition-colors">
                            <div className="flex items-start justify-between gap-3">
                              <div className="min-w-0 flex-1">
                                <div className="flex items-center gap-2 flex-wrap mb-1">
                                  <span className="text-[11px] bg-amber-50 text-amber-700 font-bold px-2 py-0.5 rounded-full">
                                    {getTypeLabel(item.questionType)}
                                  </span>
                                  {item.isSkipped && (
                                    <span className="text-[11px] bg-[var(--tc-brand-softer)] text-[var(--tc-subtle)] font-semibold px-2 py-0.5 rounded-full flex items-center gap-1">
                                      <SkipForward className="w-3 h-3" />
                                      Skipped
                                    </span>
                                  )}
                                </div>
                                <p className="text-xs text-[var(--tc-subtle)]">
                                  {item.studentLabel} · {item.questionTitle}
                                </p>
                              </div>
                              <div className="shrink-0 flex items-center gap-2">
                                <div className="text-right">
                                  <p className="text-xs text-[var(--tc-subtle)]">Max</p>
                                  <p className="text-lg font-bold text-[var(--tc-brand)]">{item.maxMarks}</p>
                                </div>
                                {item.boards && item.boards.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={(e) => { e.stopPropagation(); setBoardViewItem(item); }}
                                    className="inline-flex items-center gap-1.5 rounded-xl border border-[var(--tc-line)] px-3 py-2 text-xs font-semibold text-[var(--tc-muted)] hover:bg-[var(--tc-sunken)] transition-colors"
                                  >
                                    <BookOpen className="w-3.5 h-3.5" />
                                    Board
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={(e) => { e.stopPropagation(); openGradeModal(item); }}
                                  className="inline-flex items-center gap-1.5 rounded-xl bg-[var(--tc-brand)] px-3 py-2 text-xs font-semibold text-white hover:bg-[var(--tc-brand-hover)] transition-colors"
                                >
                                  <Star className="w-3.5 h-3.5" />
                                  Grade
                                </button>
                              </div>
                            </div>

                            <div className="mt-3 rounded-xl bg-[var(--tc-sunken)] border border-[var(--tc-line)] p-3">
                              <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase tracking-wider mb-1">Student Answer</p>
                              <div className="text-sm text-[var(--tc-muted)] [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1 line-clamp-3"
                                dangerouslySetInnerHTML={{ __html: item.typedAnswer || (item.isSkipped ? "(Skipped)" : "(No answer provided)") }}
                              />
                            </div>

                            {item.attemptStatus && (
                              <div className="mt-2 flex items-center gap-1.5">
                                {item.attemptStatus === "Submitted" ? (
                                  <CheckCircle2 className="w-3 h-3 text-emerald-500" />
                                ) : (
                                  <AlertCircle className="w-3 h-3 text-amber-500" />
                                )}
                                <span className="text-[11px] text-[var(--tc-subtle)]">{item.attemptStatus}</span>
                              </div>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {selectedStudent && recentlyGraded.some((r) => r.studentId === selectedStudent) && (
            <div className="tc-card">
              <div className="flex items-center gap-2 px-5 py-3.5 border-b border-[var(--tc-line)]">
                <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                <h3 className="text-sm font-bold text-[var(--tc-ink)]">Graded just now</h3>
                <span className="text-[11px] text-[var(--tc-subtle)]">
                  ({recentlyGraded.filter((r) => r.studentId === selectedStudent).length} this session)
                </span>
              </div>
              <div className="divide-y divide-[var(--tc-line)]">
                {recentlyGraded.filter((r) => r.studentId === selectedStudent).map((r) => (
                  <div key={`${r.answerId}-${r.gradedAt}`} className="flex items-start justify-between gap-3 px-5 py-3">
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[var(--tc-ink)] truncate">
                        {r.studentLabel} <span className="text-[var(--tc-subtle)] font-normal">· {r.questionTitle}</span>
                      </p>
                      <p className="text-xs text-[var(--tc-subtle)] mt-0.5 truncate">
                        {r.assessmentCode} · "{r.feedback}"
                      </p>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5 text-sm font-bold text-emerald-600">
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      {r.marks}/{r.maxMarks}
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>

      {gradeModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 px-4">
          <div className="w-full max-w-lg rounded-2xl bg-white shadow-xl overflow-hidden">
            <div className="bg-gradient-to-r from-[var(--tc-brand)] to-[var(--tc-brand-hover)] px-5 py-4">
              <h3 className="text-base font-bold text-white">Grade Answer</h3>
              <p className="text-xs text-blue-200 mt-0.5">
                {gradeModal.studentLabel} · {gradeModal.assessmentCode}
              </p>
            </div>

            <div className="p-5 space-y-4 max-h-[70vh] overflow-y-auto">
              <div className="rounded-xl bg-[var(--tc-sunken)] border border-[var(--tc-line)] p-3">
                <p className="text-[11px] font-semibold text-[var(--tc-subtle)] uppercase tracking-wider mb-1">Question</p>
                <p className="text-sm font-semibold text-[var(--tc-ink)]">{gradeModal.questionTitle}</p>
                {gradeModal.questionText && gradeModal.questionText.trim() !== gradeModal.questionTitle.trim() && (
                  <p className="text-xs text-[var(--tc-muted)] mt-1 whitespace-pre-wrap">{gradeModal.questionText}</p>
                )}
              </div>

              <div className="rounded-xl bg-amber-50 border border-amber-100 p-3">
                <p className="text-[11px] font-semibold text-amber-700 uppercase tracking-wider mb-1">Student Answer</p>
                {gradeModal.boards && gradeModal.boards.length > 0 ? (
                  <div className="flex flex-col items-center gap-2 py-2">
                    <p className="text-xs text-amber-600">{gradeModal.boards.length} board{gradeModal.boards.length > 1 ? "s" : ""} with {gradeModal.boards.reduce((s, b) => s + b.strokeCount, 0)} total strokes</p>
                    <button
                      type="button"
                      onClick={() => setBoardViewItem(gradeModal)}
                      className="inline-flex items-center gap-1.5 rounded-lg bg-amber-100 px-3 py-1.5 text-xs font-semibold text-amber-800 hover:bg-amber-200 transition-colors"
                    >
                      <BookOpen className="w-3.5 h-3.5" />
                      View Board Answer
                    </button>
                  </div>
                ) : (
                  <div className="text-sm text-amber-900 [&_ul]:list-disc [&_ul]:pl-5 [&_ol]:list-decimal [&_ol]:pl-5 [&_p]:mb-1"
                    dangerouslySetInnerHTML={{ __html: gradeModal.typedAnswer || (gradeModal.isSkipped ? "(Skipped)" : "(No answer provided)") }}
                  />
                )}
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--tc-muted)] block mb-1.5">
                  Marks (0 – {gradeModal.maxMarks})
                </label>
                <div className="flex items-center gap-3">
                  <input
                    type="number"
                    min={0}
                    max={gradeModal.maxMarks}
                    value={marksInput}
                    onChange={(e) => setMarksInput(e.target.value)}
                    onBlur={() => {
                      const n = Math.max(0, Math.min(gradeModal.maxMarks, Number(marksInput) || 0));
                      setMarksInput(String(n));
                    }}
                    className="w-24 h-10 rounded-xl border border-[var(--tc-line)] text-center text-sm font-bold text-[var(--tc-ink)] focus:outline-none focus:ring-2 focus:ring-chestnut/15"
                  />
                  <span className="text-xs text-[var(--tc-subtle)]">/ {gradeModal.maxMarks}</span>
                </div>
              </div>

              <div>
                <label className="text-xs font-semibold text-[var(--tc-muted)] block mb-1.5">
                  <MessageSquare className="w-3.5 h-3.5 inline mr-1" />
                  Feedback <span className="text-[var(--tc-subtle)] font-normal">(optional)</span>
                </label>
                <textarea
                  value={feedback}
                  onChange={(e) => setFeedback(e.target.value)}
                  rows={3}
                  placeholder="Provide feedback on the student's answer… (optional)"
                  className="w-full rounded-xl border border-[var(--tc-line)] p-3 text-sm text-[var(--tc-muted)] placeholder:text-[var(--tc-subtle)] focus:outline-none focus:ring-2 focus:ring-chestnut/15 resize-none"
                />
              </div>
            </div>

            <div className="border-t border-[var(--tc-line)] px-5 py-4 flex items-center justify-end gap-3">
              <button
                type="button"
                onClick={() => setGradeModal(null)}
                className="h-10 px-5 rounded-xl border border-[var(--tc-line)] text-sm font-semibold text-[var(--tc-muted)] hover:bg-[var(--tc-sunken)] transition-colors"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={handleGrade}
                disabled={gradingId === gradeModal.answerId}
                className="inline-flex items-center gap-1.5 h-10 px-5 rounded-xl bg-[var(--tc-brand)] text-sm font-semibold text-white hover:bg-[var(--tc-brand-hover)] transition-colors disabled:opacity-50"
              >
                {gradingId === gradeModal.answerId ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <CheckCircle2 className="w-4 h-4" />
                )}
                Submit Grade
              </button>
            </div>
          </div>
        </div>
      )}

      {boardViewItem?.boards && boardViewItem.boards.length > 0 && (
        <BoardViewerModal
          boards={boardViewItem.boards}
          studentName={boardViewItem.studentLabel}
          questionTitle={boardViewItem.questionTitle}
          onClose={() => setBoardViewItem(null)}
        />
      )}
    </div>
  );
};

export default PendingGradingPage;
