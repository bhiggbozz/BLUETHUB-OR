import { useEffect, useMemo, useState } from "react";
import { useNavigate } from "react-router-dom";
import { TeacherPageHeader } from "../component/ui/primitives";
import { assessmentService, type TeacherAssessmentItem } from "@/services/assessment";
import {
  BarChart3,
  Clock,
  FileQuestion,
  Loader2,
  Search,
  Target,
} from "lucide-react";
import toast from "react-hot-toast";
import AssessmentAnalyticsModal from "./assessment-analytics-modal";

/**
 * Exam Focus — pick an assessment (WAEC-style or any other) and see exactly
 * which questions the class is weak on, via per-question pass rate. This is
 * the same analytics view reachable by clicking a code on Manage Assessments;
 * this page exists as a dedicated, analytics-first entry point instead of
 * requiring the teacher to go through assessment management first.
 */
const ExamFocusPage = () => {
  const navigate = useNavigate();

  const [assessments, setAssessments] = useState<TeacherAssessmentItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState("");
  const [analyticsAssessmentId, setAnalyticsAssessmentId] = useState<string | null>(null);

  useEffect(() => {
    void loadAssessments();
  }, []);

  const loadAssessments = async () => {
    setLoading(true);
    try {
      const res = await assessmentService.getTeacherList();
      setAssessments(res.data?.data ?? []);
    } catch {
      toast.error("Failed to load assessments.");
      setAssessments([]);
    } finally {
      setLoading(false);
    }
  };

  const filtered = useMemo(() => {
    if (!searchQuery.trim()) return assessments;
    const q = searchQuery.toLowerCase();
    return assessments.filter(
      (a) => a.title.toLowerCase().includes(q) || a.code.toLowerCase().includes(q),
    );
  }, [assessments, searchQuery]);

  return (
    <div>
      <div>
        <TeacherPageHeader
          eyebrow="Assessments"
          title="Exam focus"
          description="Pick an assessment to see the pass rate for every question, and spot the topics the class needs more work on before the real exam."
          icon={BarChart3}
          back={{ label: "Back", onClick: () => navigate(-1) }}
        />

        <div className="space-y-5">

          <div className="relative max-w-md">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-[var(--tc-subtle)]" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search by title or code…"
              className="h-10 w-full rounded-xl border border-[var(--tc-line)] bg-white pl-10 pr-3 text-sm text-[var(--tc-muted)] focus:outline-none focus:ring-2 focus:ring-chestnut/15 focus:border-chestnut"
            />
          </div>

          {loading ? (
            <div className="flex items-center justify-center gap-2 py-20 text-[var(--tc-subtle)]">
              <Loader2 className="w-5 h-5 animate-spin" />
              <span className="text-sm">Loading assessments…</span>
            </div>
          ) : filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <div className="w-14 h-14 rounded-full bg-[var(--tc-brand-softer)] flex items-center justify-center mb-3">
                <BarChart3 className="w-7 h-7 text-slate-300" />
              </div>
              <p className="text-sm font-semibold text-[var(--tc-muted)]">
                {assessments.length === 0 ? "No assessments yet" : "No assessments match your search"}
              </p>
              <p className="text-xs text-[var(--tc-subtle)] mt-1 max-w-xs">
                {assessments.length === 0
                  ? "Create an assessment first, then come back here once students have attempted it."
                  : "Try adjusting your search query."}
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filtered.map((a) => (
                <button
                  key={a.assessmentId}
                  type="button"
                  onClick={() => setAnalyticsAssessmentId(a.assessmentId)}
                  className="group w-full text-left rounded-xl border border-[var(--tc-line)] bg-white hover:border-chestnut/40 hover:shadow-sm transition-all px-4 sm:px-5 py-4 flex items-center justify-between gap-3"
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="text-[11px] font-mono text-chestnut bg-chestnut/10 px-2 py-0.5 rounded-full">
                        {a.code}
                      </span>
                      {(() => {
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
                    </div>
                  </div>
                  <span className="hidden shrink-0 items-center gap-1.5 rounded-lg bg-[var(--tc-brand-softer)] px-2.5 py-1.5 text-xs font-semibold text-[var(--tc-brand)] transition-colors group-hover:bg-[var(--tc-brand-soft)] sm:inline-flex">
                    <BarChart3 className="size-3.5" />
                    View pass rates
                  </span>
                  <BarChart3 className="size-4 shrink-0 text-[var(--tc-brand)] sm:hidden" />
                </button>
              ))}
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

export default ExamFocusPage;
