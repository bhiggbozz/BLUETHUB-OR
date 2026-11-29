import { useEffect, useMemo, useState } from "react";
import { AxiosError } from "axios";
import { Check, Info, Loader2, School, X } from "lucide-react";
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogTitle,
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@bluethub/ui-kit";
import type { Classroom } from "../course/class/class-registration";
import { schoolService } from "@/services/school";
import type { SchoolInfo } from "@/services";
import { localData } from "@/utils";
import { authService, type IcreateUserRequest } from "@/services/auth";
import { cn } from "@/lib/utils";
import { WsSearch } from "@/component/shell/workspace-ui";
import { tcBtn, tcSelect } from "@/pages/teacher/component/ui/primitives";

export type SchoolLevel = "Primary" | "Junior Secondary" | "Senior Secondary";
export const levels: SchoolLevel[] = ["Primary", "Junior Secondary", "Senior Secondary"];

interface Subject {
    id: string;
    subject: string;
    category: string;
    classCategory: string;
    isActive: boolean;
    creationDate: string;
    modifiedDate: string;
}

interface ClassCourseDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    studentName?: string;
    studentUsername?: string;
    studentDob?: string;
    /** Called after the account is created. `info.className` is the class the student joined. */
    onSave?: (data: IcreateUserRequest, info: { className: string }) => void;
}

const messageOf = (error: unknown) =>
    error instanceof AxiosError
        ? error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message
        : (error as Error).message;

