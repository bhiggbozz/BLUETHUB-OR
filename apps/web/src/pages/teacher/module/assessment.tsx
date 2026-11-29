import { useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AxiosError } from "axios";
import { motion } from "framer-motion";
import { ClipboardCheck, FileText, Plus, Settings2, Users } from "lucide-react";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import { performanceService, type ClassroomAssessmentPerformanceDto } from "@/services/performance";
import { FormSelect } from "@/component/shared/form-select";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { TcBadge, TcEmpty, TcError, TcSkeletonRows, TcStat, TeacherPageHeader, tcBtn, tcScoreTone, tcSelect, tcToneText } from "../component/ui/primitives";

const pct = (n: number | null | undefined) => (n == null || Number.isNaN(n) ? "—" : `${Math.round(n)}%`);

/** How each assessment given to one of the teacher's classes went. */
const ModuleAssessment = () => {
  const { user } = useAuthContext();
  const classrooms = useMemo(() => {
    const rd = user?.roleData;
    return rd && isTeacherRoleData(rd) ? rd.classrooms.map((c) => ({ id: String(c.classroomId), name: c.className ?? "Class" })) : [];
  }, [user]);

  const [classroomId, setClassroomId] = useState("");
  useEffect(() => {
    if (!classroomId && classrooms[0]) setClassroomId(classrooms[0].id);
  }, [classrooms, classroomId]);

  const [rows, setRows] = useState<ClassroomAssessmentPerformanceDto[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);

  useEffect(() => {
    if (!classroomId) return;
    let cancelled = false;
    setLoading(true);
    setError(null);
    performanceService
      .getClassroomAssessmentPerformance(classroomId)
      .then((res) => {
        if (!cancelled) setRows(res.data?.data ?? []);
      })
      .catch((err) => {
        if (cancelled) return;
        const status = err instanceof AxiosError ? err.response?.status : undefined;
        const msg = err instanceof AxiosError ? err.response?.data?.responseMessage : undefined;
        setError(
          status === 403
            ? "Your account isn't allowed to view class-wide assessment results. Ask an administrator if you need access."
            : msg || "We couldn't load assessment results for this class."
        );
        setRows([]);
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [classroomId, nonce]);

  const summary = useMemo(() => {
    const attempted = rows.filter((r) => r.totalAttempts > 0);
    const avg = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : null);
    return {
      count: rows.length,
      avgScore: avg(attempted.map((r) => r.averageScorePercent)),
      avgPass: avg(attempted.map((r) => r.passRate)),
      inProgress: rows.reduce((n, r) => n + r.inProgressAttempts, 0),
    };
  }, [rows]);

  const className = classrooms.find((c) => c.id === classroomId)?.name;

  return (
    <div>
      <TeacherPageHeader
        eyebrow="My classroom"
        title="Classroom assessments"
        description="How each class did on the assessments it was given: averages, pass rates, and who hasn't started."
        icon={ClipboardCheck}
        actions={
          <>
            <Link to="/teacher/assessment/manage" className={tcBtn.secondary}>
              <Settings2 />
              Manage
            </Link>
            <Link to="/teacher/assessment/config" className={tcBtn.primary}>
              <Plus />
              New assessment
            </Link>
          </>
        }
      />

      {classrooms.length === 0 ? (
        <div className="tc-card">
          <TcEmpty icon={Users} title="No classes assigned" hint="Assessment results appear here once you're assigned to a class." />
        </div>
      ) : (
        <div className="space-y-5">
          <div className="tc-card flex flex-col gap-3 p-4 sm:flex-row sm:items-center">
            <label htmlFor="classroom-assessment-class" className="tc-eyebrow shrink-0">
              Class
            </label>
            <div className="sm:w-72">
              <FormSelect
                id="classroom-assessment-class"
                value={classroomId}
                onValueChange={setClassroomId}
                options={classrooms.map((c) => ({ value: c.id, label: c.name }))}
                className={tcSelect}
              />
            </div>
          </div>

          {loading ? (
            <div className="tc-card p-5">
              <TcSkeletonRows rows={4} />
            </div>
          ) : error ? (
            <div className="tc-card p-5">
              <TcError message={error} onRetry={() => setNonce((n) => n + 1)} />
            </div>
          ) : rows.length === 0 ? (
            <div className="tc-card">
              <TcEmpty
                icon={FileText}
                title={`No assessments for ${className ?? "this class"} yet`}
                hint="Create an assessment and assign it to this class to see results here."
                action={
                  <Link to="/teacher/assessment/config" className={tcBtn.primary}>
                    <Plus />
                    Create assessment
                  </Link>
                }
              />
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
                <TcStat label="Assessments" value={summary.count} tone="brand" />
                <TcStat label="Average score" value={pct(summary.avgScore)} tone={summary.avgScore == null ? "neutral" : tcScoreTone(summary.avgScore)} />
                <TcStat label="Average pass rate" value={pct(summary.avgPass)} tone={summary.avgPass == null ? "neutral" : tcScoreTone(summary.avgPass)} />
                <TcStat label="Attempts in progress" value={summary.inProgress} tone={summary.inProgress > 0 ? "warn" : "neutral"} />
              </div>

              <motion.ul variants={stagger(0.04)} initial="hidden" animate="show" className="grid gap-4 lg:grid-cols-2">
                {rows.map((a) => {
                  const notStarted = Math.max(0, a.totalStudents - a.totalAttempts);
                  const attempted = a.totalAttempts > 0;
                  return (
                    <motion.li key={a.assessmentId} variants={fadeUp} className="tc-card flex flex-col p-5">
                      <div className="flex items-start justify-between gap-3">
                        <div className="min-w-0">
                          <h3 className="truncate text-[15px] font-semibold text-[var(--tc-ink)]">{a.title}</h3>
                          <p className="font-mono text-[11px] text-[var(--tc-subtle)]">{a.code}</p>
                        </div>
                        <div className="text-right">
                          <p className={cn("tc-num text-2xl font-semibold", attempted ? tcToneText[tcScoreTone(a.averageScorePercent)] : "text-[var(--tc-subtle)]")}>
                            {attempted ? pct(a.averageScorePercent) : "—"}
                          </p>
                          <p className="text-[10.5px] text-[var(--tc-subtle)]">average</p>
                        </div>
                      </div>

                      {!attempted ? (
                        <p className="mt-4 rounded-xl bg-[var(--tc-sunken)] px-3 py-3 text-center text-xs text-[var(--tc-subtle)]">
                          None of the {a.totalStudents} student{a.totalStudents === 1 ? "" : "s"} have started this yet.
                        </p>
                      ) : (
                        <>
                          <div className="mt-4 flex flex-wrap gap-1.5">
                            <TcBadge tone="neutral">{a.totalStudents} students</TcBadge>
                            <TcBadge tone="brand">
                              {a.completedAttempts}/{a.totalAttempts} submitted
                            </TcBadge>
                            <TcBadge tone="good">{a.passedCount} passed</TcBadge>
                            <TcBadge tone="bad">{a.failedCount} not passed</TcBadge>
                            {notStarted > 0 && <TcBadge tone="warn">{notStarted} not started</TcBadge>}
                          </div>
                          <div className="mt-4">
                            <div className="mb-1 flex justify-between text-[11px] text-[var(--tc-subtle)]">
                              <span>Pass rate</span>
                              <span className={cn("tc-num font-semibold", tcToneText[tcScoreTone(a.passRate)])}>{pct(a.passRate)}</span>
                            </div>
                            <div className="h-2 overflow-hidden rounded-full bg-[var(--tc-brand-soft)]">
                              <div
                                className={cn("h-full rounded-full", a.passRate >= 70 ? "bg-emerald-500" : a.passRate >= 40 ? "bg-amber-500" : "bg-rose-500")}
                                style={{ width: `${Math.min(100, Math.max(0, a.passRate))}%` }}
                              />
                            </div>
                          </div>
                          {a.inProgressAttempts > 0 && <p className="mt-2 text-[11px] text-amber-700">{a.inProgressAttempts} still in progress</p>}
                        </>
                      )}
                    </motion.li>
                  );
                })}
              </motion.ul>
            </>
          )}
        </div>
      )}
    </div>
  );
};

export default ModuleAssessment;
