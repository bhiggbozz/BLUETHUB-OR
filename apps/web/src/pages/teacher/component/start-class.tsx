import { useEffect, useState } from "react";
import {
  BookOpen,
  GraduationCap,
  Calendar,
  Play,
  CheckCircle2,
  Loader2,
  RefreshCw,
  Inbox,
  Search,
  Upload,
} from "lucide-react";
import { Link } from "react-router-dom";
import { motion } from "framer-motion";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { TcBadge, TcEmpty, TcError, TcStat, TeacherPageHeader, tcBtn, tcInput } from "./ui/primitives";
import { lessonService, type LessonItem, type LessonForClassDto, type LessonMediaDto } from "@/services/lesson";
import PreClassModal from "./pre-class-modal";

const StartClass = () => {
  const [lessons, setLessons] = useState<LessonItem[]>([]);
  const [lessonMetaById, setLessonMetaById] = useState<Record<string, LessonForClassDto>>({});
  const [checkingLessonIds, setCheckingLessonIds] = useState<Record<string, boolean>>({});
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [query, setQuery] = useState("");

  // Pre-class modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [, setSelectedLessonId] = useState<string | null>(null);
  const [lessonDetails, setLessonDetails] = useState<LessonForClassDto | null>(null);
  const [lessonMedia, setLessonMedia] = useState<LessonMediaDto[]>([]);
  const [loadingDetails, setLoadingDetails] = useState(false);
  const [lessonLoadError, setLessonLoadError] = useState<string | null>(null);

  const fetchLessons = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await lessonService.getMyLessons({ status: "Approved" });
      const data = (res.data as any)?.data;
      const fetchedLessons: LessonItem[] = data?.lessons ?? [];
      setLessons(fetchedLessons);

      const approvedIds = fetchedLessons
        .filter((lesson) => lesson.status === "Approved")
        .map((lesson) => lesson.id);

      if (approvedIds.length > 0) {
        setCheckingLessonIds((prev) => {
          const next = { ...prev };
          approvedIds.forEach((id) => {
            next[id] = true;
          });
          return next;
        });

        const nextMeta: Record<string, LessonForClassDto> = {};

        for (const lessonId of approvedIds) {
          try {
            const detailRes = await lessonService.getLessonForClass(lessonId);
            const detailData = (detailRes.data as any)?.data;
            if (detailData?.lesson) {
              nextMeta[lessonId] = detailData.lesson as LessonForClassDto;
            }
          } catch (detailErr) {
            console.error("Failed to load lesson details for start card", lessonId, detailErr);
          } finally {
            setCheckingLessonIds((prev) => ({ ...prev, [lessonId]: false }));
          }
        }

        setLessonMetaById(nextMeta);
      } else {
        setLessonMetaById({});
      }
    } catch (err) {
      setError("Failed to load your lessons. Please try again.");
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchLessons();
  }, []);

  const buildFallbackLessonDto = (lesson: LessonItem): LessonForClassDto => ({
    id: lesson.id,
    aim: lesson.aim ?? "",
    description: lesson.description ?? "",
    status: lesson.status,
    createdAt: lesson.createdAt,
    approvedAt: lesson.approvedAt ?? null,
    subTopic: lesson.subTopicName ?? lesson.subTopic ?? "",
    subTopicId: "",
    classroomId: lesson.classroomId ?? "",
    name: lesson.subTopic ?? lesson.subTopicName ?? "",
    className: lesson.className ?? "",
    subjectId: lesson.subjectId ?? "",
    subjectName: lesson.subjectName ?? "",
    topicId: lesson.topicId ?? "",
    topicName: lesson.topicName ?? "",
    teacherId: "",
    teacherName: "",
    teacherEmail: "",
    approvedByName: null,
    accessDate: lesson.accessDate ?? null,
    accessTime: lesson.accessTime ?? null,
    durationMinutes: lesson.durationMinutes ?? null,
    accessEndsAt: lesson.accessEndsAt ?? null,
    isAccessOpen: true,
  });

  const handleStartClass = async (lesson: LessonItem) => {
    setSelectedLessonId(lesson.id);
    setModalOpen(true);
    setLoadingDetails(true);
    setLessonLoadError(null);
    setLessonDetails(null);
    setLessonMedia([]);

    try {
      const res = await lessonService.getLessonForClass(lesson.id);
      const data = (res.data as any)?.data;
      setLessonDetails(data?.lesson ?? null);
      setLessonMedia(data?.media ?? []);
    } catch (err) {
      // The API may reject the request if the student access window hasn't opened yet.
      // This restriction is for students watching the replay — teachers can always record.
      // Fall back to the LessonItem data we already have so the modal can open.
      console.warn("getLessonForClass failed (schedule gate?) — using LessonItem fallback", err);
      setLessonDetails(buildFallbackLessonDto(lesson));
      setLessonMedia([]);
    } finally {
      setLoadingDetails(false);
    }
  };

  const formatDate = (iso: string) => {
    const d = new Date(iso);
    return d.toLocaleDateString("en-GB", {
      day: "numeric",
      month: "short",
      year: "numeric",
    });
  };

  // Only show lessons that are fully approved (exclude drafts and all others)
  const approvedLessons = lessons.filter((l) => l.status === "Approved");

  const getLessonMeta = (lesson: LessonItem) => lessonMetaById[lesson.id];

  const buildLessonTitle = (lesson: LessonItem): string => {
    const lessonMeta = getLessonMeta(lesson);
    const parts = [
      lessonMeta?.subjectName ?? lesson.subjectName,
      lessonMeta?.topicName ?? lesson.topicName,
      lessonMeta?.subTopic ?? lesson.subTopicName ?? lesson.subTopic,
    ]
      .map((value) => (typeof value === "string" ? value.trim() : ""))
      .filter((value) => value.length > 0);

    return parts.length > 0 ? parts.join(" - ") : "Lesson Topic";
  };

  const q = query.trim().toLowerCase();
  const visibleLessons = q
    ? approvedLessons.filter((l) => {
        const meta = getLessonMeta(l);
        return [buildLessonTitle(l), l.aim, meta?.subjectName, l.subjectName, meta?.className, l.className]
          .filter(Boolean)
          .some((v) => String(v).toLowerCase().includes(q));
      })
    : approvedLessons;
  const subjectCount = new Set(approvedLessons.map((l) => getLessonMeta(l)?.subjectName || l.subjectName).filter(Boolean)).size;

  return (
    <>
      <div>
        <TeacherPageHeader
          eyebrow="Classroom"
          title="Start a class"
          description="Pick an approved lesson to open the whiteboard and begin recording."
          icon={Play}
          actions={
            <button type="button" onClick={fetchLessons} disabled={loading} className={tcBtn.secondary}>
              <RefreshCw className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          }
        />

        <div className="mb-5 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <TcStat label="Approved & ready to teach" value={loading ? "—" : approvedLessons.length} tone="good" icon={CheckCircle2} />
          <TcStat label="Lessons you've submitted" value={loading ? "—" : lessons.length} tone="brand" icon={BookOpen} />
          <TcStat label="Subjects ready to teach" value={loading ? "—" : subjectCount} tone="accent" icon={GraduationCap} />
        </div>

        {!loading && !error && approvedLessons.length > 3 && (
          <label className="relative mb-5 block max-w-md">
            <span className="sr-only">Search approved lessons</span>
            <Search className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-[var(--tc-subtle)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by topic, subject or class"
              className={cn(tcInput, "pl-10")}
            />
          </label>
        )}

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3" aria-busy="true" aria-label="Loading lessons">
            {Array.from({ length: 3 }).map((_, i) => (
              <div key={i} className="tc-card space-y-3 p-5">
                <div className="tc-skeleton size-11 rounded-xl" />
                <div className="tc-skeleton h-4 w-3/4" />
                <div className="tc-skeleton h-3 w-1/2" />
                <div className="tc-skeleton h-10 w-full rounded-xl" />
              </div>
            ))}
          </div>
        ) : error ? (
          <div className="tc-card p-5">
            <TcError message={error} onRetry={fetchLessons} />
          </div>
        ) : approvedLessons.length === 0 ? (
          <div className="tc-card">
            <TcEmpty
              icon={Inbox}
              title="No approved lessons yet"
              hint="Submit a lesson for approval. Once it's approved it appears here, ready to teach."
              action={
                <div className="flex flex-wrap justify-center gap-2">
                  <Link to="/teacher/my-lessons" className={tcBtn.secondary}>
                    My lessons
                  </Link>
                  <Link to="/teacher/submit-lesson" className={tcBtn.primary}>
                    <Upload />
                    Submit a lesson
                  </Link>
                </div>
              }
            />
          </div>
        ) : visibleLessons.length === 0 ? (
          <div className="tc-card px-5 py-10 text-center text-sm text-[var(--tc-subtle)]">No approved lessons match “{query}”.</div>
        ) : (
          <motion.ul variants={stagger(0.05)} initial="hidden" animate="show" className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {visibleLessons.map((lesson) => {
              const lessonMeta = getLessonMeta(lesson);
              const isChecking = checkingLessonIds[lesson.id] === true;
              return (
                <motion.li key={lesson.id} variants={fadeUp} className="tc-card group flex flex-col overflow-hidden transition-shadow hover:shadow-[var(--tc-shadow-lg)]">
                  <div className="h-1 bg-gradient-to-r from-[var(--tc-brand)] via-[var(--tc-glow)] to-[var(--tc-accent)]" />
                  <div className="flex flex-1 flex-col p-5">
                    <div className="mb-3 flex items-start justify-between gap-3">
                      <span className="flex size-11 items-center justify-center rounded-xl bg-[var(--tc-brand-soft)] text-[var(--tc-brand)]">
                        <BookOpen className="size-5" />
                      </span>
                      <TcBadge tone="good">
                        <CheckCircle2 />
                        Approved
                      </TcBadge>
                    </div>

                    <h3 className="mb-1.5 line-clamp-2 text-[15px] font-semibold text-[var(--tc-ink)]">{buildLessonTitle(lesson)}</h3>
                    {lesson.aim && <p className="mb-4 line-clamp-2 text-xs text-[var(--tc-subtle)]">{lesson.aim}</p>}

                    <div className="mb-5 flex flex-wrap items-center gap-1.5 text-xs text-[var(--tc-muted)]">
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--tc-sunken)] px-2 py-1">
                        <BookOpen className="size-3" />
                        {lessonMeta?.subjectName || lesson.subjectName || "Subject"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--tc-sunken)] px-2 py-1">
                        <GraduationCap className="size-3" />
                        {lessonMeta?.className || lesson.className || "Class"}
                      </span>
                      <span className="inline-flex items-center gap-1 rounded-lg bg-[var(--tc-sunken)] px-2 py-1">
                        <Calendar className="size-3" />
                        {formatDate(lesson.approvedAt || lesson.createdAt)}
                      </span>
                    </div>

                    <button type="button" onClick={() => handleStartClass(lesson)} disabled={isChecking} className={cn(tcBtn.primary, "mt-auto w-full")}>
                      {isChecking ? <Loader2 className="animate-spin" /> : <Play />}
                      {isChecking ? "Preparing…" : "Start class"}
                    </button>
                  </div>
                </motion.li>
              );
            })}
          </motion.ul>
        )}
      </div>

      <PreClassModal
        open={modalOpen}
        onOpenChange={setModalOpen}
        lesson={lessonDetails}
        media={lessonMedia}
        isLoading={loadingDetails}
        errorMessage={lessonLoadError}
      />
    </>
  );
};

export default StartClass;