/** Step 2 of student registration: pick a class and minor subjects, then create the account. */
const ClassDialog = ({ open, onOpenChange, studentName, studentUsername, studentDob, onSave }: ClassCourseDialogProps) => {
    const [activeTab, setActiveTab] = useState<"general" | "subjects">("general");
    const [assignedClass, setAssignedClass] = useState("");
    const [classes, setClasses] = useState<Classroom[]>([]);
    const [loadingClasses, setLoadingClasses] = useState(false);
    const [loadingSubjects, setLoadingSubjects] = useState(false);
    const [errorMsg, setErrorMsg] = useState("");
    const [saving, setSaving] = useState(false);
    const [subjectSearch, setSubjectSearch] = useState("");
    const [majorSubjects, setMajorSubjects] = useState<Subject[]>([]);
    const [minorSubjects, setMinorSubjects] = useState<Subject[]>([]);
    const [subjectIds, setSubjectIds] = useState<string[]>([]);

    const school = localData.retrieve("schoolInfo") as SchoolInfo;

    useEffect(() => {
        const fetchAll = async () => {
            if (!school?.id) return;
            setLoadingClasses(true);
            try {
                const res = await schoolService.getAllClassRooms();
                setClasses(res.data.data.classrooms);
            } catch (error) {
                setErrorMsg(messageOf(error));
            } finally {
                setLoadingClasses(false);
            }
        };
        void fetchAll();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- load the class list once
    }, []);

    useEffect(() => {
        const fetchSubjectsForClass = async () => {
            if (!assignedClass) return;
            setErrorMsg("");
            setSubjectIds([]);
            setLoadingSubjects(true);
            try {
                const response = await schoolService.getSubjectsByClassroomId(assignedClass);
                const data = response.data.data;
                setMajorSubjects(data.majorSubjects ?? []);
                setMinorSubjects(data.minorSubjects ?? []);
                if (!data.majorSubjects?.length && !data.minorSubjects?.length) {
                    setErrorMsg("This class has no subjects yet. Add subjects to the class first, or pick another class.");
                }
            } catch (error) {
                setErrorMsg(messageOf(error));
            } finally {
                setLoadingSubjects(false);
            }
        };
        void fetchSubjectsForClass();
    }, [assignedClass]);

    const toggleSubject = (id: string) =>
        setSubjectIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));

    const q = subjectSearch.toLowerCase();
    const filteredMajor = useMemo(() => majorSubjects.filter((s) => s.subject.toLowerCase().includes(q)), [majorSubjects, q]);
    const filteredMinor = useMemo(() => minorSubjects.filter((s) => s.subject.toLowerCase().includes(q)), [minorSubjects, q]);
    const className = classes.find((c) => c.id === assignedClass)?.name ?? "";

    const handleSave = async () => {
        if (!assignedClass) {
            setActiveTab("general");
            setErrorMsg("Choose the class this student will join.");
            return;
        }
        const studentPayload = localData.retrieve("th_student") as IcreateUserRequest;
        if (!studentPayload) {
            setErrorMsg("Student details are missing — close this and fill in the form again.");
            return;
        }

        setErrorMsg("");
        const finalPayload: IcreateUserRequest = {
            ...studentPayload,
            userClassroomsId: [assignedClass],
            userSubjects: subjectIds,
        };

        setSaving(true);
        try {
            const res = await authService.createUser(finalPayload);
            const isFailed = res.data?.status === "failed" || res.data?.isSuccess === false;
            if (isFailed) {
                const resp = res.data as { responseMessage?: string; message?: string };
                setErrorMsg(resp?.responseMessage || resp?.message || "Failed to register student");
                return;
            }
            localData.remove("th_student");
            onSave?.(finalPayload, { className });
            onOpenChange(false);
        } catch (err) {
            console.error("Student registration error:", err);
            const errData = (err as { response?: { data?: { responseMessage?: string; message?: string } } })?.response?.data;
            setErrorMsg(errData?.responseMessage || errData?.message || "Failed to register student");
        } finally {
            setSaving(false);
        }
    };

    const initials = (studentName ?? "")
        .trim()
        .split(/\s+/)
        .filter(Boolean)
        .map((n) => n[0])
        .join("")
        .toUpperCase()
        .slice(0, 2);

    const tabBtn = (tab: "general" | "subjects", label: string, badge?: number) => (
        <button
            type="button"
            role="tab"
            aria-selected={activeTab === tab}
            onClick={() => setActiveTab(tab)}
            className={cn(
                "-mb-px flex items-center gap-1.5 border-b-2 px-1 py-3 text-[13px] font-semibold transition-colors",
                activeTab === tab
                    ? "border-[var(--tc-brand)] text-[var(--tc-brand)]"
                    : "border-transparent text-[var(--tc-subtle)] hover:text-[var(--tc-ink)]",
            )}
        >
            {label}
            {badge != null && badge > 0 && (
                <span className="tc-num rounded-full bg-[var(--tc-brand-soft)] px-1.5 text-[11px] text-[var(--tc-brand)]">{badge}</span>
            )}
        </button>
    );

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-2xl p-0" showCloseButton={false}>
                {/* Header */}
                <div className="tc-hero relative px-5 py-4 text-white">
                    <div className="flex items-start justify-between gap-3">
                        <div className="flex items-start gap-3">
                            <span className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-white/15">
                                <School className="size-5" />
                            </span>
                            <div>
                                <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-white/60">Step 2 of 2</p>
                                <DialogTitle className="text-[15px] font-semibold text-white">Class & subjects</DialogTitle>
                                <DialogDescription className="text-xs text-white/70">Choose the student's class and any minor subjects.</DialogDescription>
                            </div>
                        </div>
                        <button type="button" onClick={() => onOpenChange(false)} aria-label="Close" className="flex size-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15">
                            <X className="size-4" />
                        </button>
                    </div>
                    <div className="mt-3 flex items-center gap-3 rounded-xl bg-white/10 px-3 py-2.5">
                        <span className="flex size-9 shrink-0 items-center justify-center rounded-full bg-[var(--tc-accent)] text-xs font-bold text-[#19145a]">{initials}</span>
                        <div className="min-w-0">
                            <p className="truncate text-[13px] font-semibold">{studentName}</p>
                            <p className="truncate text-[11.5px] text-white/65">
                                @{studentUsername} · {studentDob}
                            </p>
                        </div>
                    </div>
                </div>

                {/* Tabs */}
                <div role="tablist" className="flex gap-6 border-b border-[var(--tc-line)] bg-[var(--tc-surface)] px-5">
                    {tabBtn("general", "Class")}
                    {tabBtn("subjects", "Subjects", subjectIds.length)}
                </div>

                <div className="max-h-[55vh] space-y-4 overflow-y-auto bg-[var(--tc-surface)] px-5 py-5">
                    {errorMsg && (
                        <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-700">
                            <Info className="mt-0.5 size-4 shrink-0" />
                            <span>{errorMsg}</span>
                        </div>
                    )}

                    {activeTab === "general" ? (
                        <div className="space-y-1.5">
                            <label className="text-[12.5px] font-semibold text-[var(--tc-ink)]">
                                Assigned class <span className="text-rose-500">*</span>
                            </label>
                            <Select value={assignedClass} onValueChange={setAssignedClass} disabled={loadingClasses}>
                                <SelectTrigger className={cn(tcSelect, "w-full")} aria-label="Assigned class">
                                    <SelectValue placeholder={loadingClasses ? "Loading classes…" : "Select a class"} />
                                </SelectTrigger>
                                <SelectContent>
                                    {classes.map((cls) => (
                                        <SelectItem key={cls.id} value={cls.id}>
                                            {cls.name}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                            <p className="text-[11.5px] text-[var(--tc-subtle)]">
                                {!loadingClasses && classes.length === 0
                                    ? "No classes exist yet — create one under Users → Class first."
                                    : "The student sees this class's lessons, quizzes and timetable."}
                            </p>
                            {assignedClass && !loadingSubjects && majorSubjects.length + minorSubjects.length > 0 && (
                                <button type="button" onClick={() => setActiveTab("subjects")} className="pt-1 text-[12.5px] font-semibold text-[var(--tc-brand)] hover:underline">
                                    Next: review {majorSubjects.length + minorSubjects.length} subjects →
                                </button>
                            )}
                        </div>
                    ) : !assignedClass ? (
                        <p className="py-6 text-center text-[13px] text-[var(--tc-muted)]">Pick a class first to see its subjects.</p>
                    ) : loadingSubjects ? (
                        <div className="space-y-2">
                            {Array.from({ length: 5 }, (_, i) => (
                                <div key={i} className="tc-skeleton h-8 rounded-lg" />
                            ))}
                        </div>
                    ) : majorSubjects.length + minorSubjects.length === 0 ? (
                        <p className="py-6 text-center text-[13px] text-[var(--tc-muted)]">This class has no subjects yet.</p>
                    ) : (
                        <div className="space-y-4">
                            <WsSearch value={subjectSearch} onChange={setSubjectSearch} placeholder="Search subjects" label="Search subjects" />
                            <div className="grid gap-4 sm:grid-cols-2">
                                <div>
                                    <p className="tc-eyebrow mb-1">Major — included</p>
                                    <p className="mb-2 text-[11.5px] text-[var(--tc-subtle)]">Every student in the class takes these.</p>
                                    <ul className="space-y-0.5">
                                        {filteredMajor.map((s) => (
                                            <li key={s.id} className="flex items-center gap-2.5 rounded-lg px-2 py-1.5 text-[13px] text-[var(--tc-ink)]">
                                                <span className="flex size-4 items-center justify-center rounded bg-[var(--tc-brand)]/70">
                                                    <Check className="size-3 text-white" />
                                                </span>
                                                {s.subject}
                                            </li>
                                        ))}
                                        {filteredMajor.length === 0 && <li className="px-2 py-1.5 text-[12px] text-[var(--tc-subtle)]">None</li>}
                                    </ul>
                                </div>
                                <div>
                                    <p className="tc-eyebrow mb-1">Minor — optional</p>
                                    <p className="mb-2 text-[11.5px] text-[var(--tc-subtle)]">Tick the ones this student takes.</p>
                                    <ul className="space-y-0.5">
                                        {filteredMinor.map((s) => {
                                            const checked = subjectIds.includes(s.id);
                                            return (
                                                <li key={s.id}>
                                                    <button
                                                        type="button"
                                                        role="checkbox"
                                                        aria-checked={checked}
                                                        onClick={() => toggleSubject(s.id)}
                                                        className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] outline-none transition-colors hover:bg-[var(--tc-brand-softer)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                                                    >
                                                        <span
                                                            className={cn(
                                                                "flex size-4 shrink-0 items-center justify-center rounded border-2 transition-colors",
                                                                checked ? "border-[var(--tc-brand)] bg-[var(--tc-brand)]" : "border-[var(--tc-line-strong)]",
                                                            )}
                                                        >
                                                            {checked && <Check className="size-3 text-white" />}
                                                        </span>
                                                        <span className={checked ? "font-semibold text-[var(--tc-brand)]" : "text-[var(--tc-ink)]"}>{s.subject}</span>
                                                    </button>
                                                </li>
                                            );
                                        })}
                                        {filteredMinor.length === 0 && <li className="px-2 py-1.5 text-[12px] text-[var(--tc-subtle)]">None</li>}
                                    </ul>
                                </div>
                            </div>
                        </div>
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between gap-3 border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
                    <p className="truncate text-[12px] text-[var(--tc-subtle)]">{className ? `Joining ${className}` : "No class chosen yet"}</p>
                    <div className="flex shrink-0 gap-2">
                        <button type="button" onClick={() => { onOpenChange(false); setErrorMsg(""); }} className={tcBtn.ghost}>
                            Cancel
                        </button>
                        <button type="button" onClick={handleSave} disabled={saving} className={tcBtn.primary}>
                            {saving ? <><Loader2 className="animate-spin" /> Registering…</> : "Register student"}
                        </button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default ClassDialog;
