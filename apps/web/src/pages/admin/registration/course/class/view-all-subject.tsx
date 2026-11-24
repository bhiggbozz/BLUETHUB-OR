import { useCallback, useEffect, useMemo, useState } from "react";
import { Link } from "react-router-dom";
import { AxiosError } from "axios";
import { BookOpen, CircleCheck, CircleOff, Layers, PlusIcon } from "lucide-react";
import EditSubjectModal from "./edit-subject-modal";
import { schoolService } from "@/services/school";
import type { Subject } from "../main";
import { localData } from "@/utils";
import type { SchoolInfo } from "@/services";
import { cn } from "@/lib/utils";
import { TcBadge, TcEmpty, TcError, TcSkeletonRows, TcStat, WorkspacePageHeader, tcBtn } from "@/pages/teacher/component/ui/primitives";
import { WsFilterPills, WsPager, WsSearch, WsToolbar, usePaged } from "@/component/shell/workspace-ui";

export type SchoolLevel = "Primary" | "JSS" | "SSS" | "All Levels";
export type SubjectStatus = "Active" | "Inactive";

/* ── Level badge colours ─────────────────────────────────────────────── */
export const levelBadge: Record<SchoolLevel, { bg: string; text: string }> = {
    "All Levels": { bg: "#e0f2fe", text: "#0369a1" },
    Primary: { bg: "#d1fae5", text: "#065f46" },
    JSS: { bg: "#ede9fe", text: "#5b21b6" },
    SSS: { bg: "#fee2e2", text: "#991b1b" },
};

export type FilterTab = "All" | "Primary" | "JSS" | "SSS";

const ALL = "__all__";

