import { useEffect, useState } from "react";
import { AlertTriangle, Users } from "lucide-react";
import { moduleService } from "@/services/module";
import { schoolService } from "@/services/school";
import { UserRole } from "@/utils/validate";
import AttendanceStatsPanel from "@/component/attendance-stats-panel";
import { FormSelect } from "@/component/shared/form-select";
import { cn } from "@/lib/utils";
import { tcSelect } from "../component/ui/primitives";

interface ClassroomOption {
  id: string;
  name: string;
  subjects: Option[];
}

interface Props {
  /** Role-scoped (teacher) or full (admin) list of classes to pick from. */
  classrooms: ClassroomOption[];
  classroomsLoading?: boolean;
  roleId?: number;
  /** Class selected on the "Take attendance" tab (prefill). */
  initialClassroomId?: string;
  /** Subject already chosen on the "Take attendance" tab (may be empty). */
  initialSubjectId?: string;
}

interface Option {
  id: string;
  name: string;
}

const inputCls = cn("mt-1.5", tcSelect);

const StudentRecords = ({
  classrooms,
  classroomsLoading,
  roleId,
  initialClassroomId,
  initialSubjectId,
}: Props) => {
  // Scope rules by role:
  //  - SubjectTeacher → only "By subject" (they never see class-wide records).
  //  - ClassTeacher / HeadTeacher / Admin → "By class" AND "By subject"
  //    (a class teacher cannot TAKE subject attendance, but can VIEW subject records).
  const isSubjectTeacher = roleId === UserRole.SubjectTeacher;
  const canClassScope = !isSubjectTeacher;

  // The class is chosen right here on this tab (not inherited from "Take attendance").
  const [classroomId, setClassroomId] = useState(initialClassroomId ?? "");

  const [students, setStudents] = useState<Option[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentsError, setStudentsError] = useState<string | null>(null);

  const [studentId, setStudentId] = useState("");

  const [subjectOptions, setSubjectOptions] = useState<Option[]>([]);
  const [subjectsLoading, setSubjectsLoading] = useState(false);

  // Subject list for the "By subject" scope. Prefer the class's role-assigned
  // subjects; fall back to the API (admins, or role data that has not hydrated yet).
  useEffect(() => {
    const fromClass = classrooms.find((c) => c.id === classroomId)?.subjects ?? [];
    setSubjectOptions(fromClass);
    if (fromClass.length > 0 || !classroomId) return;
    let cancelled = false;
    setSubjectsLoading(true);
    schoolService
      .getSubjectsByClassroomId(classroomId)
      .then((res) => {
        if (cancelled) return;
        const payload = (res as any).data?.data ?? (res as any).data ?? [];
        const mapped = (Array.isArray(payload) ? payload : [])
          .map((s: any) => ({
            id: String(s.id ?? s.subjectId ?? ""),
            name: String(s.name ?? s.subjectName ?? ""),
          }))
          .filter((o: Option) => o.id);
        setSubjectOptions(mapped);
      })
      .catch(() => {
        /* leave subjects empty — student picker still works */
      })
      .finally(() => {
        if (!cancelled) setSubjectsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [classroomId, classrooms]);

  // Roster for the student picker.
  useEffect(() => {
    if (!classroomId) {
      setStudents([]);
      setStudentId("");
      return;
    }
    let cancelled = false;
    setStudentsLoading(true);
    setStudentsError(null);
    moduleService
      .getStudentsByClassroom(classroomId)
      .then((res) => {
        if (cancelled) return;
        const payload = (res.data as any)?.data ?? res.data ?? [];
        const rows = Array.isArray(payload) ? payload : [];
        setStudents(
          rows
            .map((s: any) => ({
              id: String(s.id ?? ""),
              name: [s.firstName, s.lastName].filter(Boolean).join(" ").trim() || String(s.userName ?? ""),
            }))
            .filter((o: Option) => o.id),
        );
      })
      .catch(() => {
        if (!cancelled) setStudentsError("Could not load this class's students.");
      })
      .finally(() => {
        if (!cancelled) setStudentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [classroomId]);

  // Reset the student picker when the class changes.
  useEffect(() => {
    setStudentId("");
  }, [classroomId]);

  const studentName = students.find((s) => s.id === studentId)?.name ?? "";

  return (
    <section className="tc-card p-5 sm:p-6">
      <div className="mb-5 flex items-start gap-3">
        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]">
          <Users className="size-5" />
        </span>
        <div>
          <h2 className="text-[15px] font-semibold text-[var(--tc-ink)]">Student attendance records</h2>
          <p className="text-xs text-[var(--tc-subtle)]">Pick a class, then a student, to see their attendance for a period.</p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label className="tc-eyebrow">Class</label>
          <FormSelect
            value={classroomId}
            onValueChange={setClassroomId}
            placeholder={classroomsLoading ? "Loading classes…" : "Choose a class…"}
            emptyMessage={classroomsLoading ? "Loading classes…" : "No classes found"}
            options={classrooms.map((c) => ({ value: String(c.id), label: c.name }))}
            className={inputCls}
            aria-label="Class"
          />
        </div>

        <div>
          <label className="tc-eyebrow">Student</label>
          <FormSelect
            value={studentId}
            onValueChange={setStudentId}
            disabled={!classroomId}
            placeholder={!classroomId ? "Choose a class first…" : studentsLoading ? "Loading students…" : "Choose a student…"}
            emptyMessage={studentsLoading ? "Loading students…" : "No students in this class"}
            options={students.map((s) => ({ value: String(s.id), label: s.name }))}
            className={inputCls}
            aria-label="Student"
          />
          {studentsError && (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-rose-600">
              <AlertTriangle className="size-3.5" /> {studentsError}
            </p>
          )}
        </div>
      </div>

      {!classroomId ? (
        <p className="mt-6 rounded-2xl border border-dashed border-[var(--tc-line-strong)] bg-[var(--tc-sunken)] px-4 py-10 text-center text-sm text-[var(--tc-subtle)]">
          Choose a class above to see a student's attendance records.
        </p>
      ) : !studentId ? (
        <p className="mt-6 rounded-2xl border border-dashed border-[var(--tc-line-strong)] bg-[var(--tc-sunken)] px-4 py-10 text-center text-sm text-[var(--tc-subtle)]">
          Choose a student above to see their attendance for the selected period.
        </p>
      ) : (
        <AttendanceStatsPanel
          studentId={studentId}
          studentName={studentName}
          classroomId={classroomId}
          subjectOptions={subjectOptions}
          subjectsLoading={subjectsLoading}
          canClassScope={canClassScope}
          initialSubjectId={initialSubjectId}
        />
      )}
    </section>
  );
};

export default StudentRecords;
