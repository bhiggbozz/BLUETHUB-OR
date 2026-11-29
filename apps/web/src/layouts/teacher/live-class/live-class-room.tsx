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
  Popover,
  PopoverContent,
  PopoverTrigger,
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
import {
  FloatingBar,
  FloatingLauncher,
  FullscreenButton,
  PresentingBanner,
  PresentingFrame,
  useExitFullscreenOnUnmount,
} from "@/component/live-class/room/floating";
import { encodeMediaMessage, type MediaDataMessage } from "@/utils/live-media-data-channel";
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
  const [participantsOpen, setParticipantsOpen] = useState(false);
  /** Board the teacher's own (shared) board is on — shown in the title chip. */
  const [teacherBoard, setTeacherBoard] = useState(1);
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

  // The class page owns full screen; leaving it (end, back) drops out of it.
  useExitFullscreenOnUnmount();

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

  // Tell the class whose board is up, by name — the hub's BoardShared only
  // carries the id and students have no roster. Re-sent once the audio room
  // connects, and to each late joiner.
  const sharedStudentName = sharedStudentId
    ? (liveClass?.students.find((s) => s.studentId === sharedStudentId)?.name ?? null)
    : null;
  const presenterMsgRef = useRef<MediaDataMessage>({ t: "presenter", studentId: null, name: null });
  const { sendMediaData, onParticipantConnected } = audio;
  useEffect(() => {
    const msg: MediaDataMessage = { t: "presenter", studentId: sharedStudentId, name: sharedStudentName };
    presenterMsgRef.current = msg;
    if (audio.status === "connected") sendMediaData(encodeMediaMessage(msg));
  }, [sharedStudentId, sharedStudentName, audio.status, sendMediaData]);
  useEffect(() => {
    const off = onParticipantConnected((identity) => {
      if (presenterMsgRef.current.t === "presenter" && presenterMsgRef.current.studentId) {
        sendMediaData(encodeMediaMessage(presenterMsgRef.current), [identity]);
      }
    });
    return () => {
      off();
    };
  }, [onParticipantConnected, sendMediaData]);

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
  const focusedIsPresenting = !!focusedStudent && sharedStudentId === focusedStudent.studentId;

  return (
    // Full-viewport classroom: the board fills the screen and every control
    // floats above it — no header rows, no page padding.
    <div className="fixed inset-0 overflow-hidden bg-slate-100 font-poppins">
      <main className="absolute inset-0">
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
            onCurrentBoardChange={setTeacherBoard}
          />
        </div>

        {/* Every student's board is mounted once, for the whole class, and only
            ever hidden/shown via CSS — never unmounted on focus changes. Each
            instance owns its own live stroke cache fed by the hub in real time
            (see LiveStudentBoard); tearing it down and remounting it on every
            focus click threw that cache away and forced a fresh fetch, which is
            what made a student's board appear to "lose" everything the moment
            the teacher looked away and back. */}
        {students.map((student) => (
          <div
            key={student.studentId}
            className={focusedStudentId === student.studentId ? "relative h-full" : "hidden"}
          >
            {sharedStudentId === student.studentId && <PresentingFrame />}
            <LiveStudentBoard
              hub={hub}
              studentId={student.studentId}
              canDraw={focusedStudentId === student.studentId}
              locked={classOver}
              isOwnBoard={false}
              className="h-full"
            />
          </div>
        ))}

        {classOver && !ending && (
          <ClassEndedOverlay
            message={ENDED_MESSAGE}
            saving={savingRecording}
            actionLabel="Finish & save recording"
            onAction={() => void handleClassEnded("TimeUp")}
          />
        )}
      </main>

      {/* ── Top: title chip (left) + class controls (right) ── */}
      <div className="pointer-events-none absolute inset-x-0 top-0 z-40 flex items-start justify-between gap-2 p-2 sm:p-3 short:p-1.5">
        <FloatingBar className="min-w-0 pr-3">
          <ConnectionPill board={hubStatus === "connected"} audio={audio.status === "connected"} />
          <div className="min-w-0">
            <p className="truncate text-sm font-semibold leading-tight text-slate-800">
              {liveClass.title || "Live class"}
            </p>
            <p className="truncate text-[11px] leading-tight text-slate-400">
              {focusedStudent ? `${focusedStudent.name}'s board` : "Your board"} · B
              {focusedStudent ? (studentBoardNumbers[focusedStudent.studentId] ?? 1) : teacherBoard}
              <span className="hidden md:inline">
                {" "}
                · {liveClass.subjectName} · {liveClass.classroomName}
              </span>
            </p>
          </div>
        </FloatingBar>

        <FloatingBar className="shrink-0">
          <RaisedHandsPanel queue={handQueue} isTeacher onLowerStudent={handleLowerStudentHand} />
          <LessonMediaPanel
            media={join.media ?? liveClass.media}
            liveClassId={liveClass.id}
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
            <span className="hidden lg:inline">End class</span>
          </Button>
        </FloatingBar>
      </div>

      {/* Viewing a student's board: way back + share, just under the top bar. */}
      {focusedStudent && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-30 flex justify-center px-2 sm:top-16 short:top-12">
          <FloatingBar>
            <Button
              variant="ghost"
              size="sm"
              onClick={() => setFocusedStudentId(null)}
              className="h-8 shrink-0 gap-1.5 px-2.5"
              title="Back to your board"
            >
              <ArrowLeft className="size-4" />
              <span className="hidden sm:inline">Your board</span>
            </Button>
            <span className="max-w-[10rem] truncate px-1 text-xs font-semibold text-chestnut sm:max-w-[14rem]">
              {focusedStudent.name}
            </span>
            {focusedIsPresenting && (
              <span className="shrink-0 rounded-full bg-amber-100 px-2 py-0.5 text-[10px] font-semibold text-amber-800">
                Presenting
              </span>
            )}
            <Button
              size="sm"
              className="h-8 shrink-0"
              variant={focusedIsPresenting ? "default" : "outline"}
              onClick={() => handleToggleShare(focusedStudent.studentId)}
            >
              {focusedIsPresenting ? "Stop showing" : "Show to class"}
            </Button>
          </FloatingBar>
        </div>
      )}

      {/* Showing a student's board to the class while looking at something else. */}
      {sharedStudentId && sharedStudentId !== focusedStudentId && (
        <div className="pointer-events-none absolute inset-x-0 top-14 z-30 flex justify-center px-2 sm:top-16 short:top-12">
          <PresentingBanner>
            <span className="min-w-0 truncate">{sharedStudentName ?? "A student"} is presenting to the class</span>
            <button
              type="button"
              onClick={() => setFocusedStudentId(sharedStudentId)}
              className="shrink-0 rounded-full px-2 py-1 text-amber-900 hover:bg-amber-100"
            >
              View
            </button>
            <button
              type="button"
              onClick={() => handleToggleShare(sharedStudentId)}
              className="shrink-0 rounded-full bg-amber-500 px-2.5 py-1 text-white hover:bg-amber-600"
            >
              Stop
            </button>
          </PresentingBanner>
        </div>
      )}

      {/* ── Bottom-left: participants launcher (chat-widget style) ── */}
      <div className="pointer-events-none absolute bottom-0 left-0 z-40 p-3 short:p-2">
        <Popover open={participantsOpen} onOpenChange={setParticipantsOpen}>
          <PopoverTrigger asChild>
            <FloatingLauncher
              title={`${inCount} of ${students.length} students in class`}
              aria-label={`Students: ${inCount} of ${students.length} in class`}
              badge={`${inCount}/${students.length}`}
              active={handQueue.length > 0}
            >
              <Users className="size-5" />
            </FloatingLauncher>
          </PopoverTrigger>
          <PopoverContent
            side="top"
            align="start"
            sideOffset={10}
            className="w-[min(20rem,calc(100vw-1.5rem))] rounded-2xl p-2"
          >
            <p className="px-1.5 pb-2 pt-1 text-xs font-semibold text-slate-500">
              {inCount} of {students.length} in class · tap a name to open their board
            </p>
            <div className="flex max-h-[min(22rem,60dvh)] flex-col gap-1.5 overflow-y-auto">
              {students.map((student) => {
                const handOrder = handQueue.findIndex((entry) => entry.studentId === student.studentId);
                return (
                  <StudentPresenceChip
                    key={student.studentId}
                    className="w-full"
                    name={student.name}
                    presence={presence[student.studentId]}
                    boardNumber={studentBoardNumbers[student.studentId] ?? 1}
                    handOrder={handOrder >= 0 ? handOrder + 1 : null}
                    canSpeak={canSpeakMap[student.studentId] ?? student.canSpeak}
                    isSpeaking={audio.activeSpeakerIds.has(student.studentId)}
                    focused={focusedStudentId === student.studentId}
                    onFocus={() => {
                      setFocusedStudentId((prev) => (prev === student.studentId ? null : student.studentId));
                      setParticipantsOpen(false);
                    }}
                    onToggleSpeak={(allow) => handleSetSpeak(student.studentId, allow)}
                  />
                );
              })}
            </div>
          </PopoverContent>
        </Popover>
      </div>

      {/* ── Bottom-right: full screen ── */}
      <div className="pointer-events-none absolute bottom-0 right-0 z-40 p-3 short:p-2">
        <FullscreenButton />
      </div>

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
