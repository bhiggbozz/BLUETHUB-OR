import { useState } from "react";
import { BookOpen, Info, X } from "lucide-react";
import { Dialog, DialogContent, DialogDescription, DialogTitle, DialogTrigger } from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";
import { TcBadge, tcBtn } from "@/pages/teacher/component/ui/primitives";
import type { Subject } from "../main";

/**
 * Subject details. Renaming/editing a subject isn't wired to the backend yet
 * (`/api/School/updatesubject` exists but has no client contract), so this is
 * read-only and says so — the previous version showed a fake "Changes saved"
 * screen without calling any API.
 */
const EditSubjectModal = ({ onAction: subject }: { onAction: Subject }) => {
    const [open, setOpen] = useState(false);

    return (
        <Dialog open={open} onOpenChange={setOpen}>
            <DialogTrigger asChild>
                <button type="button" className={cn(tcBtn.secondary, tcBtn.sm)}>
                    <BookOpen /> Details
                </button>
            </DialogTrigger>
            <DialogContent showCloseButton={false} className="max-w-md gap-0 overflow-hidden rounded-2xl p-0">
                <div className="tc-hero relative flex items-start justify-between gap-3 px-5 py-4 text-white">
                    <div className="flex items-center gap-3">
                        <span className="flex size-10 items-center justify-center rounded-xl bg-white/15 text-sm font-bold">
                            {subject.name
                                .split(/\s+/)
                                .filter(Boolean)
                                .slice(0, 2)
                                .map((w) => w[0]!.toUpperCase())
                                .join("")}
                        </span>
                        <div>
                            <DialogTitle className="text-[15px] font-semibold text-white">{subject.name}</DialogTitle>
                            <DialogDescription className="text-xs text-white/70">Subject details</DialogDescription>
                        </div>
                    </div>
                    <button type="button" onClick={() => setOpen(false)} aria-label="Close" className="flex size-8 items-center justify-center rounded-lg text-white/80 hover:bg-white/15">
                        <X className="size-4" />
                    </button>
                </div>
                <dl className="space-y-3 bg-[var(--tc-surface)] px-5 py-5 text-[13px]">
                    {[
                        { label: "Type", value: <TcBadge tone="brand">{subject.subjectCategoryName}</TcBadge> },
                        { label: "School level", value: subject.classCategoryName || "—" },
                        { label: "Status", value: <TcBadge tone={subject.isActive ? "good" : "warn"}>{subject.isActive ? "Active" : "Inactive"}</TcBadge> },
                        { label: "Added", value: subject.creationDate ? new Date(subject.creationDate).toLocaleDateString() : "—" },
                    ].map((row) => (
                        <div key={row.label} className="flex items-center justify-between gap-3">
                            <dt className="text-[var(--tc-subtle)]">{row.label}</dt>
                            <dd className="font-medium text-[var(--tc-ink)]">{row.value}</dd>
                        </div>
                    ))}
                    {subject.description && <p className="rounded-xl bg-[var(--tc-sunken)] px-3 py-2 text-[12.5px] text-[var(--tc-muted)]">{subject.description}</p>}
                    <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-3 py-2.5 text-[12px] text-amber-800">
                        <Info className="mt-0.5 size-3.5 shrink-0" />
                        Editing subjects isn't available yet. To change which classes take this subject, edit the class instead.
                    </p>
                </dl>
                <div className="flex justify-end border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
                    <button type="button" onClick={() => setOpen(false)} className={tcBtn.secondary}>
                        Close
                    </button>
                </div>
            </DialogContent>
        </Dialog>
    );
};

export default EditSubjectModal;
