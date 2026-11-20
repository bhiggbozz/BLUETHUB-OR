import { useEffect, useMemo, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { BookOpen } from "lucide-react";
import { Card, Skeleton } from "@bluethub/ui-kit";
import { schoolService } from "@/services/school";
import { moduleService, type ModuleStudent } from "@/services/module";
import {
  performanceService,
  type SubjectClassroomPerformanceDto,
  type SubjectTopicPerformanceDto,
} from "@/services/performance";
import PageHeader from "@/component/page-header";
import { FilterSelect, PASS_MARK, Stat, StudentResultsList, fmtPercent, normalizeStudent, scoreTone, useClassrooms } from "./shared";

interface SubjectInfo {
  id: string;
  name: string;
}

/**
 * One subject in one class: the class's results in it, which topics are
 * weakest, and each student's attempts in that subject.
 */
const AssessmentBySubject = () => {
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const { classrooms, loading: loadingClasses, selectedId: classroomId, setSelectedId: setClassroomId } = useClassrooms();
  const [subjects, setSubjects] = useState<SubjectInfo[]>([]);
  const [subjectId, setSubjectId] = useState("");
  const [students, setStudents] = useState<ModuleStudent[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);
  const [classStats, setClassStats] = useState<SubjectClassroomPerformanceDto | null>(null);
  const [topics, setTopics] = useState<SubjectTopicPerformanceDto[]>([]);
  const [loadingSubject, setLoadingSubject] = useState(false);

  // Subjects of the class (first one preselected).
  useEffect(() => {
    if (!classroomId) return;
    setSubjects([]);
    setSubjectId("");
    schoolService
      .getSubjectsByClassroomId(classroomId)
      .then((res) => {
        const obj = (res.data as any)?.data ?? {};
        const all = [...(obj.majorSubjects ?? obj.MajorSubjects ?? []), ...(obj.minorSubjects ?? obj.MinorSubjects ?? [])];
        const mapped = all
          .map((s: any) => ({ id: String(s.id ?? s.subjectId ?? ""), name: String(s.subject ?? s.subjectName ?? s.name ?? "") }))
          .filter((s) => s.id);
        setSubjects(mapped);
        if (mapped[0]) setSubjectId(mapped[0].id);
      })
      .catch(() => setSubjects([]));
  }, [classroomId]);

  // Students of the class (not every student in the school matched by name).
  useEffect(() => {
    if (!classroomId) return;
    let cancelled = false;
    setLoadingStudents(true);
    moduleService
      .getStudentsByClassroom(classroomId)
      .then((res) => {
        const data = (res.data as any)?.data ?? [];
        if (!cancelled) setStudents((Array.isArray(data) ? data : []).map(normalizeStudent).filter((s) => s.id));
      })
      .catch(() => !cancelled && setStudents([]))
      .finally(() => !cancelled && setLoadingStudents(false));
    return () => {
      cancelled = true;
    };
  }, [classroomId]);

  // The class's results in this subject + topic breakdown.
  useEffect(() => {
    if (!classroomId || !subjectId) return;
    let cancelled = false;
    setLoadingSubject(true);
    Promise.allSettled([
      performanceService.getSubjectClassrooms(subjectId),
      performanceService.getSubjectTopicPerformance(subjectId, classroomId),
    ]).then(([cls, tps]) => {
      if (cancelled) return;
      const rows: SubjectClassroomPerformanceDto[] = cls.status === "fulfilled" ? ((cls.value.data as any)?.data ?? []) : [];
      setClassStats(rows.find((r) => r.classroomId === classroomId) ?? null);
      setTopics(tps.status === "fulfilled" ? ((tps.value.data as any)?.data ?? []) : []);
      setLoadingSubject(false);
    });
    return () => {
      cancelled = true;
    };
  }, [classroomId, subjectId]);

  const subjectName = subjects.find((s) => s.id === subjectId)?.name;
  const className = classrooms.find((c) => c.classroomId === classroomId)?.className;
  // Weakest scored topics first, unscored last.
  const sortedTopics = useMemo(
    () => [...topics].sort((a, b) => (a.averageScore ?? Infinity) - (b.averageScore ?? Infinity)),
    [topics]
  );

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        <PageHeader title="Results by subject" description="How a class is doing in one subject, topic by topic." icon={BookOpen} onMenu={openMobileNav} />
        <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
          <Card className="grid gap-3 p-4 sm:grid-cols-2 sm:p-5">
            <FilterSelect
              label="Class"
              value={classroomId}
              onChange={setClassroomId}
              options={classrooms.map((c) => ({ id: c.classroomId, name: c.className }))}
              placeholder={loadingClasses ? "Loading classes…" : "Choose a class"}
              disabled={loadingClasses}
            />
            <FilterSelect
              label="Subject"
              value={subjectId}
              onChange={setSubjectId}
              options={subjects}
              placeholder={classroomId ? (subjects.length ? "Choose a subject" : "No subjects in this class") : "Choose a class first"}
              disabled={!classroomId || subjects.length === 0}
            />
          </Card>

          {subjectId && (
            <>
              {/* Class results in the subject */}
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                {loadingSubject ? (
                  Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-20 rounded-xl" />)
                ) : (
                  <>
                    <Stat label="Average score" value={fmtPercent(classStats?.averageScorePercent)} tone={scoreTone(classStats?.averageScorePercent)} />
                    <Stat label="Pass rate" value={fmtPercent(classStats?.passRate)} tone={scoreTone(classStats?.passRate)} />
                    <Stat
                      label="Attempts"
                      value={classStats ? `${classStats.completedAttempts}/${classStats.totalAttempts}` : "—"}
                      hint="Completed / started"
                    />
                    <Stat
                      label="Last activity"
                      value={<span className="text-sm">{classStats?.lastActivityDate ? new Date(classStats.lastActivityDate).toLocaleDateString() : "—"}</span>}
                    />
                  </>
                )}
              </div>

              {/* Topic breakdown */}
              <Card className="gap-3 p-4 sm:p-5">
                <div>
                  <h2 className="text-sm font-semibold text-foreground">Topics</h2>
                  <p className="text-[11px] text-muted-foreground">
                    Average score per topic in {subjectName}
                    {className && ` for ${className}`}, weakest first. Below {PASS_MARK}% needs attention.
                  </p>
                </div>
                {loadingSubject ? (
                  <Skeleton className="h-24 w-full rounded-lg" />
                ) : sortedTopics.length === 0 ? (
                  <p className="py-4 text-center text-xs text-muted-foreground">No topic results yet for this subject.</p>
                ) : (
                  <ul className="space-y-3">
                    {sortedTopics.map((t) => {
                      const score = t.averageScore;
                      return (
                        <li key={t.topicId}>
                          <div className="flex items-baseline justify-between gap-3 text-sm">
                            <span className="truncate text-foreground">{t.topicName}</span>
                            <span className="shrink-0 text-xs tabular-nums text-muted-foreground">
                              {t.quizCount} quiz{t.quizCount === 1 ? "" : "zes"} ·{" "}
                              <span className={`font-semibold ${scoreTone(score)}`}>{fmtPercent(score)}</span>
                            </span>
                          </div>
                          <div className="mt-1.5 h-2 overflow-hidden rounded-full bg-chestnut/10">
                            <div
                              className={`h-full rounded-full ${score == null ? "" : score >= PASS_MARK ? "bg-chestnut" : "bg-red-500"}`}
                              style={{ width: `${Math.max(0, Math.min(100, score ?? 0))}%` }}
                            />
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </Card>
            </>
          )}

          <StudentResultsList
            students={students}
            loading={loadingClasses || loadingStudents}
            subjectName={subjectName}
            contextLabel={[className, subjectName].filter(Boolean).join(" · ")}
          />
        </div>
      </div>
    </div>
  );
};

export default AssessmentBySubject;
