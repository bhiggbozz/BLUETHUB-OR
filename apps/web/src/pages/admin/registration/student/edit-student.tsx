import { useEffect, useMemo, useState } from "react";
import { useLocation, useNavigate, useParams } from "react-router-dom";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { ArrowLeft, Check, Info, Loader2, Save, SquarePen, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Switch } from "@bluethub/ui-kit";
import { authService, type IEditUserRequest, type IUpdateStudentAssignmentRequest } from "@/services/auth";
import { schoolService } from "@/services/school";
import { UserRole } from "@/utils/validate";
import { cn } from "@/lib/utils";
import { TcBadge, TcError, TcSkeletonRows, WorkspacePageHeader, tcBtn, tcInput, tcSelect } from "@/pages/teacher/component/ui/primitives";

type StudentClassroom = {
  classroomId: string;
  className: string;
  ClassName?: string;
  id?: string;
  Id?: string;
  name?: string;
  Name?: string;
};

type StudentRoleData = {
  classroom?: StudentClassroom;
  Classroom?: StudentClassroom;
  classrooms?: StudentClassroom[];
  Classrooms?: StudentClassroom[];
  subjects?: Array<{ subjectId: string; subjectName: string }>;
  Subjects?: Array<{ subjectId: string; subjectName: string }>;
};

type StudentDto = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  emailAddress: string;
  guardianName?: string | null;
  isActive: boolean;
  hasAccess: boolean;
  roleId: number;
  profileImage?: string | null;
  roleData?: StudentRoleData;
};

type SubjectOption = {
  subjectId: string;
  subjectName: string;
};

type SchoolClassroomOption = {
  id: string;
  name: string;
};

const normalizeStudent = (payload: any): StudentDto | null => {
  if (!payload) return null;
  return {
    id: String(payload.id ?? payload.Id ?? ""),
    firstName: String(payload.firstName ?? payload.FirstName ?? ""),
    lastName: String(payload.lastName ?? payload.LastName ?? ""),
    userName: String(payload.userName ?? payload.UserName ?? ""),
    emailAddress: String(payload.emailAddress ?? payload.EmailAddress ?? ""),
    guardianName: payload.guardianName ?? payload.GuardianName ?? null,
    isActive: Boolean(payload.isActive ?? payload.IsActive ?? false),
    hasAccess: Boolean(payload.hasAccess ?? payload.HasAccess ?? false),
    roleId: Number(payload.roleId ?? payload.RoleId ?? UserRole.Student),
    profileImage: payload.profileImage ?? payload.ProfileImage ?? null,
    roleData: payload.roleData ?? payload.RoleData ?? undefined,
  };
};

const normalizeClassroom = (roleData?: StudentRoleData): StudentClassroom | null => {
  if (!roleData) return null;
  const classroom = roleData.classroom ?? roleData.Classroom ?? roleData.classrooms?.[0] ?? roleData.Classrooms?.[0] ?? null;
  if (!classroom) return null;
  return {
    classroomId: String(classroom.classroomId ?? classroom.id ?? classroom.Id ?? ""),
    className: String(classroom.className ?? classroom.ClassName ?? classroom.name ?? classroom.Name ?? ""),
  };
};

