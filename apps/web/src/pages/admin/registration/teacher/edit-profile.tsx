import { useEffect, useMemo, useState } from "react";
import { useLocation, useParams } from "react-router-dom";
import { Check, GraduationCap, Info, Loader2, Plus, Save, X } from "lucide-react";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
  Switch,
} from "@bluethub/ui-kit";
import { authService } from "@/services/auth";
import { schoolService } from "@/services/school";
import { cn } from "@/lib/utils";
import { TcBadge, TcError, TcSkeletonRows, WorkspacePageHeader, tcBtn, tcInput, tcSelect } from "@/pages/teacher/component/ui/primitives";

// ── Types ──────────────────────────────────────────────────────────────────────

type SubjectDto = {
  subjectId: string;
  subjectName: string;
  subjectCategory: string;
};

type ClassroomDto = {
  classroomId: string;
  className: string;
  subjects?: SubjectDto[];
};

type SchoolClassroomDto = {
  id: string;
  name: string;
};

type FullUserDto = {
  id: string;
  firstName: string;
  lastName: string;
  userName: string;
  emailAddress: string;
  roleId: number;
  roleName?: string;
  isActive: boolean;
  hasAccess: boolean;
  profileImage?: string | null;
  guardianName?: string | null;
  roleData?: {
    classrooms?: ClassroomDto[];
  };
};

const ADMIN_ROLE_ID = 2;

const roleLabel: Record<string, string> = {
  teacher: "Subject Teacher",
  "class-teacher": "Class Teacher",
  "head-teacher": "Head Teacher",
  "admin-user": "Admin User",
};

// ── Component ──────────────────────────────────────────────────────────────────

