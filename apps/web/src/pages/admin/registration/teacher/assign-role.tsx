import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AxiosError } from "axios";
import toast from "react-hot-toast";
import { BookOpen, Check, Info, Loader2, School, UserCog, X } from "lucide-react";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluethub/ui-kit";
import type { Classroom } from "../course/class/class-registration";
import type { Subject } from "../course/main";
import { schoolService } from "@/services/school";
import { authService, type IcreateUserRequest } from "@/services/auth";
import { localData } from "@/utils";
import { UserRole } from "@/utils/validate";
import { cn } from "@/lib/utils";
import { TcEmpty, TcError, TcSkeletonRows, WorkspacePageHeader, tcBtn, tcSelect } from "@/pages/teacher/component/ui/primitives";
import { WsSearch } from "@/component/shell/workspace-ui";

interface LineManager {
    id: string;
    firstName: string;
    lastName: string;
    userName: string;
    emailAddress: string;
    roleId: number;
    roleName: string;
    isActive: boolean;
    hasAccess: boolean;
    profileImage: string | null;
    guardianName: string | null;
    createdDate: string;
    modifiedDate: string;
}

const messageOf = (error: unknown) =>
    error instanceof AxiosError
        ? error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message
        : (error as Error).message;

function ChoiceChip({ checked, onClick, children }: { checked: boolean; onClick: () => void; children: React.ReactNode }) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={onClick}
            className={cn(
                "inline-flex h-9 items-center gap-1.5 rounded-xl border px-3 text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                checked
                    ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white"
                    : "border-[var(--tc-line)] bg-[var(--tc-surface)] text-[var(--tc-muted)] hover:border-[var(--tc-brand)]/30 hover:text-[var(--tc-brand)]",
            )}
        >
            {checked && <Check className="size-3.5" />}
            {children}
        </button>
    );
}

