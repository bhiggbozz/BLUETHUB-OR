import { useMemo } from "react";
import { Link } from "react-router-dom";
import { UserCheck, UserSearch } from "lucide-react";
import { TeacherPageHeader, tcBtn } from "../component/ui/primitives";
import { isTeacherRoleData, useAuthContext } from "@/contexts/auth-context";
import StudentRecords from "../attendance/student-records";

interface Option {
  id: string;
  name: string;
}

interface ClassroomOption extends Option {
  subjects: Option[];
}

const ModuleAttendance = () => {
  const { user } = useAuthContext();

  const classrooms = useMemo<ClassroomOption[]>(() => {
    const rd = user?.roleData;
    if (!rd || !isTeacherRoleData(rd)) return [];
    return rd.classrooms.map((c) => ({
      id: String(c.classroomId),
      name: c.className ?? "Class",
      subjects: (c.subjects ?? []).map((s) => ({
        id: String(s.subjectId),
        name: s.subjectName ?? "",
      })),
    }));
  }, [user]);

  return (
    <div className="mx-auto max-w-4xl">
      <TeacherPageHeader
        eyebrow="My classroom"
        title="Attendance records"
        description="Look up a student's attendance history across your classes and subjects."
        icon={UserSearch}
        actions={
          <Link to="/teacher/attendance" className={tcBtn.primary}>
            <UserCheck />
            Take attendance
          </Link>
        }
      />
      <StudentRecords classrooms={classrooms} roleId={user?.roleId} />
    </div>
  );
};

export default ModuleAttendance;
