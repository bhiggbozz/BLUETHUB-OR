import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ChevronDown, GraduationCap, Link2, Loader2, Search, ShieldOff, UserPlus, Users, X } from "lucide-react";
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  Badge,
  Button,
  Card,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Tabs,
  TabsList,
  TabsTrigger,
} from "@bluethub/ui-kit";
import { parentService, type ParentSearchResult, type ParentSearchStudent } from "@/services/parent";
import { moduleService } from "@/services/module";
import { MAX_STUDENTS_PER_PARENT, Notice, ParentAvatar, ParentPageShell, extractMsg } from "./shared";

type SearchScope = "parent" | "student";

interface Option {
  id: string;
  name: string;
}

/** A destructive action waiting for the admin to confirm it. */
type PendingAction =
  | { kind: "unlink"; parent: ParentSearchResult; student: ParentSearchStudent }
  | { kind: "deactivate"; parent: ParentSearchResult };

const PAGE_SIZE = 20;

const SearchParentsPage = () => {
  const navigate = useNavigate();
  const [scope, setScope] = useState<SearchScope>("parent");
  const [query, setQuery] = useState(""); // "By Parent" scope only
  const [debouncedQuery, setDebouncedQuery] = useState("");
  const [page, setPage] = useState(1);
  // Bumped after an unlink/deactivate so the list reflects the change.
  const [refreshKey, setRefreshKey] = useState(0);

  useEffect(() => {
    const t = setTimeout(() => setDebouncedQuery(query.trim()), 300);
    return () => clearTimeout(t);
  }, [query]);

  // ── "By Student" scope: narrow by class first, then pick the student ──────
  const [classes, setClasses] = useState<Option[]>([]);
  const [classesLoading, setClassesLoading] = useState(false);
  const [selectedClassId, setSelectedClassId] = useState("");
  const [students, setStudents] = useState<Option[]>([]);
  const [studentsLoading, setStudentsLoading] = useState(false);
  const [selectedStudentId, setSelectedStudentId] = useState("");

  useEffect(() => {
    if (scope !== "student" || classes.length > 0) return;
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
  }, [scope, classes.length]);

  useEffect(() => {
    setSelectedStudentId("");
    if (!selectedClassId) {
      setStudents([]);
      return;
    }
    let cancelled = false;
    setStudentsLoading(true);
    moduleService
      .getStudentsByClassroom(selectedClassId)
      .then((res) => {
        if (cancelled) return;
        const payload = (res.data as any)?.data ?? res.data ?? [];
        const rows = Array.isArray(payload) ? payload : [];
        setStudents(
          rows
            .map((s: any) => ({
              id: String(s.id ?? ""),
              name: [s.firstName, s.lastName].filter(Boolean).join(" ").trim() || String(s.userName ?? ""),
            }))
            .filter((s) => s.id),
        );
      })
      .catch(() => {
        if (!cancelled) setStudents([]);
      })
      .finally(() => {
        if (!cancelled) setStudentsLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [selectedClassId]);

  const [results, setResults] = useState<ParentSearchResult[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // In "By Student" mode, wait for an actual student pick before searching —
  // narrowing by class is the point, not showing every parent by default.
  const canSearch = scope === "parent" || !!selectedStudentId;

  useEffect(() => {
    if (!canSearch) {
      setResults([]);
      setTotalCount(0);
      return;
    }
    let cancelled = false;
    setLoading(true);
    setErrorMsg("");
    parentService
      .searchParents({
        q: scope === "parent" ? debouncedQuery : undefined,
        studentId: scope === "student" ? selectedStudentId : undefined,
        page,
        pageSize: PAGE_SIZE,
      })
      .then((res) => {
        if (cancelled) return;
        const data = res.data?.data;
        setResults(data?.parents ?? []);
        setTotalCount(data?.totalCount ?? 0);
      })
      .catch((err) => {
        if (cancelled) return;
        setResults([]);
        setTotalCount(0);
        setErrorMsg(extractMsg(err, "Failed to search parents."));
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, [canSearch, scope, debouncedQuery, selectedStudentId, page, refreshKey]);

  // Reset to page 1 whenever the search itself changes.
  useEffect(() => {
    setPage(1);
  }, [scope, debouncedQuery, selectedStudentId]);

  // ── Manage actions (confirmed in a dialog first) ──────────────────────────
  const [pending, setPending] = useState<PendingAction | null>(null);
  const [acting, setActing] = useState(false);
  const [actionMsg, setActionMsg] = useState<{ ok: boolean; text: string } | null>(null);

  const runPending = async () => {
    if (!pending) return;
    setActing(true);
    setActionMsg(null);
    const name = `${pending.parent.firstName} ${pending.parent.lastName}`;
    try {
      if (pending.kind === "unlink") {
        await parentService.removeStudentParent({ parentId: pending.parent.parentId, studentId: pending.student.studentId });
        setActionMsg({ ok: true, text: `${pending.student.firstName} ${pending.student.lastName} was unlinked from ${name}.` });
      } else {
        await parentService.deactivateParent(pending.parent.parentId);
        setActionMsg({ ok: true, text: `${name} was deactivated and can no longer sign in.` });
      }
      setRefreshKey((k) => k + 1);
    } catch (err) {
      setActionMsg({
        ok: false,
        text: extractMsg(err, pending.kind === "unlink" ? "Failed to unlink the student." : "Failed to deactivate the parent."),
      });
    } finally {
      setActing(false);
      setPending(null);
    }
  };

  const totalPages = Math.max(1, Math.ceil(totalCount / PAGE_SIZE));
  const selectedStudentName = students.find((s) => s.id === selectedStudentId)?.name;

  return (
    <ParentPageShell
      title="Find & manage parents"
      description="Search by parent, or start from a child. Open a parent to see their children, add more, unlink one, or deactivate the account."
    >
      <div className="space-y-4">
        {/* ── Search controls ── */}
        <Card className="tc-card gap-4 p-4 sm:p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <Tabs value={scope} onValueChange={(v) => setScope(v as SearchScope)}>
              <TabsList>
                <TabsTrigger value="parent" className="gap-1.5 text-xs">
                  <Users className="h-3.5 w-3.5" /> By parent
                </TabsTrigger>
                <TabsTrigger value="student" className="gap-1.5 text-xs">
                  <GraduationCap className="h-3.5 w-3.5" /> By child
                </TabsTrigger>
              </TabsList>
            </Tabs>
            <Button variant="outline" size="sm" onClick={() => navigate("/admin/registration/parent")}>
              <UserPlus /> Register parent
            </Button>
          </div>

          {scope === "parent" ? (
            <div className="relative">
              <Label htmlFor="parent-q" className="sr-only">
                Search by parent name or email
              </Label>
              <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
              <Input
                id="parent-q"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="Search by parent name or email"
                className="pr-9 pl-9"
                autoComplete="off"
              />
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
          ) : (
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold text-muted-foreground">Class</Label>
                <Select value={selectedClassId} onValueChange={setSelectedClassId} disabled={classesLoading}>
                  <SelectTrigger className="w-full">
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
              </div>
              <div className="space-y-1.5">
                <Label className="text-[11px] font-semibold text-muted-foreground">Child</Label>
                <Select
                  value={selectedStudentId}
                  onValueChange={setSelectedStudentId}
                  disabled={!selectedClassId || studentsLoading || students.length === 0}
                >
                  <SelectTrigger className="w-full">
                    <SelectValue
                      placeholder={
                        !selectedClassId
                          ? "Choose a class first"
                          : studentsLoading
                            ? "Loading students..."
                            : students.length === 0
                              ? "No students in this class"
                              : "Choose a child"
                      }
                    />
                  </SelectTrigger>
                  <SelectContent>
                    {students.map((s) => (
                      <SelectItem key={s.id} value={s.id}>
                        {s.name}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
            </div>
          )}
        </Card>

        {actionMsg && (
          <Notice tone={actionMsg.ok ? "success" : "error"}>
            <span className="text-sm">{actionMsg.text}</span>
          </Notice>
        )}
        {errorMsg && <Notice tone="error" title="Search failed">{errorMsg}</Notice>}

        {/* ── Results ── */}
        {canSearch && !loading && results.length > 0 && (
          <p className="px-1 text-xs text-muted-foreground" aria-live="polite">
            {totalCount} parent{totalCount === 1 ? "" : "s"}
            {scope === "parent" && debouncedQuery && <> matching "{debouncedQuery}"</>}
            {scope === "student" && selectedStudentName && <> linked to {selectedStudentName}</>}
          </p>
        )}

        <Card className="tc-card gap-0 overflow-hidden py-0">
          {loading ? (
            <ul className="divide-y divide-border">
              {Array.from({ length: 4 }).map((_, i) => (
                <li key={i} className="flex items-center gap-3 px-4 py-3.5">
                  <Skeleton className="h-10 w-10 rounded-full" />
                  <div className="flex-1 space-y-2">
                    <Skeleton className="h-3.5 w-40" />
                    <Skeleton className="h-3 w-56" />
                  </div>
                </li>
              ))}
            </ul>
          ) : !canSearch ? (
            <EmptyState icon={GraduationCap} title="Pick a class, then a child" line="Their parent, if one is linked, will show up here." />
          ) : results.length === 0 ? (
            <EmptyState
              icon={Users}
              title={scope === "student" ? "No parent linked to this child" : debouncedQuery ? "No parents found" : "No parents yet"}
              line={
                scope === "student"
                  ? "Register a parent and link this child to them."
                  : debouncedQuery
                    ? "Try a different name or email."
                    : "Registered parents will show up here."
              }
              action={
                (scope === "student" || !debouncedQuery) && (
                  <Button size="sm" onClick={() => navigate("/admin/registration/parent")}>
                    <UserPlus /> Register parent
                  </Button>
                )
              }
            />
          ) : (
            <ul className="divide-y divide-border">
              {results.map((parent) => {
                const isOpen = expandedId === parent.parentId;
                const full = parent.studentCount >= MAX_STUDENTS_PER_PARENT;
                return (
                  <li key={parent.parentId} className={isOpen ? "bg-chestnut/[0.03]" : undefined}>
                    <button
                      type="button"
                      onClick={() => setExpandedId(isOpen ? null : parent.parentId)}
                      aria-expanded={isOpen}
                      className="flex w-full items-center gap-3 px-4 py-3.5 text-left transition-colors hover:bg-chestnut/[0.04]"
                    >
                      <ParentAvatar first={parent.firstName} last={parent.lastName} />
                      <span className="min-w-0 flex-1">
                        <span className="block truncate text-sm font-semibold text-foreground">
                          {parent.firstName} {parent.lastName}
                        </span>
                        <span className="block truncate text-xs text-muted-foreground">{parent.email}</span>
                      </span>
                      <span className="hidden shrink-0 items-center gap-1 text-xs tabular-nums text-muted-foreground sm:inline-flex">
                        <GraduationCap className="h-3.5 w-3.5" />
                        {parent.studentCount} {parent.studentCount === 1 ? "child" : "children"}
                      </span>
                      <Badge variant={parent.isActive ? "success" : "destructive"} className="shrink-0">
                        {parent.isActive ? "Active" : "Deactivated"}
                      </Badge>
                      <ChevronDown className={`h-4 w-4 shrink-0 text-muted-foreground transition-transform ${isOpen ? "rotate-180" : ""}`} />
                    </button>

                    {isOpen && (
                      <div className="space-y-4 px-4 pt-1 pb-4 sm:pl-[4.25rem]">
                        <div>
                          <p className="text-[11px] font-semibold tracking-wider text-muted-foreground uppercase">
                            Children · {parent.studentCount} of {MAX_STUDENTS_PER_PARENT}
                          </p>
                          {parent.students.length === 0 ? (
                            <p className="mt-2 text-xs text-muted-foreground">No children linked.</p>
                          ) : (
                            <ul className="mt-2 divide-y divide-border overflow-hidden rounded-lg border border-border bg-card">
                              {parent.students.map((s) => (
                                <li key={s.studentId} className="flex items-center justify-between gap-3 px-3 py-2">
                                  <span className="min-w-0">
                                    <span className="block truncate text-sm font-medium text-foreground">
                                      {s.firstName} {s.lastName}
                                    </span>
                                    <span className="block truncate text-[11px] text-muted-foreground">{s.classroomName || "No class"}</span>
                                  </span>
                                  <Button
                                    variant="ghost"
                                    size="sm"
                                    className="shrink-0 text-muted-foreground hover:text-destructive"
                                    onClick={() => setPending({ kind: "unlink", parent, student: s })}
                                  >
                                    Unlink
                                  </Button>
                                </li>
                              ))}
                            </ul>
                          )}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button
                            size="sm"
                            disabled={full}
                            title={full ? `This parent already has ${MAX_STUDENTS_PER_PARENT} children linked` : undefined}
                            onClick={() => navigate("/admin/registration/parent/attach", { state: { parent } })}
                          >
                            <Link2 /> Attach children
                          </Button>
                          {parent.isActive && (
                            <Button
                              size="sm"
                              variant="outline"
                              className="text-destructive hover:text-destructive"
                              onClick={() => setPending({ kind: "deactivate", parent })}
                            >
                              <ShieldOff /> Deactivate
                            </Button>
                          )}
                        </div>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </Card>

        {/* ── Pagination ── */}
        {!loading && totalCount > PAGE_SIZE && (
          <div className="flex items-center justify-between gap-3 text-xs text-muted-foreground">
            <span className="tabular-nums">
              Page {page} of {totalPages}
            </span>
            <div className="flex items-center gap-2">
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page <= 1}>
                Previous
              </Button>
              <Button variant="outline" size="sm" onClick={() => setPage((p) => Math.min(totalPages, p + 1))} disabled={page >= totalPages}>
                Next
              </Button>
            </div>
          </div>
        )}
      </div>

      {/* ── Confirm destructive actions ── */}
      <AlertDialog open={!!pending} onOpenChange={(open) => !open && !acting && setPending(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>
              {pending?.kind === "unlink"
                ? `Unlink ${pending.student.firstName} ${pending.student.lastName}?`
                : `Deactivate ${pending?.parent.firstName} ${pending?.parent.lastName}?`}
            </AlertDialogTitle>
            <AlertDialogDescription>
              {pending?.kind === "unlink"
                ? `${pending.parent.firstName} ${pending.parent.lastName} will no longer see this child's attendance or quizzes. You can link them again later with Attach children.`
                : "They will no longer be able to sign in. Their children stay linked. There is no way to reactivate a parent from here yet, so only do this if you're sure."}
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={acting}>Cancel</AlertDialogCancel>
            <AlertDialogAction
              variant="destructive"
              disabled={acting}
              onClick={(e) => {
                // Keep the dialog open until the request finishes.
                e.preventDefault();
                void runPending();
              }}
            >
              {acting && <Loader2 className="animate-spin" />}
              {pending?.kind === "unlink" ? "Unlink child" : "Deactivate parent"}
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ParentPageShell>
  );
};

function EmptyState({
  icon: Icon,
  title,
  line,
  action,
}: {
  icon: typeof Users;
  title: string;
  line: string;
  action?: React.ReactNode;
}) {
  return (
    <div className="px-6 py-14 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
        <Icon className="h-6 w-6" />
      </span>
      <p className="mt-3 text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{line}</p>
      {action && <div className="mt-4 flex justify-center">{action}</div>}
    </div>
  );
}

export default SearchParentsPage;
