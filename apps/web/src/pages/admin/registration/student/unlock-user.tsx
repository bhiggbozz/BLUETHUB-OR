import { useEffect, useMemo, useState } from "react";
import toast from "react-hot-toast";
import { KeyRound, Loader2, Lock, Unlock, UserCheck, Users } from "lucide-react";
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
import { adminService, type ResetStudentPasswordData } from "@/services/admin";
import { authService } from "@/services/auth";
import { moduleService } from "@/services/module";
import { schoolService } from "@/services/school";
import { localData } from "@/utils";
import { UserRole } from "@/utils/validate";
import { cn } from "@/lib/utils";
import ResetPasswordDialog from "@/component/reset-password-dialog";
import { TcBadge, TcEmpty, TcSkeletonRows, TcStat, WorkspacePageHeader, tcBtn, tcSelect } from "@/pages/teacher/component/ui/primitives";
import { WsFilterPills, WsPager, WsPerson, WsSearch, WsToolbar, usePaged } from "@/component/shell/workspace-ui";

type UnlockUserRow = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  emailAddress: string;
  className: string;
  isActive: boolean;
  status: "Active" | "Non-Active";
};

type RoleOption = {
  label: string;
  roleId: number;
};

type ClassroomOption = {
  id: string;
  name: string;
};

const roles: RoleOption[] = [
  { label: "Student", roleId: UserRole.Student },
  { label: "Subject Teacher", roleId: UserRole.SubjectTeacher },
  { label: "Class Teacher", roleId: UserRole.ClassTeacher },
  { label: "Head Teacher", roleId: UserRole.HeadTeacher },
  { label: "Administrator", roleId: UserRole.Administrator },
];

const normalizeUser = (s: any): UnlockUserRow => {
  const classrooms =
    s?.roleData?.classrooms ?? s?.roleData?.Classrooms ?? [];
  const classroom =
    s?.roleData?.classroom ??
    s?.roleData?.Classroom ??
    classrooms[0] ??
    null;

  return {
    id: String(s?.id ?? s?.Id ?? ""),
    firstName: String(s?.firstName ?? s?.FirstName ?? ""),
    lastName: String(s?.lastName ?? s?.LastName ?? ""),
    userName: String(s?.userName ?? s?.UserName ?? ""),
    emailAddress: String(s?.emailAddress ?? s?.EmailAddress ?? ""),
    className: String(
      classroom?.className ??
        classroom?.ClassName ??
        classroom?.name ??
        classroom?.Name ??
        (s?.className ?? s?.ClassName ?? ""),
    ),
    isActive: Boolean(s?.isActive ?? s?.IsActive ?? false),
    status: Boolean(s?.isActive ?? s?.IsActive ?? false)
      ? "Active"
      : "Non-Active",
  };
};

