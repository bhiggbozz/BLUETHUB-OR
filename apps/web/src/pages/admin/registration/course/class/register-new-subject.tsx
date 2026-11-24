import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AxiosError } from "axios";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { BookPlus, Check, Info, Loader2, Plus, X } from "lucide-react";
import { ClassCategory, SubjectType, type course } from "@/utils/constant";
import { schoolService } from "@/services/school";
import { cn } from "@/lib/utils";
import { TcBadge, WorkspacePageHeader, tcBtn, tcInput } from "@/pages/teacher/component/ui/primitives";

const TYPE_OPTIONS: { label: string; hint: string; value: SubjectType }[] = [
  { label: "Major", hint: "Core — every student in a class takes it", value: SubjectType.Major },
  { label: "Minor", hint: "Optional — chosen per student", value: SubjectType.Minor },
];

// Values come from the backend's ClassCategory enum (utils/constant).
const LEVEL_OPTIONS: { label: string; value: ClassCategory }[] = [
  { label: "Primary", value: ClassCategory.Primary },
  { label: "Secondary", value: ClassCategory.Secondary },
  { label: "Colleges", value: ClassCategory.Colleges },
];

const levelLabel = (v: ClassCategory) => LEVEL_OPTIONS.find((o) => o.value === v)?.label ?? "—";

