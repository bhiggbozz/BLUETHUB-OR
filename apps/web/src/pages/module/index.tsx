import { isStudentRoleData, isTeacherRoleData, useAuthContext } from "@/contexts/auth-context"
import moduleService, { type ModuleClassroom, type ModuleStudent, type ModuleSubject } from "@/services/module"
import {
  Badge,
  Card,
  Input,
  Label,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Skeleton,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
  Tabs,
  TabsList,
  TabsTrigger,
  Button,
} from "@bluethub/ui-kit"
import { BookOpen, ChevronLeft, ChevronRight, LayoutGrid, Loader2, Menu, School, Search, UserCheck, UserX, Users, X } from "lucide-react"
import { useEffect, useMemo, useState } from "react"
import { useOutletContext } from "react-router-dom"

/** "All classrooms" loads students in pages of this size, up to MAX_STUDENT_PAGES pages. */
const STUDENT_PAGE_SIZE = 200
const MAX_STUDENT_PAGES = 20
const ROWS_PER_PAGE = 25
const ALL = "__all__"

type StatusFilter = "all" | "active" | "inactive"

const normalizeStudent = (s: any): ModuleStudent => ({
  id: String(s?.id ?? s?.Id ?? ""),
  firstName: String(s?.firstName ?? s?.FirstName ?? ""),
  lastName: String(s?.lastName ?? s?.LastName ?? ""),
  userName: String(s?.userName ?? s?.UserName ?? ""),
  emailAddress: String(s?.emailAddress ?? s?.EmailAddress ?? ""),
  className: (() => {
    const c = s?.roleData?.classroom ?? s?.roleData?.Classroom ?? s?.roleData?.classrooms?.[0] ?? s?.roleData?.Classrooms?.[0] ?? null
    return String(c?.className ?? c?.ClassName ?? c?.name ?? c?.Name ?? s?.className ?? "")
  })(),
  subjectNames: (() => {
    if (typeof s?.subjectNames === "string") return s.subjectNames
    const raw = s?.roleData?.majorSubjects ?? s?.roleData?.MinorSubjects ?? s?.roleData?.subjects ?? []
    return (Array.isArray(raw) ? raw : []).map((sub: any) => sub.subjectName ?? sub.SubjectName ?? "").filter(Boolean).join(", ")
  })(),
  isActive: Boolean(s?.isActive ?? s?.IsActive ?? false),
})

/** The classroom endpoint sometimes wraps the list in { classrooms: [...] }; accept both. */
const toClassrooms = (raw: any): ModuleClassroom[] => {
  const payload = raw?.data ?? raw?.Data ?? raw ?? []
  const rows: any[] = Array.isArray(payload) ? payload : (payload?.classrooms ?? payload?.Classrooms ?? [])
  return rows
    .map((c) => ({ id: String(c?.id ?? c?.Id ?? ""), name: String(c?.name ?? c?.Name ?? c?.className ?? c?.ClassName ?? "") }))
    .filter((c) => c.id)
}

/** User lists come back flat, or wrapped as { users } / { students } (as the student registration page expects). */
const listFrom = (raw: any): any[] => {
  const payload = raw?.data ?? raw?.Data ?? []
  const rows = Array.isArray(payload) ? payload : (payload?.users ?? payload?.Users ?? payload?.students ?? payload?.Students ?? [])
  return Array.isArray(rows) ? rows : []
}

/** Total student count, when the API includes one alongside the list. */
const totalFrom = (raw: any): number | null => {
  const payload = raw?.data ?? raw?.Data
  const n =
    (payload && !Array.isArray(payload)
      ? (payload.totalCount ?? payload.TotalCount ?? payload.totalRecords ?? payload.TotalRecords)
      : undefined) ?? raw?.totalCount ?? raw?.TotalCount
  return typeof n === "number" && n >= 0 ? n : null
}

interface LoadProgress {
  loaded: number
  total: number | null
  /** Still fetching more pages in the background. */
  more: boolean
  /** Stopped at MAX_STUDENT_PAGES with students possibly left. */
  capped: boolean
}

/**
 * Every student, page by page. Each page is handed to onPage as it arrives so
 * the list fills in progressively. Stops when the API's total is reached, a
 * short page comes back, a page adds nobody new (an API that ignores
 * pageNumber would otherwise loop), or after MAX_STUDENT_PAGES.
 */