/** Step 2 of adding a subject/class teacher: classes, subjects and line manager, then create the account. */
const RegisterTeacherRole = () => {
    const navigate = useNavigate();
    const role = localData.retrieve<string>("selectRole") ?? "";
    const teacher = localData.retrieve<IcreateUserRequest>("th_t");

    const [classes, setClasses] = useState<Classroom[]>([]);
    const [majorSubjects, setMajorSubjects] = useState<Subject[]>([]);
    const [minorSubjects, setMinorSubjects] = useState<Subject[]>([]);
    const [lineManagers, setLineManagers] = useState<LineManager[]>([]);
    const [loadingData, setLoadingData] = useState(true);
    const [loadError, setLoadError] = useState("");
    const [reloadKey, setReloadKey] = useState(0);

    const [selectedClasses, setSelectedClasses] = useState<Classroom[]>([]);
    const [selectedSubjects, setSelectedSubjects] = useState<Subject[]>([]);
    const [selectedLineManagerId, setSelectedLineManagerId] = useState("");
    const [subjectSearch, setSubjectSearch] = useState("");
    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");

    const needsSubjects = role === "Subject Teacher";

    useEffect(() => {
        const init = async () => {
            setLoadingData(true);
            setLoadError("");
            try {
                const [classRes, subjectRes, managerRes] = await Promise.all([
                    schoolService.getAllClassRooms(),
                    schoolService.getAllSubject(),
                    authService.getUserByRole(UserRole.HeadTeacher),
                ]);
                setClasses(classRes.data.data.classrooms);
                const all: Subject[] = subjectRes.data.data.subjects;
                setMajorSubjects(all.filter((s) => s.subjectCategoryName === "Major"));
                setMinorSubjects(all.filter((s) => s.subjectCategoryName === "Minor"));
                setLineManagers(managerRes.data.data.users ?? []);
            } catch (error) {
                setLoadError(messageOf(error));
            } finally {
                setLoadingData(false);
            }
        };
        void init();
    }, [reloadKey]);

    const toggleClass = (c: Classroom) =>
        setSelectedClasses((prev) => (prev.some((x) => x.id === c.id) ? prev.filter((x) => x.id !== c.id) : [...prev, c]));
    const toggleSubject = (s: Subject) =>
        setSelectedSubjects((prev) => (prev.some((x) => x.id === s.id) ? prev.filter((x) => x.id !== s.id) : [...prev, s]));

    const q = subjectSearch.trim().toLowerCase();
    const filteredMajor = useMemo(() => majorSubjects.filter((s) => s.name.toLowerCase().includes(q)), [majorSubjects, q]);
    const filteredMinor = useMemo(() => minorSubjects.filter((s) => s.name.toLowerCase().includes(q)), [minorSubjects, q]);
    const lineManager = lineManagers.find((m) => m.id === selectedLineManagerId) ?? null;

    const missing = [
        selectedClasses.length === 0 && "at least one class",
        needsSubjects && selectedSubjects.length === 0 && "at least one subject",
        !lineManager && "a line manager",
    ].filter(Boolean) as string[];

    const handleSave = async () => {
        setErrorMsg("");
        if (!role) { setErrorMsg("The role is missing — go back to Teachers & staff and start again."); return; }
        if (missing.length > 0) { setErrorMsg(`Please choose ${missing.join(", ")}.`); return; }

        const teacherPayload = localData.retrieve("th_t") as IcreateUserRequest;
        if (!teacherPayload) {
            setErrorMsg("Teacher details are missing — go back and fill in step 1 again.");
            return;
        }

        const finalPayload: IcreateUserRequest = {
            ...teacherPayload,
            lineManagerId: lineManager?.id,
            userClassroomsId: selectedClasses.map((c) => c.id),
            userSubjects: selectedSubjects.map((s) => s.id),
            userSubjectClassrooms: selectedClasses.flatMap((c) => selectedSubjects.map((s) => ({ subjectId: s.id, classroomId: c.id }))),
        };

        try {
            setSaving(true);
            await authService.createUser(finalPayload);
            localData.remove("th_t");
            toast.success(`${teacherPayload.firstName} ${teacherPayload.lastName} added as ${role.toLowerCase()}`);
            navigate("/admin/registration/teacher");
        } catch (error) {
            setErrorMsg(messageOf(error));
        } finally {
            setSaving(false);
        }
    };

    const header = (
        <WorkspacePageHeader
            eyebrow="Teachers & staff"
            title="Classes & subjects"
            description="Step 2 of 2 — choose where this teacher works and who they report to."
            icon={UserCog}
            back={{ to: "/admin/registration/teacher", label: "Teachers & staff" }}
        />
    );

    if (!teacher) {
        return (
            <div className="font-poppins pb-6">
                {header}
                <div className="tc-card">
                    <TcEmpty
                        icon={UserCog}
                        title="Start with the teacher's details"
                        hint="This step follows step 1. Pick a role on Teachers & staff and choose Add."
                        action={<Link to="/admin/registration/teacher" className={cn(tcBtn.primary, tcBtn.sm)}>Go to Teachers & staff</Link>}
                    />
                </div>
            </div>
        );
    }

    return (
        <div className="font-poppins pb-6">
            {header}

            {loadingData ? (
                <div className="tc-card p-5"><TcSkeletonRows rows={6} /></div>
            ) : loadError ? (
                <TcError message={`Couldn't load classes, subjects or line managers: ${loadError}`} onRetry={() => setReloadKey((k) => k + 1)} />
            ) : (
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
                    <div className="space-y-4">
                        {/* Classes */}
                        <section className="tc-card p-5" aria-labelledby="ar-classes">
                            <div className="mb-3 flex items-baseline justify-between gap-2">
                                <h2 id="ar-classes" className="flex items-center gap-2 text-[15px] font-semibold text-[var(--tc-ink)]">
                                    <School className="size-4 text-[var(--tc-brand)]" /> Classes <span className="text-rose-500">*</span>
                                </h2>
                                <span className="tc-num text-[12px] text-[var(--tc-subtle)]">{selectedClasses.length} selected</span>
                            </div>
                            {classes.length === 0 ? (
                                <p className="text-[13px] text-[var(--tc-muted)]">
                                    No classes yet — <Link to="/admin/registration/class/new" className="font-semibold text-[var(--tc-brand)] hover:underline">create one first</Link>.
                                </p>
                            ) : (
                                <div className="flex flex-wrap gap-1.5">
                                    {classes.map((c) => (
                                        <ChoiceChip key={c.id} checked={selectedClasses.some((x) => x.id === c.id)} onClick={() => toggleClass(c)}>
                                            {c.name}
                                        </ChoiceChip>
                                    ))}
                                </div>
                            )}
                        </section>

                        {/* Subjects */}
                        <section className="tc-card p-5" aria-labelledby="ar-subjects">
                            <div className="mb-3 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                                <h2 id="ar-subjects" className="flex items-center gap-2 text-[15px] font-semibold text-[var(--tc-ink)]">
                                    <BookOpen className="size-4 text-[var(--tc-brand)]" /> Subjects
                                    {needsSubjects ? <span className="text-rose-500">*</span> : <span className="text-[12px] font-normal text-[var(--tc-subtle)]">(optional)</span>}
                                </h2>
                                <WsSearch value={subjectSearch} onChange={setSubjectSearch} placeholder="Search subjects" label="Search subjects" className="sm:w-56" />
                            </div>
                            {[
                                { label: "Major", items: filteredMajor },
                                { label: "Minor", items: filteredMinor },
                            ].map((group) => (
                                <div key={group.label} className="mb-3 last:mb-0">
                                    <p className="tc-eyebrow mb-1.5">{group.label}</p>
                                    {group.items.length === 0 ? (
                                        <p className="text-[12.5px] text-[var(--tc-subtle)]">{q ? "No matches" : "None"}</p>
                                    ) : (
                                        <div className="flex flex-wrap gap-1.5">
                                            {group.items.map((s) => (
                                                <ChoiceChip key={s.id} checked={selectedSubjects.some((x) => x.id === s.id)} onClick={() => toggleSubject(s)}>
                                                    {s.name}
                                                </ChoiceChip>
                                            ))}
                                        </div>
                                    )}
                                </div>
                            ))}
                            {selectedClasses.length > 0 && selectedSubjects.length > 0 && (
                                <p className="mt-3 rounded-xl bg-[var(--tc-brand-softer)] px-3 py-2 text-[12px] text-[var(--tc-muted)]">
                                    Each chosen subject is assigned in each chosen class ({selectedSubjects.length * selectedClasses.length} class–subject pairs).
                                </p>
                            )}
                        </section>

                        {/* Line manager */}
                        <section className="tc-card p-5" aria-labelledby="ar-manager">
                            <h2 id="ar-manager" className="mb-3 text-[15px] font-semibold text-[var(--tc-ink)]">
                                Line manager <span className="text-rose-500">*</span>
                            </h2>
                            {lineManagers.length === 0 ? (
                                <p className="text-[13px] text-[var(--tc-muted)]">
                                    Line managers are head teachers, and there are none yet.{" "}
                                    <Link to="/admin/registration/teacher/head-teacher" className="font-semibold text-[var(--tc-brand)] hover:underline">Add a head teacher</Link> first.
                                </p>
                            ) : (
                                <Select value={selectedLineManagerId || undefined} onValueChange={setSelectedLineManagerId}>
                                    <SelectTrigger className={cn(tcSelect, "w-full sm:max-w-sm")} aria-label="Line manager">
                                        <SelectValue placeholder="Select a head teacher" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {lineManagers.map((lm) => (
                                            <SelectItem key={lm.id} value={lm.id}>
                                                {lm.firstName} {lm.lastName}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            )}
                        </section>
                    </div>

                    {/* Summary */}
                    <aside className="tc-card overflow-hidden lg:sticky lg:top-20" aria-label="Summary">
                        <div className="border-b border-[var(--tc-line)] p-5">
                            <p className="tc-eyebrow mb-2">Creating</p>
                            <p className="text-[15px] font-semibold text-[var(--tc-ink)]">{teacher.firstName} {teacher.lastName}</p>
                            <p className="font-mono text-[12px] text-[var(--tc-subtle)]">@{teacher.userName}</p>
                            <span className="mt-2 inline-flex rounded-full bg-[var(--tc-brand-soft)] px-2.5 py-0.5 text-[11px] font-semibold text-[var(--tc-brand)]">{role || "Role missing"}</span>
                        </div>
                        <dl className="space-y-3 p-5 text-[12.5px]">
                            <div>
                                <dt className="text-[var(--tc-subtle)]">Classes</dt>
                                <dd className="mt-1 flex flex-wrap gap-1">
                                    {selectedClasses.length === 0 ? <span className="text-[var(--tc-subtle)]">—</span> : selectedClasses.map((c) => (
                                        <span key={c.id} className="inline-flex items-center gap-1 rounded-md bg-[var(--tc-sunken)] px-1.5 py-0.5 font-medium text-[var(--tc-ink)]">
                                            {c.name}
                                            <button type="button" onClick={() => toggleClass(c)} aria-label={`Remove ${c.name}`} className="text-[var(--tc-subtle)] hover:text-rose-600"><X className="size-3" /></button>
                                        </span>
                                    ))}
                                </dd>
                            </div>
                            <div>
                                <dt className="text-[var(--tc-subtle)]">Subjects</dt>
                                <dd className="mt-1 flex flex-wrap gap-1">
                                    {selectedSubjects.length === 0 ? <span className="text-[var(--tc-subtle)]">—</span> : selectedSubjects.map((s) => (
                                        <span key={s.id} className="inline-flex items-center gap-1 rounded-md bg-[var(--tc-sunken)] px-1.5 py-0.5 font-medium text-[var(--tc-ink)]">
                                            {s.name}
                                            <button type="button" onClick={() => toggleSubject(s)} aria-label={`Remove ${s.name}`} className="text-[var(--tc-subtle)] hover:text-rose-600"><X className="size-3" /></button>
                                        </span>
                                    ))}
                                </dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--tc-subtle)]">Line manager</dt>
                                <dd className="font-medium text-[var(--tc-ink)]">{lineManager ? `${lineManager.firstName} ${lineManager.lastName}` : "—"}</dd>
                            </div>
                        </dl>
                        <div className="space-y-2 border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] p-4">
                            {errorMsg && (
                                <p role="alert" className="flex items-start gap-1.5 text-[12px] font-medium text-rose-600">
                                    <Info className="mt-0.5 size-3.5 shrink-0" /> {errorMsg}
                                </p>
                            )}
                            {!errorMsg && missing.length > 0 && <p className="text-[12px] text-[var(--tc-muted)]">Still needed: {missing.join(", ")}.</p>}
                            <button type="button" onClick={handleSave} disabled={saving} className={cn(tcBtn.primary, "w-full")}>
                                {saving ? <><Loader2 className="animate-spin" /> Creating…</> : <><Check /> Create teacher</>}
                            </button>
                        </div>
                    </aside>
                </div>
            )}
        </div>
    );
};

export default RegisterTeacherRole;
