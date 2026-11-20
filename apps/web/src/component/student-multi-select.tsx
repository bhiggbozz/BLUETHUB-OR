import { useEffect, useMemo, useState } from "react";
import { Loader2, Search, X } from "lucide-react";
import { Checkbox, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@bluethub/ui-kit";
import { moduleService, type ModuleStudent } from "@/services/module";

interface ClassOption {
  id: string;
  name: string;
}

export interface StudentMultiSelectProps {
  selectedIds: Set<string>;
  onToggle: (id: string) => void;
  /** Total cap on the selection itself — the backend may enforce a lower
   *  effective cap once existing links are counted (surfaced via its own error). */
  maxStudents?: number;
  /** Students who can't be picked (e.g. already linked to this parent). */
  disabledIds?: Set<string>;
  label?: string;
  hint?: string;
}

const StudentMultiSelect = ({
  selectedIds,
  onToggle,
  maxStudents = 10,
  disabledIds,
  label = "Students",
  hint = "Choose a class, then tick students. You can pick from several classes.",
}: StudentMultiSelectProps) => {
  // ── Class list ──────────────────────────────────────────────────────────
  const [classes, setClasses] = useState<ClassOption[]>([]);
  const [classesLoading, setClassesLoading] = useState(true);
  const [selectedClassId, setSelectedClassId] = useState("");

  useEffect(() => {
    setClassesLoading(true);
    moduleService
      .getClassrooms({ pageNumber: 1, pageSize: 200 })
      .then((res) => {
        // This endpoint sometimes wraps the list in { classrooms: [...] }
        // instead of returning it flat — handle both.
        const payload = (res.data as any)?.data ?? {};
        const rows: any[] = Array.isArray(payload) ? payload : (payload.classrooms ?? payload.Classrooms ?? []);
        setClasses(
          rows
            .map((c) => ({ id: String(c.id ?? c.Id ?? ""), name: String(c.name ?? c.Name ?? c.className ?? "") }))
            .filter((c) => c.id),
        );
      })
      .catch(() => setClasses([]))
      .finally(() => setClassesLoading(false));
  }, []);

  // ── Students in the selected class ─────────────────────────────────────
  const [classStudents, setClassStudents] = useState<ModuleStudent[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [studentSearch, setStudentSearch] = useState("");
  // Selections can span multiple classes — remember every student we've
  // seen so chips for a previously-picked class still render a name.
  const [knownStudents, setKnownStudents] = useState<Record<string, ModuleStudent>>({});

  useEffect(() => {
    setStudentSearch("");
    if (!selectedClassId) {
      setClassStudents([]);
      return;
    }
    let cancelled = false;
    setStudentsLoading(true);
    moduleService
      .getStudentsByClassroom(selectedClassId)
      .then((res) => {
        if (cancelled) return;
        const payload = (res.data as any)?.data ?? [];
        const rows: ModuleStudent[] = Array.isArray(payload) ? payload : [];
        setClassStudents(rows.filter((s) => !!s.id));
        setKnownStudents((prev) => {
          const next = { ...prev };
          rows.forEach((s) => {
            if (s.id) next[s.id] = s;
          });
          return next;
        });
      })
      .catch(() => {
        if (!cancelled) setClassStudents([]);
      })
      .finally(() => {
        if (!cancelled) setStudentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedClassId]);

  const filteredStudents = useMemo(() => {
    const q = studentSearch.trim().toLowerCase();
    if (!q) return classStudents;
    return classStudents.filter((s) => [s.firstName, s.lastName, s.userName].join(" ").toLowerCase().includes(q));
  }, [classStudents, studentSearch]);

  const atCap = selectedIds.size >= maxStudents;

  return (
    <div className="space-y-3">
      <div className="flex items-center justify-between gap-3">
        <Label className="text-xs font-semibold text-foreground">
          {label} <span className="text-destructive">*</span>
        </Label>
        <span
          className={`text-[11px] font-semibold tabular-nums ${atCap ? "text-amber-600 dark:text-amber-400" : "text-muted-foreground"}`}
          aria-live="polite"
        >
          {selectedIds.size} / {maxStudents} selected
        </span>
      </div>

      {selectedIds.size > 0 && (
        <ul className="flex flex-wrap gap-1.5" aria-label="Selected students">
          {Array.from(selectedIds).map((id) => {
            const s = knownStudents[id];
            const name = s ? `${s.firstName} ${s.lastName}` : id;
            return (
              <li
                key={id}
                className="inline-flex items-center gap-1 rounded-full border border-chestnut/20 bg-chestnut/10 py-1 pr-1 pl-2.5 text-xs font-medium text-chestnut"
              >
                {name}
                <button
                  type="button"
                  onClick={() => onToggle(id)}
                  className="rounded-full p-0.5 hover:bg-chestnut/15"
                  aria-label={`Remove ${name}`}
                >
                  <X className="h-3 w-3" />
                </button>
              </li>
            );
          })}
        </ul>
      )}

      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        <Select value={selectedClassId} onValueChange={setSelectedClassId} disabled={classesLoading}>
          <SelectTrigger className="w-full" aria-label="Class">
            <SelectValue placeholder={classesLoading ? "Loading classes..." : "Choose a class"} />
          </SelectTrigger>
          <SelectContent>
            {classes.map((c) => (
              <SelectItem key={c.id} value={c.id}>
                {c.name}
              </SelectItem>
            ))}
          </SelectContent>
        </Select>
        <div className="relative">
          <Search className="pointer-events-none absolute top-1/2 left-3 h-3.5 w-3.5 -translate-y-1/2 text-muted-foreground" />
          <Input
            value={studentSearch}
            onChange={(e) => setStudentSearch(e.target.value)}
            placeholder="Filter students in this class"
            disabled={!selectedClassId}
            className="pl-9"
            aria-label="Filter students"
          />
        </div>
      </div>

      <div className="max-h-72 divide-y divide-border overflow-y-auto rounded-xl border border-border bg-card">
        {!selectedClassId ? (
          <p className="py-10 text-center text-xs text-muted-foreground">Choose a class to see its students.</p>
        ) : studentsLoading ? (
          <div className="flex items-center justify-center gap-2 py-10 text-muted-foreground">
            <Loader2 className="h-4 w-4 animate-spin" />
            <span className="text-xs">Loading students...</span>
          </div>
        ) : filteredStudents.length === 0 ? (
          <p className="py-10 text-center text-xs text-muted-foreground">No students found in this class.</p>
        ) : (
          filteredStudents.map((s) => {
            const checked = selectedIds.has(s.id);
            const alreadyLinked = disabledIds?.has(s.id) ?? false;
            const blocked = alreadyLinked || (!checked && atCap);
            return (
              <label
                key={s.id}
                className={`flex items-center gap-3 px-3 py-2.5 transition-colors ${
                  blocked ? "cursor-not-allowed opacity-50" : "cursor-pointer hover:bg-chestnut/5"
                } ${checked ? "bg-chestnut/5" : ""}`}
              >
                <Checkbox
                  checked={checked || alreadyLinked}
                  disabled={blocked}
                  onCheckedChange={() => !blocked && onToggle(s.id)}
                />
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground">
                    {s.firstName} {s.lastName}
                  </span>
                  <span className="block truncate text-[11px] text-muted-foreground">{s.userName}</span>
                </span>
                {alreadyLinked && <span className="shrink-0 text-[11px] text-muted-foreground">Already linked</span>}
              </label>
            );
          })
        )}
      </div>
      {hint && <p className="text-[11px] text-muted-foreground">{hint}</p>}
    </div>
  );
};

export default StudentMultiSelect;