async function loadAllStudents(
  onPage: (students: ModuleStudent[], progress: LoadProgress) => void,
  isCancelled: () => boolean,
): Promise<void> {
  const byId = new Map<string, ModuleStudent>()
  let total: number | null = null
  for (let page = 1; page <= MAX_STUDENT_PAGES; page++) {
    const res = await moduleService.getAllStudents(page, STUDENT_PAGE_SIZE)
    if (isCancelled()) return
    total ??= totalFrom(res.data)
    const rows = listFrom(res.data).map(normalizeStudent).filter((s) => !!s.id)
    let added = 0
    for (const s of rows) {
      if (!byId.has(s.id)) {
        byId.set(s.id, s)
        added++
      }
    }
    const finished = rows.length < STUDENT_PAGE_SIZE || added === 0 || (total !== null && byId.size >= total)
    const capped = !finished && page === MAX_STUDENT_PAGES
    onPage([...byId.values()], { loaded: byId.size, total, more: !finished && !capped, capped })
    if (finished || capped) return
  }
}

/**
 * getSubjectsByClassroom returns { majorSubjects, minorSubjects }, not a flat
 * list, with the name under `subject` (same parsing as attendance analytics
 * and assessment by-subject). Flat lists are still accepted.
 */
const toSubjects = (raw: any): ModuleSubject[] => {
  const payload = raw?.data ?? raw?.Data ?? {}
  const rows: any[] = Array.isArray(payload)
    ? payload
    : [...(payload?.majorSubjects ?? payload?.MajorSubjects ?? []), ...(payload?.minorSubjects ?? payload?.MinorSubjects ?? [])]
  const seen = new Set<string>()
  return rows
    .map((s) => ({
      id: String(s?.id ?? s?.Id ?? s?.subjectId ?? s?.SubjectId ?? ""),
      subjectName: String(s?.subject ?? s?.Subject ?? s?.subjectName ?? s?.SubjectName ?? s?.name ?? s?.Name ?? ""),
    }))
    .filter((s) => s.id && !seen.has(s.id) && seen.add(s.id))
    .sort((a, b) => a.subjectName.localeCompare(b.subjectName))
}

