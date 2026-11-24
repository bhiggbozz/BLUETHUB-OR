import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import toast from "react-hot-toast";
import { GraduationCap, Loader2, PlusIcon, SquarePen, Unlock, UserCheck, UserMinus, UserX, UsersRound } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@bluethub/ui-kit";
import { authService, type IEditUserRequest } from "@/services/auth";
import { adminService } from "@/services/admin";
import { localData } from "@/utils";
import { UserRole } from "@/utils/validate";
import { cn } from "@/lib/utils";
import {
  TcBadge,
  TcEmpty,
  TcError,
  TcSkeletonRows,
  TcStat,
  WorkspacePageHeader,
  tcBtn,
  tcSelect,
} from "@/pages/teacher/component/ui/primitives";
import { WsFilterPills, WsPager, WsPerson, WsSearch, WsToolbar, usePaged } from "@/component/shell/workspace-ui";

type StudentRow = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  emailAddress: string;
  guardianName?: string | null;
  isActive: boolean;
  className: string;
  status: "Active" | "Non-Active";
};

type StatusFilter = "all" | "active" | "inactive";
const ALL_CLASSES = "__all__";
const PAGE_SIZE = 15;

// eslint-disable-next-line @typescript-eslint/no-explicit-any -- backend returns PascalCase or camelCase
const normalizeStudents = (payload: any): StudentRow[] => {
  const rows = payload?.users ?? payload?.Users ?? payload?.students ?? payload?.Students ?? payload ?? [];

  return (Array.isArray(rows) ? rows : [])
    // eslint-disable-next-line @typescript-eslint/no-explicit-any
    .map((student: any) => {
      const classrooms = student?.roleData?.classrooms ?? student?.roleData?.Classrooms ?? [];
      const classroom = student?.roleData?.classroom ?? student?.roleData?.Classroom ?? classrooms[0] ?? null;

      return {
        id: String(student?.id ?? student?.Id ?? ""),
        firstName: String(student?.firstName ?? student?.FirstName ?? ""),
        lastName: String(student?.lastName ?? student?.LastName ?? ""),
        userName: String(student?.userName ?? student?.UserName ?? ""),
        emailAddress: String(student?.emailAddress ?? student?.EmailAddress ?? ""),
        guardianName: student?.guardianName ?? student?.GuardianName ?? null,
        isActive: Boolean(student?.isActive ?? student?.IsActive ?? false),
        className: String(classroom?.className ?? classroom?.ClassName ?? classroom?.name ?? classroom?.Name ?? ""),
        status: Boolean(student?.isActive ?? student?.IsActive ?? false) ? "Active" : "Non-Active",
      } satisfies StudentRow;
    })
    .filter((student: StudentRow) => !!student.id);
};

const errorMessage = (error: unknown, fallback: string) => {
  const e = error as { response?: { data?: { responseMessage?: string } }; message?: string };
  return e?.response?.data?.responseMessage ?? e?.message ?? fallback;
};

