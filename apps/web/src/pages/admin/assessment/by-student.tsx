import { useEffect, useState } from "react";
import { useOutletContext } from "react-router-dom";
import { UserSearch } from "lucide-react";
import { Card } from "@bluethub/ui-kit";
import { moduleService, type ModuleStudent } from "@/services/module";
import PageHeader from "@/component/page-header";
import { FilterSelect, StudentResultsList, normalizeStudent, useClassrooms } from "./shared";

/** Results per student: pick a class, then open any student to see their attempts. */
const AssessmentByStudent = () => {
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>();
  const { classrooms, loading: loadingClasses, selectedId, setSelectedId } = useClassrooms();
  const [students, setStudents] = useState<ModuleStudent[]>([]);
  const [loadingStudents, setLoadingStudents] = useState(true);

  useEffect(() => {
    if (!selectedId) return;
    let cancelled = false;
    setLoadingStudents(true);
    moduleService
      .getStudentsByClassroom(selectedId)
      .then((res) => {
        const data = (res.data as any)?.data ?? [];
        if (!cancelled) setStudents((Array.isArray(data) ? data : []).map(normalizeStudent).filter((s) => s.id));
      })
      .catch(() => !cancelled && setStudents([]))
      .finally(() => !cancelled && setLoadingStudents(false));
    return () => {
      cancelled = true;
    };
  }, [selectedId]);

  const className = classrooms.find((c) => c.classroomId === selectedId)?.className;

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        <PageHeader title="Results by student" description="Each student’s scores and recent attempts." icon={UserSearch} onMenu={openMobileNav} />
        <div className="mx-auto max-w-4xl space-y-4 p-4 sm:p-6">
          <Card className="p-4 sm:p-5">
            <div className="sm:max-w-xs">
              <FilterSelect
                label="Class"
                value={selectedId}
                onChange={setSelectedId}
                options={classrooms.map((c) => ({ id: c.classroomId, name: c.className }))}
                placeholder={loadingClasses ? "Loading classes…" : "Choose a class"}
                disabled={loadingClasses}
              />
            </div>
          </Card>
          <StudentResultsList students={students} loading={loadingClasses || loadingStudents} contextLabel={className} />
        </div>
      </div>
    </div>
  );
};

export default AssessmentByStudent;