const ModulePage = () => {
  const { user } = useAuthContext()
  const { openMobileNav } = useOutletContext<{ openMobileNav: () => void }>() ?? {}

  const [students, setStudents] = useState<ModuleStudent[]>([])
  const [loading, setLoading] = useState(true)
  const [search, setSearch] = useState("")
  const [status, setStatus] = useState<StatusFilter>("all")
  const [page, setPage] = useState(1)
  const [progress, setProgress] = useState<LoadProgress | null>(null)
  const [loadError, setLoadError] = useState(false)

  const [classrooms, setClassrooms] = useState<ModuleClassroom[]>([])
  const [subjects, setSubjects] = useState<ModuleSubject[]>([])
  const [subjectsLoading, setSubjectsLoading] = useState(false)

  const [selectedClassroom, setSelectedClassroom] = useState("")
  const [selectedSubject, setSelectedSubject] = useState("")
  const [viewMode, setViewMode] = useState<"class" | "subject">("class")

  const isTeacher = !!user?.roleName && ["HeadTeacher", "SubjectTeacher", "ClassTeacher"].includes(user.roleName)
  const isAdmin = !!user?.roleName && ["SuperAdministrator", "Administrator", "Admin"].includes(user.roleName)
  const isStudent = user?.roleName === "Student"

  const roleData = user?.roleData

  // ── Teacher / student: one load of their own students ───────────────────
  useEffect(() => {
    if (isAdmin) return
    const load = async () => {
      try {
        setLoading(true)
        if (isTeacher) {
          const res = await moduleService.getTeacherStudents()
          setStudents(listFrom(res.data).map(normalizeStudent).filter((s) => !!s.id))
        } else if (isStudent) {
          const res = await moduleService.getAllStudents()
          const all = listFrom(res.data).map(normalizeStudent).filter((s) => !!s.id)
          if (roleData && isStudentRoleData(roleData) && roleData.classroom?.className) {
            setStudents(all.filter((s) => s.className === roleData.classroom.className))
          } else {
            setStudents(all)
          }
        }
      } catch { /* ignore */ } finally {
        setLoading(false)
      }
    }
    void load()
  }, [isAdmin, isTeacher, isStudent, roleData])

  // ── Admin: classrooms once ───────────────────────────────────────────────
  useEffect(() => {
    if (!isAdmin) return
    moduleService
      .getClassrooms({ pageNumber: 1, pageSize: 200 })
      .then((res) => setClassrooms(toClassrooms(res.data)))
      .catch(() => setClassrooms([]))
  }, [isAdmin])

  // ── Admin: subjects of the chosen classroom (subject view) ──────────────
  useEffect(() => {
    if (!isAdmin || viewMode !== "subject" || !selectedClassroom) {
      setSubjects([])
      return
    }
    setSubjectsLoading(true)
    moduleService
      .getSubjectsByClassroom(selectedClassroom)
      .then((res) => setSubjects(toSubjects(res.data)))
      .catch(() => setSubjects([]))
      .finally(() => setSubjectsLoading(false))
  }, [selectedClassroom, viewMode, isAdmin])

  // ── Admin: the student list for the current filter ──────────────────────
  // By class: one class, or every student. By subject: needs class + subject;
  // until then the list waits rather than showing everyone.
  const waitingForSubject = isAdmin && viewMode === "subject" && !selectedSubject
  useEffect(() => {
    if (!isAdmin) return
    if (waitingForSubject) {
      setStudents([])
      setLoading(false)
      return
    }
    let cancelled = false
    let gotAnyPage = false
    const run = async () => {
      setLoading(true)
      setProgress(null)
      try {
        if (viewMode === "class" && !selectedClassroom) {
          // Everyone: show the first page as soon as it lands, keep loading the rest.
          await loadAllStudents(
            (rows, p) => {
              gotAnyPage = true
              setStudents(rows)
              setProgress(p)
              setLoading(false)
            },
            () => cancelled,
          )
        } else {
          const res =
            viewMode === "subject"
              ? await moduleService.getStudentsBySubject(selectedSubject)
              : await moduleService.getStudentsByClassroom(selectedClassroom)
          if (!cancelled) setStudents(listFrom(res.data).map(normalizeStudent).filter((s) => !!s.id))
        }
      } catch {
        if (cancelled) return
        // Keep whatever pages already arrived; only clear if nothing did.
        setProgress((p) => (p ? { ...p, more: false } : p))
        if (!gotAnyPage) setStudents([])
        setLoadError(true)
      } finally {
        if (!cancelled) setLoading(false)
      }
    }
    setLoadError(false)
    void run()
    return () => {
      cancelled = true
    }
  }, [isAdmin, viewMode, selectedClassroom, selectedSubject, waitingForSubject])

  const switchView = (mode: "class" | "subject") => {
    setViewMode(mode)
    setSelectedClassroom("")
    setSelectedSubject("")
  }

  const counts = useMemo(() => {
    const active = students.filter((s) => s.isActive).length
    return { total: students.length, active, inactive: students.length - active }
  }, [students])

  const filteredStudents = useMemo(() => {
    const q = search.trim().toLowerCase()
    return students
      .filter((s) => (status === "all" ? true : status === "active" ? s.isActive : !s.isActive))
      .filter((s) => !q || [s.firstName, s.lastName, s.userName, s.emailAddress, s.className].join(" ").toLowerCase().includes(q))
      .sort((a, b) => `${a.firstName} ${a.lastName}`.localeCompare(`${b.firstName} ${b.lastName}`))
  }, [students, search, status])

  // Back to page 1 when the question changes, but not when more pages of
  // students stream in (that would yank the admin off the page they're on).
  useEffect(() => setPage(1), [search, status, viewMode, selectedClassroom, selectedSubject])

  const pageCount = Math.max(1, Math.ceil(filteredStudents.length / ROWS_PER_PAGE))
  useEffect(() => {
    if (page > pageCount) setPage(pageCount)
  }, [page, pageCount])
  const pageRows = filteredStudents.slice((page - 1) * ROWS_PER_PAGE, page * ROWS_PER_PAGE)

  const showingAllStudents = isAdmin && viewMode === "class" && !selectedClassroom
  const className = classrooms.find((c) => c.id === selectedClassroom)?.name
  const subjectName = subjects.find((s) => s.id === selectedSubject)?.subjectName
  const scopeLabel = isAdmin
    ? viewMode === "subject"
      ? subjectName
        ? `${subjectName}${className ? ` · ${className}` : ""}`
        : "Choose a class and subject"
      : className ?? "All classrooms"
    : isTeacher
      ? "Your classes and subjects"
      : "Your class"

  const heroTitle = isAdmin ? "School module" : isTeacher ? "My module" : "Class module"
  const heroDesc = isAdmin
    ? "Every student in your school, by classroom or by subject."
    : isTeacher
      ? "Students registered for your classes and subjects."
      : "Students in your class."

  return (
    <div className="font-poppins">
      <div className="overflow-hidden border border-border/60 bg-background lg:rounded-2xl">
        {/* ── Header ── */}
        <header className="flex items-center justify-between gap-3 bg-chestnut px-4 py-4 sm:px-6 sm:py-5 dark:bg-chestnut/20">
          <div className="flex min-w-0 items-center gap-3">
            {openMobileNav && (
              <button type="button" onClick={openMobileNav} className="shrink-0 text-white lg:hidden" aria-label="Open navigation">
                <Menu className="h-5 w-5" />
              </button>
            )}
            <span className="hidden h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-white/15 text-white lg:flex">
              <LayoutGrid className="h-4.5 w-4.5" />
            </span>
            <div className="min-w-0">
              <h1 className="truncate text-base font-semibold text-white">{heroTitle}</h1>
              <p className="hidden truncate text-xs text-white/70 sm:block">{heroDesc}</p>
            </div>
          </div>
        </header>

        <div className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
          {/* ── Filters (admin) ── */}
          {isAdmin && (
            <Card className="gap-4 p-4 sm:p-5">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <Tabs value={viewMode} onValueChange={(v) => switchView(v as "class" | "subject")}>
                  <TabsList>
                    <TabsTrigger value="class" className="gap-1.5 text-xs">
                      <School className="h-3.5 w-3.5" /> By class
                    </TabsTrigger>
                    <TabsTrigger value="subject" className="gap-1.5 text-xs">
                      <BookOpen className="h-3.5 w-3.5" /> By subject
                    </TabsTrigger>
                  </TabsList>
                </Tabs>
                <p className="text-xs text-muted-foreground">
                  {viewMode === "class" ? "Pick a class, or leave it on all classrooms." : "Pick a class, then one of its subjects."}
                </p>
              </div>

              <div className={`grid grid-cols-1 gap-3 ${viewMode === "subject" ? "sm:grid-cols-2" : "sm:max-w-sm"}`}>
                <div className="space-y-1.5">
                  <Label className="text-[11px] font-semibold text-muted-foreground">Classroom</Label>
                  <Select
                    value={selectedClassroom || (viewMode === "class" ? ALL : "")}
                    onValueChange={(v) => {
                      setSelectedClassroom(v === ALL ? "" : v)
                      setSelectedSubject("")
                    }}
                  >
                    <SelectTrigger className="w-full">
                      <SelectValue placeholder={classrooms.length ? "Choose a class" : "Loading classes..."} />
                    </SelectTrigger>
                    <SelectContent>
                      {viewMode === "class" && <SelectItem value={ALL}>All classrooms</SelectItem>}
                      {classrooms.map((c) => (
                        <SelectItem key={c.id} value={c.id}>
                          {c.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>

                {viewMode === "subject" && (
                  <div className="space-y-1.5">
                    <Label className="text-[11px] font-semibold text-muted-foreground">Subject</Label>
                    <Select
                      value={selectedSubject}
                      onValueChange={setSelectedSubject}
                      disabled={!selectedClassroom || subjectsLoading || subjects.length === 0}
                    >
                      <SelectTrigger className="w-full">
                        <SelectValue
                          placeholder={
                            !selectedClassroom
                              ? "Choose a class first"
                              : subjectsLoading
                                ? "Loading subjects..."
                                : subjects.length === 0
                                  ? "No subjects in this class"
                                  : "Choose a subject"
                          }
                        />
                      </SelectTrigger>
                      <SelectContent>
                        {subjects.map((s) => (
                          <SelectItem key={s.id} value={s.id}>
                            {s.subjectName}
                          </SelectItem>
                        ))}
                      </SelectContent>
                    </Select>
                  </div>
                )}
              </div>
            </Card>
          )}

          {/* ── Teacher / student context ── */}
          {isTeacher && roleData && isTeacherRoleData(roleData) && (
            <ContextCard
              initials={`${user?.firstName?.[0] ?? ""}${user?.lastName?.[0] ?? ""}`}
              title={roleData.classrooms[0]?.className ?? "No class"}
              line={roleData.classrooms[0]?.subjects.map((s) => s.subjectName).join(" · ") || "No subjects"}
            />
          )}
          {isStudent && roleData && isStudentRoleData(roleData) && (
            <ContextCard
              initials={`${user?.firstName?.[0] ?? ""}${user?.lastName?.[0] ?? ""}`}
              title={roleData.classroom?.className ?? "My class"}
              line={`${roleData.majorSubjects?.length ?? 0} major · ${roleData.minorSubjects?.length ?? 0} minor subjects`}
            />
          )}

          {/* ── Summary ── */}
          <div className="grid grid-cols-3 gap-3">
            <SummaryTile icon={Users} label="Students" value={loading ? null : counts.total} active={status === "all"} onClick={() => setStatus("all")} />
            <SummaryTile icon={UserCheck} label="Active" value={loading ? null : counts.active} active={status === "active"} onClick={() => setStatus("active")} />
            <SummaryTile icon={UserX} label="Inactive" value={loading ? null : counts.inactive} active={status === "inactive"} onClick={() => setStatus("inactive")} />
          </div>

          {showingAllStudents && !loading && progress?.more && (
            <p
              role="status"
              className="flex items-center gap-2 rounded-xl border border-chestnut/15 bg-chestnut/5 px-4 py-2.5 text-xs text-foreground"
            >
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin text-chestnut" />
              Loaded {progress.loaded}
              {progress.total !== null && ` of ${progress.total}`} students, loading the rest… You can search and filter meanwhile.
            </p>
          )}
          {showingAllStudents && !loading && progress?.capped && (
            <p className="rounded-xl border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/60 dark:text-amber-300">
              Showing the first {progress.loaded} students. Pick a class to see everyone in it.
            </p>
          )}
          {loadError && !loading && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 px-4 py-2.5 text-xs text-red-700 dark:border-red-900 dark:bg-red-950/60 dark:text-red-300"
            >
              {students.length > 0
                ? `Some students couldn't be loaded. Showing the ${students.length} that did.`
                : "Students couldn't be loaded. Check your connection and try again."}
            </p>
          )}

          {/* ── Student list ── */}
          <Card className="gap-0 overflow-hidden py-0">
            <div className="flex flex-col gap-3 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between">
              <div className="min-w-0">
                <p className="truncate text-sm font-semibold text-foreground">{scopeLabel}</p>
                <p className="text-[11px] text-muted-foreground" aria-live="polite">
                  {loading
                    ? "Loading students..."
                    : `${filteredStudents.length} of ${counts.total} shown${status !== "all" ? ` · ${status} only` : ""}`}
                </p>
              </div>
              <div className="relative sm:w-72">
                <Label htmlFor="module-search" className="sr-only">
                  Search students
                </Label>
                <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                <Input
                  id="module-search"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search name, username, email or class"
                  className="pr-9 pl-9"
                  autoComplete="off"
                />
                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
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
                {Array.from({ length: 6 }).map((_, i) => (
                  <div key={i} className="flex items-center gap-3 px-4 py-3">
                    <Skeleton className="h-8 w-8 rounded-full" />
                    <Skeleton className="h-3.5 w-40" />
                    <Skeleton className="ml-auto h-3.5 w-20" />
                  </div>
                ))}
              </div>
            ) : waitingForSubject ? (
              <EmptyState icon={BookOpen} title="Pick a class, then a subject" line="Students taking that subject will show up here." />
            ) : filteredStudents.length === 0 ? (
              <EmptyState
                icon={Users}
                title={counts.total === 0 ? "No students here yet" : "No students match"}
                line={counts.total === 0 ? "Students registered to this selection will appear here." : "Try a different search or status."}
              />
            ) : (
              <>
                <Table>
                  <TableHeader>
                    <TableRow className="hover:bg-transparent">
                      <TableHead className="pl-4 text-[11px] font-semibold tracking-wider uppercase">Student</TableHead>
                      <TableHead className="hidden text-[11px] font-semibold tracking-wider uppercase md:table-cell">Email</TableHead>
                      <TableHead className="hidden text-[11px] font-semibold tracking-wider uppercase sm:table-cell">Class</TableHead>
                      <TableHead className="hidden text-[11px] font-semibold tracking-wider uppercase lg:table-cell">Subjects</TableHead>
                      <TableHead className="pr-4 text-right text-[11px] font-semibold tracking-wider uppercase">Status</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {pageRows.map((student) => (
                      <TableRow key={student.id}>
                        <TableCell className="pl-4">
                          <div className="flex min-w-0 items-center gap-3">
                            <span
                              aria-hidden
                              className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-chestnut/10 text-[11px] font-semibold text-chestnut ring-1 ring-chestnut/15"
                            >
                              {(student.firstName[0] ?? "") + (student.lastName[0] ?? "")}
                            </span>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-medium text-foreground">
                                {student.firstName} {student.lastName}
                              </p>
                              <p className="truncate text-[11px] text-muted-foreground">
                                @{student.userName}
                                <span className="sm:hidden">{student.className && ` · ${student.className}`}</span>
                              </p>
                            </div>
                          </div>
                        </TableCell>
                        <TableCell className="hidden max-w-[14rem] truncate text-xs text-muted-foreground md:table-cell">
                          {student.emailAddress || "—"}
                        </TableCell>
                        <TableCell className="hidden text-xs text-foreground sm:table-cell">{student.className || "—"}</TableCell>
                        <TableCell className="hidden max-w-[16rem] truncate text-xs text-muted-foreground lg:table-cell" title={student.subjectNames}>
                          {student.subjectNames || "—"}
                        </TableCell>
                        <TableCell className="pr-4 text-right">
                          <Badge variant={student.isActive ? "success" : "outline"}>{student.isActive ? "Active" : "Inactive"}</Badge>
                        </TableCell>
                      </TableRow>
                    ))}
                  </TableBody>
                </Table>

                {pageCount > 1 && (
                  <div className="flex items-center justify-between gap-3 border-t border-border px-4 py-3">
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {(page - 1) * ROWS_PER_PAGE + 1}–{Math.min(page * ROWS_PER_PAGE, filteredStudents.length)} of {filteredStudents.length}
                    </p>
                    <div className="flex items-center gap-1.5">
                      <Button variant="outline" size="icon-sm" onClick={() => setPage((p) => Math.max(1, p - 1))} disabled={page === 1} aria-label="Previous page">
                        <ChevronLeft />
                      </Button>
                      <span className="px-2 text-xs tabular-nums text-muted-foreground">
                        {page} / {pageCount}
                      </span>
                      <Button
                        variant="outline"
                        size="icon-sm"
                        onClick={() => setPage((p) => Math.min(pageCount, p + 1))}
                        disabled={page === pageCount}
                        aria-label="Next page"
                      >
                        <ChevronRight />
                      </Button>
                    </div>
                  </div>
                )}
              </>
            )}
          </Card>
        </div>
      </div>
    </div>
  )
}

function SummaryTile({
  icon: Icon,
  label,
  value,
  active,
  onClick,
}: {
  icon: typeof Users
  label: string
  value: number | null
  active: boolean
  onClick: () => void
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-xl border p-3 text-left transition-colors sm:p-4 ${
        active ? "border-chestnut/40 bg-chestnut/5 ring-1 ring-chestnut/20" : "border-border bg-card hover:border-chestnut/25"
      }`}
    >
      <span className="flex items-center gap-1.5 text-[11px] font-medium text-muted-foreground">
        <Icon className={`h-3.5 w-3.5 ${active ? "text-chestnut" : ""}`} />
        {label}
      </span>
      <span className="mt-1.5 block text-xl font-semibold tabular-nums text-foreground sm:text-2xl">
        {value === null ? <span aria-hidden className="inline-block h-7 w-12 animate-pulse rounded-md bg-muted align-middle" /> : value}
      </span>
    </button>
  )
}

function ContextCard({ initials, title, line }: { initials: string; title: string; line: string }) {
  return (
    <Card className="flex-row items-center gap-3 p-4">
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-chestnut text-xs font-semibold text-white">
        {initials || "?"}
      </span>
      <div className="min-w-0">
        <p className="truncate text-sm font-semibold text-foreground">{title}</p>
        <p className="truncate text-xs text-muted-foreground">{line}</p>
      </div>
    </Card>
  )
}

function EmptyState({ icon: Icon, title, line }: { icon: typeof Users; title: string; line: string }) {
  return (
    <div className="px-6 py-14 text-center">
      <span className="mx-auto flex h-12 w-12 items-center justify-center rounded-full bg-chestnut/10 text-chestnut">
        <Icon className="h-6 w-6" />
      </span>
      <p className="mt-3 text-sm font-semibold text-foreground">{title}</p>
      <p className="mt-1 text-xs text-muted-foreground">{line}</p>
    </div>
  )
}

export default ModulePage
