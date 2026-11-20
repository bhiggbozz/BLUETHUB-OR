import { useEffect, useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, Clock, Search, Trophy, Users, X, XCircle } from "lucide-react";
import { Card, Input, Label, Select, SelectContent, SelectItem, SelectTrigger, SelectValue, Skeleton } from "@bluethub/ui-kit";
import { schoolService } from "@/services/school";
import type { ModuleStudent } from "@/services/module";
import { performanceService, type PerformanceAttemptDto, type StudentPerformanceDetailDto } from "@/services/performance";

export interface ClassroomInfo {
  classroomId: string;
  className: string;
}

/** Pass mark used to colour scores (matches the existing pages). */
export const PASS_MARK = 50;

export const fmtPercent = (val: number | null | undefined) => (val == null || Number.isNaN(val) ? "—" : `${Math.round(val)}%`);

export const scoreTone = (val: number | null | undefined) =>
  val == null ? "text-muted-foreground" : val >= PASS_MARK ? "text-emerald-600 dark:text-emerald-400" : "text-red-600 dark:text-red-400";

export const normalizeStudent = (s: any): ModuleStudent => ({
  id: String(s?.id ?? s?.Id ?? ""),
  firstName: String(s?.firstName ?? s?.FirstName ?? ""),
  lastName: String(s?.lastName ?? s?.LastName ?? ""),
  userName: String(s?.userName ?? s?.UserName ?? ""),
  emailAddress: String(s?.emailAddress ?? s?.EmailAddress ?? ""),
  className: (() => {
    const c = s?.roleData?.classroom ?? s?.roleData?.Classroom ?? s?.roleData?.classrooms?.[0] ?? s?.roleData?.Classrooms?.[0] ?? null;
    return String(c?.className ?? c?.ClassName ?? c?.name ?? c?.Name ?? s?.className ?? "");
  })(),
  subjectNames: "",
  isActive: s?.isActive ?? s?.IsActive ?? true,
});

/** Every class, accepting { classrooms } or a flat list; first one preselected. */
export function useClassrooms() {
  const [classrooms, setClassrooms] = useState<ClassroomInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedId, setSelectedId] = useState("");

  useEffect(() => {
    schoolService
      .getAllClassRooms({ pageNumber: 1, pageSize: 200 })
      .then((res) => {
        const payload = (res.data as any)?.data;
        const rows: any[] = Array.isArray(payload) ? payload : (payload?.classrooms ?? payload?.Classrooms ?? []);
        const mapped = rows
          .map((c) => ({ classroomId: String(c.id ?? c.Id ?? c.classroomId ?? ""), className: String(c.name ?? c.Name ?? c.className ?? "") }))
          .filter((c) => c.classroomId);
        setClassrooms(mapped);
        if (mapped[0]) setSelectedId(mapped[0].classroomId);
      })
      .catch(() => setClassrooms([]))
      .finally(() => setLoading(false));
  }, []);

  return { classrooms, loading, selectedId, setSelectedId };
}

