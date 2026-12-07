import axios from "axios";
import { getTenantFromUrl } from "@/utils/subdomain";
import { API, type TResponse } from ".";

// ── Backend contract (every call needs Bearer + X-Tenant-ID) ──────────────────
//   GET  /api/report-card/settings
//   PUT  /api/report-card/settings
//   GET  /api/report-card/subjects/candidates?classroomId&subjectId&termId
//   GET  /api/report-card/subjects/items?classroomId&subjectId&termId
//   PUT  /api/report-card/subjects/items
//   GET  /api/report-card/subjects/preview?classroomId&subjectId&termId
//   POST /api/report-card/subjects/generate?classroomId&subjectId&termId
//   GET  /api/report-card/subjects/sheet?classroomId&subjectId&termId
//   PUT  /api/report-card/subjects/score
//   POST /api/report-card/build
//   GET  /api/report-card/jobs/{jobId}
//   GET  /api/report-card/cards?classroomId&termId
//   PUT  /api/report-card/classes/{classroomId}/terms/{termId}/show-position
//   GET  /api/report-card/cards/{cardId}
//   PUT  /api/report-card/cards/{cardId}
//   POST /api/report-card/cards/{cardId}/submit
//   POST /api/report-card/cards/{cardId}/approve
//   POST /api/report-card/cards/{cardId}/reject
//   POST /api/report-card/classes/{classroomId}/terms/{termId}/publish
// settings.defaultAdditionalInfo (school-wide note) is echoed read-only as
// additionalInfo on every card/print/student/parent view listed above.
// GET /cards/{cardId} also carries previousTermBehaviour (that student's most
// recent prior card's behaviour ratings, or null) — the frontend pre-fills any
// unrated item from it, editable, with no fallback when it's null.
//
// Phase 2:
//   GET  /api/report-card/cards/{cardId}/print    — CardPrintDto; authorized for
//        the card's teacher/approver roles, the card's own student, and that
//        student's parent (one endpoint, authorization by relationship).
//   GET  /api/report-card/class-print?classroomId&termId&page&pageSize  — paginated
//        ClassPrintDto; getClassPrint() walks every page and concatenates `cards`.
//   GET  /api/report-card/verify/{cardId}?token=...  — PUBLIC: no Authorization,
//        no X-Tenant-ID. Confirms authenticity only — no scores/grades/remarks.
//        Any failure (wrong token, tampered, not approved, not found) is always
//        exactly { valid: false, message }.
//   GET  /api/report-card/mine                      — ReportCardListItemDto[]
//   GET  /api/report-card/children/{studentId}/cards — ReportCardListItemDto[]
//   POST /api/report-card/client-error               — fire-and-forget, { saved }
// ───────────────────────────────────────────────────────────────────────────────

// Phase 3 — CA (continuous-assessment) report cards. A second, lighter card
// type alongside the existing full "Term" card — scores only (no behaviour,
// no remarks, no exam/total/grade/position), same Draft→PendingApproval→
// Approved→Published workflow. `cardType` is threaded through every
// list/build/publish/print-by-scope call; card-level calls (get/save/submit/
// approve/reject by cardId) are unchanged since cardId already identifies one
// specific card of either type.
//   settings gains caEnabled / caTemplateKey / caTemplateOptions.
//   POST /api/report-card/build                         body gains cardType ("Term" default)
//   GET  /api/report-card/cards?...&cardType
//   POST .../publish                                    body gains cardType
//   GET  /api/report-card/class-print?...&cardType
// All of ClassCardListItemDto / CardEditorDto / CardPrintDto / ClassPrintDto /
// ReportCardListItemDto / VerifyCardDto gain a `cardType` field.

export type ReportCardType = "Term" | "CA";

const headers = () => ({ "X-Tenant-ID": getTenantFromUrl() });

// ── Area A — settings ──────────────────────────────────────────────────────

export interface GradeBandDto {
  grade: string;
  minScore: number;
  maxScore: number;
  meaning: string;
}

