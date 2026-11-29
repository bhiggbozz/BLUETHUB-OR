/**
 * Wire format for teacher-driven presentation sync, carried on the LiveKit
 * data channel's "media" topic — a sibling of the "board" topic in
 * `live-board-data-channel.ts`, but fully independent of it. Mirrors that
 * module's encode/decode shape (JSON over `TextEncoder`/`TextDecoder`,
 * discriminant key `t`) purely for consistency; nothing here is shared code.
 *
 * Only the teacher ever sends these; students only receive, and must check
 * the sender is the teacher (LiveKit doesn't enforce it).
 */

export type MediaDataMessage =
  | { t: "open"; mediaId: string }
  | { t: "close" }
  /** Teacher's current PDF page for whichever file is open — additive, a
   * sibling of "open"/"close", never replaces them. Only meaningful while
   * the named file is the one currently open. */
  | { t: "page"; mediaId: string; page: number }
  /** Teacher's video playback state — students' players have no controls
   * and just mirror this (play/pause/seek). `time` is in seconds. */
  | { t: "video"; mediaId: string; playing: boolean; time: number }
  /** Which student's board the teacher is showing to the class, with their
   * name — the hub's `BoardShared` event only carries the id, and students
   * have no roster to look the name up in. `studentId: null` = nobody. */
  | { t: "presenter"; studentId: string | null; name: string | null };

const encoder = new TextEncoder();
const decoder = new TextDecoder();

const KINDS = new Set(["open", "close", "page", "video", "presenter"]);

export function encodeMediaMessage(msg: MediaDataMessage): Uint8Array {
  return encoder.encode(JSON.stringify(msg));
}

export function decodeMediaMessage(payload: Uint8Array): MediaDataMessage | null {
  try {
    const parsed = JSON.parse(decoder.decode(payload));
    if (parsed && KINDS.has(parsed.t)) {
      return parsed as MediaDataMessage;
    }
    return null;
  } catch {
    return null;
  }
}