function Segmented<T extends number>({ label, options, value, onChange }: { label: string; options: { label: string; value: T; hint?: string }[]; value: T | null; onChange: (v: T) => void }) {
  return (
    <div className="space-y-1.5">
      <p className="text-[12.5px] font-semibold text-[var(--tc-ink)]">
        {label} <span className="text-rose-500">*</span>
      </p>
      <div role="radiogroup" aria-label={label} className="grid gap-1.5" style={{ gridTemplateColumns: `repeat(${options.length}, minmax(0, 1fr))` }}>
        {options.map((o) => {
          const active = o.value === value;
          return (
            <button
              key={o.value}
              type="button"
              role="radio"
              aria-checked={active}
              onClick={() => onChange(o.value)}
              title={o.hint}
              className={cn(
                "h-10 rounded-xl border text-[13px] font-semibold outline-none transition-colors focus-visible:ring-2 focus-visible:ring-[var(--ring)]",
                active ? "border-[var(--tc-brand)] bg-[var(--tc-brand)] text-white" : "border-[var(--tc-line)] bg-[var(--tc-surface)] text-[var(--tc-muted)] hover:border-[var(--tc-brand)]/30",
              )}
            >
              {o.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/** Add one or more subjects to the school's catalogue. */
const RegisterNewSubject = () => {
  const navigate = useNavigate();
  const [subjectName, setSubjectName] = useState("");
  const [selectedType, setSelectedType] = useState<SubjectType | null>(null);
  const [level, setLevel] = useState<ClassCategory | null>(null);
  const [queue, setQueue] = useState<course[]>([]);
  const [saving, setSaving] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [created, setCreated] = useState<course[] | null>(null);

  const canAdd = !!subjectName.trim() && selectedType != null && level != null;

  const handleAddToList = () => {
    const name = subjectName.trim();
    if (!name) return setErrorMsg("Enter a subject name.");
    if (selectedType == null) return setErrorMsg("Choose whether it's a major or minor subject.");
    if (level == null) return setErrorMsg("Choose the school level.");
    if (queue.some((c) => c.subject.toLowerCase() === name.toLowerCase() && c.classCategory === level)) {
      return setErrorMsg(`“${name}” (${levelLabel(level)}) is already in the list.`);
    }
    setErrorMsg("");
    setQueue((prev) => [...prev, { category: selectedType, subject: name, isActive: true, classCategory: level }]);
    setSubjectName("");
  };

  const remove = (i: number) => setQueue((prev) => prev.filter((_, idx) => idx !== i));

  const submit = async () => {
    if (queue.length === 0) return;
    setErrorMsg("");
    try {
      setSaving(true);
      await schoolService.registerSubject({ subjects: queue });
      setCreated(queue);
      setQueue([]);
      toast.success(queue.length === 1 ? `${queue[0].subject} added` : `${queue.length} subjects added`);
    } catch (error) {
      setErrorMsg(
        error instanceof AxiosError
          ? error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message
          : (error as Error).message,
      );
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="font-poppins pb-6">
      <WorkspacePageHeader
        eyebrow="Users"
        title="Add subjects"
        description="Add subjects to your school's catalogue. Attach them to classes afterwards."
        icon={BookPlus}
        back={{ to: "/admin/registration/courses", label: "Subjects" }}
      />

      {created ? (
        <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="tc-card mx-auto max-w-xl p-6 text-center sm:p-8">
          <span className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600">
            <Check className="size-7" />
          </span>
          <h2 className="tc-display text-xl font-semibold text-[var(--tc-ink)]">{created.length === 1 ? "Subject added" : `${created.length} subjects added`}</h2>
          <ul className="mx-auto mt-4 max-w-sm divide-y divide-[var(--tc-line)] rounded-2xl border border-[var(--tc-line)] text-left">
            {created.map((c) => (
              <li key={`${c.subject}-${c.classCategory}`} className="flex items-center justify-between gap-2 px-4 py-2.5 text-[13px]">
                <span className="font-semibold text-[var(--tc-ink)]">{c.subject}</span>
                <span className="flex gap-1">
                  <TcBadge tone={c.category === SubjectType.Major ? "brand" : "neutral"}>{c.category === SubjectType.Major ? "Major" : "Minor"}</TcBadge>
                  <TcBadge>{levelLabel(c.classCategory)}</TcBadge>
                </span>
              </li>
            ))}
          </ul>
          <p className="mt-3 text-[12.5px] text-[var(--tc-muted)]">Next, add them to classes from Classes → Edit.</p>
          <div className="mt-5 flex flex-col gap-2 sm:flex-row">
            <button type="button" onClick={() => setCreated(null)} className={cn(tcBtn.secondary, "flex-1")}>
              <Plus /> Add more subjects
            </button>
            <button type="button" onClick={() => navigate("/admin/registration/courses")} className={cn(tcBtn.primary, "flex-1")}>
              View subjects
            </button>
          </div>
        </motion.section>
      ) : (
        <div className="grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)] lg:items-start">
          {/* Builder */}
          <form
            className="tc-card space-y-4 p-5"
            onSubmit={(e) => {
              e.preventDefault();
              handleAddToList();
            }}
            noValidate
          >
            <div className="space-y-1.5">
              <label htmlFor="ns-name" className="text-[12.5px] font-semibold text-[var(--tc-ink)]">
                Subject name <span className="text-rose-500">*</span>
              </label>
              <input id="ns-name" value={subjectName} onChange={(e) => setSubjectName(e.target.value)} placeholder="e.g. Mathematics" className={tcInput} />
            </div>
            <Segmented label="Type" options={TYPE_OPTIONS} value={selectedType} onChange={setSelectedType} />
            <Segmented label="School level" options={LEVEL_OPTIONS} value={level} onChange={setLevel} />
            {selectedType != null && <p className="text-[11.5px] text-[var(--tc-subtle)]">{TYPE_OPTIONS.find((o) => o.value === selectedType)?.hint}.</p>}
            <button type="submit" disabled={!canAdd} className={cn(tcBtn.secondary, "w-full")}>
              <Plus /> Add to list
            </button>
            <p className="text-[11.5px] text-[var(--tc-subtle)]">Type and level stay selected, so you can add several quickly.</p>
          </form>

          {/* Queue */}
          <section className="tc-card overflow-hidden" aria-labelledby="ns-queue">
            <header className="border-b border-[var(--tc-line)] px-5 py-4">
              <h2 id="ns-queue" className="text-[15px] font-semibold text-[var(--tc-ink)]">Ready to add ({queue.length})</h2>
              <p className="text-xs text-[var(--tc-subtle)]">Nothing is saved until you choose Add subjects.</p>
            </header>
            <div className="grid gap-4 p-5 sm:grid-cols-2">
              {[SubjectType.Major, SubjectType.Minor].map((t) => {
                const items = queue.map((c, i) => ({ c, i })).filter(({ c }) => c.category === t);
                return (
                  <div key={t}>
                    <p className="tc-eyebrow mb-2">{t === SubjectType.Major ? "Major" : "Minor"}</p>
                    {items.length === 0 ? (
                      <p className="rounded-xl border border-dashed border-[var(--tc-line-strong)] px-3 py-4 text-center text-[12px] text-[var(--tc-subtle)]">None yet</p>
                    ) : (
                      <ul className="space-y-1">
                        {items.map(({ c, i }) => (
                          <li key={`${c.subject}-${c.classCategory}`} className="flex items-center justify-between gap-2 rounded-xl bg-[var(--tc-sunken)] px-3 py-2">
                            <span className="min-w-0">
                              <span className="block truncate text-[13px] font-semibold text-[var(--tc-ink)]">{c.subject}</span>
                              <span className="text-[11.5px] text-[var(--tc-subtle)]">{levelLabel(c.classCategory)}</span>
                            </span>
                            <button type="button" onClick={() => remove(i)} aria-label={`Remove ${c.subject}`} className="rounded p-1 text-[var(--tc-subtle)] hover:bg-rose-50 hover:text-rose-600">
                              <X className="size-3.5" />
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                );
              })}
            </div>
            <footer className="flex flex-col gap-3 border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
              {errorMsg ? (
                <p role="alert" className="flex items-start gap-1.5 text-[12.5px] font-medium text-rose-600">
                  <Info className="mt-0.5 size-3.5 shrink-0" /> {errorMsg}
                </p>
              ) : (
                <span />
              )}
              <div className="flex shrink-0 gap-2">
                <button type="button" onClick={() => navigate("/admin/registration/courses")} className={tcBtn.ghost}>
                  Cancel
                </button>
                <button type="button" onClick={submit} disabled={saving || queue.length === 0} className={tcBtn.primary}>
                  {saving ? <><Loader2 className="animate-spin" /> Saving…</> : `Add ${queue.length || ""} subject${queue.length === 1 ? "" : "s"}`}
                </button>
              </div>
            </footer>
          </section>
        </div>
      )}
    </div>
  );
};

export default RegisterNewSubject;
