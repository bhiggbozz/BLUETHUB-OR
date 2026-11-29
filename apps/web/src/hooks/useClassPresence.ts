import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import toast from "react-hot-toast";
import type { LiveBoardHubClient } from "@/services/live-board-hub";
import type { LiveClassStudent } from "@/services/live-class";
import type { useLiveClassAudio } from "@/hooks/useLiveClassAudio";
import { playNotificationSound } from "@/utils/notification-sound";

/** `in` = in the room right now (green), `left` = was here and left (red),
 * `notJoined` = hasn't come in yet this class (grey). */
export type PresenceState = "in" | "left" | "notJoined";

export interface PresenceEntry {
  state: PresenceState;
  /** Epoch ms of the last transition — null when seeded from the roster. */
  at: number | null;
}

/** A drop shorter than this (reconnect, network blip, page refresh) is never
 * shown to the teacher — the student stays green and no toast fires. */
const LEAVE_GRACE_MS = 5000;

type AudioPresenceSource = Pick<
  ReturnType<typeof useLiveClassAudio>,
  "status" | "onParticipantConnected" | "onParticipantDisconnected" | "getRemoteParticipantIds"
>;

interface UseClassPresenceArgs {
  hub: LiveBoardHubClient;
  audio: AudioPresenceSource;
  students: LiveClassStudent[];
  /** Only listen (and toast) once the room is actually up. */
  enabled: boolean;
}

/**
 * Teacher-side "who's in the room" tracker. Two independent signals feed it,
 * because neither is complete alone:
 *  - the board hub's `Presence` broadcast (join/leave of the hub connection);
 *  - LiveKit participant connect/disconnect, which also tells us who was
 *    ALREADY in the room when the teacher arrived (the hub only reports
 *    changes, never a roster).
 * Either source saying "joined" marks the student in; either saying "left"
 * starts a short grace timer before they turn red, so a reconnect doesn't
 * spam the teacher with leave/join toasts.
 */
export function useClassPresence({ hub, audio, students, enabled }: UseClassPresenceArgs) {
  const [presence, setPresence] = useState<Record<string, PresenceEntry>>({});
  const presenceRef = useRef<Record<string, PresenceEntry>>({});
  const studentsRef = useRef(students);
  studentsRef.current = students;
  const leaveTimers = useRef(new Map<string, ReturnType<typeof setTimeout>>());

  const commit = useCallback((studentId: string, entry: PresenceEntry) => {
    presenceRef.current = { ...presenceRef.current, [studentId]: entry };
    setPresence(presenceRef.current);
  }, []);

  // Seed every rostered student we don't know about yet.
  useEffect(() => {
    let changed = false;
    const next = { ...presenceRef.current };
    for (const s of students) {
      if (next[s.studentId]) continue;
      next[s.studentId] = { state: s.firstJoinedAt ? "left" : "notJoined", at: null };
      changed = true;
    }
    if (changed) {
      presenceRef.current = next;
      setPresence(next);
    }
  }, [students]);

  const nameOf = (studentId: string) =>
    studentsRef.current.find((s) => s.studentId === studentId)?.name ?? "A student";
  const isStudent = (studentId: string) => studentsRef.current.some((s) => s.studentId === studentId);

  const markJoined = useCallback(
    (studentId: string, silent = false) => {
      if (!isStudent(studentId)) return;
      const pendingLeave = leaveTimers.current.get(studentId);
      if (pendingLeave) {
        // Came back inside the grace window — as far as the teacher is
        // concerned they never left.
        clearTimeout(pendingLeave);
        leaveTimers.current.delete(studentId);
        return;
      }
      const previous = presenceRef.current[studentId]?.state;
      if (previous === "in") return;
      commit(studentId, { state: "in", at: Date.now() });
      if (!silent) {
        playNotificationSound("join");
        toast(`${nameOf(studentId)} ${previous === "left" ? "rejoined" : "joined"} the class`, {
          icon: "🟢",
          id: `presence-${studentId}`,
        });
      }
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commit]
  );

  const markLeft = useCallback(
    (studentId: string) => {
      if (!isStudent(studentId)) return;
      if (presenceRef.current[studentId]?.state !== "in") return;
      if (leaveTimers.current.has(studentId)) return;
      leaveTimers.current.set(
        studentId,
        setTimeout(() => {
          leaveTimers.current.delete(studentId);
          commit(studentId, { state: "left", at: Date.now() });
          playNotificationSound("leave");
          toast(`${nameOf(studentId)} left the class`, { icon: "🔴", id: `presence-${studentId}` });
        }, LEAVE_GRACE_MS)
      );
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [commit]
  );

  // Hub join/leave broadcasts.
  useEffect(() => {
    if (!enabled) return;
    return hub.on("Presence", ({ userId, role, joined }) => {
      if (role !== "Student") return;
      if (joined) markJoined(userId);
      else markLeft(userId);
    });
  }, [enabled, hub, markJoined, markLeft]);

  // LiveKit join/leave.
  useEffect(() => {
    if (!enabled) return;
    const offJoin = audio.onParticipantConnected((identity) => markJoined(identity));
    const offLeave = audio.onParticipantDisconnected((identity) => markLeft(identity));
    return () => {
      offJoin();
      offLeave();
    };
  }, [enabled, audio.onParticipantConnected, audio.onParticipantDisconnected, markJoined, markLeft]);

  // Whoever is already in the audio room when we (re)connect is in the class
  // — seeded silently, no "joined" toast for people who were here first.
  useEffect(() => {
    if (!enabled || audio.status !== "connected") return;
    audio.getRemoteParticipantIds().forEach((identity) => markJoined(identity, true));
  }, [enabled, audio.status, audio.getRemoteParticipantIds, markJoined]);

  useEffect(() => {
    const timers = leaveTimers.current;
    return () => {
      timers.forEach(clearTimeout);
      timers.clear();
    };
  }, []);

  const inCount = useMemo(
    () => students.filter((s) => presence[s.studentId]?.state === "in").length,
    [students, presence]
  );

  return { presence, inCount };
}