/** Every subject the school offers, by level and type. */
const ViewAllSubject = () => {
    const schoolInfo = localData.retrieve("schoolInfo") as SchoolInfo | null;
    const [subjects, setSubjects] = useState<Subject[]>([]);
    const [loading, setLoading] = useState(true);
    const [errorMsg, setErrorMsg] = useState("");
    const [search, setSearch] = useState("");
    const [level, setLevel] = useState<string>(ALL);
    const [type, setType] = useState<string>(ALL);

    const fetchSubjects = useCallback(async () => {
        setLoading(true);
        setErrorMsg("");
        try {
            const { data } = await schoolService.getAllSubject();
            setSubjects(data.data.subjects ?? []);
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
        void fetchSubjects();
    }, [fetchSubjects]);

    // Filters come from the data itself, so they always match what exists.
    const levels = useMemo(() => Array.from(new Set(subjects.map((s) => s.classCategoryName).filter(Boolean))).sort(), [subjects]);
    const types = useMemo(() => Array.from(new Set(subjects.map((s) => s.subjectCategoryName).filter(Boolean))).sort(), [subjects]);
    const activeCount = subjects.filter((s) => s.isActive).length;
    const majorCount = subjects.filter((s) => s.subjectCategoryName === "Major").length;

    const visible = useMemo(() => {
        const q = search.trim().toLowerCase();
        return subjects
            .filter((s) => level === ALL || s.classCategoryName === level)
            .filter((s) => type === ALL || s.subjectCategoryName === type)
            .filter((s) => !q || s.name.toLowerCase().includes(q))
            .sort((a, b) => a.name.localeCompare(b.name));
    }, [subjects, search, level, type]);
    const paged = usePaged(visible, 20, `${search}|${level}|${type}`);
    const filtersActive = !!search || level !== ALL || type !== ALL;

    return (
        <div className="font-poppins pb-6">
            <WorkspacePageHeader
                eyebrow="Users"
                title="Subjects"
                description={`Everything taught at ${schoolInfo?.schoolName || "your school"} — add subjects here, then attach them to classes.`}
                icon={BookOpen}
                actions={
                    <Link to="/admin/registration/courses/new" className={tcBtn.primary}>
                        <PlusIcon /> Add subject
                    </Link>
                }
            />

            <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
                <TcStat label="Subjects" value={loading ? "—" : subjects.length} tone="brand" icon={BookOpen} />
                <TcStat label="Major" value={loading ? "—" : majorCount} tone="neutral" icon={Layers} />
                <TcStat label="Active" value={loading ? "—" : activeCount} tone="good" icon={CircleCheck} />
                <TcStat label="Inactive" value={loading ? "—" : subjects.length - activeCount} tone={subjects.length - activeCount > 0 ? "warn" : "neutral"} icon={CircleOff} />
            </div>

            <section className="tc-card overflow-hidden" aria-label="Subject list">
                <WsToolbar>
                    <WsSearch value={search} onChange={setSearch} placeholder="Search subjects" label="Search subjects" className="lg:max-w-xs" />
                    <div className="flex flex-col gap-2 sm:flex-row sm:flex-wrap sm:items-center">
                        {levels.length > 1 && (
                            <WsFilterPills
                                label="School level"
                                value={level}
                                onChange={setLevel}
                                options={[{ value: ALL, label: "All levels" }, ...levels.map((l) => ({ value: l, label: l, count: subjects.filter((s) => s.classCategoryName === l).length }))]}
                            />
                        )}
                        {types.length > 1 && (
                            <WsFilterPills
                                label="Subject type"
                                value={type}
                                onChange={setType}
                                options={[{ value: ALL, label: "All types" }, ...types.map((t) => ({ value: t, label: t }))]}
                            />
                        )}
                    </div>
                </WsToolbar>

                {loading ? (
                    <div className="p-5"><TcSkeletonRows rows={6} /></div>
                ) : errorMsg ? (
                    <TcError className="m-4" message={`Couldn't load subjects: ${errorMsg}`} onRetry={fetchSubjects} />
                ) : visible.length === 0 ? (
                    <TcEmpty
                        icon={BookOpen}
                        title={subjects.length === 0 ? "No subjects yet" : "No subjects match"}
                        hint={subjects.length === 0 ? "Add the subjects your school teaches, then attach them to classes." : "Try a different name, level or type."}
                        action={
                            subjects.length === 0 ? (
                                <Link to="/admin/registration/courses/new" className={cn(tcBtn.primary, tcBtn.sm)}>
                                    <PlusIcon /> Add subject
                                </Link>
                            ) : filtersActive ? (
                                <button type="button" onClick={() => { setSearch(""); setLevel(ALL); setType(ALL); }} className={cn(tcBtn.secondary, tcBtn.sm)}>
                                    Clear filters
                                </button>
                            ) : undefined
                        }
                    />
                ) : (
                    <>
                        <div className="hidden grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto_auto] items-center gap-4 border-b border-[var(--tc-line)] bg-[var(--tc-sunken)] px-4 py-2.5 md:grid">
                            <span className="tc-eyebrow">Subject</span>
                            <span className="tc-eyebrow">Level</span>
                            <span className="tc-eyebrow">Type</span>
                            <span className="tc-eyebrow w-20">Status</span>
                            <span className="tc-eyebrow w-[92px] text-right">Action</span>
                        </div>
                        <ul className="divide-y divide-[var(--tc-line)]">
                            {paged.pageItems.map((s) => (
                                <li
                                    key={s.id}
                                    className="flex flex-wrap items-center gap-x-4 gap-y-2 px-4 py-3 transition-colors hover:bg-[var(--tc-brand-softer)] md:grid md:grid-cols-[minmax(0,2fr)_minmax(0,1fr)_minmax(0,1fr)_auto_auto]"
                                >
                                    <span className="min-w-0 flex-1 truncate text-[13.5px] font-semibold text-[var(--tc-ink)]">{s.name}</span>
                                    <span className="text-[13px] text-[var(--tc-muted)]">{s.classCategoryName || "—"}</span>
                                    <span><TcBadge tone={s.subjectCategoryName === "Major" ? "brand" : "neutral"}>{s.subjectCategoryName}</TcBadge></span>
                                    <span className="w-20"><TcBadge tone={s.isActive ? "good" : "warn"}>{s.isActive ? "Active" : "Inactive"}</TcBadge></span>
                                    <span className="flex w-[92px] justify-end"><EditSubjectModal onAction={s} /></span>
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
                            noun="subjects"
                        />
                    </>
                )}
            </section>
        </div>
    );
};

export default ViewAllSubject;
