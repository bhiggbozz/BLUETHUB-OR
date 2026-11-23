import { useEffect, useMemo, useState } from "react";
import { motion } from "framer-motion";
import { Eye, MonitorPlay, Search, X } from "lucide-react";
import { cn } from "@/lib/utils";
import { fadeUp, stagger } from "@/utils/motion";
import { EmptyState, PageHeader, StatChip } from "../component/ui/primitives";
import { useLoad } from "../component/ui/use-load";
import { fetchStudentSummary } from "../component/dashboard/data";
import { subjectHue } from "../component/ui/subject-visual";
import VideoLessonCard from "./component/video-card";
import { useLocation } from "react-router-dom";
import studentService, { type StudentPublishedLesson, type StudentSubjectItem } from "@/services/student";
import toast from "react-hot-toast";
import { isStudentRoleData, useAuthContext } from "@/contexts/auth-context";

const SELECTED_SUBJECT_STORAGE_KEY = "student.recordedClass.subjectId";

interface RecordedClassLocationState {
  subjectId?: string;
}

const ClassLayout = () => {
  const { user } = useAuthContext();
  const location = useLocation();
  const locationState = (location.state as RecordedClassLocationState | null) ?? null;
  const stateSubjectId = locationState?.subjectId ?? "";
  const cachedSubjectId = sessionStorage.getItem(SELECTED_SUBJECT_STORAGE_KEY) ?? "";
  const preferredSubjectId = stateSubjectId || cachedSubjectId;

  const [subjects, setSubjects] = useState<StudentSubjectItem[]>([]);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string>(preferredSubjectId);
  const [selectedTopicId, setSelectedTopicId] = useState<string>("");
  const [lessons, setLessons] = useState<StudentPublishedLesson[]>([]);
  const [loadingSubjects, setLoadingSubjects] = useState(true);
  const [loadingLessons, setLoadingLessons] = useState(false);

  const studentRoleData = user?.roleData && isStudentRoleData(user.roleData)
    ? user.roleData
    : null;

  const roleBasedSubjects = useMemo<StudentSubjectItem[]>(() => {
    if (!studentRoleData) return [];

    const major = (studentRoleData.majorSubjects ?? []).map((subject) => ({
      subjectId: subject.subjectId,
      subjectName: subject.subjectName,
      category: subject.subjectCategory,
      subjectType: "Major" as const,
    }));

    const minor = (studentRoleData.minorSubjects ?? []).map((subject) => ({
      subjectId: subject.subjectId,
      subjectName: subject.subjectName,
      category: subject.subjectCategory,
      subjectType: "Minor" as const,
    }));

    if (major.length + minor.length > 0) {
      const byId = new Map<string, StudentSubjectItem>();
      [...major, ...minor].forEach((subject) => {
        if (!byId.has(subject.subjectId)) byId.set(subject.subjectId, subject);
      });
      return Array.from(byId.values());
    }

    return (studentRoleData.subjects ?? []).map((subject) => ({
      subjectId: subject.subjectId,
      subjectName: subject.subjectName,
      category: subject.subjectCategory,
      subjectType: "Major" as const,
    }));
  }, [studentRoleData]);

  useEffect(() => {
    const loadSubjects = async () => {
      try {
        setLoadingSubjects(true);
        if (roleBasedSubjects.length > 0) {
          setSubjects(roleBasedSubjects);

          if (roleBasedSubjects.length === 0) {
            setSelectedSubjectId("");
            return;
          }

          const requestedSubject = preferredSubjectId && roleBasedSubjects.some((item) => item.subjectId === preferredSubjectId);
          const fallbackSubjectId = roleBasedSubjects[0].subjectId;
          const nextSubjectId = requestedSubject ? preferredSubjectId : fallbackSubjectId;

          setSelectedSubjectId(nextSubjectId);
          sessionStorage.setItem(SELECTED_SUBJECT_STORAGE_KEY, nextSubjectId);

          return;
        }

        const response = await studentService.getRegisteredSubjects();
        const data = response?.data?.data;
        const merged = [...(data?.major ?? []), ...(data?.minor ?? [])];
        setSubjects(merged);

        if (merged.length === 0) {
          setSelectedSubjectId("");
          return;
        }

        const requestedSubject = preferredSubjectId && merged.some((item) => item.subjectId === preferredSubjectId);
        const fallbackSubjectId = merged[0].subjectId;
        const nextSubjectId = requestedSubject ? preferredSubjectId : fallbackSubjectId;

        setSelectedSubjectId(nextSubjectId);
        sessionStorage.setItem(SELECTED_SUBJECT_STORAGE_KEY, nextSubjectId);
      } catch (error) {
        console.error("Failed to load student subjects:", error);
        setSubjects(roleBasedSubjects);
        if (roleBasedSubjects.length === 0) {
          toast.error("Unable to load your subjects");
        }
      } finally {
        setLoadingSubjects(false);
      }
    };

    void loadSubjects();
  }, [preferredSubjectId, roleBasedSubjects]);

  useEffect(() => {
    if (!selectedSubjectId) {
      setLessons([]);
      return;
    }

    const loadLessons = async () => {
      try {
        setLoadingLessons(true);
        const response = await studentService.getLessonsBySubject(selectedSubjectId);
        const payload = response?.data?.data as {
          lessons?: StudentPublishedLesson[];
          Lessons?: StudentPublishedLesson[];
        } | undefined;
        setLessons(payload?.lessons ?? payload?.Lessons ?? []);
      } catch (error) {
        console.error("Failed to load lessons for subject:", error);
        toast.error("Unable to load lessons for this subject");
        setLessons([]);
      } finally {
        setLoadingLessons(false);
      }
    };

    void loadLessons();
  }, [selectedSubjectId]);

  const subjectOptions = useMemo(
    () => subjects.map((subject) => ({ label: subject.subjectName, value: subject.subjectId })),
    [subjects]
  );

  const topicOptions = useMemo(() => {
    const uniqueTopics = new Map<string, string>();
    lessons.forEach((lesson) => {
      if (!uniqueTopics.has(lesson.topicId)) {
        uniqueTopics.set(lesson.topicId, lesson.topicName);
      }
    });
    return Array.from(uniqueTopics.entries()).map(([value, label]) => ({ value, label }));
  }, [lessons]);

  const [query, setQuery] = useState("");
  const [onlyUnwatched, setOnlyUnwatched] = useState(false);

  // Lessons the backend says this student hasn't opened yet (dashboard summary).
  const summaryState = useLoad(fetchStudentSummary);
  const unwatchedIds = useMemo(
    () => new Set((summaryState.data?.unwatchedLessons ?? []).map((l) => l.lessonId)),
    [summaryState.data]
  );

  const filteredLessons = useMemo(() => {
    const q = query.trim().toLowerCase();
    return lessons.filter((lesson) => {
      if (selectedTopicId && lesson.topicId !== selectedTopicId) return false;
      if (onlyUnwatched && !unwatchedIds.has(lesson.id)) return false;
      if (!q) return true;
      return [lesson.topicName, lesson.subTopic, lesson.aim, lesson.teacherName]
        .filter(Boolean)
        .some((v) => v.toLowerCase().includes(q));
    });
  }, [lessons, selectedTopicId, query, onlyUnwatched, unwatchedIds]);

  const unwatchedInSubject = useMemo(() => lessons.filter((l) => unwatchedIds.has(l.id)).length, [lessons, unwatchedIds]);

  const handleSubjectChange = (subjectId: string) => {
    setSelectedSubjectId(subjectId);
    setSelectedTopicId("");
    setQuery("");
    sessionStorage.setItem(SELECTED_SUBJECT_STORAGE_KEY, subjectId);
  };

  const selectedSubjectLabel = useMemo(
    () => subjectOptions.find((subject) => subject.value === selectedSubjectId)?.label ?? "Recorded Classes",
    [subjectOptions, selectedSubjectId],
  );

  const loading = loadingSubjects || loadingLessons;
  const filtersActive = !!selectedTopicId || !!query || onlyUnwatched;
  const clearFilters = () => {
    setSelectedTopicId("");
    setQuery("");
    setOnlyUnwatched(false);
  };

  const chip = (active: boolean) =>
    cn(
      "inline-flex h-9 shrink-0 items-center gap-1.5 rounded-xl px-3.5 text-[13px] font-medium transition-all",
      active
        ? "bg-[#4F61E8] text-white shadow-[0_8px_18px_-10px_rgba(79,97,232,0.9)]"
        : "bg-white text-[var(--st-muted)] ring-1 ring-[var(--st-line)] hover:text-[var(--st-text)] hover:ring-[#4F61E8]/40"
    );

  return (
    <div>
      <PageHeader eyebrow="Recorded classes" title={selectedSubjectLabel} description="Rewatch approved lessons, open their materials, and take the quiz attached to each one.">
        {!loading && lessons.length > 0 && (
          <>
            <StatChip label={lessons.length === 1 ? "lesson" : "lessons"} value={lessons.length} />
            <StatChip label={topicOptions.length === 1 ? "topic" : "topics"} value={topicOptions.length} />
            {unwatchedInSubject > 0 && <StatChip label="not watched" value={unwatchedInSubject} tone="brand" />}
          </>
        )}
      </PageHeader>

      {/* Subjects */}
      {subjectOptions.length > 1 && (
        <nav aria-label="Subjects" className="-mx-3 mb-4 overflow-x-auto px-3 pb-1 sm:mx-0 sm:px-0">
          <div className="flex gap-2 sm:flex-wrap">
            {subjectOptions.map((subject) => {
              const active = subject.value === selectedSubjectId;
              return (
                <button key={subject.value} type="button" onClick={() => handleSubjectChange(subject.value)} aria-pressed={active} className={chip(active)}>
                  <span className={cn("size-2 rounded-full bg-gradient-to-br", subjectHue(subject.value), active && "ring-2 ring-white/70")} />
                  {subject.label}
                </button>
              );
            })}
          </div>
        </nav>
      )}

      {/* Search + topic filter */}
      <div className="st-card mb-5 space-y-3 p-3 sm:p-4">
        <div className="flex flex-col gap-2 sm:flex-row">
          <label className="relative flex-1">
            <span className="sr-only">Search lessons</span>
            <Search className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--st-faint)]" />
            <input
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="Search by topic, subtopic or teacher"
              className="h-10 w-full rounded-xl border border-[var(--st-line)] bg-[var(--st-sunken)] pl-9 pr-3 text-sm text-[var(--st-text)] outline-none transition-colors placeholder:text-[var(--st-faint)] focus:border-[#4F61E8]/50 focus:bg-white focus:ring-2 focus:ring-[#4F61E8]/15"
            />
          </label>
          {unwatchedInSubject > 0 && (
            <button type="button" onClick={() => setOnlyUnwatched((v) => !v)} aria-pressed={onlyUnwatched} className={chip(onlyUnwatched)}>
              <Eye className="size-4" />
              Not watched yet
            </button>
          )}
        </div>

        {topicOptions.length > 1 && (
          <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
            <span className="shrink-0 text-[11px] font-semibold uppercase tracking-[0.14em] text-[var(--st-faint)]">Topic</span>
            <button type="button" onClick={() => setSelectedTopicId("")} aria-pressed={!selectedTopicId} className={cn(chip(!selectedTopicId), "h-8 rounded-lg px-3 text-xs")}>
              All
            </button>
            {topicOptions.map((topic) => (
              <button
                key={topic.value}
                type="button"
                onClick={() => setSelectedTopicId(topic.value)}
                aria-pressed={selectedTopicId === topic.value}
                className={cn(chip(selectedTopicId === topic.value), "h-8 rounded-lg px-3 text-xs")}
              >
                {topic.label}
              </button>
            ))}
          </div>
        )}
      </div>

      {loading ? (
        <div className="space-y-4" aria-busy="true" aria-label="Loading lessons">
          {Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="st-card flex gap-4 p-5">
              <div className="st-skeleton hidden h-32 w-44 shrink-0 rounded-2xl sm:block" />
              <div className="flex-1 space-y-2.5">
                <div className="st-skeleton h-3 w-24" />
                <div className="st-skeleton h-5 w-2/3" />
                <div className="st-skeleton h-3 w-full" />
                <div className="st-skeleton h-3 w-1/2" />
              </div>
            </div>
          ))}
        </div>
      ) : subjectOptions.length === 0 ? (
        <div className="st-card">
          <EmptyState icon={MonitorPlay} title="No subjects assigned" hint="Recorded lessons appear here once your school assigns you subjects." />
        </div>
      ) : filteredLessons.length === 0 ? (
        <div className="st-card">
          <EmptyState
            icon={MonitorPlay}
            title={filtersActive ? "No lessons match your filters" : "No recorded lessons yet"}
            hint={filtersActive ? "Try a different topic or search term." : `When your ${selectedSubjectLabel} teacher publishes a lesson, it will show up here.`}
            action={
              filtersActive ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="mt-1 inline-flex items-center gap-1.5 rounded-full border border-[var(--st-line)] bg-white px-3 py-1.5 text-xs font-semibold text-[var(--st-text)] hover:text-[var(--st-brand-fg)]"
                >
                  <X className="size-3.5" />
                  Clear filters
                </button>
              ) : undefined
            }
          />
        </div>
      ) : (
        <motion.ul key={`${selectedSubjectId}-${selectedTopicId}-${onlyUnwatched}`} variants={stagger(0.05)} initial="hidden" animate="show" className="space-y-4">
          {filteredLessons.map((lesson) => (
            <motion.li key={lesson.id} variants={fadeUp}>
              <VideoLessonCard lesson={lesson} unwatched={unwatchedIds.has(lesson.id)} />
            </motion.li>
          ))}
        </motion.ul>
      )}
    </div>
  );
};

export default ClassLayout;