const UnlockUser = () => {
  const school = localData.retrieve("schoolInfo") as {
    schoolName?: string;
  } | null;

  const [selectedRole, setSelectedRole] = useState<RoleOption | null>(null);
  const [classrooms, setClassrooms] = useState<ClassroomOption[]>([]);
  const [selectedClassroomId, setSelectedClassroomId] = useState<string>("");
  const [users, setUsers] = useState<UnlockUserRow[]>([]);
  const [loadingClasses, setLoadingClasses] = useState(false);
  const [loadingUsers, setLoadingUsers] = useState(false);
  const [search, setSearch] = useState("");
  const [unlockingId, setUnlockingId] = useState<string | null>(null);
  const [resettingId, setResettingId] = useState<string | null>(null);
  const [resetResult, setResetResult] = useState<ResetStudentPasswordData | null>(null);
  const [confirmReset, setConfirmReset] = useState<UnlockUserRow | null>(null);
  const [statusFilter, setStatusFilter] = useState<"locked" | "active" | "all">("locked");

  const isStudentRole = selectedRole?.roleId === UserRole.Student;

  const fetchClassrooms = async () => {
    try {
      setLoadingClasses(true);
      const { data } = await schoolService.getAllClassRooms({
        pageNumber: 1,
        pageSize: 200,
      });
      const d = (data as any)?.data ?? {};
      const rows: any[] = d.classrooms ?? d.Classrooms ?? [];
      const mapped = rows
        .map((c: any) => ({
          id: String(c.id ?? c.Id ?? c.classroomId ?? ""),
          name: String(c.name ?? c.Name ?? c.className ?? ""),
        }))
        .filter((c: ClassroomOption) => !!c.id);
      setClassrooms(mapped);
    } catch (error) {
      console.warn("Failed to fetch classrooms", error);
    } finally {
      setLoadingClasses(false);
    }
  };

  const fetchUsersByRole = async (role: RoleOption) => {
    try {
      setLoadingUsers(true);
      const { data } = await authService.getUserByRole(role.roleId);
      const payload = (data as any)?.data ?? (data as any)?.Data ?? {};
      const rows =
        payload?.users ??
        payload?.Users ??
        payload?.students ??
        payload?.Students ??
        payload ??
        [];
      const normalized = (Array.isArray(rows) ? rows : [])
        .map(normalizeUser)
        .filter((u: UnlockUserRow) => !!u.id);
      setUsers(normalized);
    } catch (error) {
      console.warn("Failed to fetch users by role", error);
      setUsers([]);
      toast.error(`Failed to load users for ${role.label}`);
    } finally {
      setLoadingUsers(false);
    }
  };

  const fetchStudentsByClass = async (classroomId: string) => {
    if (!classroomId) return;
    try {
      setLoadingUsers(true);
      const { data } = await moduleService.getStudentsByClassroom(classroomId);
      const payload = (data as any)?.data ?? [];
      const normalized = (Array.isArray(payload) ? payload : [])
        .map(normalizeUser)
        .filter((u: UnlockUserRow) => !!u.id);
      setUsers(normalized);
    } catch (error) {
      console.warn("Failed to fetch students", error);
      setUsers([]);
      toast.error("Failed to load students for this class");
    } finally {
      setLoadingUsers(false);
    }
  };

  const handleRoleChange = (role: RoleOption) => {
    setSelectedRole(role);
    setSelectedClassroomId("");
    setSearch("");
    setUsers([]);
    if (role.roleId === UserRole.Student) {
      if (classrooms.length === 0) fetchClassrooms();
    } else {
      fetchUsersByRole(role);
    }
  };

  const handleClassChange = (classroomId: string) => {
    setSelectedClassroomId(classroomId);
    setSearch("");
    fetchStudentsByClass(classroomId);
  };

  const handleUnlock = async (userId: string) => {
    setUnlockingId(userId);
    try {
      await adminService.unlockUser(userId);
      toast.success("User account unlocked successfully");
      setUsers((prev) =>
        prev.map((u) =>
          u.id === userId
            ? { ...u, isActive: true, status: "Active" }
            : u,
        ),
      );
    } catch (error: any) {
      const msg =
        error?.response?.data?.responseMessage ??
        error?.message ??
        "Failed to unlock user";
      toast.error(msg);
    } finally {
      setUnlockingId(null);
    }
  };

  const handleResetPassword = async (studentId: string) => {
    setResettingId(studentId);
    try {
      const { data } = await adminService.resetStudentPassword(studentId);
      if (data.status === "failed") {
        toast.error(data.responseMessage || "Failed to generate a temporary password");
        return;
      }
      setResetResult(data.data);
    } catch (error: any) {
      const msg =
        error?.response?.data?.responseMessage ??
        error?.message ??
        "Failed to generate a temporary password";
      toast.error(msg);
    } finally {
      setResettingId(null);
    }
  };

  const visibleUsers = useMemo(() => {
    const query = search.trim().toLowerCase();
    return users.filter((u) => {
      if (statusFilter === "locked" && u.isActive) return false;
      if (statusFilter === "active" && !u.isActive) return false;
      if (!query) return true;
      return [u.firstName, u.lastName, u.userName, u.emailAddress, u.className].join(" ").toLowerCase().includes(query);
    });
  }, [search, users, statusFilter]);

  const lockedUsers = users.filter((u) => !u.isActive);
  const selectedClassName = classrooms.find((c) => c.id === selectedClassroomId)?.name ?? "";
  const showList = selectedRole && (!isStudentRole || !!selectedClassroomId);
  const paged = usePaged(visibleUsers, 20, `${search}|${statusFilter}|${selectedRole?.roleId}|${selectedClassroomId}`);

  // When a fresh list arrives, start on "Locked" if anyone is locked — that's why you're here.
  useEffect(() => {
    if (!loadingUsers) setStatusFilter(users.some((u) => !u.isActive) ? "locked" : "all");
  }, [loadingUsers, users]);

  const rowActions = (u: UnlockUserRow) => (
    <div className="flex flex-wrap items-center gap-1.5 md:justify-end">
      {!u.isActive && (
        <button
          type="button"
          onClick={() => handleUnlock(u.id)}
          disabled={unlockingId === u.id}
          className={cn(tcBtn.sm, tcBtn.primary, "bg-emerald-600 shadow-none hover:bg-emerald-700")}
        >
          {unlockingId === u.id ? <Loader2 className="animate-spin" /> : <Unlock />} Unlock
        </button>
      )}
      {isStudentRole && (
        <button
          type="button"
          onClick={() => setConfirmReset(u)}
          disabled={resettingId === u.id}
          className={cn(tcBtn.secondary, tcBtn.sm)}
        >
          {resettingId === u.id ? <Loader2 className="animate-spin" /> : <KeyRound />} Reset password
        </button>
      )}
      {u.isActive && !isStudentRole && <span className="text-[12px] text-[var(--tc-subtle)]">No action needed</span>}
    </div>
  );

  return (
    <div className="font-poppins pb-6">
      <WorkspacePageHeader
        eyebrow="Users"
        title="Unlock accounts"
        description={`${school?.schoolName ?? "Your school"} · restore sign-in for locked users and issue temporary student passwords.`}
        icon={Unlock}
        back={{ to: "/admin/registration/student", label: "Students" }}
      />

      {/* Step 1: who */}
      <section className="tc-card mb-4 space-y-4 p-4 sm:p-5" aria-label="Choose users">
        <div>
          <p className="tc-eyebrow mb-2">1 · Role</p>
          <div role="radiogroup" aria-label="Role" className="flex flex-wrap gap-1.5">
            {roles.map((r) => {
              const active = selectedRole?.roleId === r.roleId;
              return (
                <button
                  key={r.roleId}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  onClick={() => handleRoleChange(r)}
                  className={cn(
                    "h-9 rounded-xl border px-3.5 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                    active
                      ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white"
                      : "border-[var(--tc-line)] bg-[var(--tc-surface)] text-[var(--tc-muted)] hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)]",
                  )}
                >
                  {r.label}
                </button>
              );
            })}
          </div>
        </div>

        {isStudentRole && (
          <div className="max-w-sm">
            <p className="tc-eyebrow mb-2">2 · Class</p>
            <Select value={selectedClassroomId || undefined} onValueChange={handleClassChange} disabled={loadingClasses}>
              <SelectTrigger className={cn(tcSelect, "w-full")} aria-label="Class">
                <SelectValue placeholder={loadingClasses ? "Loading classes…" : "Select a class"} />
              </SelectTrigger>
              <SelectContent>
                {classrooms.map((c) => (
                  <SelectItem key={c.id} value={c.id}>
                    {c.name}
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
          </div>
        )}
      </section>

      {showList && (
        <div className="mb-4 grid grid-cols-3 gap-3">
          <TcStat label={isStudentRole ? `In ${selectedClassName}` : "Users"} value={loadingUsers ? "—" : users.length} tone="brand" icon={Users} />
          <TcStat label="Active" value={loadingUsers ? "—" : users.length - lockedUsers.length} tone="good" icon={UserCheck} />
          <TcStat label="Locked" value={loadingUsers ? "—" : lockedUsers.length} tone={lockedUsers.length > 0 ? "warn" : "neutral"} icon={Lock} />
        </div>
      )}

      <section className="tc-card overflow-hidden" aria-label="Users">
        {!selectedRole ? (
          <TcEmpty icon={Lock} title="Choose a role to start" hint="Pick whose accounts you want to check — students are listed by class." />
        ) : isStudentRole && !selectedClassroomId ? (
          <TcEmpty icon={Lock} title="Choose a class" hint="Students are listed one class at a time." />
        ) : (
          <>
            <WsToolbar>
              <WsSearch value={search} onChange={setSearch} placeholder="Search name, username or email" label="Search users" className="lg:max-w-sm" />
              <WsFilterPills
                label="Account status"
                value={statusFilter}
                onChange={setStatusFilter}
                options={[
                  { value: "locked", label: "Locked", count: lockedUsers.length },
                  { value: "active", label: "Active", count: users.length - lockedUsers.length },
                  { value: "all", label: "All", count: users.length },
                ]}
              />
            </WsToolbar>

            {loadingUsers ? (
              <div className="p-5">
                <TcSkeletonRows rows={5} />
              </div>
            ) : visibleUsers.length === 0 ? (
              <TcEmpty
                icon={statusFilter === "locked" ? UserCheck : Users}
                title={search ? "No users match your search" : statusFilter === "locked" ? "No locked accounts" : "No users found"}
                hint={statusFilter === "locked" && !search ? "Everyone here can sign in." : undefined}
              />
            ) : (
              <>
                <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto_minmax(0,auto)] items-center gap-4 border-b border-[var(--tc-line)] bg-[var(--tc-sunken)] px-4 py-2.5 md:grid">
                  <span className="tc-eyebrow">User</span>
                  <span className="tc-eyebrow">Email</span>
                  <span className="tc-eyebrow">Class</span>
                  <span className="tc-eyebrow w-24">Status</span>
                  <span className="tc-eyebrow text-right">Actions</span>
                </div>
                <ul className="divide-y divide-[var(--tc-line)]">
                  {paged.pageItems.map((u) => (
                    <li
                      key={u.id}
                      className="flex flex-col gap-2.5 px-4 py-3 transition-colors hover:bg-[var(--tc-brand-softer)] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1.5fr)_minmax(0,1fr)_auto_minmax(0,auto)] md:items-center md:gap-4"
                    >
                      <WsPerson name={`${u.firstName} ${u.lastName}`} sub={`@${u.userName}`} active={u.isActive} />
                      <span className="truncate text-[13px] text-[var(--tc-muted)]">{u.emailAddress || "—"}</span>
                      <span className="truncate text-[13px] text-[var(--tc-muted)]">{u.className || selectedClassName || "—"}</span>
                      <span className="w-24">
                        <TcBadge tone={u.isActive ? "good" : "warn"}>{u.isActive ? "Active" : "Locked"}</TcBadge>
                      </span>
                      {rowActions(u)}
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
                  noun="users"
                />
              </>
            )}
          </>
        )}
      </section>

      <AlertDialog open={!!confirmReset} onOpenChange={(open) => !open && setConfirmReset(null)}>
        <AlertDialogContent className="max-w-sm rounded-2xl">
          <AlertDialogHeader>
            <div className="mb-1 flex size-10 items-center justify-center rounded-full bg-amber-50 text-amber-600">
              <KeyRound className="size-5" />
            </div>
            <AlertDialogTitle>
              Reset {confirmReset?.firstName} {confirmReset?.lastName}'s password?
            </AlertDialogTitle>
            <AlertDialogDescription>
              A new temporary password is generated and shown once so you can share it. Their current password stops working.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction
              onClick={() => {
                const target = confirmReset;
                setConfirmReset(null);
                if (target) void handleResetPassword(target.id);
              }}
            >
              Generate password
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      <ResetPasswordDialog data={resetResult} onClose={() => setResetResult(null)} />
    </div>
  );
};

export default UnlockUser;