export interface ReportCardSettingsDto {
  isCustomised: boolean;
  caMaxMarks: number;
  examMaxMarks: number;
  ratingMax: number;
  annualSummary: boolean;
  templateKey: string | null;
  templateOptions: string | null;
  /** School-wide note shown on every card (e.g. resumption date). Read live off
   * settings when a card is viewed/approved — editing it later does not change
   * cards already Approved/Published. */
  defaultAdditionalInfo: string | null;
  gradeBands: GradeBandDto[];
  behaviourItems: string[];
  /** Phase 3 — whether the school issues CA (scores-only) interim cards at all. */
  caEnabled: boolean;
  /** Independent template picker for CA cards — same keys as templateKey. */
  caTemplateKey: string | null;
  caTemplateOptions: string | null;
}

/** Admin enters only the lowest score per band — the server derives maxScore. */
export interface GradeBandInput {
  grade: string;
  minScore: number;
  meaning: string;
}

export interface UpdateSettingsPayload {
  caMaxMarks: number;
  examMaxMarks: number;
  ratingMax: number;
  annualSummary: boolean;
  templateKey: string;
  templateOptions: string;
  /** Always overwritten, like templateKey/templateOptions — there's no
   * "leave as-is" sentinel. Send null or "" to clear it. */
  defaultAdditionalInfo: string | null;
  gradeBands: GradeBandInput[];
  /** null keeps the current list. */
  behaviourItems: string[] | null;
  caEnabled: boolean;
  caTemplateKey: string;
  caTemplateOptions: string;
}

// ── Area B — subject scores ──────────────────────────────────────────────────

export interface SubjectCandidateDto {
  sourceId: string;
  name: string;
  inTerm: boolean;
}

export interface SubjectCandidatesDto {
  quizzes: SubjectCandidateDto[];
  assessments: SubjectCandidateDto[];
}

export type ReportCardItemType = "Quiz" | "Assessment" | "Manual";
export type ReportCardAttemptRule = "First" | "Highest" | "Latest";
export type ReportCardMissedRule = "Skip" | "Zero";

export interface SubjectItemDto {
  id: string;
  itemType: ReportCardItemType;
  sourceId: string | null;
  name: string;
  fixedWeight: number | null;
  isExam: boolean;
  attemptRule: ReportCardAttemptRule | null;
  displayOrder: number;
  effectiveWeight: number;
}

export interface SubjectItemsDto {
  missedRule: ReportCardMissedRule;
  items: SubjectItemDto[];
}

export interface SaveSubjectItemInput {
  /** Existing item id — omit/null for a brand-new item so it keeps its saved entries. */
  id?: string | null;
  itemType: ReportCardItemType;
  sourceId: string | null;
  name: string;
  fixedWeight: number | null;
  isExam: boolean;
  attemptRule?: ReportCardAttemptRule;
}

export interface SaveSubjectItemsPayload {
  classroomId: string;
  subjectId: string;
  termId: string;
  missedRule: ReportCardMissedRule;
  /** The whole list, every time — it replaces the previous one. */
  items: SaveSubjectItemInput[];
}

export type ScoreSource = "Auto" | "Manual" | "Override";

export interface SubjectEntryDto {
  itemId: string;
  score: number | null;
  autoScore: number | null;
  source: ScoreSource;
  taken: boolean;
  pendingGrading: boolean;
}

export interface SubjectSheetStudentDto {
  studentId: string;
  name: string;
  entries: SubjectEntryDto[];
  caPercent: number;
  examPercent: number;
  caMarks: number;
  examMarks: number;
  total: number;
  grade: string;
  examMissed: boolean;
  missedItems: number;
  hasPendingGrading: boolean;
}

export interface SubjectSheetItemDto {
  id: string;
  itemType: ReportCardItemType;
  name: string;
  isExam: boolean;
  attemptRule: ReportCardAttemptRule | null;
  fixedWeight: number | null;
  effectiveWeight: number;
}

/** Shared shape for preview / generate / sheet. */
export interface SubjectSheetDto {
  saved: boolean;
  missedRule: ReportCardMissedRule;
  caMaxMarks: number;
  examMaxMarks: number;
  items: SubjectSheetItemDto[];
  students: SubjectSheetStudentDto[];
}

export interface SubjectScopeParams {
  classroomId: string;
  subjectId: string;
  termId: string;
}

export interface SetSubjectScorePayload {
  itemId: string;
  studentId: string;
  /** null clears a manual/override score. */
  scorePercent: number | null;
}

// ── Area C — class cards ───────────────────────────────────────────────────