const Student = () => {
  const navigate = useNavigate();
  const school = localData.retrieve("schoolInfo") as { schoolName?: string } | null;

  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState(false);
  const [students, setStudents] = useState<StudentRow[]>([]);
  const [search, setSearch] = useState("");
  const [status, setStatus] = useState<StatusFilter>("all");
  const [classFilter, setClassFilter] = useState(ALL_CLASSES);

  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [deactivatingId, setDeactivatingId] = useState<string | null>(null);
  const [deactivateTarget, setDeactivateTarget] = useState<StudentRow | null>(null);

  const fetchStudent = useCallback(async () => {
    setLoading(true);
    setLoadError(false);
    try {
      const { data } = await authService.getUserByRole(UserRole.Student);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const payload = (data as any)?.data ?? (data as any)?.Data ?? {};
      setStudents(normalizeStudents(payload));
    } catch (error) {
      console.warn("Failed to fetch students", error);
      setLoadError(true);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void fetchStudent();
  }, [fetchStudent]);

  const handleUnlock = async (studentId: string) => {
    setUnlockingId(studentId);
    try {
      await adminService.unlockUser(studentId);
      toast.success("User account unlocked successfully");
      setStudents((prev) => prev.map((s) => (s.id === studentId ? { ...s, isActive: true, status: "Active" } : s)));
    } catch (error) {
      toast.error(errorMessage(error, "Failed to unlock user"));
    } finally {
      setUnlockingId(null);
    }
  };

  const handleDeactivate = async (studentId: string) => {
    setDeactivatingId(studentId);
    try {
      // Fetch the full record so the edit payload preserves every field the
      // backend's editUser contract requires — this list only holds a
      // display-shaped subset (no roleId/hasAccess/profileImage).
      const { data } = await authService.getUserById(studentId);
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const record = (data as any)?.data ?? (data as any)?.Data ?? data;

      const payload: IEditUserRequest = {
        id: studentId,
        firstName: String(record?.firstName ?? record?.FirstName ?? ""),
        lastName: String(record?.lastName ?? record?.LastName ?? ""),
        emailAddress: String(record?.emailAddress ?? record?.EmailAddress ?? ""),
        isActive: false,
        hasAccess: Boolean(record?.hasAccess ?? record?.HasAccess ?? false),
        roleId: Number(record?.roleId ?? record?.RoleId ?? UserRole.Student),
        profileImage: record?.profileImage ?? record?.ProfileImage ?? "",
        guardianName: record?.guardianName ?? record?.GuardianName ?? "",
      };

      await authService.editUser(payload);
      toast.success("Student account deactivated");
      setStudents((prev) => prev.map((s) => (s.id === studentId ? { ...s, isActive: false, status: "Non-Active" } : s)));
      setDeactivateTarget(null);
    } catch (error) {
      toast.error(errorMessage(error, "Failed to deactivate student"));
    } finally {
      setDeactivatingId(null);
    }
  };

  const classes = useMemo(
    () => Array.from(new Set(students.map((s) => s.className).filter(Boolean))).sort((a, b) => a.localeCompare(b)),
    [students],
  );
  const activeCount = students.filter((s) => s.isActive).length;

  const visibleStudents = useMemo(() => {
    const query = search.trim().toLowerCase();
    return students.filter((s) => {
      if (status === "active" && !s.isActive) return false;
      if (status === "inactive" && s.isActive) return false;
      if (classFilter !== ALL_CLASSES && s.className !== classFilter) return false;
      if (!query) return true;
      return [s.firstName, s.lastName, s.userName, s.emailAddress, s.className].join(" ").toLowerCase().includes(query);
    });
  }, [students, search, status, classFilter]);

  const paged = usePaged(visibleStudents, PAGE_SIZE, `${search}|${status}|${classFilter}`);
  const filtersActive = !!search || status !== "all" || classFilter !== ALL_CLASSES;
  const clearFilters = () => {
    setSearch("");
    setStatus("all");
    setClassFilter(ALL_CLASSES);
  };

  const editStudent = (id: string) => navigate("/admin/registration/student/edit", { state: { studentId: id } });

  const rowActions = (s: StudentRow) => (
    <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
      <button type="button" onClick={() => editStudent(s.id)} className={cn(tcBtn.secondary, tcBtn.sm)}>
        <SquarePen /> Edit
      </button>
      {s.isActive ? (
        <button
          type="button"
          onClick={() => setDeactivateTarget(s)}
          disabled={deactivatingId === s.id}
          className={cn(tcBtn.ghost, tcBtn.sm, "text-rose-600 hover:bg-rose-50 hover:text-rose-700")}
        >
          {deactivatingId === s.id ? <Loader2 className="animate-spin" /> : <UserMinus />} Deactivate
        </button>
      ) : (
        <button
          type="button"
          onClick={() => handleUnlock(s.id)}
          disabled={unlockingId === s.id}
          className={cn(tcBtn.ghost, tcBtn.sm, "text-emerald-700 hover:bg-emerald-50 hover:text-emerald-800")}
        >
          {unlockingId === s.id ? <Loader2 className="animate-spin" /> : <Unlock />} Unlock
        </button>
      )}
    </div>
  );

  return (
    <div className="font-poppins pb-6">
      <WorkspacePageHeader
        eyebrow="Users"
        title="Students"
        description={`${school?.schoolName ?? "Your school"} · everyone registered as a student, their class and account status.`}
        icon={UsersRound}
        actions={
          <>
            <Link to="/admin/registration/student/unlock-user" className={tcBtn.secondary}>
              <Unlock /> Unlock accounts
            </Link>
            <Link to="/admin/registration/student/enrollment" className={tcBtn.primary}>
              <PlusIcon /> Add student
            </Link>
          </>
        }
      />

      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <TcStat label="Registered" value={loading ? "—" : students.length} tone="brand" icon={UsersRound} />
        <TcStat label="Active" value={loading ? "—" : activeCount} tone="good" icon={UserCheck} />
        <TcStat label="Deactivated" value={loading ? "—" : students.length - activeCount} tone={students.length - activeCount > 0 ? "warn" : "neutral"} icon={UserX} />
        <TcStat label="Classes" value={loading ? "—" : classes.length} tone="neutral" icon={GraduationCap} />
      </div>

      <section className="tc-card overflow-hidden" aria-label="Student list">
        <WsToolbar>
          <div className="flex flex-1 flex-col gap-3 sm:flex-row sm:items-center">
            <WsSearch value={search} onChange={setSearch} placeholder="Search name, username, email or class" label="Search students" className="sm:max-w-sm" />
            <Select value={classFilter} onValueChange={setClassFilter}>
              <SelectTrigger className={cn(tcSelect, "h-10 w-full sm:w-48")} aria-label="Filter by class">
                <SelectValue placeholder="All classes" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value={ALL_CLASSES}>All classes</SelectItem>
                {classes.map((c) => (
                  <SelectItem key={c} value={c}>
                    {c}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
          <WsFilterPills
            label="Account status"
            value={status}
            onChange={setStatus}
            options={[
              { value: "all", label: "All", count: students.length },
              { value: "active", label: "Active", count: activeCount },
              { value: "inactive", label: "Deactivated", count: students.length - activeCount },
            ]}
          />
        </WsToolbar>

        {loading ? (
          <div className="p-5">
            <TcSkeletonRows rows={6} />
          </div>
        ) : loadError ? (
          <TcError className="m-4" message="Couldn't load students. Check your connection and try again." onRetry={fetchStudent} />
        ) : visibleStudents.length === 0 ? (
          <TcEmpty
            icon={UsersRound}
            title={filtersActive ? "No students match these filters" : "No students yet"}
            hint={filtersActive ? "Try a different name, class or status." : "Students you register will show up here."}
            action={
              filtersActive ? (
                <button type="button" onClick={clearFilters} className={cn(tcBtn.secondary, tcBtn.sm)}>
                  Clear filters
                </button>
              ) : (
                <Link to="/admin/registration/student/enrollment" className={cn(tcBtn.primary, tcBtn.sm)}>
                  <PlusIcon /> Add student
                </Link>
              )
            }
          />
        ) : (
          <>
            {/* Desktop table */}
            <div className="hidden md:block">
              <div className="grid grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-[var(--tc-line)] bg-[var(--tc-sunken)] px-4 py-2.5">
                <span className="tc-eyebrow">Student</span>
                <span className="tc-eyebrow">Email</span>
                <span className="tc-eyebrow">Class</span>
                <span className="tc-eyebrow w-24">Status</span>
                <span className="tc-eyebrow w-[196px] text-right">Actions</span>
              </div>
              <ul className="divide-y divide-[var(--tc-line)]">
                {paged.pageItems.map((s) => (
                  <li
                    key={s.id}
                    className="grid grid-cols-[minmax(0,2fr)_minmax(0,1.6fr)_minmax(0,1fr)_auto_auto] items-center gap-4 px-4 py-3 transition-colors hover:bg-[var(--tc-brand-softer)]"
                  >
                    <WsPerson name={`${s.firstName} ${s.lastName}`} sub={`@${s.userName}`} active={s.isActive} />
                    <span className="truncate text-[13px] text-[var(--tc-muted)]">{s.emailAddress || "—"}</span>
                    <span className="truncate text-[13px] text-[var(--tc-muted)]">{s.className || "—"}</span>
                    <span className="w-24">
                      <TcBadge tone={s.isActive ? "good" : "neutral"}>{s.isActive ? "Active" : "Deactivated"}</TcBadge>
                    </span>
                    <span className="w-[196px]">{rowActions(s)}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Mobile cards */}
            <ul className="divide-y divide-[var(--tc-line)] md:hidden">
              {paged.pageItems.map((s) => (
                <li key={s.id} className="space-y-2.5 p-4">
                  <div className="flex items-start justify-between gap-2">
                    <WsPerson name={`${s.firstName} ${s.lastName}`} sub={`@${s.userName}`} active={s.isActive} />
                    <TcBadge tone={s.isActive ? "good" : "neutral"}>{s.isActive ? "Active" : "Deactivated"}</TcBadge>
                  </div>
                  <p className="truncate text-[12.5px] text-[var(--tc-muted)]">
                    {s.className || "No class"} · {s.emailAddress || "No email"}
                  </p>
                  {rowActions(s)}
                </li>
              ))}
            </ul>

            <WsPager
              className="border-t border-[var(--tc-line)] px-4 py-3"
              page={paged.page}
              totalPages={paged.totalPages}
              total={paged.total}
              pageSize={paged.pageSize}
              onPage={paged.setPage}
              noun="students"
            />
          </>
        )}
      </section>

      <AlertDialog open={!!deactivateTarget} onOpenChange={(open) => !open && setDeactivateTarget(null)}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-rose-50 text-rose-600">
              <UserMinus className="size-5" />
            </div>
            <AlertDialogTitle>Deactivate this student?</AlertDialogTitle>
            <AlertDialogDescription>
              {deactivateTarget
                ? `${deactivateTarget.firstName} ${deactivateTarget.lastName} will immediately lose login access. You can restore access later from Unlock accounts.`
                : ""}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={!!deactivatingId}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={!!deactivatingId}
              onClick={(e) => {
                // Keep the dialog open until the request finishes.
                e.preventDefault();
                if (deactivateTarget) void handleDeactivate(deactivateTarget.id);
              }}
            >
              {deactivatingId ? <Loader2 className="size-3.5 animate-spin" /> : "Deactivate"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
};

export default Student;
