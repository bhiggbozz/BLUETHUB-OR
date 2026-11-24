import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AxiosError } from "axios";
import { motion } from "framer-motion";
import { CircleCheck, CircleOff, PlusIcon, School, SquarePen, Users } from "lucide-react";
import EditClassModal from "./edit-class-dialog";
import { schoolService } from "@/services/school";
import type { Classroom } from "./class-registration";
import { localData } from "@/utils";
import type { SchoolInfo } from "@/services";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { TcBadge, TcEmpty, TcError, TcStat, WorkspacePageHeader, tcBtn } from "@/pages/teacher/component/ui/primitives";
import { WsFilterPills, WsSearch, WsToolbar } from "@/component/shell/workspace-ui";

export type FilterTab = "All" | "Primary" | "JSS" | "SSS";

export type SchoolLevel = "All Levels" | "Primary" | "Junior Secondary" | "Senior Secondary";

export type ClassStatus = "Active" | "Inactive";

/* ── Level badge colours (used by the subject pages) ─────────────────── */
export const levelBadge: Record<SchoolLevel, { bg: string; text: string }> = {
    "All Levels": { bg: "#e0f2fe", text: "#0369a1" },
    Primary: { bg: "#d1fae5", text: "#065f46" },
    "Junior Secondary": { bg: "#fef9c3", text: "#a16207" },
    "Senior Secondary": { bg: "#ede9fe", text: "#5b21b6" },
};

type StatusFilter = "all" | "active" | "inactive";

/** Every class in the school: size, status and quick edit. */
const ClassviewAll = () => {
    const school = localData.retrieve("schoolInfo") as SchoolInfo | null;
    const [classes, setClasses] = useState<Classroom[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState("");
    const [search, setSearch] = useState("");
    const [status, setStatus] = useState<StatusFilter>("all");
    const [open, setOpen] = useState(false);
    const [currentClass, setCurrentClass] = useState<Classroom | null>(null);

    const fetchClassrooms = useCallback(async () => {
        setLoading(true);
        setErrorMsg("");
        try {
            const { data } = await schoolService.getAllClassRooms();
            setClasses(data.data.classrooms ?? []);
        } catch (error) {
            setErrorMsg(
                error instanceof AxiosError
                    ? error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message
                    : (error as Error).message,
            );
        } finally {
            setLoading(false);
        }
    }, []);

    useEffect(() => {
        void fetchClassrooms();
    }, [fetchClassrooms]);

    const activeCount = classes.filter((c) => c.isActive).length;
    const totalStudents = classes.reduce((sum, c) => sum + (c.noOfStudents ?? 0), 0);

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return classes
            .filter((c) => (status === "active" ? c.isActive : status === "inactive" ? !c.isActive : true))
            .filter((c) => !q || c.name.toLowerCase().includes(q))
            .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true }));
    }, [classes, search, status]);

    const edit = (c: Classroom) => {
        setCurrentClass(c);
        setOpen(true);
    };

    return (
        <div className="font-poppins pb-6">
            <WorkspacePageHeader
                eyebrow="Users"
                title="Classes"
                description={`Every class at ${school?.schoolName ?? "your school"}, how many students it has, and whether it's active.`}
                icon={School}
                actions={
                    <Link to="/admin/registration/class/new" className={tcBtn.primary}>
                        <PlusIcon /> Add class
                    </Link>
                }
            />

            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <TcStat label="Classes" value={loading ? "—" : classes.length} tone="brand" icon={School} />
                <TcStat label="Active" value={loading ? "—" : activeCount} tone="good" icon={CircleCheck} />
                <TcStat label="Inactive" value={loading ? "—" : classes.length - activeCount} tone={classes.length - activeCount > 0 ? "warn" : "neutral"} icon={CircleOff} />
                <TcStat label="Students enrolled" value={loading ? "—" : totalStudents} tone="neutral" icon={Users} />
            </div>

            <section className="tc-card overflow-hidden" aria-label="Class list">
                <WsToolbar>
                    <WsSearch value={search} onChange={setSearch} placeholder="Search classes" label="Search classes" className="lg:max-w-sm" />
                    <WsFilterPills
                        label="Class status"
                        value={status}
                        onChange={setStatus}
                        options={[
                            { value: "all", label: "All", count: classes.length },
                            { value: "active", label: "Active", count: activeCount },
                            { value: "inactive", label: "Inactive", count: classes.length - activeCount },
                        ]}
                    />
                </WsToolbar>

                {loading ? (
                    <div className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                        {Array.from({ length: 6 }, (_, i) => (
                            <div key={i} className="tc-skeleton h-[104px] rounded-2xl" />
                        ))}
                    </div>
                ) : errorMsg ? (
                    <TcError className="m-4" message={`Couldn't load classes: ${errorMsg}`} onRetry={fetchClassrooms} />
                ) : visible.length === 0 ? (
                    <TcEmpty
                        icon={School}
                        title={classes.length === 0 ? "No classes yet" : "No classes match"}
                        hint={classes.length === 0 ? "Create your first class, then add subjects and enrol students into it." : "Try a different name or status."}
                        action={
                            classes.length === 0 ? (
                                <Link to="/admin/registration/class/new" className={cn(tcBtn.primary, tcBtn.sm)}>
                                    <PlusIcon /> Add class
                                </Link>
                            ) : (
                                <button type="button" onClick={() => { setSearch(""); setStatus("all"); }} className={cn(tcBtn.secondary, tcBtn.sm)}>
                                    Clear filters
                                </button>
                            )
                        }
                    />
                ) : (
                    <motion.ul variants={stagger(0.03)} initial="hidden" animate="show" className="grid gap-3 p-4 sm:grid-cols-2 xl:grid-cols-3">
                        {visible.map((c) => (
                            <motion.li key={c.id} variants={fadeUp} className="group flex flex-col justify-between gap-3 rounded-2xl border border-[var(--tc-line)] bg-[var(--tc-surface)] p-4 transition-shadow hover:shadow-[var(--tc-shadow)]">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="flex min-w-0 items-center gap-3">
                                        <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]">
                                            <School className="size-[18px]" />
                                        </span>
                                        <div className="min-w-0">
                                            <p className="truncate text-[14px] font-semibold text-[var(--tc-ink)]">{c.name}</p>
                                            <p className="text-[12px] text-[var(--tc-subtle)]">
                                                <span className="tc-num font-semibold text-[var(--tc-ink)]">{c.noOfStudents ?? 0}</span> student{c.noOfStudents === 1 ? "" : "s"}
                                            </p>
                                        </div>
                                    </div>
                                    <TcBadge tone={c.isActive ? "good" : "warn"}>{c.isActive ? "Active" : "Inactive"}</TcBadge>
                                </div>
                                <div className="flex justify-end">
                                    <button type="button" onClick={() => edit(c)} className={cn(tcBtn.secondary, tcBtn.sm)}>
                                        <SquarePen /> Edit
                                    </button>
                                </div>
                            </motion.li>
                        ))}
                    </motion.ul>
                )}
            </section>

            <EditClassModal
                open={open}
                currentClass={currentClass}
                onOpenChange={() => {
                    setOpen(false);
                    void fetchClassrooms();
                }}
            />
        </div>
    );
};

export default ClassviewAll;