export type ReportCardBuildJobStatus = "Queued" | "Processing" | "Done" | "Failed";

export interface BuildJobDto {
  jobId: string;
  classroomId: string;
  termId: string;
  status: ReportCardBuildJobStatus;
  total: number;
  done: number;
  error: string | null;
  createdAt: string;
  finishedAt: string | null;
}

export type ReportCardStatus = "NotBuilt" | "Draft" | "PendingApproval" | "Approved" | "Published";

export interface ClassCardListItemDto {
  studentId: string;
  name: string;
  cardId: string | null;
  cardType: ReportCardType;
  status: ReportCardStatus;
  averageScore: number | null;
  classPosition: number | null;
  classSize: number | null;
  showPosition: boolean;
  subjectsGenerated: number;
  subjectsPendingGrading: number;
  hasRemark: boolean;
}

export interface CardAttendanceDto {
  present: number;
  total: number;
}

export interface CardSubjectRowDto {
  subject: string;
  caMarks: number;
  examMarks: number;
  total: number;
  grade: string;
  examMissed: boolean;
  hasPendingGrading: boolean;
}

export interface CardBehaviourRowDto {
  item: string;
  rating: number | null;
  comment: string | null;
}

export interface PreviousTermBehaviourDto {
  termName: string;
  items: CardBehaviourRowDto[];
}

export interface CardSchoolDto {
  name: string;
  logoUrl: string | null;
  address: string | null;
}

export interface CardEditorDto {
  cardId: string;
  cardType: ReportCardType;
  status: ReportCardStatus;
  reviewNote: string | null;
  school: CardSchoolDto;
  templateKey: string | null;
  templateOptions: string | null;
  studentId: string;
  studentName: string;
  classroomId: string;
  className: string;
  termId: string;
  termName: string;
  sessionName: string;
  averageScore: number | null;
  classPosition: number | null;
  classSize: number | null;
  showPosition: boolean;
  attendance: CardAttendanceDto;
  classTeacherRemark: string | null;
  headTeacherRemark: string | null;
  /** School-wide note from settings.defaultAdditionalInfo, read live at
   * view/approval time — read-only here, there is no per-card editor for it. */
  additionalInfo: string | null;
  ratingMax: number;
  gradeBands: GradeBandDto[];
  subjects: CardSubjectRowDto[];
  behaviour: CardBehaviourRowDto[];
  /** The same student's behaviour ratings from their most recent prior card,
   * when one exists — the class teacher sees these as an editable starting
   * point for any item they haven't rated yet this term. Null when there is
   * no prior card (new student, or this is their first term). */
  previousTermBehaviour: PreviousTermBehaviourDto | null;
}

export interface SaveCardBehaviourInput {
  itemName: string;
  rating: number | null;
  comment: string | null;
}

export interface SaveCardPayload {
  classTeacherRemark?: string;
  /** Only the rows that changed. */
  behaviour?: SaveCardBehaviourInput[];
}

// ── Area D — approval / publish ────────────────────────────────────────────

export interface ApproveCardPayload {
  headTeacherRemark?: string;
}

export interface RejectCardPayload {
  reason: string;
}

// ── Phase 2, Area E — print & QR authenticity ──────────────────────────────

/** Same fields `CardEditorDto` shows, minus draft-only `reviewNote`, plus the
 * approval line and the opaque token the QR encodes. Authorized for the
 * card's teacher/approver roles, the card's own student, and that student's
 * parent — one endpoint, authorization by relationship. */
export interface CardPrintDto {
  cardId: string;
  cardType: ReportCardType;
  status: ReportCardStatus;
  school: CardSchoolDto;
  templateKey: string | null;
  templateOptions: string | null;
  studentId: string;
  studentName: string;
  classroomId: string;
  className: string;
  termId: string;
  termName: string;
  sessionName: string;
  averageScore: number | null;
  classPosition: number | null;
  classSize: number | null;
  showPosition: boolean;
  attendance: CardAttendanceDto;
  classTeacherRemark: string | null;
  headTeacherRemark: string | null;
  additionalInfo: string | null;
  ratingMax: number;
  gradeBands: GradeBandDto[];
  subjects: CardSubjectRowDto[];
  behaviour: CardBehaviourRowDto[];
  /** Same carry-over source as CardEditorDto — only matters here if the
   * printed card is still being finalized; usually null by Published. */
  previousTermBehaviour: PreviousTermBehaviourDto | null;
  publishedAt: string | null;
  approvedByName: string | null;
  approvedAt: string | null;
  /** Opaque — never displayed, only encoded into the QR's verify URL. */
  verificationToken: string;
}

