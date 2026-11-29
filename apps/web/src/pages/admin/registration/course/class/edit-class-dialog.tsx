import { useEffect, useState } from "react";
import { AxiosError } from "axios";
import { AlertTriangle, Check, Info, Loader2, Plus, School, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, Switch } from "@bluethub/ui-kit";
import type { Classroom } from "./class-registration";
import { schoolService } from "@/services/school";
import type { Subject } from "../main";
import { cn } from "@/lib/utils";
import { TcSkeletonRows, tcBtn, tcInput } from "@/pages/teacher/component/ui/primitives";

interface SubjectItem {
    category: "Major" | "Minor";
    classCategory: "Primary" | "JSS" | "SSS";
    creationDate: string;
    id: string;
    isActive: boolean;
    modifiedDate: string;
    name: string;
    schoolId: string;
    subject: string;
}

type Tab = "details" | "subjects";

interface EditClassDialogProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    initialClassName?: string;
    currentClass: Classroom | null;
}

const messageOf = (error: unknown) =>
    error instanceof AxiosError
        ? error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message
        : (error as Error).message;

function CheckRow({ checked, onToggle, label, strikeWhenOff }: { checked: boolean; onToggle: () => void; label: string; strikeWhenOff?: boolean }) {
    return (
        <button
            type="button"
            role="checkbox"
            aria-checked={checked}
            onClick={onToggle}
            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] outline-none transition-colors hover:bg-[var(--tc-brand-softer)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
        >
            <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border-2", checked ? "border-[var(--tc-brand)] bg-[var(--tc-brand)]" : "border-[var(--tc-line-strong)]")}>
                {checked && <Check className="size-3 text-white" />}
            </span>
            <span className={cn(checked ? "font-semibold text-[var(--tc-ink)]" : "text-[var(--tc-subtle)]", !checked && strikeWhenOff && "line-through")}>{label}</span>
        </button>
    );
}

