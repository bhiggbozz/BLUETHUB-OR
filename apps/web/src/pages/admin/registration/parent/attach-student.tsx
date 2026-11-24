import { useEffect, useMemo, useState } from "react";
import { Link, useLocation, useSearchParams } from "react-router-dom";
import { AxiosError } from "axios";
import { Link2, Loader2, Search, X } from "lucide-react";
import { Badge, Button, Card, CardContent, CardDescription, CardHeader, CardTitle, Input, Label } from "@bluethub/ui-kit";
import { parentService, type AttachStudentsData, type ParentSearchResult } from "@/services/parent";
import StudentMultiSelect from "@/component/student-multi-select";
import { MAX_STUDENTS_PER_PARENT, Notice, ParentAvatar, ParentPageShell, SlotMeter, extractMsg } from "./shared";

/** Full record when picked here or passed from Find & manage; id + name only from an old-style link. */
type SelectedParent = Pick<ParentSearchResult, "parentId" | "firstName" | "lastName"> & Partial<ParentSearchResult>;

const AttachStudentPage = () => {
  const [searchParams] = useSearchParams();
  const location = useLocation();

  // ── Parent picker — type-ahead against GET /api/User/parents/search ──────
  const [selectedParent, setSelectedParent] = useState<SelectedParent | null>(() => {
    const fromState = (location.state as { parent?: ParentSearchResult } | null)?.parent;
    if (fromState) return fromState;
    const id = searchParams.get("parentId");
    if (!id) return null;
    const [firstName = id, ...rest] = (searchParams.get("parentName") ?? "").split(" ");
    return { parentId: id, firstName, lastName: rest.join(" ") };
  });
  const [parentQuery, setParentQuery] = useState("");
  const [parentResults, setParentResults] = useState<ParentSearchResult[]>([]);
  const [parentSearchLoading, setParentSearchLoading] = useState(false);
  const [showParentDropdown, setShowParentDropdown] = useState(false);

  useEffect(() => {
    const q = parentQuery.trim();
    if (q.length < 2) {
      setParentResults([]);
      return;
    }
    let cancelled = false;
    setParentSearchLoading(true);
    const timer = setTimeout(() => {
      parentService
        .searchParents({ q, pageSize: 8 })
        .then((res) => {
          if (!cancelled) setParentResults(res.data.data.parents);
        })
        .catch(() => {
          if (!cancelled) setParentResults([]);
        })
        .finally(() => {
          if (!cancelled) setParentSearchLoading(false);
        });
    }, 300);
    return () => {
      cancelled = true;
      clearTimeout(timer);
    };
  }, [parentQuery]);

  const pickParent = (p: ParentSearchResult) => {
    setSelectedParent(p);
    setParentQuery("");
    setParentResults([]);
    setShowParentDropdown(false);
    setSelectedStudentIds(new Set());
    setResult(null);
    setErrorMsg("");
  };

  // ── Student picker ─────────────────────────────────────────────────────
  const [selectedStudentIds, setSelectedStudentIds] = useState<Set<string>>(new Set());
  const linkedIds = useMemo(() => new Set(selectedParent?.students?.map((s) => s.studentId) ?? []), [selectedParent]);
  // Remaining slots when we know how many are already linked; the backend
  // still has the final say (409) when we only have an id.
  const used = selectedParent?.studentCount;
  const remaining = used === undefined ? MAX_STUDENTS_PER_PARENT : Math.max(0, MAX_STUDENTS_PER_PARENT - used);

  const toggleStudent = (id: string) => {
    setSelectedStudentIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) {
        next.delete(id);
      } else {
        if (next.size >= remaining) return prev;
        next.add(id);
      }
      return next;
    });
  };

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [invalidStudentIds, setInvalidStudentIds] = useState<string[]>([]);
  const [result, setResult] = useState<AttachStudentsData | null>(null);

  const canSubmit = !!selectedParent && selectedStudentIds.size > 0;

  const handleSubmit = async () => {
    if (!selectedParent || !canSubmit) return;
    setSubmitting(true);
    setErrorMsg("");
    setInvalidStudentIds([]);
    setResult(null);
    try {
      const res = await parentService.attachStudents({
        parentId: selectedParent.parentId,
        studentIds: Array.from(selectedStudentIds),
      });
      setResult(res.data.data);
      setSelectedStudentIds(new Set());
      // Keep the slot count honest without refetching.
      if (selectedParent.studentCount !== undefined) {
        const added = res.data.data.linkedStudentIds.length;
        setSelectedParent({ ...selectedParent, studentCount: selectedParent.studentCount + added });
      }
    } catch (err) {
      const anyErr = err as AxiosError<{ data?: { invalidStudentIds?: string[] } }>;
      setInvalidStudentIds(anyErr.response?.data?.data?.invalidStudentIds ?? []);
      if (anyErr.response?.status === 404) {
        setErrorMsg("That parent could not be found. This page only links students to an existing parent.");
      } else if (anyErr.response?.status === 409) {
        setErrorMsg(extractMsg(err, `This would go over the limit of ${MAX_STUDENTS_PER_PARENT} children per parent.`));
      } else {
        setErrorMsg(extractMsg(err, "Failed to attach students."));
      }
    } finally {
      setSubmitting(false);
    }
  };

  const parentName = selectedParent ? `${selectedParent.firstName} ${selectedParent.lastName}`.trim() : "";

  return (
    <ParentPageShell
      title="Attach students to a parent"
      description="Link more children to a parent who already has an account. This never creates a new parent."
    >
      <div className="mx-auto max-w-3xl space-y-4">
        {result && (
          <Notice tone="success" title={`Students attached to ${parentName}`}>
            {result.linkedStudentIds.length} newly linked
            {result.alreadyLinkedStudentIds.length > 0 && ` · ${result.alreadyLinkedStudentIds.length} were already linked, so they were skipped`}
          </Notice>
        )}

        {errorMsg && (
          <Notice tone="error" title="Nothing was attached">
            <p>{errorMsg}</p>
            {invalidStudentIds.length > 0 && <p className="mt-1">These students couldn't be linked: {invalidStudentIds.join(", ")}</p>}
          </Notice>
        )}

        {/* ── Step 1: the parent ── */}
        <Card className="tc-card gap-0 py-0">
          <CardHeader className="border-b border-border py-5">
            <CardTitle className="flex items-center gap-2 text-sm">
              <StepDot n={1} done={!!selectedParent} /> Choose the parent
            </CardTitle>
            <CardDescription className="text-xs">Search by name or email. The email tells apart parents with the same name.</CardDescription>
          </CardHeader>
          <CardContent className="py-5">
            {selectedParent ? (
              <div className="space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex min-w-0 items-center gap-3">
                    <ParentAvatar first={selectedParent.firstName} last={selectedParent.lastName} />
                    <div className="min-w-0">
                      <p className="flex items-center gap-2 truncate text-sm font-semibold text-foreground">
                        {parentName}
                        {selectedParent.isActive === false && <Badge variant="destructive">Deactivated</Badge>}
                      </p>
                      {selectedParent.email && <p className="truncate text-xs text-muted-foreground">{selectedParent.email}</p>}
                    </div>
                  </div>
                  <Button variant="ghost" size="sm" onClick={() => setSelectedParent(null)}>
                    <X /> Change
                  </Button>
                </div>

                {selectedParent.studentCount !== undefined && <SlotMeter used={selectedParent.studentCount} />}

                {selectedParent.students && selectedParent.students.length > 0 && (
                  <div>
                    <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">Already linked</p>
                    <ul className="mt-2 flex flex-wrap gap-1.5">
                      {selectedParent.students.map((s) => (
                        <li key={s.studentId} className="rounded-full border border-border bg-muted/50 px-2.5 py-1 text-xs text-foreground">
                          {s.firstName} {s.lastName}
                          {s.classroomName && <span className="text-muted-foreground"> · {s.classroomName}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                )}

                {selectedParent.isActive === false && (
                  <Notice tone="info">This parent is deactivated and can't sign in, so linked children won't be visible to them.</Notice>
                )}
              </div>
            ) : (
              <div className="relative">
                <Label htmlFor="parent-search" className="sr-only">
                  Search parents
                </Label>
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="parent-search"
                  value={parentQuery}
                  onChange={(e) => setParentQuery(e.target.value)}
                  onFocus={() => setShowParentDropdown(true)}
                  onBlur={() => setTimeout(() => setShowParentDropdown(false), 150)}
                  placeholder="Type at least 2 letters of a name or email"
                  className="pl-9"
                  autoComplete="off"
                />

                {showParentDropdown && (parentQuery.trim().length >= 2 || parentSearchLoading) && (
                  <div className="absolute top-full right-0 left-0 z-20 mt-1.5 max-h-72 overflow-y-auto rounded-xl border border-border bg-popover shadow-lg">
                    {parentSearchLoading ? (
                      <div className="flex items-center justify-center gap-2 py-6 text-muted-foreground">
                        <Loader2 className="h-4 w-4 animate-spin" />
                        <span className="text-xs">Searching...</span>
                      </div>
                    ) : parentResults.length === 0 ? (
                      <p className="py-6 text-center text-xs text-muted-foreground">
                        No parents match "{parentQuery.trim()}".{" "}
                        <Link to="/admin/registration/parent" className="font-semibold text-chestnut hover:underline">
                          Register a new parent
                        </Link>
                      </p>
                    ) : (
                      <ul className="divide-y divide-border">
                        {parentResults.map((p) => (
                          <li key={p.parentId}>
                            <button
                              type="button"
                              onMouseDown={() => pickParent(p)}
                              className="flex w-full items-center gap-3 px-3.5 py-2.5 text-left transition-colors hover:bg-chestnut/5"
                            >
                              <ParentAvatar first={p.firstName} last={p.lastName} size="sm" />
                              <span className="min-w-0 flex-1">
                                <span className="block truncate text-sm font-medium text-foreground">
                                  {p.firstName} {p.lastName}
                                </span>
                                <span className="block truncate text-[11px] text-muted-foreground">{p.email}</span>
                              </span>
                              <span className="shrink-0 text-[11px] tabular-nums text-muted-foreground">
                                {p.studentCount} / {MAX_STUDENTS_PER_PARENT}
                              </span>
                            </button>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                )}
              </div>
            )}
          </CardContent>
        </Card>

        {/* ── Step 2: the students ── */}
        <Card className={`tc-card gap-0 py-0 transition-opacity ${selectedParent ? "" : "pointer-events-none opacity-60"}`} aria-disabled={!selectedParent}>
          <CardHeader className="border-b border-border py-5">
            <CardTitle className="flex items-center gap-2 text-sm">
              <StepDot n={2} done={selectedStudentIds.size > 0} /> Choose the children to add
            </CardTitle>
            <CardDescription className="text-xs">
              {!selectedParent
                ? "Choose a parent first."
                : remaining === 0
                  ? `This parent already has ${MAX_STUDENTS_PER_PARENT} children linked. Unlink one in Find & manage to add another.`
                  : used === undefined
                    ? `Up to ${MAX_STUDENTS_PER_PARENT} children per parent, including ones already linked.`
                    : `${remaining} more can be added to this parent.`}
            </CardDescription>
          </CardHeader>
          <CardContent className="py-5">
            <StudentMultiSelect
              selectedIds={selectedStudentIds}
              onToggle={toggleStudent}
              maxStudents={remaining}
              disabledIds={linkedIds}
              label="Children"
            />
          </CardContent>
          <div className="flex flex-col-reverse items-stretch gap-3 border-t border-border px-6 py-4 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-[11px] text-muted-foreground" aria-live="polite">
              {canSubmit
                ? `${selectedStudentIds.size} ${selectedStudentIds.size === 1 ? "child" : "children"} will be linked to ${parentName}.`
                : "Pick at least one child."}
            </p>
            <Button onClick={handleSubmit} disabled={!canSubmit || submitting}>
              {submitting ? <Loader2 className="animate-spin" /> : <Link2 />}
              {submitting ? "Attaching..." : "Attach students"}
            </Button>
          </div>
        </Card>
      </div>
    </ParentPageShell>
  );
};

function StepDot({ n, done }: { n: number; done: boolean }) {
  return (
    <span
      aria-hidden
      className={`flex h-5 w-5 items-center justify-center rounded-full text-[10px] font-semibold ${
        done ? "bg-chestnut text-white" : "bg-chestnut/10 text-chestnut"
      }`}
    >
      {n}
    </span>
  );
}

export default AttachStudentPage;