const EditStudent = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { studentId: routeStudentId } = useParams<{ studentId: string }>();
  const studentId = (location.state as { studentId?: string } | null)?.studentId ?? routeStudentId;

  const [loading, setLoading] = useState(true);
  const [savingProfile, setSavingProfile] = useState(false);
  const [savingAssignment, setSavingAssignment] = useState(false);
  // Load failures replace the page; save failures show inline so edits are never lost.
  const [loadError, setLoadError] = useState("");
  const [saveError, setSaveError] = useState("");
  const [reloadKey, setReloadKey] = useState(0);
  const [student, setStudent] = useState<StudentDto | null>(null);
  const [allClassrooms, setAllClassrooms] = useState<SchoolClassroomOption[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState("");
  const [initialClassroomId, setInitialClassroomId] = useState("");
  const [availableMinorSubjects, setAvailableMinorSubjects] = useState<SubjectOption[]>([]);
  const [initialMinorSubjectIds, setInitialMinorSubjectIds] = useState<string[]>([]);
  const [selectedMinorSubjectIds, setSelectedMinorSubjectIds] = useState<string[]>([]);
  const [form, setForm] = useState({
    firstName: "",
    lastName: "",
    guardianName: "",
    isActive: true,
  });

  const assignedClass = useMemo(() => normalizeClassroom(student?.roleData), [student?.roleData]);

  const selectedClassName = useMemo(() => {
    if (!selectedClassroomId) return "-";
    return allClassrooms.find((classroom) => classroom.id === selectedClassroomId)?.name ?? "-";
  }, [allClassrooms, selectedClassroomId]);

  const loadMinorSubjectsForClassroom = async (
    userId: string,
    classroomId: string,
    options?: { seedInitialSelection?: boolean },
  ) => {
    const { seedInitialSelection = false } = options ?? {};
    const [minorResponse, classroomSubjectsResponse] = await Promise.all([
      authService.getStudentMinorSubjects(userId, classroomId),
      schoolService.getSubjectsByClassroomId(classroomId),
    ]);

    const minorPayload =
      (minorResponse.data as any)?.data ?? (minorResponse.data as any)?.Data ?? {};
    const minorRows =
      minorPayload?.subjects ?? minorPayload?.Subjects ?? minorPayload?.data?.subjects ?? [];

    const normalizedMinorIds = (Array.isArray(minorRows) ? minorRows : [])
      .map((subject: any) => String(subject?.subjectId ?? subject?.SubjectId ?? ""))
      .filter((id: string) => !!id);

    const classroomPayload =
      (classroomSubjectsResponse.data as any)?.data ??
      (classroomSubjectsResponse.data as any)?.Data ??
      {};
    const minors = classroomPayload?.minorSubjects ?? classroomPayload?.MinorSubjects ?? [];

    const normalizedOptions = (Array.isArray(minors) ? minors : [])
      .map((subject: any) => ({
        subjectId: String(subject?.subjectId ?? subject?.id ?? ""),
        subjectName: String(subject?.subjectName ?? subject?.subject ?? subject?.name ?? "Unnamed Subject"),
      }))
      .filter((subject: SubjectOption) => !!subject.subjectId);

    const optionIds = normalizedOptions.map((subject) => subject.subjectId);

    setAvailableMinorSubjects(normalizedOptions);
    if (seedInitialSelection) {
      const filteredInitial = normalizedMinorIds.filter((id: string) => optionIds.includes(id));
      setInitialMinorSubjectIds(filteredInitial);
      setSelectedMinorSubjectIds(filteredInitial);
      return;
    }

    setSelectedMinorSubjectIds((prev) => prev.filter((id) => optionIds.includes(id)));
  };

  useEffect(() => {
    const load = async () => {
      if (!studentId) {
        setLoadError("Missing student id.");
        setLoading(false);
        return;
      }

      try {
        setLoading(true);
        setLoadError("");
        const { data } = await authService.getUserById(studentId);
        const payload = normalizeStudent((data as any)?.data ?? (data as any)?.Data ?? data);
        if (!payload?.id) {
          throw new Error("Student record not found.");
        }

        setStudent(payload);
        setForm({
          firstName: payload.firstName ?? "",
          lastName: payload.lastName ?? "",
          guardianName: payload.guardianName ?? "",
          isActive: payload.isActive,
        });

        const classroom = normalizeClassroom(payload.roleData);
        const classroomId = classroom?.classroomId;

        const classroomsResponse = await schoolService.getAllClassRooms({
          pageNumber: 1,
          pageSize: 200,
        });
        const classroomListPayload =
          (classroomsResponse.data as any)?.data ?? (classroomsResponse.data as any)?.Data ?? {};
        const classroomRows = classroomListPayload?.classrooms ?? classroomListPayload?.Classrooms ?? [];
        const normalizedClassrooms = (Array.isArray(classroomRows) ? classroomRows : [])
          .map((entry: any) => ({
            id: String(entry?.id ?? entry?.Id ?? ""),
            name: String(entry?.name ?? entry?.Name ?? ""),
          }))
          .filter((entry: SchoolClassroomOption) => !!entry.id);

        setAllClassrooms(normalizedClassrooms);
        if (classroomId) {
          setSelectedClassroomId(classroomId);
          setInitialClassroomId(classroomId);
        } else if (normalizedClassrooms.length > 0) {
          setSelectedClassroomId(normalizedClassrooms[0].id);
          setInitialClassroomId(normalizedClassrooms[0].id);
        }

        if (classroomId) {
          await loadMinorSubjectsForClassroom(payload.id, classroomId, { seedInitialSelection: true });
        }
      } catch (error) {
        const msg =
          error instanceof AxiosError
            ? error.response?.data?.responseMessage ??
              error.response?.data?.message ??
              error.message
            : (error as Error).message;
        setLoadError(msg);
      } finally {
        setLoading(false);
      }
    };

    void load();
  }, [studentId, reloadKey]);

  useEffect(() => {
    if (!student?.id || !selectedClassroomId) return;
    if (selectedClassroomId === initialClassroomId) return;

    const loadForChangedClassroom = async () => {
      try {
        await loadMinorSubjectsForClassroom(student.id, selectedClassroomId);
      } catch {
        // Keep previous state; save will still surface API errors.
      }
    };

    void loadForChangedClassroom();
  }, [student?.id, selectedClassroomId, initialClassroomId]);

  const handleSaveProfile = async () => {
    if (!student) return;

    try {
      setSavingProfile(true);
      setSaveError("");

      // Do not send hashPassword — this form has no password field, and the
      // backend applies whatever non-empty value it's given as a real
      // password change. Hashing the username was silently resetting the
      // student's password on every profile save.
      const payload: IEditUserRequest = {
        id: student.id,
        firstName: form.firstName.trim(),
        lastName: form.lastName.trim(),
        emailAddress: "",
        isActive: form.isActive,
        hasAccess: student.hasAccess,
        roleId: student.roleId || UserRole.Student,
        profileImage: student.profileImage ?? "",
        guardianName: form.guardianName.trim(),
      };

      await authService.editUser(payload);
      toast.success("Student profile updated successfully");
      setStudent((prev) =>
        prev
          ? {
              ...prev,
              firstName: payload.firstName,
              lastName: payload.lastName,
              emailAddress: payload.emailAddress,
              guardianName: payload.guardianName,
              isActive: payload.isActive,
            }
          : prev,
      );
    } catch (error) {
      const msg =
        error instanceof AxiosError
          ? error.response?.data?.responseMessage ??
            error.response?.data?.message ??
            error.message
          : (error as Error).message;
      setSaveError(msg);
    } finally {
      setSavingProfile(false);
    }
  };

  const handleSaveAssignment = async () => {
    if (!student) return;

    try {
      setSavingAssignment(true);
      setSaveError("");

      const toAdd = selectedMinorSubjectIds.filter((id) => !initialMinorSubjectIds.includes(id));
      const toRemove = initialMinorSubjectIds.filter((id) => !selectedMinorSubjectIds.includes(id));
      const assignmentChanged =
        (selectedClassroomId || "") !== (initialClassroomId || "") ||
        toAdd.length > 0 ||
        toRemove.length > 0;

      if (assignmentChanged) {
        const assignmentPayload: IUpdateStudentAssignmentRequest = {
          classroomId: selectedClassroomId || assignedClass?.classroomId,
          minorSubjectIds: selectedMinorSubjectIds,
          addSubjects: toAdd,
          removeSubjects: toRemove,
        };

        await authService.updateStudentAssignment(student.id, assignmentPayload);
        setInitialClassroomId(selectedClassroomId);
        setInitialMinorSubjectIds(selectedMinorSubjectIds);
        toast.success("Classroom and subjects updated successfully");
      } else {
        toast("No classroom/subject changes to save");
      }
    } catch (error) {
      const msg =
        error instanceof AxiosError
          ? error.response?.data?.responseMessage ??
            error.response?.data?.message ??
            error.message
          : (error as Error).message;
      setSaveError(msg);
    } finally {
      setSavingAssignment(false);
    }
  };

  // ── Derived UI state ──
  const profileDirty =
    !!student &&
    (form.firstName.trim() !== student.firstName ||
      form.lastName.trim() !== student.lastName ||
      form.guardianName.trim() !== (student.guardianName ?? "") ||
      form.isActive !== student.isActive);
  const assignmentDirty =
    (selectedClassroomId || "") !== (initialClassroomId || "") ||
    selectedMinorSubjectIds.length !== initialMinorSubjectIds.length ||
    selectedMinorSubjectIds.some((id) => !initialMinorSubjectIds.includes(id));
  const busy = savingProfile || savingAssignment;
  const fullName = student ? `${student.firstName} ${student.lastName}`.trim() : "";

  if (loading) {
    return (
      <div className="font-poppins pb-6">
        <WorkspacePageHeader eyebrow="Users" title="Edit student" icon={SquarePen} back={{ to: "/admin/registration/student", label: "Students" }} />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="tc-card p-5"><TcSkeletonRows rows={4} /></div>
          <div className="tc-card p-5"><TcSkeletonRows rows={4} /></div>
        </div>
      </div>
    );
  }

  if (loadError || !student) {
    return (
      <div className="font-poppins pb-6">
        <WorkspacePageHeader eyebrow="Users" title="Edit student" icon={SquarePen} back={{ to: "/admin/registration/student", label: "Students" }} />
        <TcError message={loadError || "Unable to load this student."} onRetry={() => setReloadKey((k) => k + 1)} />
      </div>
    );
  }

  const dirtyChip = (
    <span className="inline-flex items-center gap-1 rounded-full bg-amber-50 px-2 py-0.5 text-[11px] font-semibold text-amber-700">
      <span className="size-1.5 rounded-full bg-amber-500" /> Unsaved changes
    </span>
  );

  return (
    <div className="font-poppins pb-6">
      <WorkspacePageHeader
        eyebrow="Users"
        title={fullName || "Edit student"}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">@{student.userName}</span>
            <TcBadge tone={student.isActive ? "good" : "neutral"}>{student.isActive ? "Active" : "Deactivated"}</TcBadge>
            {assignedClass?.className && <TcBadge tone="brand">{assignedClass.className}</TcBadge>}
          </span>
        }
        icon={SquarePen}
        back={{ to: "/admin/registration/student", label: "Students" }}
      />

      {saveError && (
        <div role="alert" className="mb-4 flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-[13px] text-rose-700">
          <Info className="mt-0.5 size-4 shrink-0" />
          <span className="flex-1">{saveError}</span>
          <button type="button" onClick={() => setSaveError("")} aria-label="Dismiss" className="rounded p-0.5 hover:bg-rose-100">
            <X className="size-4" />
          </button>
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        {/* ── Profile ── */}
        <section className="tc-card overflow-hidden" aria-labelledby="es-profile">
          <header className="flex items-center justify-between gap-2 border-b border-[var(--tc-line)] px-5 py-4">
            <div>
              <h2 id="es-profile" className="text-[15px] font-semibold text-[var(--tc-ink)]">Profile</h2>
              <p className="text-xs text-[var(--tc-subtle)]">Name, guardian and account access.</p>
            </div>
            {profileDirty && dirtyChip}
          </header>
          <div className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">First name</span>
                <input value={form.firstName} onChange={(e) => setForm((prev) => ({ ...prev, firstName: e.target.value }))} className={tcInput} />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Last name</span>
                <input value={form.lastName} onChange={(e) => setForm((prev) => ({ ...prev, lastName: e.target.value }))} className={tcInput} />
              </label>
            </div>
            <label className="block space-y-1.5">
              <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Guardian name</span>
              <input value={form.guardianName} onChange={(e) => setForm((prev) => ({ ...prev, guardianName: e.target.value }))} placeholder="Parent or guardian" className={tcInput} />
            </label>
            <label className="block space-y-1.5">
              <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Username</span>
              <input value={student.userName} readOnly className={cn(tcInput, "bg-[var(--tc-sunken)] font-mono text-[var(--tc-muted)]")} />
              <span className="block text-[11.5px] text-[var(--tc-subtle)]">Usernames can't be changed.</span>
            </label>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-[var(--tc-ink)]">Account active</p>
                <p className="text-[11.5px] text-[var(--tc-subtle)]">{form.isActive ? "The student can sign in." : "The student can't sign in until reactivated."}</p>
              </div>
              <Switch checked={form.isActive} onCheckedChange={(v) => setForm((prev) => ({ ...prev, isActive: v }))} aria-label="Account active" />
            </div>
          </div>
          <footer className="flex justify-end border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
            <button type="button" onClick={handleSaveProfile} disabled={busy || !profileDirty} className={tcBtn.primary}>
              {savingProfile ? <Loader2 className="animate-spin" /> : <Save />} Save profile
            </button>
          </footer>
        </section>

        {/* ── Class & subjects ── */}
        <section className="tc-card overflow-hidden" aria-labelledby="es-class">
          <header className="flex items-center justify-between gap-2 border-b border-[var(--tc-line)] px-5 py-4">
            <div>
              <h2 id="es-class" className="text-[15px] font-semibold text-[var(--tc-ink)]">Class & subjects</h2>
              <p className="text-xs text-[var(--tc-subtle)]">Major subjects come with the class; pick minors here.</p>
            </div>
            {assignmentDirty && dirtyChip}
          </header>
          <div className="space-y-4 p-5">
            <div className="space-y-1.5">
              <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Assigned class</span>
              <Select value={selectedClassroomId || undefined} onValueChange={(value) => setSelectedClassroomId(value)}>
                <SelectTrigger className={cn(tcSelect, "w-full")} aria-label="Assigned class">
                  <SelectValue placeholder="Select classroom" />
                </SelectTrigger>
                <SelectContent>
                  {allClassrooms.map((classroom) => (
                    <SelectItem key={classroom.id} value={classroom.id}>
                      {classroom.name}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedClassroomId !== initialClassroomId && (
                <p className="text-[11.5px] font-medium text-amber-700">Moving to {selectedClassName} — save to apply.</p>
              )}
            </div>

            <div className="space-y-1.5">
              <div className="flex items-baseline justify-between">
                <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Minor subjects</span>
                {availableMinorSubjects.length > 0 && (
                  <span className="tc-num text-[11.5px] text-[var(--tc-subtle)]">
                    {selectedMinorSubjectIds.length} of {availableMinorSubjects.length} selected
                  </span>
                )}
              </div>
              {availableMinorSubjects.length === 0 ? (
                <p className="rounded-xl border border-dashed border-[var(--tc-line-strong)] px-3 py-4 text-center text-[12.5px] text-[var(--tc-subtle)]">
                  This class has no minor subjects.
                </p>
              ) : (
                <ul className="max-h-60 space-y-0.5 overflow-y-auto rounded-xl border border-[var(--tc-line)] p-1.5">
                  {availableMinorSubjects.map((subject) => {
                    const checked = selectedMinorSubjectIds.includes(subject.subjectId);
                    return (
                      <li key={subject.subjectId}>
                        <button
                          type="button"
                          role="checkbox"
                          aria-checked={checked}
                          onClick={() =>
                            setSelectedMinorSubjectIds((prev) =>
                              checked ? prev.filter((id) => id !== subject.subjectId) : Array.from(new Set([...prev, subject.subjectId])),
                            )
                          }
                          className="flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-[13px] outline-none transition-colors hover:bg-[var(--tc-brand-softer)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                        >
                          <span
                            className={cn(
                              "flex size-4 shrink-0 items-center justify-center rounded border-2",
                              checked ? "border-[var(--tc-brand)] bg-[var(--tc-brand)]" : "border-[var(--tc-line-strong)]",
                            )}
                          >
                            {checked && <Check className="size-3 text-white" />}
                          </span>
                          <span className={checked ? "font-semibold text-[var(--tc-brand)]" : "text-[var(--tc-ink)]"}>{subject.subjectName}</span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}
            </div>
          </div>
          <footer className="flex justify-end border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
            <button type="button" onClick={handleSaveAssignment} disabled={busy || !assignmentDirty} className={tcBtn.primary}>
              {savingAssignment ? <Loader2 className="animate-spin" /> : <Save />} Save class & subjects
            </button>
          </footer>
        </section>
      </div>

      <div className="mt-4">
        <button type="button" onClick={() => navigate("/admin/registration/student")} className={tcBtn.ghost}>
          <ArrowLeft /> Back to students
        </button>
      </div>
    </div>
  );
};

export default EditStudent;