const TeacherEditProfile = () => {
  const location = useLocation();
  const { rolePath } = useParams<{ rolePath: string }>();
  const userId = (location.state as { userId?: string } | null)?.userId;

  // ── loading / error ────────────────────────────────────────────────────────
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState("");

  // ── raw user from API ──────────────────────────────────────────────────────
  const [userData, setUserData] = useState<FullUserDto | null>(null);

  // ── profile form ───────────────────────────────────────────────────────────
  const [profileForm, setProfileForm] = useState({
    firstName: "",
    lastName: "",
    emailAddress: "",
    isActive: true,
  });
  const [savingProfile, setSavingProfile] = useState(false);
  const [profileMsg, setProfileMsg] = useState({ type: "", text: "" });

  // ── assignments state ──────────────────────────────────────────────────────
  const [keptClassrooms, setKeptClassrooms] = useState<ClassroomDto[]>([]);
  const [savingAssign, setSavingAssign] = useState(false);
  const [assignMsg, setAssignMsg] = useState({ type: "", text: "" });
  const [allClassrooms, setAllClassrooms] = useState<SchoolClassroomDto[]>([]);
  const [loadingClassrooms, setLoadingClassrooms] = useState(false);
  const [selectedClassroomId, setSelectedClassroomId] = useState("");

  // ── add-subject dialog (subject teacher only) ─────────────────────────────
  // Subjects are scoped per-classroom — a subject teacher assigned to
  // multiple classrooms can have a different subject catalog in each, so
  // this is fetched fresh (per classroom) each time the dialog opens rather
  // than once for the whole school.
  type DialogSubject = { id: string; name: string; category: "Major" | "Minor" };
  const [dialogSubjects, setDialogSubjects] = useState<DialogSubject[]>([]);
  const [loadingDialogSubjects, setLoadingDialogSubjects] = useState(false);
  const [addSubjectClassroomId, setAddSubjectClassroomId] = useState<string | null>(null);
  const [pendingSubjectIds, setPendingSubjectIds] = useState<string[]>([]);

  // ── derived ───────────────────────────────────────────────────────────────
  const isAdmin = useMemo(() => userData?.roleId === ADMIN_ROLE_ID, [userData]);
  const isSubjectTeacher = useMemo(() => userData?.roleId === 4, [userData]);
  const isClassOrHeadTeacher = useMemo(
    () => userData?.roleId === 1 || userData?.roleId === 5,
    [userData],
  );

  const pageTitle = useMemo(() => {
    if (userData?.roleName) return `Edit ${userData.roleName}`;
    return `Edit ${roleLabel[rolePath ?? ""] ?? "User"}`;
  }, [rolePath, userData]);

  // ── fetch user ─────────────────────────────────────────────────────────────
  useEffect(() => {
    const load = async () => {
      if (!userId) {
        setErrorMsg("Missing user id.");
        setLoading(false);
        return;
      }
      setLoading(true);
      setErrorMsg("");
      try {
        const { data } = await authService.getUserById(userId);
        const payload: FullUserDto =
          (data as any)?.data ?? (data as any)?.Data;
        if (!payload?.id) throw new Error("User data was not returned.");
        setUserData(payload);
        setProfileForm({
          firstName: payload.firstName ?? "",
          lastName: payload.lastName ?? "",
          emailAddress: payload.emailAddress ?? "",
          isActive: !!payload.isActive,
        });
        const existingClassrooms = payload.roleData?.classrooms ?? [];
        setKeptClassrooms(existingClassrooms);
        if (existingClassrooms.length > 0) {
          setSelectedClassroomId(existingClassrooms[0].classroomId);
        }
      } catch (err: any) {
        setErrorMsg(
          err?.response?.data?.responseMessage ??
          err?.message ??
          "Failed to load user profile.",
        );
      } finally {
        setLoading(false);
      }
    };
    load();
  }, [userId]);

  useEffect(() => {
    if (!isClassOrHeadTeacher) return;

    const loadClassrooms = async () => {
      setLoadingClassrooms(true);
      try {
        const { data } = await schoolService.getAllClassRooms({
          pageNumber: 1,
          pageSize: 200,
        });
        const payload = (data as any)?.data ?? (data as any)?.Data ?? {};
        const classes = (payload?.classrooms ?? payload?.Classrooms ?? []) as SchoolClassroomDto[];
        setAllClassrooms(classes);

        if (!selectedClassroomId && classes.length > 0) {
          setSelectedClassroomId(classes[0].id);
        }
      } catch {
        setAssignMsg({
          type: "error",
          text: "Unable to load classrooms for assignment.",
        });
      } finally {
        setLoadingClassrooms(false);
      }
    };

    loadClassrooms();
  }, [isClassOrHeadTeacher, selectedClassroomId]);

  // ── save profile ───────────────────────────────────────────────────────────
  const saveProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!userData) return;
    setSavingProfile(true);
    setProfileMsg({ type: "", text: "" });
    try {
      // Do not send hashPassword here — this form has no password field, and
      // the backend applies whatever non-empty value it's given as a real
      // password change (see EditUser). Sending a hash of the username was
      // silently resetting the account's password on every save.
      await authService.editUser({
        id: userData.id,
        firstName: profileForm.firstName.trim(),
        lastName: profileForm.lastName.trim(),
        emailAddress: profileForm.emailAddress,
        isActive: profileForm.isActive,
        hasAccess: userData.hasAccess,
        roleId: userData.roleId,
        profileImage: userData.profileImage ?? "",
        guardianName: userData.guardianName ?? "",
      });
      setProfileMsg({ type: "success", text: "Profile updated successfully." });
    } catch (err: any) {
      setProfileMsg({
        type: "error",
        text:
          err?.response?.data?.responseMessage ??
          err?.message ??
          "Failed to update profile.",
      });
    } finally {
      setSavingProfile(false);
    }
  };

  // ── assignment helpers ─────────────────────────────────────────────────────
  const removeSubject = (classroomId: string, subjectId: string) => {
    setKeptClassrooms((prev) =>
      prev.map((c) =>
        c.classroomId === classroomId
          ? {
            ...c,
            subjects: (c.subjects ?? []).filter(
              (s) => s.subjectId !== subjectId,
            ),
          }
          : c,
      ),
    );
  };

  const openAddSubjectDialog = async (classroomId: string) => {
    setAddSubjectClassroomId(classroomId);
    setPendingSubjectIds([]);
    setDialogSubjects([]);
    setLoadingDialogSubjects(true);
    try {
      const { data } = await schoolService.getSubjectsByClassroomId(classroomId);
      const payload = (data as any)?.data ?? {};
      const normalize = (rows: any[], category: "Major" | "Minor"): DialogSubject[] =>
        (rows ?? []).map((s: any) => ({
          id: String(s.id ?? s.subjectId ?? ""),
          name: String(s.subject ?? s.subjectName ?? s.name ?? ""),
          category,
        }));
      setDialogSubjects([
        ...normalize(payload.majorSubjects, "Major"),
        ...normalize(payload.minorSubjects, "Minor"),
      ]);
    } catch {
      // Non-fatal — the dialog will just show "Nothing to add" for both columns.
    } finally {
      setLoadingDialogSubjects(false);
    }
  };

  const togglePendingSubject = (subjectId: string) => {
    setPendingSubjectIds((prev) =>
      prev.includes(subjectId)
        ? prev.filter((id) => id !== subjectId)
        : [...prev, subjectId],
    );
  };

  const confirmAddSubjects = () => {
    if (addSubjectClassroomId && pendingSubjectIds.length > 0) {
      setKeptClassrooms((prev) =>
        prev.map((c) => {
          if (c.classroomId !== addSubjectClassroomId) return c;
          const existingIds = new Set((c.subjects ?? []).map((s) => s.subjectId));
          const added: SubjectDto[] = dialogSubjects
            .filter((s) => pendingSubjectIds.includes(s.id) && !existingIds.has(s.id))
            .map((s) => ({
              subjectId: s.id,
              subjectName: s.name,
              subjectCategory: s.category,
            }));
          return { ...c, subjects: [...(c.subjects ?? []), ...added] };
        }),
      );
    }
    setAddSubjectClassroomId(null);
    setPendingSubjectIds([]);
    setDialogSubjects([]);
  };

  // ── save assignments ───────────────────────────────────────────────────────
  const saveAssignments = async () => {
    if (!userData) return;
    setSavingAssign(true);
    setAssignMsg({ type: "", text: "" });

    if (isClassOrHeadTeacher) {
      if (!selectedClassroomId) {
        setAssignMsg({
          type: "error",
          text: "Please select a classroom.",
        });
        setSavingAssign(false);
        return;
      }

      try {
        const res = await authService.assignTeacherToClassroom({
          teacherId: userData.id,
          classroomId: selectedClassroomId,
          isPrimary: false,
        });

        if (res.data.status === "failed") return setAssignMsg({ type: "error", text: res.data.responseMessage });
        

        setAssignMsg({
          type: "success",
          text: "Classroom assignment updated successfully.",
        });

        const selected = allClassrooms.find((c) => c.id === selectedClassroomId);
        if (selected) {
          setKeptClassrooms([{ classroomId: selected.id, className: selected.name }]);
        }
      } catch (err: any) {
        setAssignMsg({
          type: "error",
          text:
            err?.response?.data?.responseMessage ??
            err?.message ??
            "Failed to update classroom assignment.",
        });
      } finally {
        setSavingAssign(false);
      }
      return;
    }

    // Note: classroom removal has no backend endpoint yet (EditUser's
    // removeClassroom/userClassroomsId fields are silently ignored — the
    // ViewModel it binds to has no such properties), so only the per-classroom
    // subject list is persisted below. Removing a teacher from a classroom
    // entirely still needs its own endpoint.

    try {
      // See saveProfile above — no password field on this form either, so
      // hashPassword must not be sent.
      await authService.editUser({
        id: userData.id,
        firstName: profileForm.firstName.trim(),
        lastName: profileForm.lastName.trim(),
        emailAddress: profileForm.emailAddress,
        isActive: profileForm.isActive,
        hasAccess: userData.hasAccess,
        roleId: userData.roleId,
        profileImage: userData.profileImage ?? "",
        guardianName: userData.guardianName ?? "",
      });

      // PUT api/User/teacher/{teacherId}/subject is per-classroom, so one call
      // per kept classroom — each call replaces that classroom's subject list.
      await Promise.all(
        keptClassrooms.map((cls) =>
          authService.updateTeacherSubject(userData.id, {
            classroomId: cls.classroomId,
            subjectIds: (cls.subjects ?? []).map((s) => s.subjectId),
          }),
        ),
      );

      setAssignMsg({
        type: "success",
        text: "Assignments updated successfully.",
      });
    } catch (err: any) {
      setAssignMsg({
        type: "error",
        text:
          err?.response?.data?.responseMessage ??
          err?.message ??
          "Failed to update assignments.",
      });
    } finally {
      setSavingAssign(false);
    }
  };

  // ── render ─────────────────────────────────────────────────────────────────
  const back = { to: "/admin/registration/teacher", label: "Teachers & staff" };
  const fullName = userData ? `${userData.firstName} ${userData.lastName}`.trim() : "";
  const notice = (msg: { type: string; text: string }) =>
    msg.text ? (
      <p
        role={msg.type === "success" ? "status" : "alert"}
        className={cn(
          "flex items-start gap-2 rounded-xl border px-3.5 py-2.5 text-[12.5px]",
          msg.type === "success" ? "border-emerald-200 bg-emerald-50 text-emerald-800" : "border-rose-200 bg-rose-50 text-rose-700",
        )}
      >
        {msg.type === "success" ? <Check className="mt-0.5 size-4 shrink-0" /> : <Info className="mt-0.5 size-4 shrink-0" />}
        {msg.text}
      </p>
    ) : null;

  if (loading) {
    return (
      <div className="font-poppins pb-6">
        <WorkspacePageHeader eyebrow="Teachers & staff" title={pageTitle} icon={GraduationCap} back={back} />
        <div className="grid gap-4 lg:grid-cols-2">
          <div className="tc-card p-5"><TcSkeletonRows rows={4} /></div>
          <div className="tc-card p-5"><TcSkeletonRows rows={4} /></div>
        </div>
      </div>
    );
  }

  if (errorMsg || !userData) {
    return (
      <div className="font-poppins pb-6">
        <WorkspacePageHeader eyebrow="Teachers & staff" title={pageTitle} icon={GraduationCap} back={back} />
        <TcError
          message={errorMsg === "Missing user id." ? "No staff member was chosen. Open someone from Teachers & staff and choose Edit." : errorMsg || "Unable to load this profile."}
          onRetry={errorMsg === "Missing user id." ? undefined : () => window.location.reload()}
        />
      </div>
    );
  }

  return (
    <div className="font-poppins pb-6">
      <WorkspacePageHeader
        eyebrow="Teachers & staff"
        title={fullName || pageTitle}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <span className="font-mono">@{userData.userName}</span>
            <TcBadge tone="brand">{userData.roleName ?? roleLabel[rolePath ?? ""] ?? "Staff"}</TcBadge>
            <TcBadge tone={userData.isActive ? "good" : "neutral"}>{userData.isActive ? "Active" : "Inactive"}</TcBadge>
          </span>
        }
        icon={GraduationCap}
        back={back}
      />

      <div className={cn("grid gap-4 lg:items-start", !isAdmin && "lg:grid-cols-2")}>
        {/* ── Profile ── */}
        <form onSubmit={saveProfile} className="tc-card overflow-hidden" aria-labelledby="ep-profile">
          <header className="border-b border-[var(--tc-line)] px-5 py-4">
            <h2 id="ep-profile" className="text-[15px] font-semibold text-[var(--tc-ink)]">Profile</h2>
            <p className="text-xs text-[var(--tc-subtle)]">Name and account access.</p>
          </header>
          <div className="space-y-4 p-5">
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">First name</span>
                <input value={profileForm.firstName} onChange={(e) => setProfileForm((p) => ({ ...p, firstName: e.target.value }))} required className={tcInput} />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Last name</span>
                <input value={profileForm.lastName} onChange={(e) => setProfileForm((p) => ({ ...p, lastName: e.target.value }))} required className={tcInput} />
              </label>
            </div>
            <div className="grid gap-4 sm:grid-cols-2">
              <label className="space-y-1.5">
                <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Email</span>
                <input type="email" value={profileForm.emailAddress} readOnly disabled className={cn(tcInput, "bg-[var(--tc-sunken)] text-[var(--tc-muted)]")} />
              </label>
              <label className="space-y-1.5">
                <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Username</span>
                <input value={userData.userName} readOnly className={cn(tcInput, "bg-[var(--tc-sunken)] font-mono text-[var(--tc-muted)]")} />
              </label>
            </div>
            <p className="-mt-2 text-[11.5px] text-[var(--tc-subtle)]">Email and username can't be changed here.</p>
            <div className="flex items-center justify-between gap-3 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] px-4 py-3">
              <div>
                <p className="text-[13px] font-semibold text-[var(--tc-ink)]">Account active</p>
                <p className="text-[11.5px] text-[var(--tc-subtle)]">{profileForm.isActive ? "They can sign in." : "They can't sign in until reactivated."}</p>
              </div>
              <Switch checked={profileForm.isActive} onCheckedChange={(v) => setProfileForm((p) => ({ ...p, isActive: v }))} aria-label="Account active" />
            </div>
            {notice(profileMsg)}
          </div>
          <footer className="flex justify-end border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
            <button type="submit" disabled={savingProfile} className={tcBtn.primary}>
              {savingProfile ? <Loader2 className="animate-spin" /> : <Save />} Save profile
            </button>
          </footer>
        </form>

        {/* ── Assignments (not for admins) ── */}
        {!isAdmin && (
          <section className="tc-card overflow-hidden" aria-labelledby="ep-assign">
            <header className="border-b border-[var(--tc-line)] px-5 py-4">
              <h2 id="ep-assign" className="text-[15px] font-semibold text-[var(--tc-ink)]">{isSubjectTeacher ? "Classes & subjects" : "Classroom"}</h2>
              <p className="text-xs text-[var(--tc-subtle)]">
                {isSubjectTeacher ? "Add or remove the subjects they teach in each class." : "The classroom this teacher is responsible for."}
              </p>
            </header>
            <div className="space-y-3 p-5">
              {isClassOrHeadTeacher && (
                <div className="space-y-1.5">
                  <span className="text-[12.5px] font-semibold text-[var(--tc-ink)]">Assigned classroom</span>
                  <Select value={selectedClassroomId || undefined} onValueChange={setSelectedClassroomId} disabled={loadingClassrooms}>
                    <SelectTrigger className={cn(tcSelect, "w-full")} aria-label="Assigned classroom">
                      <SelectValue placeholder={loadingClassrooms ? "Loading classrooms…" : "Select classroom"} />
                    </SelectTrigger>
                    <SelectContent>
                      {allClassrooms.map((cls) => (
                        <SelectItem key={cls.id} value={cls.id}>
                          {cls.name}
                        </SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                  <p className="text-[11.5px] text-[var(--tc-subtle)]">Saving replaces their active classroom assignment.</p>
                </div>
              )}

              {isSubjectTeacher &&
                (keptClassrooms.length === 0 ? (
                  <p className="rounded-xl border border-dashed border-[var(--tc-line-strong)] px-3 py-5 text-center text-[12.5px] text-[var(--tc-subtle)]">
                    Not assigned to any class yet.
                  </p>
                ) : (
                  keptClassrooms.map((cls) => (
                    <div key={cls.classroomId} className="space-y-2 rounded-xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] p-3.5">
                      <p className="text-[13.5px] font-semibold text-[var(--tc-ink)]">{cls.className}</p>
                      <div className="flex flex-wrap gap-1.5">
                        {(cls.subjects ?? []).length === 0 && <span className="text-[12px] text-[var(--tc-subtle)]">No subjects in this class</span>}
                        {(cls.subjects ?? []).map((sub) => (
                          <span key={sub.subjectId} className="inline-flex items-center gap-1 rounded-full bg-[var(--tc-brand-soft)] px-2.5 py-1 text-[12px] font-semibold text-[var(--tc-brand)]">
                            {sub.subjectName}
                            <button type="button" onClick={() => removeSubject(cls.classroomId, sub.subjectId)} aria-label={`Remove ${sub.subjectName}`} className="rounded-full text-[var(--tc-brand)]/60 hover:text-rose-600">
                              <X className="size-3" />
                            </button>
                          </span>
                        ))}
                      </div>
                      <button type="button" onClick={() => openAddSubjectDialog(cls.classroomId)} className={cn(tcBtn.ghost, tcBtn.sm, "px-2 text-[var(--tc-brand)]")}>
                        <Plus /> Add subject
                      </button>
                    </div>
                  ))
                ))}

              {isSubjectTeacher && keptClassrooms.length > 0 && (
                <p className="text-[11.5px] text-[var(--tc-subtle)]">Removing a teacher from a whole class isn't supported yet — remove their subjects there instead.</p>
              )}

              {notice(assignMsg)}
            </div>
            <footer className="flex justify-end border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
              <button type="button" onClick={saveAssignments} disabled={savingAssign} className={tcBtn.primary}>
                {savingAssign ? <Loader2 className="animate-spin" /> : <Save />} {isSubjectTeacher ? "Save subjects" : "Save classroom"}
              </button>
            </footer>
          </section>
        )}
      </div>

      {/* ── Add subject dialog (subject teachers) ── */}
      <Dialog
        open={!!addSubjectClassroomId}
        onOpenChange={(open) => {
          if (!open) {
            setAddSubjectClassroomId(null);
            setPendingSubjectIds([]);
            setDialogSubjects([]);
          }
        }}
      >
        <DialogContent className="max-w-lg gap-0 overflow-hidden rounded-2xl p-0">
          <div className="border-b border-[var(--tc-line)] px-5 py-4">
            <DialogTitle className="text-[15px] font-semibold text-[var(--tc-ink)]">Add subjects</DialogTitle>
            <DialogDescription className="text-xs text-[var(--tc-subtle)]">
              {keptClassrooms.find((c) => c.classroomId === addSubjectClassroomId)?.className
                ? `For ${keptClassrooms.find((c) => c.classroomId === addSubjectClassroomId)?.className}`
                : "Choose subjects to add"}
            </DialogDescription>
          </div>
          <div className="grid gap-4 bg-[var(--tc-surface)] px-5 py-4 sm:grid-cols-2">
            {(["Major", "Minor"] as const).map((category) => {
              const existingIds = new Set((keptClassrooms.find((c) => c.classroomId === addSubjectClassroomId)?.subjects ?? []).map((s) => s.subjectId));
              const options = dialogSubjects.filter((s) => s.category === category && !existingIds.has(s.id));
              return (
                <div key={category}>
                  <p className="tc-eyebrow mb-2">{category}</p>
                  <div className="max-h-60 space-y-0.5 overflow-y-auto">
                    {loadingDialogSubjects ? (
                      <TcSkeletonRows rows={3} />
                    ) : options.length === 0 ? (
                      <p className="py-1 text-[12px] text-[var(--tc-subtle)]">Nothing to add</p>
                    ) : (
                      options.map((s) => {
                        const checked = pendingSubjectIds.includes(s.id);
                        return (
                          <button
                            key={s.id}
                            type="button"
                            role="checkbox"
                            aria-checked={checked}
                            onClick={() => togglePendingSubject(s.id)}
                            className="flex w-full items-center gap-2.5 rounded-lg px-2 py-1.5 text-left text-[13px] outline-none hover:bg-[var(--tc-brand-softer)] focus-visible:ring-2 focus-visible:ring-[var(--ring)]"
                          >
                            <span className={cn("flex size-4 shrink-0 items-center justify-center rounded border-2", checked ? "border-[var(--tc-brand)] bg-[var(--tc-brand)]" : "border-[var(--tc-line-strong)]")}>
                              {checked && <Check className="size-3 text-white" />}
                            </span>
                            <span className={checked ? "font-semibold text-[var(--tc-brand)]" : "text-[var(--tc-ink)]"}>{s.name}</span>
                          </button>
                        );
                      })
                    )}
                  </div>
                </div>
              );
            })}
          </div>
          <div className="flex items-center justify-between border-t border-[var(--tc-line)] bg-[var(--tc-sunken)] px-5 py-3">
            <span className="tc-num text-[12px] text-[var(--tc-subtle)]">{pendingSubjectIds.length} selected</span>
            <div className="flex gap-2">
              <button
                type="button"
                className={tcBtn.ghost}
                onClick={() => {
                  setAddSubjectClassroomId(null);
                  setPendingSubjectIds([]);
                  setDialogSubjects([]);
                }}
              >
                Cancel
              </button>
              <button type="button" className={tcBtn.primary} onClick={confirmAddSubjects} disabled={pendingSubjectIds.length === 0}>
                Add
              </button>
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
};

export default TeacherEditProfile;
