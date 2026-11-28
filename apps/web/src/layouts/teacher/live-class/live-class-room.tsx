import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useNavigate, useParams } from "react-router-dom";
import { useDispatch } from "react-redux";
import toast from "react-hot-toast";
import {
  AlertDialog,
  AlertDialogContent,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogCancel,
  Button,
} from "@bluethub/ui-kit";
import { ArrowLeft, Loader2, LogOut, Mic, MicOff, Users } from "lucide-react";
import { liveClassService, type LiveClassDto, type LiveClassJoinResponse } from "@/services/live-class";
import { useLiveBoardHub } from "@/hooks/useLiveBoardHub";
import { useLiveClassAudio } from "@/hooks/useLiveClassAudio";
import { useLiveClassRecorder, fetchLiveClassLessonMeta } from "@/hooks/useLiveClassRecorder";
import LiveBoard from "@/component/live-class/live-board";
import LiveStudentBoard from "@/component/live-class/live-student-board";
import ConnectionPill from "@/component/live-class/connection-pill";
import CountdownBanner from "@/component/live-class/countdown-banner";
import LessonMediaPanel from "@/component/live-class/lesson-media-panel";
import { RaisedHandsPanel } from "@/component/live-class/raised-hands";
import StudentPresenceChip from "@/component/live-class/student-presence-chip";
import ClassEndedOverlay from "@/component/live-class/class-ended-overlay";
import { useClassPresence } from "@/hooks/useClassPresence";
import { useWakeLock } from "@/hooks/useWakeLock";
import { getErrorMessage } from "@/utils/errors";
import { withTimeout } from "@/utils/with-timeout";
import { playNotificationSound, primeNotificationSounds } from "@/utils/notification-sound";
import {
  setLiveClass,
  setJoinResponse,
  setSharedStudentId,
  setCanSpeak,
  setEnded,
  resetLiveClassRuntime,
} from "@/store/live-class-slice";
import type { BoardSnapshot, HandQueueEntry, StudentBoardInfo } from "@/services/live-board-hub";
import type { LiveClassStudent } from "@/services/live-class";

type RoomStatus = "joining" | "ready" | "error";

const boardsToMap = (boards?: StudentBoardInfo[]): Record<string, number> =>
  Object.fromEntries((boards ?? []).map((b) => [b.studentId, b.currentBoard]));

const NO_STUDENTS: LiveClassStudent[] = [];

const ENDED_MESSAGE =
  "The board is locked — anything drawn from now on won't be saved to the class or its recording.";

