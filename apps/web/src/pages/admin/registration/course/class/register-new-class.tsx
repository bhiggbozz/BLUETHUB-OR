import { useEffect, useMemo, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { AxiosError } from "axios";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { Check, Info, Loader2, Plus, School, X } from "lucide-react";
import type { Subject } from "../main";
import { schoolService } from "@/services/school";
import { cn } from "@/lib/utils";
import { TcError, TcSkeletonRows, WorkspacePageHeader, tcBtn, tcInput } from "@/pages/teacher/component/ui/primitives";
import { WsSearch } from "@/component/shell/workspace-ui";

interface ClassPill {
    id: string;
    label: string;
}

const messageOf = (error: unknown) =>
    error instanceof AxiosError
        ? error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message
        : (error as Error).message;

/** Create one or more classes and choose each class's subjects. */
const RegisterNewClass = () => {
    const navigate = useNavigate();
    const [className, setClassName] = useState("");
    const [classes, setClasses] = useState<ClassPill[]>([]);
    const [activeId, setActiveId] = useState<string | null>(null);
    const [classSubjects, setClassSubjects] = useState<Record<string, string[]>>({});

    const [majorSubjects, setMajorSubjects] = useState<Subject[]>([]);
    const [minorSubjects, setMinorSubjects] = useState<Subject[]>([]);
    const [subjectsLoading, setSubjectsLoading] = useState(true);
    const [subjectsError, setSubjectsError] = useState("");
    const [subjectSearch, setSubjectSearch] = useState("");

    const [saving, setSaving] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [created, setCreated] = useState<{ label: string; count: number }[] | null>(null);

    const fetchSubjects = async () => {
        setSubjectsLoading(true);
        setSubjectsError("");
        try {
            const response = await schoolService.getAllSubject();
            const all: Subject[] = response.data.data.subjects ?? [];
            setMajorSubjects(all.filter((s) => s.subjectCategoryName === "Major"));
            setMinorSubjects(all.filter((s) => s.subjectCategoryName === "Minor"));
        } catch (error) {
            setSubjectsError(messageOf(error));
        } finally {
            setSubjectsLoading(false);
        }
    };

    useEffect(() => {
        void fetchSubjects();
    }, []);

    const active = classes.find((c) => c.id === activeId) ?? null;
    const activeSubjects = active ? classSubjects[active.id] ?? [] : [];

    const handleAddClass = () => {
        const trimmed = className.trim();
        if (!trimmed) return;
        if (classes.some((c) => c.label.toLowerCase() === trimmed.toLowerCase())) {
            setErrorMsg(`“${trimmed}” is already in the list.`);
            return;
        }
        setErrorMsg("");
        const id = `${trimmed.toLowerCase().replace(/\s+/g, "-")}-${Date.now()}`;
        setClasses((prev) => [...prev, { id, label: trimmed }]);
        setActiveId(id); // go straight to choosing its subjects
        setClassName("");
    };

    const handleRemoveClass = (id: string) => {
        setClasses((prev) => prev.filter((c) => c.id !== id));
        setClassSubjects(({ [id]: _removed, ...rest }) => rest);
        if (activeId === id) setActiveId(null);
    };

    const setSubjectsFor = (ids: string[]) => {
        if (!active) return;
        setClassSubjects((prev) => ({ ...prev, [active.id]: ids }));
    };
    const toggleSubject = (id: string) =>
        setSubjectsFor(activeSubjects.includes(id) ? activeSubjects.filter((x) => x !== id) : [...activeSubjects, id]);

    const q = subjectSearch.trim().toLowerCase();
    const filteredMajor = useMemo(() => majorSubjects.filter((s) => s.name.toLowerCase().includes(q)), [majorSubjects, q]);
    const filteredMinor = useMemo(() => minorSubjects.filter((s) => s.name.toLowerCase().includes(q)), [minorSubjects, q]);
    const unassigned = classes.filter((c) => !classSubjects[c.id]?.length);

    const handleSubmit = async () => {
        if (classes.length === 0) {
            setErrorMsg("Add at least one class first.");
            return;
        }
        if (unassigned.length > 0) {
            setErrorMsg(`Choose subjects for: ${unassigned.map((c) => c.label).join(", ")}`);
            setActiveId(unassigned[0].id);
            return;
        }
        setErrorMsg("");
        const payload = {
            classrooms: classes.map((cls) => ({
                name: cls.label,
                noOfStudents: 0,
                subjectIds: classSubjects[cls.id] ?? [],
            })),
        };
        try {
            setSaving(true);
            await schoolService.createClassRoom(payload);
            setCreated(classes.map((c) => ({ label: c.label, count: classSubjects[c.id]?.length ?? 0 })));
            toast.success(classes.length === 1 ? `${classes[0].label} created` : `${classes.length} classes created`);
        } catch (error) {
            setErrorMsg(messageOf(error));
        } finally {
            setSaving(false);
        }
    };

    const startOver = () => {
        setCreated(null);
        setClasses([]);
        setClassSubjects({});
        setActiveId(null);
    };

    const subjectColumn = (title: string, items: Subject[], all: Subject[]) => {
        const allIds = all.map((s) => s.id);
        const allChosen = all.length > 0 && allIds.every((id) => activeSubjects.includes(id));
        return (
            <div className="min-w-0 flex-1">
                <div className="mb-2 flex items-center justify-between">
                    <p className="tc-eyebrow">{title}</p>
                    {active && all.length > 0 && (
                        <button
                            type="button"
                            onClick={() =>
                                setSubjectsFor(allChosen ? activeSubjects.filter((id) => !allIds.includes(id)) : Array.from(new Set([...activeSubjects, ...allIds])))
                            }
                            className="text-[12px] font-semibold text-[var(--tc-brand)] hover:underline"
                        >
                            {allChosen ? "Clear all" : "Select all"}
                        </button>
                    )}
                </div>
                <ul className="max-h-72 space-y-0.5 overflow-y-auto pr-1">
                    {items.length === 0 && <li className="px-2 py-1.5 text-[12.5px] text-[var(--tc-subtle)]">{q ? "No matches" : "None"}</li>}
                    {items.map((s) => {
                        const checked = activeSubjects.includes(s.id);
                        return (
                            <li key={s.id}>
                                <button
                                    type="button"
                                    role="checkbox"
                                    aria-checked={checked}
                                    disabled={!active}
                                    onClick={() => toggleSubject(s.id)}
                                    className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] outline-none transition-colors hover:bg-[var(--tc-brand-softer)] focus-visible:ring-2 focus-visible:ring-[var(--ring)] disabled:cursor-not-allowed disabled:opacity-50"
                                >
                                    <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border-2", checked ? "border-[var(--tc-brand)] bg-[var(--tc-brand)]" : "border-[var(--tc-line-strong)]")}>
                                        {checked && <Check className="size-3 text-white" />}
                                    </span>
                                    <span className={checked ? "font-semibold text-[var(--tc-brand)]" : "text-[var(--tc-ink)]"}>{s.name}</span>
                                </button>
                            </li>
                        );
                    })}
                </ul>
            </div>
        );
    };

    return (
        <div className="font-poppins pb-6">
            <WorkspacePageHeader
                eyebrow="Users"
                title="Add classes"
                description="Name each class, then choose the subjects it takes. You can add several at once."
                icon={School}
                back={{ to: "/admin/registration/class", label: "Classes" }}
            />

            {created ? (
                <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="tc-card mx-auto max-w-xl p-6 text-center sm:p-8">
                    <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
                        <Check className="size-7" />
                    </span>
                    <h2 className="tc-display text-xl font-semibold text-[var(--tc-ink)]">{created.length === 1 ? "Class created" : `${created.length} classes created`}</h2>
                    <ul className="mx-auto mt-4 max-w-sm divide-y divide-[var(--tc-line)] rounded-2xl border border-[var(--tc-line)] text-left">
                        {created.map((c) => (
                            <li key={c.label} className="flex items-center justify-between px-4 py-2.5 text-[13px]">
                                <span className="font-semibold text-[var(--tc-ink)]">{c.label}</span>
                                <span className="text-[var(--tc-subtle)]">{c.count} subject{c.count === 1 ? "" : "s"}</span>
                            </li>
                        ))}
                    </ul>
                    <p className="mt-3 text-[12.5px] text-[var(--tc-muted)]">Next, assign a class teacher and enrol students.</p>
                    <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={startOver} className={cn(tcBtn.secondary, "flex-1")}>
                            <Plus /> Add more classes
                        </button>
                        <button type="button" onClick={() => navigate("/admin/registration/class")} className={cn(tcBtn.primary, "flex-1")}>
                            View classes
                        </button>
                    </div>
                </motion.section>
            ) : (
                <div className="grid gap-4 lg:grid-cols-[300px_minmax(0,1fr)] lg:items-start">
                    {/* Classes being created */}
                    <section className="tc-card space-y-4 p-5" aria-labelledby="nc-classes">
                        <div className="space-y-1.5">
                            <label htmlFor="nc-name" id="nc-classes" className="text-[12.5px] font-semibold text-[var(--tc-ink)]">
                                Class name
                            </label>
                            <div className="flex gap-2">
                                <input
                                    id="nc-name"
                                    value={className}
                                    onChange={(e) => setClassName(e.target.value)}
                                    onKeyDown={(e) => {
                                        if (e.key === "Enter") {
                                            e.preventDefault();
                                            handleAddClass();
                                        }
                                    }}
                                    placeholder="e.g. JSS 1A"
                                    className={tcInput}
                                />
                                <button type="button" onClick={handleAddClass} disabled={!className.trim()} aria-label="Add class" className={cn(tcBtn.primary, "px-3")}>
                                    <Plus />
                                </button>
                            </div>
                            <p className="text-[11.5px] text-[var(--tc-subtle)]">Press Enter to add. Use the name your school uses.</p>
                        </div>

                        <div>
                            <p className="tc-eyebrow mb-2">New classes ({classes.length})</p>
                            {classes.length === 0 ? (
                                <p className="rounded-xl border border-dashed border-[var(--tc-line-strong)] px-3 py-5 text-center text-[12.5px] text-[var(--tc-subtle)]">No classes added yet</p>
                            ) : (
                                <ul className="space-y-1">
                                    {classes.map((cls) => {
                                        const count = classSubjects[cls.id]?.length ?? 0;
                                        const isActive = activeId === cls.id;
                                        return (
                                            <li key={cls.id}>
                                                <div
                                                    className={cn(
                                                        "flex items-center gap-2 rounded-xl border px-3 py-2 transition-colors",
                                                        isActive ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white" : "border-[var(--tc-line)] bg-[var(--tc-surface)] hover:border-[var(--tc-brand)]/30",
                                                    )}
                                                >
                                                    <button type="button" onClick={() => setActiveId(cls.id)} aria-pressed={isActive} className="flex min-w-0 flex-1 items-center justify-between gap-2 text-left text-[13px] font-semibold outline-none">
                                                        <span className="truncate">{cls.label}</span>
                                                        <span className={cn("tc-num shrink-0 rounded-full px-1.5 text-[11px]", isActive ? "bg-white/20" : count ? "bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]" : "bg-amber-50 text-amber-700")}>
                                                            {count ? `${count} subjects` : "No subjects"}
                                                        </span>
                                                    </button>
                                                    <button type="button" onClick={() => handleRemoveClass(cls.id)} aria-label={`Remove ${cls.label}`} className={cn("rounded p-0.5", isActive ? "text-white/70 hover:text-white" : "text-[var(--tc-subtle)] hover:text-rose-600")}>
                                                        <X className="size-3.5" />
                                                    </button>
                                                </div>
                                            </li>
                                        );
                                    })}
                                </ul>
                            )}
                        </div>
                    </section>

                    {/* Subjects for the active class */}
                    <section className="tc-card overflow-hidden" aria-labelledby="nc-subjects">
                        <header className="flex flex-col gap-3 border-b border-[var(--tc-line)] px-5 py-4 sm:flex-row sm:items-center sm:justify-between">
                            <div>
                                <h2 id="nc-subjects" className="text-[15px] font-semibold text-[var(--tc-ink)]">{active ? `Subjects for ${active.label}` : "Subjects"}</h2>
                                <p className="text-xs text-[var(--tc-subtle)]">{active ? `${activeSubjects.length} chosen` : "Add a class, or pick one on the left, to choose its subjects."}</p>
                            </div>
                            <WsSearch value={subjectSearch} onChange={setSubjectSearch} placeholder="Search subjects" label="Search subjects" className="sm:w-56" />
                        </header>
                        <div className="p-5">
                            {subjectsLoading ? (
                                <TcSkeletonRows rows={5} />
                            ) : subjectsError ? (
                                <TcError message={`Couldn't load subjects: ${subjectsError}`} onRetry={fetchSubjects} />
                            ) : majorSubjects.length + minorSubjects.length === 0 ? (
                                <p className="text-[13px] text-[var(--tc-muted)]">
                                    No subjects exist yet — <Link to="/admin/registration/courses/new" className="font-semibold text-[var(--tc-brand)] hover:underline">add subjects</Link> first.
                                </p>
                            ) : (
                                <div className="flex flex-col gap-6 sm:flex-row">
                                    {subjectColumn("Major", filteredMajor, majorSubjects)}
                                    <div className="hidden w-px self-stretch bg-[var(--tc-line)] sm:block" />
                                    {subjectColumn("Minor", filteredMinor, minorSubjects)}
                                </div>
                            )}
                        </div>
                        <footer className="flex flex-col gap-3 border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
                            {errorMsg ? (
                                <p role="alert" className="flex items-start gap-1.5 text-[12.5px] font-medium text-rose-600">
                                    <Info className="mt-0.5 size-3.5 shrink-0" /> {errorMsg}
                                </p>
                            ) : (
                                <p className="text-[12px] text-[var(--tc-muted)]">
                                    {classes.length === 0 ? "Add a class to begin." : unassigned.length > 0 ? `${unassigned.length} class${unassigned.length === 1 ? "" : "es"} still need subjects.` : "Ready to create."}
                                </p>
                            )}
                            <div className="flex shrink-0 gap-2">
                                <button type="button" onClick={() => navigate("/admin/registration/class")} className={tcBtn.ghost}>
                                    Cancel
                                </button>
                                <button type="button" onClick={handleSubmit} disabled={saving || classes.length === 0} className={tcBtn.primary}>
                                    {saving ? <><Loader2 className="animate-spin" /> Creating…</> : `Create ${classes.length > 1 ? `${classes.length} classes` : "class"}`}
                                </button>
                            </div>
                        </footer>
                    </section>
                </div>
            )}
        </div>
    );
};

export default RegisterNewClass;