export interface ClassPrintDto {
  classroomId: string;
  cardType: ReportCardType;
  className: string;
  termName: string;
  sessionName: string;
  page: number;
  pageSize: number;
  total: number;
  totalPages: number;
  cards: CardPrintDto[];
}

/** Deliberately excludes scores/grades/remarks — this confirms authenticity
 * for anyone who scans the QR, not a way to read a student's grades from a
 * leaked URL. `valid: false` covers a wrong/tampered/expired token alike,
 * with a generic `message` and no other fields. */
export interface VerifyCardDto {
  valid: boolean;
  cardType?: ReportCardType;
  studentName?: string;
  className?: string;
  termName?: string;
  schoolName?: string;
  status?: ReportCardStatus;
  approvedByName?: string;
  approvedAt?: string;
  message?: string;
}

// ── Phase 2, Area F — student / parent view ────────────────────────────────

export interface ReportCardListItemDto {
  cardId: string;
  cardType: ReportCardType;
  termId: string;
  termName: string;
  sessionName: string;
  className: string;
  status: ReportCardStatus;
  averageScore: number | null;
  publishedAt: string | null;
}

// ── Phase 2, Area G — client-error logging ─────────────────────────────────

export interface LogClientErrorPayload {
  context: string;
  message: string;
  stack?: string;
  cardId?: string;
}