export default function TeacherLiveClassRoom() {
  const { id } = useParams<{ id: string }>();
  const navigate = useNavigate();
  const dispatch = useDispatch();
  const { hub, status: hubStatus } = useLiveBoardHub();
  const audio = useLiveClassAudio();
  const recorder = useLiveClassRecorder();
  const lessonMetaRef = useRef<Awaited<ReturnType<typeof fetchLiveClassLessonMeta>> | null>(null);

  const [liveClass, setLiveClassState] = useState<LiveClassDto | null>(null);
  const [join, setJoin] = useState<LiveClassJoinResponse | null>(null);
  const [boardSnapshot, setBoardSnapshot] = useState<BoardSnapshot | null>(null);
  const [status, setStatus] = useState<RoomStatus>("joining");
  const [joinError, setJoinError] = useState<string | null>(null);

  const [focusedStudentId, setFocusedStudentId] = useState<string | null>(null);
  const [sharedStudentId, setSharedStudentIdState] = useState<string | null>(null);
  const [canSpeakMap, setCanSpeakMap] = useState<Record<string, boolean>>({});
  const [handQueue, setHandQueue] = useState<HandQueueEntry[]>([]);
  /** Last queue we've seen — what a HandQueueChanged is diffed against to
   * find who just raised their hand. */
  const handQueueRef = useRef<HandQueueEntry[]>([]);
  const [studentBoardNumbers, setStudentBoardNumbers] = useState<Record<string, number>>({});
  const [endDialogOpen, setEndDialogOpen] = useState(false);
  const [ending, setEnding] = useState(false);
  /** Time ran out or the class was ended — boards lock from this moment on. */
  const [classOver, setClassOver] = useState(false);
  const [savingRecording, setSavingRecording] = useState(false);
  /** One end path only — the teacher's own End click and the server's
   * ClassEnded broadcast (which that click triggers) must not both finalize
   * the recording and navigate. */
  const endHandledRef = useRef(false);
  /** The countdown reached zero — the class is over even if an End request fails. */
  const timeUpRef = useRef(false);

  // Never let the screen dim/lock mid-class — a sleeping device drops the
  // board and audio connections.
  useWakeLock(status !== "error");

  // Join / raised-hand chimes need an unlocked audio context.
  useEffect(() => primeNotificationSounds(), []);

  const { presence, inCount } = useClassPresence({
    hub,
    audio,
    students: liveClass?.students ?? NO_STUDENTS,
    enabled: !!liveClass,
  });

  // Memoized against `join.serverTime`/`liveClass.startedAt` specifically —
  // both are fixed once set, but this component re-renders often (speaker
  // changes, canSpeak updates, hub events), and recomputing `Date.now() -
  // <fixed timestamp>` fresh on every one of those re-renders would freeze
  // the result near whatever it was at the render closest to join, not
  // actually track elapsed time. Every outgoing stroke's `ts` is stamped
  // from this, so a frozen offset silently breaks the student's playout
  // scheduling the longer the class runs.
  const serverOffsetMs = useMemo(
    () => (join ? new Date(join.serverTime).getTime() - Date.now() : 0),
    [join?.serverTime]
  );
  const startedAtMs = useMemo(
    () => (liveClass?.startedAt ? new Date(liveClass.startedAt).getTime() : Date.now()),
    [liveClass?.startedAt]
  );

  useEffect(() => {
    if (!id) return;
    // No "has run" ref guard here on purpose — under StrictMode's dev-only
    // double-invoke (mount → cleanup → mount), a ref like that blocks the
    // second, surviving invocation from ever running while the first one's
    // `cancelled` flag flips true almost immediately, so the join silently
    // aborts partway through and the room hangs on "Joining..." forever with
    // no error. `cancelled` below is the correct, sufficient guard against
    // stale results — it's fine for /join and /getById to fire twice in dev.
    let cancelled = false;

    (async () => {
      try {
        const [joinRes, classRes] = await Promise.all([
          liveClassService.join(id),
          liveClassService.getById(id),
        ]);
        if (cancelled) return;

        const joinData = joinRes.data.data;
        const classData = classRes.data.data;
        setJoin(joinData);
        setLiveClassState(classData);
        dispatch(setJoinResponse(joinData));
        dispatch(setLiveClass(classData));
        setCanSpeakMap(Object.fromEntries(classData.students.map((s) => [s.studentId, s.canSpeak])));
        // Start on the shared teacher board, not some student's — the
        // teacher switches to a student's board deliberately, via the strip.

        const snapshot = await withTimeout(hub.connect(id), 15000, "Connecting to the live board");
        if (cancelled) return;
        setBoardSnapshot(snapshot);
        setSharedStudentIdState(snapshot.sharedStudentId);
        handQueueRef.current = snapshot.handQueue ?? [];
        setHandQueue(handQueueRef.current);
        setStudentBoardNumbers(boardsToMap(snapshot.studentBoards));

        await withTimeout(
          audio.connect(joinData.audio.url, joinData.audio.token, joinData.canSpeak),
          15000,
          "Connecting to the audio room"
        );
        if (cancelled) return;

        // The teacher always speaks (per the live-class brief) — publish
        // the mic by default instead of leaving them silent until they find
        // a mute button. startAudio() also unlocks playback so the teacher
        // can actually hear a student once permitted to speak.
        await audio.startAudio();
        await audio.setMicEnabled(true);
        if (cancelled) return;

        // Recording is a separate, isolated concern from the live hub/audio
        // connections above — a failure here should never block the class
        // itself from starting, just mean no replay afterwards.
        try {
          lessonMetaRef.current = await fetchLiveClassLessonMeta(classData.lessonId);
        } catch {
          lessonMetaRef.current = {
            classroomId: classData.classroomId,
            classroomName: classData.classroomName,
            subjectId: classData.subjectId,
            subjectName: classData.subjectName,
            topicName: "",
            subTopic: classData.title ?? "",
            aim: "",
          };
        }
        if (cancelled) return;
        void recorder.start({
          sessionId: joinData.boardSessionId,
          lessonId: classData.lessonId,
          teacherId: classData.teacherId,
          teacherName: classData.teacherName,
          initialBoard: snapshot.currentBoard,
        });

        setStatus("ready");
      } catch (err) {
        if (!cancelled) {
          setJoinError(getErrorMessage(err, "Could not join the live class."));
          setStatus("error");
        }
      }
    })();

    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [id]);

  const fallbackLessonMeta = useCallback(
    () =>
      lessonMetaRef.current ?? {
        classroomId: liveClass?.classroomId ?? "",
        classroomName: liveClass?.classroomName ?? "",
        subjectId: liveClass?.subjectId ?? "",
        subjectName: liveClass?.subjectName ?? "",
        topicName: "",
        subTopic: liveClass?.title ?? "",
        aim: "",
      },
    [liveClass]
  );

  const handleClassEnded = useCallback(
    async (reason: string) => {
      if (endHandledRef.current) return;
      endHandledRef.current = true;
      setClassOver(true);
      setSavingRecording(true);
      dispatch(setEnded({ reason }));
      const recordingSaved = await recorder.finalize(fallbackLessonMeta());
      navigate(`/teacher/live-class/${id}/end`, { state: { liveClass, endReason: reason, recordingSaved } });
    },
    [dispatch, navigate, id, liveClass, recorder, fallbackLessonMeta]
  );

  useEffect(() => {
    const unsubShared = hub.on("BoardShared", ({ studentId }) => {
      setSharedStudentIdState(studentId);
      dispatch(setSharedStudentId(studentId));
    });
    const unsubSpeak = hub.on("SpeakChanged", ({ studentId, canSpeak: allow }) => {
      setCanSpeakMap((prev) => ({ ...prev, [studentId]: allow }));
      dispatch(setCanSpeak({ studentId, canSpeak: allow }));
    });
    const unsubWarning = hub.on("Warning", ({ minutesLeft }) => {
      toast(
        `${minutesLeft} minute${minutesLeft === 1 ? "" : "s"} left. Strokes drawn after the class ends won't be saved.`,
        { icon: "⏰", duration: 6000 }
      );
    });
    const unsubHandQueue = hub.on("HandQueueChanged", ({ queue }) => {
      // Diff against the ref, not inside a setState updater — updaters may
      // run twice (StrictMode), which would double every toast and chime.
      const prevIds = new Set(handQueueRef.current.map((e) => e.studentId));
      const newlyRaised = queue.filter((entry) => !prevIds.has(entry.studentId));
      handQueueRef.current = queue;
      setHandQueue(queue);
      if (newlyRaised.length > 0) playNotificationSound("hand");
      newlyRaised.forEach((entry) =>
        toast(`${entry.studentName} raised their hand`, { icon: "✋", id: `hand-${entry.studentId}` })
      );
    });
    const unsubStudentBoardChanged = hub.on("StudentBoardChanged", ({ studentId, board }) => {
      setStudentBoardNumbers((prev) => ({ ...prev, [studentId]: board }));
    });
    const unsubEnded = hub.on("ClassEnded", ({ reason }) => handleClassEnded(reason));
    const unsubSnapshot = hub.onSnapshot((snapshot) => {
      // A reconnect snapshot just resyncs the queue — no chime for hands
      // that were already up.
      handQueueRef.current = snapshot.handQueue ?? [];
      setHandQueue(handQueueRef.current);
      setStudentBoardNumbers(boardsToMap(snapshot.studentBoards));
    });

    return () => {
      unsubShared();
      unsubSpeak();
      unsubWarning();
      unsubHandQueue();
      unsubStudentBoardChanged();
      unsubEnded();
      unsubSnapshot();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [hub, handleClassEnded]);

  // Warn before an accidental tab close/refresh while the class is live —
  // mirrors the existing recorder's EndClass guard.
  useEffect(() => {
    if (status !== "ready") return;
    const handler = (e: BeforeUnloadEvent) => {
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", handler);
    return () => window.removeEventListener("beforeunload", handler);
  }, [status]);

  useEffect(() => {
    return () => {
      dispatch(resetLiveClassRuntime());
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const handleToggleShare = (studentId: string) => {
    const next = sharedStudentId === studentId ? null : studentId;
    setSharedStudentIdState(next);
    void hub.shareStudentBoard(next);
  };

  const handleSetSpeak = async (studentId: string, allow: boolean) => {
    if (!id) return;
    try {
      await liveClassService.setSpeak(id, studentId, allow);
      setCanSpeakMap((prev) => ({ ...prev, [studentId]: allow }));
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not update that student's mic permission."));
    }
  };

  const handleLowerStudentHand = (studentId: string) => {
    // Optimistic — the server's HandQueueChanged broadcast reconciles right
    // after, same as the rest of the hub's fire-and-forget invokes.
    handQueueRef.current = handQueueRef.current.filter((entry) => entry.studentId !== studentId);
    setHandQueue(handQueueRef.current);
    void hub.lowerStudentHand(studentId);
  };

  const handleConfirmEnd = async () => {
    if (!id || endHandledRef.current) return;
    endHandledRef.current = true;
    setEnding(true);
    setClassOver(true);
    const recordingSaved = await recorder.finalize(fallbackLessonMeta());
    try {
      const res = await liveClassService.end(id);
      navigate(`/teacher/live-class/${id}/end`, { state: { liveClass: res.data.data, recordingSaved } });
    } catch (err) {
      toast.error(getErrorMessage(err, "Could not end the class."));
      endHandledRef.current = false;
      setClassOver(timeUpRef.current);
      setEnding(false);
      setEndDialogOpen(false);
    }
  };

  // The countdown hit zero on our (server-corrected) clock. The server's
  // ClassEnded broadcast normally follows within a moment and takes it from
  // there; until then the boards are already locked so nothing more gets
  // drawn that can't be saved.
  const handleTimeUp = useCallback(() => {
    timeUpRef.current = true;
    setClassOver(true);
    toast("Time's up — the class has ended. Strokes drawn now won't be saved.", {
      id: "class-time-up",
      icon: "🔒",
      duration: 6000,
    });
  }, []);

  if (status === "joining") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-3 bg-slate-100 font-poppins">
        <Loader2 className="size-8 animate-spin text-chestnut" />
        <p className="text-sm text-slate-500">Joining the live class…</p>
      </div>
    );
  }

  if (status === "error") {
    return (
      <div className="flex h-dvh flex-col items-center justify-center gap-4 bg-slate-100 p-6 text-center font-poppins">
        <p className="text-sm text-slate-600">{joinError}</p>
        <Button onClick={() => navigate("/teacher/live-class")}>
          <ArrowLeft className="mr-1.5 size-4" /> Back to Live Classes
        </Button>
      </div>
    );
  }

  if (!liveClass || !join) return null;

  const students = liveClass.students;
  const focusedStudent = focusedStudentId ? students.find((s) => s.studentId === focusedStudentId) : undefined;

  return (
    <div className="flex h-dvh flex-col bg-slate-100 font-poppins">
      <div className="h-[3px] shrink-0 bg-chestnut" />

      {/* Top bar — one row on tablets/desktop; on phones the title takes its
          own line and the controls go icon-only beneath it. */}
      <header className="flex shrink-0 flex-wrap items-center gap-x-2 gap-y-1.5 border-b bg-white px-3 py-2 sm:flex-nowrap sm:px-4 short:py-1.5">
        <div className="min-w-0 flex-1 max-sm:basis-full">
          <p className="truncate text-sm font-semibold text-slate-800">{liveClass.title || "Live class"}</p>
          <p className="truncate text-xs text-slate-400 short:hidden">
            {liveClass.subjectName} · {liveClass.classroomName}
          </p>
        </div>
        <div className="flex items-center gap-1.5 max-sm:w-full max-sm:justify-end sm:gap-2">
          <ConnectionPill
            board={hubStatus === "connected"}
            audio={audio.status === "connected"}
            className="max-sm:mr-auto"
          />
          <RaisedHandsPanel queue={handQueue} isTeacher onLowerStudent={handleLowerStudentHand} />
          <LessonMediaPanel
            lessonId={liveClass.lessonId}
            isTeacher
            teacherId={liveClass.teacherId}
            mediaChannel={audio}
          />
          <Button
            size="sm"
            variant="outline"
            onClick={() => void audio.setMicEnabled(!audio.micEnabled)}
            className={`h-8 shrink-0 px-2.5 ${audio.micEnabled ? "" : "border-red-300 text-red-600 hover:bg-red-50"}`}
            title={audio.micEnabled ? "Mute your mic" : "Unmute your mic"}
            aria-label={audio.micEnabled ? "Mute your mic" : "Unmute your mic"}
            aria-pressed={audio.micEnabled}
          >
            {audio.micEnabled ? <Mic className="size-4" /> : <MicOff className="size-4" />}
          </Button>
          <CountdownBanner endsAt={join.endsAt} serverOffsetMs={serverOffsetMs} onEnded={handleTimeUp} />
          <Button
            variant="destructive"
            size="sm"
            onClick={() => setEndDialogOpen(true)}
            disabled={ending || savingRecording}
            className="h-8 shrink-0 gap-1.5 px-2.5 sm:px-3"
            title="End class"
            aria-label="End class"
          >
            <LogOut className="size-4" />
            <span className="hidden sm:inline">End class</span>
          </Button>
        </div>
      </header>

      {/* Student strip — who's in (green), who left (red), who hasn't come
          yet (grey); compact so the board keeps as much height as possible. */}
      <div className="flex shrink-0 items-center gap-2 border-b bg-white px-3 py-1.5 sm:px-4">
        <span
          className="flex shrink-0 items-center gap-1 rounded-full bg-slate-100 px-2 py-1 text-[11px] font-semibold text-slate-600"
          title={`${inCount} of ${students.length} students in class`}
        >
          <Users className="size-3.5" />
          {inCount}/{students.length}
          <span className="hidden md:inline">in class</span>
        </span>
        <div className="flex min-w-0 flex-1 items-center gap-1.5 overflow-x-auto py-0.5 [scrollbar-width:none]">
          {students.map((student) => {
            const handOrder = handQueue.findIndex((entry) => entry.studentId === student.studentId);
            return (
              <StudentPresenceChip
                key={student.studentId}
                name={student.name}
                presence={presence[student.studentId]}
                boardNumber={studentBoardNumbers[student.studentId] ?? 1}
                handOrder={handOrder >= 0 ? handOrder + 1 : null}
                canSpeak={canSpeakMap[student.studentId] ?? student.canSpeak}
                isSpeaking={audio.activeSpeakerIds.has(student.studentId)}
                focused={focusedStudentId === student.studentId}
                onFocus={() =>
                  setFocusedStudentId((prev) => (prev === student.studentId ? null : student.studentId))
                }
                onToggleSpeak={(allow) => handleSetSpeak(student.studentId, allow)}
              />
            );
          })}
        </div>
      </div>

      {/* Main board */}
      <main className="relative min-h-0 flex-1 p-2 sm:p-3 short:p-1.5">
        <div className={focusedStudentId === null ? "h-full" : "hidden"}>
          <LiveBoard
            hub={hub}
            canDraw
            locked={classOver}
            initialSnapshot={boardSnapshot}
            className="h-full"
            onLocalSegment={recorder.recordStroke}
            onLocalBoardSwitch={recorder.recordBoardSwitch}
            dataChannel={audio}
            teacherId={liveClass.teacherId}
            startedAtMs={startedAtMs}
            serverOffsetMs={serverOffsetMs}
          />
        </div>

        {/* Every student's board is mounted once, for the whole class, and only
            ever hidden/shown via CSS — never unmounted on focus changes. Each
            instance owns its own live stroke cache fed by the hub in real time
            (see LiveStudentBoard); tearing it down and remounting it on every
            focus click threw that cache away and forced a fresh fetch, which is
            what made a student's board appear to "lose" everything the moment
            the teacher looked away and back. */}
        <div className={focusedStudentId !== null ? "flex h-full flex-col gap-2" : "hidden"}>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="sm"
              onClick={() => setFocusedStudentId(null)}
              className="h-8 shrink-0 gap-1.5 px-2.5"
              title="Back to the shared board"
            >
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">Shared board</span>
            </Button>
            {focusedStudent && (
              <span className="min-w-0 flex-1 truncate text-xs font-semibold text-chestnut sm:text-sm">
                {focusedStudent.name}&apos;s board · B{studentBoardNumbers[focusedStudent.studentId] ?? 1}
              </span>
            )}
            {focusedStudentId && (
              <Button
                size="sm"
                className="h-8 shrink-0"
                variant={sharedStudentId === focusedStudentId ? "default" : "outline"}
                onClick={() => handleToggleShare(focusedStudentId)}
              >
                {sharedStudentId === focusedStudentId ? "Stop showing" : "Show to class"}
              </Button>
            )}
          </div>
          {students.map((student) => (
            <div
              key={student.studentId}
              className={focusedStudentId === student.studentId ? "min-h-0 flex-1" : "hidden"}
            >
              <LiveStudentBoard
                hub={hub}
                studentId={student.studentId}
                canDraw={focusedStudentId === student.studentId}
                locked={classOver}
                isOwnBoard={false}
                viewOnlyLabel={`${student.name}'s board · B${studentBoardNumbers[student.studentId] ?? 1}`}
                className="h-full"
              />
            </div>
          ))}
        </div>

        {classOver && !ending && (
          <ClassEndedOverlay
            message={ENDED_MESSAGE}
            saving={savingRecording}
            actionLabel="Finish & save recording"
            onAction={() => void handleClassEnded("TimeUp")}
          />
        )}
      </main>

      <AlertDialog open={endDialogOpen} onOpenChange={(open) => !ending && setEndDialogOpen(open)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>End this live class?</AlertDialogTitle>
            <AlertDialogDescription>
              Every student will be disconnected immediately. This can't be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel disabled={ending}>Keep going</AlertDialogCancel>
            <Button type="button" variant="destructive" disabled={ending} onClick={handleConfirmEnd}>
              {ending && <Loader2 className="mr-1.5 size-3.5 animate-spin" />}
              {ending ? (recorder.isFinalizing ? "Saving recording…" : "Ending…") : "End class"}
            </Button>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