export function FilterSelect({
  label,
  value,
  onChange,
  options,
  placeholder,
  disabled,
}: {
  label: string;
  value: string;
  onChange: (v: string) => void;
  options: { id: string; name: string }[];
  placeholder: string;
  disabled?: boolean;
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-[11px] font-semibold text-muted-foreground">{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger className="w-full">
          <SelectValue placeholder={placeholder} />
        </SelectTrigger>
        <SelectContent>
          {options.map((o) => (
            <SelectItem key={o.id} value={o.id}>
              {o.name}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  );
}

export function Stat({ label, value, tone, hint }: { label: string; value: React.ReactNode; tone?: string; hint?: string }) {
  return (
    <div className="rounded-xl border border-border bg-card p-3">
      <p className="text-[11px] font-medium text-muted-foreground">{label}</p>
      <p className={`mt-1 text-xl font-semibold tabular-nums ${tone ?? "text-foreground"}`}>{value}</p>
      {hint && <p className="mt-0.5 text-[10px] text-muted-foreground">{hint}</p>}
    </div>
  );
}

export function EmptyCard({ icon: Icon = Users, title, line }: { icon?: typeof Users; title: string; line: string }) {
  return (
    <Card className="items-center gap-2 px-6 py-14 text-center">
      <span className="flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
        <Icon className="h-6 w-6" />
      </span>
      <p className="text-sm font-semibold text-foreground">{title}</p>
      <p className="max-w-sm text-xs text-muted-foreground">{line}</p>
    </Card>
  );
}

function summarize(attempts: PerformanceAttemptDto[]) {
  const scored = attempts.filter((a) => typeof a.finalScorePercent === "number");
  if (scored.length === 0) return null;
  const avg = scored.reduce((s, a) => s + a.finalScorePercent, 0) / scored.length;
  const best = Math.max(...scored.map((a) => a.finalScorePercent));
  const decided = attempts.filter((a) => a.isPassed === true || a.isPassed === false);
  const pass = decided.length ? (decided.filter((a) => a.isPassed).length / decided.length) * 100 : null;
  return { avg, best, pass, count: attempts.length };
}

/**
 * Searchable list of students; tapping one loads their results (cached).
 * With `subjectName`, only that subject's attempts are shown and summarised;
 * the student's all-subject averages are shown alongside for context.
 */
export function StudentResultsList({
  students,
  loading,
  subjectName,
  contextLabel,
}: {
  students: ModuleStudent[];
  loading: boolean;
  subjectName?: string;
  contextLabel?: string;
}) {
  const [query, setQuery] = useState("");
  const [openId, setOpenId] = useState<string | null>(null);
  const [records, setRecords] = useState<Map<string, StudentPerformanceDetailDto | null>>(new Map());
  const [loadingId, setLoadingId] = useState<string | null>(null);

  useEffect(() => {
    setOpenId(null);
    setQuery("");
  }, [students]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    const list = [...students].sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`));
    return q ? list.filter((s) => [s.firstName, s.lastName, s.userName, s.emailAddress].join(" ").toLowerCase().includes(q)) : list;
  }, [students, query]);

  const toggle = async (id: string) => {
    if (openId === id) return setOpenId(null);
    setOpenId(id);
    if (records.has(id)) return;
    setLoadingId(id);
    try {
      const res = await performanceService.getStudentQuizPerformance(id);
      setRecords((prev) => new Map(prev).set(id, ((res.data as any)?.data as StudentPerformanceDetailDto) ?? null));
    } catch {
      setRecords((prev) => new Map(prev).set(id, null));
    } finally {
      setLoadingId(null);
    }
  };

  return (
    <Card className="gap-0 overflow-hidden py-0">
      <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Students</h2>
          <p className="text-[11px] text-muted-foreground" aria-live="polite">
            {loading ? "Loading…" : `${filtered.length} of ${students.length}`}
            {contextLabel && ` · ${contextLabel}`} · tap a student for their results
          </p>
        </div>
        <div className="relative sm:w-64">
          <Label htmlFor="student-search" className="sr-only">
            Search students
          </Label>
          <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input id="student-search" value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search students" className="pr-9 pl-9" />
          {query && (
            <button
              type="button"
              onClick={() => setQuery("")}
              className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="h-4 w-4" />
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="divide-y divide-border">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="flex items-center gap-3 px-4 py-3">
              <Skeleton className="h-9 w-9 rounded-full" />
              <Skeleton className="h-4 w-40" />
            </div>
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <p className="px-4 py-12 text-center text-sm text-muted-foreground">
          {query ? "No students match your search." : "No students in this class."}
        </p>
      ) : (
        <ul className="divide-y divide-border">
          {filtered.map((student) => {
            const isOpen = openId === student.id;
            const record = records.get(student.id);
            const all = record?.recentAttempts ?? [];
            const shown = subjectName ? all.filter((a) => (a.subjectName ?? "").toLowerCase() === subjectName.toLowerCase()) : all;
            const sum = subjectName ? summarize(shown) : null;
            return (
              <li key={student.id}>
                <button
                  type="button"
                  onClick={() => void toggle(student.id)}
                  aria-expanded={isOpen}
                  className="flex w-full items-center gap-3 px-4 py-3 text-left transition-colors hover:bg-chestnut/[0.03]"
                >
                  <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chestnut/10 text-[11px] font-semibold text-chestnut">
                    {(student.firstName[0] ?? "") + (student.lastName[0] ?? "")}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate text-sm font-medium text-foreground">
                      {student.firstName} {student.lastName}
                    </span>
                    <span className="block truncate text-[11px] text-muted-foreground">@{student.userName}</span>
                  </span>
                  {record && (
                    <span className={`text-sm font-semibold tabular-nums ${scoreTone(subjectName ? sum?.avg : record.averageScorePercent)}`}>
                      {fmtPercent(subjectName ? sum?.avg : record.averageScorePercent)}
                    </span>
                  )}
                  <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>

                {isOpen && (
                  <div className="space-y-3 bg-muted/30 px-4 py-4">
                    {loadingId === student.id ? (
                      <Skeleton className="h-20 w-full rounded-xl" />
                    ) : record === null ? (
                      <p className="text-center text-xs text-muted-foreground">This student’s results couldn’t be loaded.</p>
                    ) : !record || (record.totalAttempts ?? 0) === 0 ? (
                      <p className="text-center text-xs text-muted-foreground">No attempts yet.</p>
                    ) : (
                      <>
                        <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
                          {subjectName ? (
                            <>
                              <Stat label={`${subjectName} average`} value={fmtPercent(sum?.avg)} tone={scoreTone(sum?.avg)} />
                              <Stat label={`${subjectName} best`} value={fmtPercent(sum?.best)} tone={scoreTone(sum?.best)} />
                              <Stat label="All subjects average" value={fmtPercent(record.averageScorePercent)} tone={scoreTone(record.averageScorePercent)} />
                              <Stat label="All subjects pass rate" value={fmtPercent(record.passRate)} tone={scoreTone(record.passRate)} />
                            </>
                          ) : (
                            <>
                              <Stat label="Average" value={fmtPercent(record.averageScorePercent)} tone={scoreTone(record.averageScorePercent)} />
                              <Stat label="Best" value={fmtPercent(record.bestScorePercent)} tone={scoreTone(record.bestScorePercent)} />
                              <Stat label="Pass rate" value={fmtPercent(record.passRate)} tone={scoreTone(record.passRate)} />
                              <Stat label="Completed" value={`${record.completedAttempts ?? 0}/${record.totalAttempts ?? 0}`} />
                            </>
                          )}
                        </div>
                        <div>
                          <p className="mb-1.5 text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                            Recent attempts{subjectName ? ` in ${subjectName}` : ""}
                          </p>
                          {shown.length === 0 ? (
                            <p className="text-xs text-muted-foreground">
                              {subjectName ? `No recent attempts in ${subjectName}.` : "No recent attempts."}
                            </p>
                          ) : (
                            <ul className="space-y-1.5">
                              {shown.map((a, i) => (
                                <li key={a.attemptId || i} className="flex items-center justify-between gap-3 rounded-lg border border-border bg-card px-3 py-2.5">
                                  <div className="min-w-0">
                                    <p className="truncate text-sm font-medium text-foreground">{a.lessonTitle || `Quiz ${a.quizCode}`}</p>
                                    <p className="truncate text-[11px] text-muted-foreground">
                                      {[!subjectName && a.subjectName, a.submittedAt && new Date(a.submittedAt).toLocaleDateString(), `attempt ${a.attemptNumber}`]
                                        .filter(Boolean)
                                        .join(" · ")}
                                    </p>
                                  </div>
                                  <div className="flex shrink-0 items-center gap-1.5">
                                    <span className={`text-sm font-semibold tabular-nums ${scoreTone(a.finalScorePercent)}`}>{fmtPercent(a.finalScorePercent)}</span>
                                    {a.isPassed === true && <CheckCircle2 className="h-4 w-4 text-emerald-500" aria-label="Passed" />}
                                    {a.isPassed === false && <XCircle className="h-4 w-4 text-red-500" aria-label="Failed" />}
                                    {a.isPassed == null && <Clock className="h-4 w-4 text-amber-500" aria-label="Awaiting marking" />}
                                  </div>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>
                        {record.bestScorePercent >= 80 && !subjectName && (
                          <p className="flex items-center gap-1.5 text-[11px] text-amber-700 dark:text-amber-400">
                            <Trophy className="h-3.5 w-3.5" /> Best score {fmtPercent(record.bestScorePercent)}
                          </p>
                        )}
                      </>
                    )}
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