/** Rename a class, set it active/inactive, and add or remove its subjects. */
const EditClassModal = ({ open, onOpenChange, initialClassName = "", currentClass }: EditClassDialogProps) => {
    const [tab, setTab] = useState<Tab>("details");
    const [className, setClassName] = useState(currentClass?.name || initialClassName);
    const [isActive, setIsActive] = useState(currentClass?.isActive ?? true);
    const [majorChecked, setMajorChecked] = useState<Set<string>>(new Set());
    const [minorChecked, setMinorChecked] = useState<Set<string>>(new Set());
    const [loadingSubjects, setLoadingSubjects] = useState(true);
    const [responseMessage, setResponseMessage] = useState<{ ok: boolean; message: string }>({ ok: false, message: "" });
    const [majorList, setMajorList] = useState<SubjectItem[]>([]);
    const [minorList, setMinorList] = useState<SubjectItem[]>([]);
    const [updateLoading, setUpdateLoading] = useState(false);

    // ── add-subject picker ──────────────────────────────────────────────
    const [addSubjectOpen, setAddSubjectOpen] = useState(false);
    const [allSubjects, setAllSubjects] = useState<Subject[]>([]);
    const [loadingAllSubjects, setLoadingAllSubjects] = useState(false);
    const [pendingAddIds, setPendingAddIds] = useState<Set<string>>(new Set());
    const [addingSubjects, setAddingSubjects] = useState(false);

    const toggleIn = (setter: typeof setMajorChecked) => (id: string) =>
        setter((prev) => {
            const n = new Set(prev);
            if (n.has(id)) n.delete(id);
            else n.add(id);
            return n;
        });

    const classSubjects = async () => {
        try {
            setLoadingSubjects(true);
            const res = await schoolService.getSubjectsByClassroomId(currentClass?.id || "");
            if (res.data.status === "failed") return setResponseMessage({ ok: false, message: res.data.message });
            const majors = res.data.data.majorSubjects ?? [];
            const minors = res.data.data.minorSubjects ?? [];
            setMajorList(majors);
            setMinorList(minors);
            // Everything the class already has starts ticked; unticking removes it on save.
            setMajorChecked(new Set(majors.map((s: SubjectItem) => s.id)));
            setMinorChecked(new Set(minors.map((s: SubjectItem) => s.id)));
        } catch (error) {
            setResponseMessage({ ok: false, message: messageOf(error) });
        } finally {
            setLoadingSubjects(false);
        }
    };

    // Re-sync every time a class is opened (the dialog stays mounted between edits).
    useEffect(() => {
        if (!open || !currentClass?.id) return;
        setClassName(currentClass.name);
        setIsActive(currentClass.isActive ?? true);
        setTab("details");
        setResponseMessage({ ok: false, message: "" });
        void classSubjects();
        // eslint-disable-next-line react-hooks/exhaustive-deps -- reload per opened class
    }, [open, currentClass?.id]);

    const toRemove = [...majorList.filter((s) => !majorChecked.has(s.id)), ...minorList.filter((s) => !minorChecked.has(s.id))];
    const trimmedName = className.trim();

    const updateClassroom = async () => {
        if (!currentClass?.id) return setResponseMessage({ ok: false, message: "Classroom ID is missing." });
        if (!trimmedName) {
            setTab("details");
            return setResponseMessage({ ok: false, message: "The class needs a name." });
        }
        setUpdateLoading(true);
        setResponseMessage({ ok: false, message: "" });
        try {
            const ops = [
                schoolService.updateClassroom({
                    classroomUpdateViews: [{ isActive, name: trimmedName, id: currentClass.id }],
                }),
            ];
            if (toRemove.length > 0) {
                ops.push(schoolService.deleteSubjects({ subjectIds: toRemove.map((s) => s.id), classroomId: currentClass.id }));
            }
            const results = await Promise.all(ops);
            const failed = results.find((res) => res.data.status === "failed");
            if (failed) return setResponseMessage({ ok: false, message: failed.data.message });

            setResponseMessage({ ok: true, message: `${trimmedName} saved.` });
            await classSubjects();
        } catch (error) {
            setResponseMessage({ ok: false, message: messageOf(error) });
        } finally {
            setUpdateLoading(false);
        }
    };

    const openAddSubjectDialog = async () => {
        setAddSubjectOpen(true);
        setPendingAddIds(new Set());
        if (allSubjects.length > 0) return;
        setLoadingAllSubjects(true);
        try {
            const res = await schoolService.getAllSubject();
            setAllSubjects(res.data?.data?.subjects ?? []);
        } catch {
            // Non-fatal — the picker shows "Nothing to add".
        } finally {
            setLoadingAllSubjects(false);
        }
    };

    const confirmAddSubjects = async () => {
        if (!currentClass?.id || pendingAddIds.size === 0) {
            setAddSubjectOpen(false);
            return;
        }
        setAddingSubjects(true);
        try {
            const res = await schoolService.registerClassroomSubject({ classroomId: currentClass.id, subjectIds: Array.from(pendingAddIds) });
            if (res.data.status === "failed") {
                setResponseMessage({ ok: false, message: res.data.responseMessage });
                return;
            }
            setAddSubjectOpen(false);
            setPendingAddIds(new Set());
            setResponseMessage({ ok: true, message: `${pendingAddIds.size} subject${pendingAddIds.size === 1 ? "" : "s"} added.` });
            await classSubjects();
        } catch (error) {
            setResponseMessage({ ok: false, message: messageOf(error) });
        } finally {
            setAddingSubjects(false);
        }
    };

    const tabBtn = (t: Tab, label: string, badge?: number) => (
        <button
            type="button"
            role="tab"
            aria-selected={tab === t}
            onClick={() => setTab(t)}
            className={cn(
                "-mb-px flex items-center gap-1.5 border-b-2 px-1 py-3 text-[13px] font-semibold transition-colors",
                tab === t ? "border-[var(--tc-brand)] text-[var(--tc-brand)]" : "border-transparent text-[var(--tc-subtle)] hover:text-[var(--tc-ink)]",
            )}
        >
            {label}
            {badge != null && <span className="tc-num rounded-full bg-[var(--tc-brand-soft)] px-1.5 text-[11px] text-[var(--tc-brand)]">{badge}</span>}
        </button>
    );

    return (
        <>
            <Dialog open={open} onOpenChange={onOpenChange}>
                <DialogContent showCloseButton={false} className="max-w-lg gap-0 overflow-hidden rounded-2xl p-0">
                    <div className="tc-hero relative flex items-start justify-between gap-3 px-5 py-4 text-white">
                        <div className="flex items-center gap-3">
                            <span className="flex size-10 items-center justify-center rounded-xl bg-white/15">
                                <School className="size-5" />
                            </span>
                            <div>
                                <DialogTitle className="text-[15px] font-semibold text-white">Edit {currentClass?.name ?? "class"}</DialogTitle>
                                <DialogDescription className="text-xs text-white/70">{currentClass?.noOfStudents ?? 0} students enrolled</DialogDescription>
                            </div>
                        </div>
                        <button type="button" onClick={() => onOpenChange(false)} aria-label="Close" className="flex size-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15">
                            <X className="size-4" />
                        </button>
                    </div>

                    <div role="tablist" className="flex gap-6 border-b border-[var(--tc-line)] bg-[var(--tc-surface)] px-5">
                        {tabBtn("details", "Details")}
                        {tabBtn("subjects", "Subjects", loadingSubjects ? undefined : majorChecked.size + minorChecked.size)}
                    </div>

                    <div className="max-h-[55vh] space-y-4 overflow-y-auto bg-[var(--tc-surface)] px-5 py-5">
                        {responseMessage.message && (
                            <p
                                role={responseMessage.ok ? "status" : "alert"}
                                className={cn(
                                    "flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px]",
                                    responseMessage.ok ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700",
                                )}
                            >
                                {responseMessage.ok ? <Check className="mt-0.5 size-4 shrink-0" /> : <Info className="mt-0.5 size-4 shrink-0" />}
                                {responseMessage.message}
                            </p>
                        )}

                        {tab === "details" ? (
                            <>
                                <label className="block space-y-1.5">
                                    <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">
                                        Class name <span className="text-rose-500">*</span>
                                    </span>
                                    <input value={className} onChange={(e) => setClassName(e.target.value)} placeholder="e.g. JSS 1A" aria-invalid={!trimmedName} className={cn(tcInput, !trimmedName && "border-rose-300")} />
                                    <span className="block text-[11.5px] text-[var(--tc-subtle)]">The new name shows everywhere this class appears.</span>
                                </label>
                                <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] px-4 py-3">
                                    <div>
                                        <p className="text-[13px] font-semibold text-[var(--tc-ink)]">Class active</p>
                                        <p className="text-[11.5px] text-[var(--tc-subtle)]">{isActive ? "Shown to teachers and students." : "Hidden from new assignments."}</p>
                                    </div>
                                    <Switch checked={isActive} onCheckedChange={setIsActive} aria-label="Class active" />
                                </div>
                            </>
                        ) : loadingSubjects ? (
                            <TcSkeletonRows rows={5} />
                        ) : (
                            <>
                                <div className="grid gap-4 sm:grid-cols-2">
                                    <div>
                                        <p className="tc-eyebrow mb-1.5">Major</p>
                                        {majorList.length === 0 && <p className="px-2 py-1.5 text-[12px] text-[var(--tc-subtle)]">None</p>}
                                        {majorList.map((s) => (
                                            <CheckRow key={s.id} checked={majorChecked.has(s.id)} onToggle={() => toggleIn(setMajorChecked)(s.id)} label={s.subject} strikeWhenOff />
                                        ))}
                                    </div>
                                    <div>
                                        <p className="tc-eyebrow mb-1.5">Minor</p>
                                        {minorList.length === 0 && <p className="px-2 py-1.5 text-[12px] text-[var(--tc-subtle)]">None</p>}
                                        {minorList.map((s) => (
                                            <CheckRow key={s.id} checked={minorChecked.has(s.id)} onToggle={() => toggleIn(setMinorChecked)(s.id)} label={s.subject} strikeWhenOff />
                                        ))}
                                    </div>
                                </div>
                                <button type="button" onClick={openAddSubjectDialog} className={cn(tcBtn.ghost, tcBtn.sm, "px-2 text-[var(--tc-brand)]")}>
                                    <Plus /> Add subjects
                                </button>
                            </>
                        )}

                        {toRemove.length > 0 && (
                            <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3.5 py-2.5 text-[12.5px] text-amber-800">
                                <AlertTriangle className="mt-0.5 size-4 shrink-0" />
                                Saving removes {toRemove.map((s) => s.subject).join(", ")} from this class.
                            </p>
                        )}
                    </div>

                    <div className="flex justify-end gap-2 border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
                        <button type="button" disabled={updateLoading} onClick={() => onOpenChange(false)} className={tcBtn.ghost}>
                            Close
                        </button>
                        <button type="button" onClick={updateClassroom} disabled={loadingSubjects || updateLoading || !trimmedName} className={tcBtn.primary}>
                            {updateLoading ? <><Loader2 className="animate-spin" /> Saving…</> : "Save changes"}
                        </button>
                    </div>
                </DialogContent>
            </Dialog>

            {/* ── Add subject picker ── */}
            <Dialog open={addSubjectOpen} onOpenChange={(o) => { if (!o) { setAddSubjectOpen(false); setPendingAddIds(new Set()); } }}>
                <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-2xl p-0">
                    <div className="border-b border-[var(--tc-line)] px-5 py-4">
                        <DialogTitle className="text-[15px] font-semibold text-[var(--tc-ink)]">Add subjects</DialogTitle>
                        <DialogDescription className="text-xs text-[var(--tc-subtle)]">Added to {currentClass?.name || "this class"} straight away.</DialogDescription>
                    </div>
                    <div className="grid gap-4 bg-[var(--tc-surface)] px-5 py-4 sm:grid-cols-2">
                        {(["Major", "Minor"] as const).map((category) => {
                            const existingIds = new Set([...majorList.map((s) => s.id), ...minorList.map((s) => s.id)]);
                            const options = allSubjects.filter((s) => s.subjectCategoryName === category && !existingIds.has(s.id));
                            return (
                                <div key={category}>
                                    <p className="tc-eyebrow mb-1.5">{category}</p>
                                    <div className="max-h-60 overflow-y-auto">
                                        {loadingAllSubjects ? (
                                            <TcSkeletonRows rows={3} />
                                        ) : options.length === 0 ? (
                                            <p className="py-1.5 text-[12px] text-[var(--tc-subtle)]">Nothing to add</p>
                                        ) : (
                                            options.map((s) => (
                                                <CheckRow
                                                    key={s.id}
                                                    checked={pendingAddIds.has(s.id)}
                                                    onToggle={() => toggleIn(setPendingAddIds)(s.id)}
                                                    label={s.name}
                                                />
                                            ))
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                    <div className="flex items-center justify-between border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
                        <span className="tc-num text-[12px] text-[var(--tc-subtle)]">{pendingAddIds.size} selected</span>
                        <div className="flex gap-2">
                            <button type="button" className={tcBtn.ghost} onClick={() => { setAddSubjectOpen(false); setPendingAddIds(new Set()); }}>
                                Cancel
                            </button>
                            <button type="button" className={tcBtn.primary} onClick={confirmAddSubjects} disabled={pendingAddIds.size === 0 || addingSubjects}>
                                {addingSubjects ? <Loader2 className="animate-spin" /> : "Add"}
                            </button>
                        </div>
                    </div>
                </DialogContent>
            </Dialog>
        </>
    );
};

export default EditClassModal;
