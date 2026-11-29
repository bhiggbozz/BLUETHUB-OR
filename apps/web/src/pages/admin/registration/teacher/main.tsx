import { useCallback, useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { GraduationCap, PlusIcon, ShieldCheck, SquarePen, UserCheck, Users, UserX } from "lucide-react";
import { authService } from "@/services/auth";
import { UserRole } from "@/utils/validate";
import { localData } from "@/utils";
import { cn } from "@/lib/utils";
import { TcBadge, TcEmpty, TcError, TcSkeletonRows, TcStat, WorkspacePageHeader, tcBtn } from "@/pages/teacher/component/ui/primitives";
import { WsFilterPills, WsPager, WsPerson, WsSearch, WsToolbar, usePaged } from "@/component/shell/workspace-ui";

type RoleOption = {
    label: string;
    value: "teacher" | "class-teacher" | "head-teacher" | "admin";
    path: string;
    editPath: string;
    hint: string;
    roleId: number;
};

const roles: RoleOption[] = [
    {
        label: "Subject Teacher",
        value: "teacher",
        path: "/admin/registration/teacher/teacher",
        editPath: "/admin/registration/teacher/teacher/edit",
        hint: "Teach specific subjects across one or more classes.",
        roleId: UserRole.SubjectTeacher,
    },
    {
        label: "Class Teacher",
        value: "class-teacher",
        path: "/admin/registration/teacher/class-teacher",
        editPath: "/admin/registration/teacher/class-teacher/edit",
        hint: "Own a classroom: its students, register and results.",
        roleId: UserRole.ClassTeacher,
    },
    {
        label: "Head Teacher",
        value: "head-teacher",
        path: "/admin/registration/teacher/head-teacher",
        editPath: "/admin/registration/teacher/head-teacher/edit",
        hint: "Coordinate across classes and approve lessons.",
        roleId: UserRole.HeadTeacher,
    },
    {
        label: "Admin",
        value: "admin",
        path: "/admin/registration/teacher/admin-user",
        editPath: "/admin/registration/teacher/admin-user/edit",
        hint: "Manage the school in this console.",
        roleId: UserRole.Admin,
    },
];

type UserDto = {
    id: string;
    firstName: string;
    lastName: string;
    userName: string;
    emailAddress: string;
    roleId: number;
    roleName: string;
    isActive: boolean;
};

type StatusFilter = "all" | "active" | "inactive";

/** Staff directory: pick a role, see everyone in it, add or edit. */
const TeacherMain = () => {
    const navigate = useNavigate();
    const [selectRole, setSelectRole] = useState<RoleOption>(() => {
        const saved = localData.retrieve<string>("selectRole");
        return roles.find((r) => r.label === saved) ?? roles[0];
    });
    const [users, setUsers] = useState<UserDto[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState("");
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState<StatusFilter>("all");

    // The create form (assign-role) reads the chosen role from here.
    useEffect(() => {
        localData.save("selectRole", selectRole.label);
    }, [selectRole]);

    const load = useCallback(async (role: RoleOption) => {
        setLoading(true);
        setError("");
        try {
            const { data } = await authService.getUserByRole(role.roleId);
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const payload = (data as any)?.data ?? (data as any)?.Data ?? {};
            setUsers((payload?.users ?? payload?.Users ?? []) as UserDto[]);
        } catch (err) {
            const e = err as { response?: { data?: { responseMessage?: string } }; message?: string };
            setError(e?.response?.data?.responseMessage ?? e?.message ?? "Failed to load users.");
            setUsers([]);
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void load(selectRole);
    }, [selectRole, load]);

    const activeCount = users.filter((u) => u.isActive).length;
    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return users.filter((u) => {
            if (status === "active" && !u.isActive) return false;
            if (status === "inactive" && u.isActive) return false;
            if (!q) return true;
            return `${u.firstName} ${u.lastName} ${u.userName ?? ""} ${u.emailAddress ?? ""}`.toLowerCase().includes(q);
        });
    }, [users, search, status]);
    const paged = usePaged(visible, 15, `${search}|${status}|${selectRole.value}`);

    const editUser = (u: UserDto) => navigate(selectRole.editPath, { state: { userId: u.id } });

    return (
        <div className="font-poppins pb-6">
            <WorkspacePageHeader
                eyebrow="Users"
                title="Teachers & staff"
                description="Everyone who teaches or administers, by role. Add new staff or update their details."
                icon={GraduationCap}
                actions={
                    <Link to={selectRole.path} className={tcBtn.primary}>
                        <PlusIcon /> Add {selectRole.label.toLowerCase()}
                    </Link>
                }
            />

            {/* Role tabs */}
            <div role="tablist" aria-label="Staff role" className="mb-4 grid grid-cols-2 gap-2 lg:grid-cols-4">
                {roles.map((r) => {
                    const active = r.value === selectRole.value;
                    const Icon = r.value === "admin" ? ShieldCheck : GraduationCap;
                    return (
                        <button
                            key={r.value}
                            type="button"
                            role="tab"
                            aria-selected={active}
                            onClick={() => {
                                setSelectRole(r);
                                setSearch("");
                                setStatus("all");
                            }}
                            className={cn(
                                "flex items-start gap-3 rounded-2xl border p-3.5 text-left outline-none transition-all focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                                active
                                    ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white shadow-[var(--tc-shadow)]"
                                    : "border-[var(--tc-line)] bg-[var(--tc-surface)] hover:border-[var(--tc-brand)]/30",
                            )}
                        >
                            <span className={cn("flex size-9 shrink-0 items-center justify-center rounded-xl", active ? "bg-white/15" : "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]")}>
                                <Icon className="size-[18px]" />
                            </span>
                            <span className="min-w-0">
                                <span className={cn("block text-[13.5px] font-semibold", !active && "text-[var(--tc-ink)]")}>{r.label}</span>
                                <span className={cn("block text-[11.5px] leading-snug", active ? "text-white/70" : "text-[var(--tc-subtle)]")}>{r.hint}</span>
                            </span>
                        </button>
                    );
                })}
            </div>

            <div className="mb-4 grid grid-cols-3 gap-3">
                <TcStat label={`${selectRole.label}s`} value={loading ? "—" : users.length} tone="brand" icon={Users} />
                <TcStat label="Active" value={loading ? "—" : activeCount} tone="good" icon={UserCheck} />
                <TcStat label="Inactive" value={loading ? "—" : users.length - activeCount} tone={users.length - activeCount > 0 ? "warn" : "neutral"} icon={UserX} />
            </div>

            <section className="tc-card overflow-hidden" aria-label={`${selectRole.label} list`}>
                <WsToolbar>
                    <WsSearch value={search} onChange={setSearch} placeholder="Search name, username or email" label="Search staff" className="lg:max-w-sm" />
                    <WsFilterPills
                        label="Account status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            { value: "all", label: "All", count: users.length },
                            { value: "active", label: "Active", count: activeCount },
                            { value: "inactive", label: "Inactive", count: users.length - activeCount },
                        ]}
                    />
                </WsToolbar>

                {loading ? (
                    <div className="p-5">
                        <TcSkeletonRows rows={5} />
                    </div>
                ) : error ? (
                    <TcError className="m-4" message={error} onRetry={() => load(selectRole)} />
                ) : visible.length === 0 ? (
                    <TcEmpty
                        icon={Users}
                        title={users.length === 0 ? `No ${selectRole.label.toLowerCase()}s yet` : "No one matches these filters"}
                        hint={users.length === 0 ? "Add the first one to get started." : "Try a different name or status."}
                        action={
                            users.length === 0 ? (
                                <Link to={selectRole.path} className={cn(tcBtn.primary, tcBtn.sm)}>
                                    <PlusIcon /> Add {selectRole.label.toLowerCase()}
                                </Link>
                            ) : (
                                <button type="button" onClick={() => { setSearch(""); setStatus("all"); }} className={cn(tcBtn.secondary, tcBtn.sm)}>
                                    Clear filters
                                </button>
                            )
                        }
                    />
                ) : (
                    <>
                        <ul className="divide-y divide-[var(--tc-line)]">
                            {paged.pageItems.map((u) => (
                                <li key={u.id} className="flex items-center gap-3 px-4 py-3 transition-colors hover:bg-[var(--tc-brand-softer)]">
                                    <div className="min-w-0 flex-1">
                                        <WsPerson name={`${u.firstName} ${u.lastName}`} sub={u.emailAddress || `@${u.userName}`} active={u.isActive} />
                                    </div>
                                    <span className="hidden sm:block">
                                        <TcBadge tone={u.isActive ? "good" : "neutral"}>{u.isActive ? "Active" : "Inactive"}</TcBadge>
                                    </span>
                                    <button type="button" onClick={() => editUser(u)} className={cn(tcBtn.secondary, tcBtn.sm)}>
                                        <SquarePen /> Edit
                                    </button>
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
                            noun={`${selectRole.label.toLowerCase()}s`}
                        />
                    </>
                )}
            </section>
        </div>
    );
};

export default TeacherMain;