export const reportCardService = {
  // Area A
  getSettings: () => API.get<TResponse<ReportCardSettingsDto>>("api/report-card/settings", { headers: headers() }),

  updateSettings: (payload: UpdateSettingsPayload) =>
    API.put<TResponse<ReportCardSettingsDto>>("api/report-card/settings", payload, { headers: headers() }),

  // Area B
  getSubjectCandidates: (params: SubjectScopeParams) =>
    API.get<TResponse<SubjectCandidatesDto>>("api/report-card/subjects/candidates", { headers: headers(), params }),

  getSubjectItems: (params: SubjectScopeParams) =>
    API.get<TResponse<SubjectItemsDto>>("api/report-card/subjects/items", { headers: headers(), params }),

  saveSubjectItems: (payload: SaveSubjectItemsPayload) =>
    API.put<TResponse<SubjectItemsDto>>("api/report-card/subjects/items", payload, { headers: headers() }),

  previewSubjectSheet: (params: SubjectScopeParams) =>
    API.get<TResponse<SubjectSheetDto>>("api/report-card/subjects/preview", { headers: headers(), params }),

  generateSubjectSheet: (params: SubjectScopeParams) =>
    API.post<TResponse<SubjectSheetDto>>("api/report-card/subjects/generate", null, { headers: headers(), params }),

  getSubjectSheet: (params: SubjectScopeParams) =>
    API.get<TResponse<SubjectSheetDto>>("api/report-card/subjects/sheet", { headers: headers(), params }),

  setSubjectScore: (payload: SetSubjectScorePayload) =>
    API.put<TResponse<unknown>>("api/report-card/subjects/score", payload, { headers: headers() }),

  // Area C
  buildClassCards: (payload: { classroomId: string; termId: string; cardType?: ReportCardType }) =>
    API.post<TResponse<BuildJobDto>>("api/report-card/build", payload, { headers: headers() }),

  getBuildJob: (jobId: string) =>
    API.get<TResponse<BuildJobDto>>(`api/report-card/jobs/${jobId}`, { headers: headers() }),

  getClassCards: (params: { classroomId: string; termId: string; cardType?: ReportCardType }) =>
    API.get<TResponse<ClassCardListItemDto[]>>("api/report-card/cards", { headers: headers(), params }),

  setShowPosition: (classroomId: string, termId: string, show: boolean) =>
    API.put<TResponse<unknown>>(
      `api/report-card/classes/${classroomId}/terms/${termId}/show-position`,
      { show },
      { headers: headers() }
    ),

  getCard: (cardId: string) => API.get<TResponse<CardEditorDto>>(`api/report-card/cards/${cardId}`, { headers: headers() }),

  saveCard: (cardId: string, payload: SaveCardPayload) =>
    API.put<TResponse<CardEditorDto>>(`api/report-card/cards/${cardId}`, payload, { headers: headers() }),

  submitCard: (cardId: string) =>
    API.post<TResponse<unknown>>(`api/report-card/cards/${cardId}/submit`, {}, { headers: headers() }),

  // Area D
  approveCard: (cardId: string, payload?: ApproveCardPayload) =>
    API.post<TResponse<unknown>>(`api/report-card/cards/${cardId}/approve`, payload ?? {}, { headers: headers() }),

  rejectCard: (cardId: string, payload: RejectCardPayload) =>
    API.post<TResponse<unknown>>(`api/report-card/cards/${cardId}/reject`, payload, { headers: headers() }),

  publishClass: (classroomId: string, termId: string, cardType?: ReportCardType) =>
    API.post<TResponse<unknown>>(
      `api/report-card/classes/${classroomId}/terms/${termId}/publish`,
      { cardType },
      { headers: headers() }
    ),

  // Phase 2, Area E
  getCardPrint: (cardId: string) =>
    API.get<TResponse<CardPrintDto>>(`api/report-card/cards/${cardId}/print`, { headers: headers() }),

  /** One page — `class-print.tsx` walks every page and concatenates `cards`
   * itself so a bulk print job is one print dialog, not one per page. */
  getClassPrint: (classroomId: string, termId: string, page = 1, pageSize = 50, cardType?: ReportCardType) =>
    API.get<TResponse<ClassPrintDto>>("api/report-card/class-print", {
      headers: headers(),
      params: { classroomId, termId, page, pageSize, cardType },
    }),

  /** Public, logged-out-safe verification lookup — deliberately bypasses the
   * shared `API` instance, whose response interceptor redirects to /auth on
   * any 401, and sends no Authorization/X-Tenant-ID headers at all (backend
   * confirmed neither is needed — a stranger scanning the QR has no session
   * and must never be bounced to a login page). */
  verifyCard: (cardId: string, token: string) =>
    axios.get<TResponse<VerifyCardDto>>(`${import.meta.env.VITE_API_BASE_URL}/api/report-card/verify/${cardId}`, {
      params: { token },
    }),

  // Phase 2, Area F
  getMyCards: () => API.get<TResponse<ReportCardListItemDto[]>>("api/report-card/mine", { headers: headers() }),

  getChildCards: (studentId: string) =>
    API.get<TResponse<ReportCardListItemDto[]>>(`api/report-card/children/${studentId}/cards`, { headers: headers() }),

  // Phase 2, Area G — fire-and-forget; never let a failed error-report throw.
  logClientError: (payload: LogClientErrorPayload) =>
    API.post<TResponse<unknown>>("api/report-card/client-error", payload, { headers: headers() }).catch(() => undefined),
};

export default reportCardService;

// ── Bulk helpers (no existing precedent in the codebase — built fresh) ────────

export interface BulkActionResult {
  succeeded: number;
  failed: number;
  failedNames: string[];
}

async function runBulk<T extends { id: string; name: string }>(
  targets: T[],
  action: (target: T) => Promise<unknown>
): Promise<BulkActionResult> {
  const results = await Promise.allSettled(targets.map((t) => action(t)));
  let succeeded = 0;
  const failedNames: string[] = [];
  results.forEach((r, i) => {
    if (r.status === "fulfilled") succeeded += 1;
    else failedNames.push(targets[i].name);
  });
  return { succeeded, failed: failedNames.length, failedNames };
}

/** Submits every card in `cards` that's a Draft with a saved remark (callers
 * should pre-filter to what's actually ready — this just runs the loop). */
export const submitAllReadyCards = (cards: { cardId: string; name: string }[]) =>
  runBulk(
    cards.map((c) => ({ id: c.cardId, name: c.name })),
    (c) => reportCardService.submitCard(c.id)
  );

export const approveAllPending = (cards: { cardId: string; name: string }[]) =>
  runBulk(
    cards.map((c) => ({ id: c.cardId, name: c.name })),
    (c) => reportCardService.approveCard(c.id)
  );
