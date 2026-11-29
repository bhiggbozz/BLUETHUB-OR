import { useEffect, useState } from "react";
import { Controller, useForm } from "react-hook-form";
import { useLocation, useNavigate } from "react-router-dom";
import { yupResolver } from "@hookform/resolvers/yup";
import { AxiosError } from "axios";
import { format } from "date-fns";
import { ArrowRight, CalendarIcon, Check, Info, Loader2, Mail, ShieldCheck, UserPlus } from "lucide-react";
import { Calendar, Popover, PopoverContent, PopoverTrigger } from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";
import { authService, type IcreateUserRequest } from "@/services/auth";
import { Hashing, localData } from "@/utils";
import type { Tuser } from "@/utils/decode";
import { regUserSchema, UserRole, type RegisterFormData } from "@/utils/validate";
import { WorkspacePageHeader, tcBtn, tcInput } from "@/pages/teacher/component/ui/primitives";

function Field({ label, error, required, hint, children }: { label: string; error?: string; required?: boolean; hint?: string; children: React.ReactNode }) {
  return (
    <div className="space-y-1.5">
      <span className="flex items-center gap-1 text-[12.5px] font-semibold text-[var(--tc-ink)]">
        {label}
        {required && <span className="text-rose-500">*</span>}
      </span>
      {children}
      {error ? <p role="alert" className="text-[11.5px] font-medium text-rose-600">{error}</p> : hint ? <p className="text-[11.5px] text-[var(--tc-subtle)]">{hint}</p> : null}
    </div>
  );
}

/**
 * Create (or edit) a Subject Teacher, Class Teacher, Head Teacher or Admin.
 * Subject/class teachers continue to Assign role (classes/subjects); head
 * teachers and admins are created straight away.
 */
const SubjectTeacher = () => {
  const [loading, setLoading] = useState(false);
  const [user, setUser] = useState<Tuser | null>(null);
  const [errorMsg, setErrorMsg] = useState("");
  const [successMsg, setSuccessMsg] = useState("");
  const [dobOpen, setDobOpen] = useState(false);

  const location = useLocation();
  const navigate = useNavigate();
  const isClassTeacherRegistration = location.pathname.includes("/class-teacher");
  const isAdminRegistration = location.pathname.includes("/admin-user");
  const isHeadTeacherRegistration = location.pathname.includes("/head-teacher");
  // Admins and head teachers are created straight away; other teachers go on to Assign role.
  const createsDirectly = isAdminRegistration || isHeadTeacherRegistration;
  const selectedTeacherRole = isHeadTeacherRegistration
    ? UserRole.HeadTeacher
    : isClassTeacherRegistration
      ? UserRole.ClassTeacher
      : UserRole.SubjectTeacher;
  const state = location.state as { isEdit?: boolean; editUser?: Record<string, string | number | undefined> } | null;
  const isEdit = state?.isEdit ?? false;
  const editUserData = state?.editUser ?? null;
  const roleLabel = isAdminRegistration
    ? "Admin"
    : isHeadTeacherRegistration
      ? "Head Teacher"
      : isClassTeacherRegistration
        ? "Class Teacher"
        : "Subject Teacher";

  useEffect(() => {
    const storedUser = localStorage.getItem("user");
    if (!storedUser) return;
    try {
      setUser(JSON.parse(storedUser) as Tuser);
    } catch (error) {
      console.error("Failed to parse user from localStorage:", error);
      localStorage.removeItem("user");
    }
  }, []);

  const {
    register,
    handleSubmit,
    setValue,
    setError,
    watch,
    reset,
    control,
    formState: { errors },
  } = useForm({ resolver: yupResolver(regUserSchema) });

  const firstName = watch("firstName");
  const lastName = watch("lastName");
  const username = watch("username");

  // Username (and first password) are derived from the name.
  useEffect(() => {
    if (isEdit) return;
    if (firstName || lastName) {
      const generated = `${firstName?.trim() ?? ""}.${lastName?.trim() ?? ""}`.toLowerCase().trim();
      setValue("username", generated);
      setValue("password", generated);
    }
  }, [firstName, lastName, setValue, isEdit]);

  useEffect(() => {
    if (isEdit && editUserData) {
      reset({
        firstName: String(editUserData.firstName ?? ""),
        lastName: String(editUserData.lastName ?? ""),
        middleName: "",
        email: String(editUserData.emailAddress ?? ""),
        username: String(editUserData.userName ?? ""),
        password: String(editUserData.userName ?? ""),
        dateOfBirth: editUserData.dob ? new Date(String(editUserData.dob)) : undefined,
      });
    }
  }, [isEdit, editUserData, reset]);

  const handleRegister = async (data: RegisterFormData) => {
    if (!user?.schoolId && !user?.id) return;

    const hashPassword = await Hashing(data.password);
    const payload: IcreateUserRequest = {
      createdby: user?.id,
      firstName: data.firstName,
      lastName: data.lastName,
      emailAddress: data.email,
      hashPassword,
      isActive: true,
      hasAccess: true,
      userName: data.username,
      schoolId: user?.schoolId,
      dob: format(new Date(data.dateOfBirth!), "yyyy-MM-dd"),
      role: isAdminRegistration ? UserRole.Admin : selectedTeacherRole,
    };
    try {
      setErrorMsg("");
      setSuccessMsg("");
      setLoading(true);
      if (isEdit && editUserData) {
        // The password field is pre-filled with the username just to satisfy
        // regUserSchema's required() validator on this shared create/edit
        // form — it's not a real password entry. Only send hashPassword if
        // the admin actually changed it away from that pre-filled default;
        // otherwise this silently resets the account's password on every edit.
        const passwordChanged = data.password !== editUserData.userName;
        await authService.editUser({
          id: String(editUserData.id),
          firstName: data.firstName,
          lastName: data.lastName,
          emailAddress: data.email ?? "",
          ...(passwordChanged ? { hashPassword, changePassword: true } : {}),
          isActive: true,
          hasAccess: true,
          roleId: Number(editUserData.roleId ?? 0),
          profileImage: "",
          guardianName: "",
        });
        setSuccessMsg("User updated successfully.");
      } else if (createsDirectly) {
        await authService.createUser(payload);
        reset({ firstName: "", lastName: "", middleName: "", username: "", email: "", dateOfBirth: undefined, password: "" });
        setSuccessMsg(`${roleLabel} ${data.firstName} ${data.lastName} created — they sign in as “${data.username}”, with the same text as their first password.`);
      } else {
        // Step 2 (Assign role) creates the account with its classes/subjects.
        localData.save("th_t", payload);
        navigate("/admin/registration/teacher/assign-role");
      }
    } catch (error) {
      const msg =
        error instanceof AxiosError
          ? error.response?.data?.responseMessage ?? error.response?.data?.message ?? error.message
          : (error as Error).message;
      setSuccessMsg("");
      setErrorMsg(msg);
      // 409 duplicate-user conflict — the backend's message names the
      // colliding field (email checked first, then username); mirror it
      // onto that field so it's not just a generic top-of-form banner.
      if (error instanceof AxiosError && error.response?.status === 409) {
        if (/email/i.test(msg)) setError("email", { type: "manual", message: msg });
        else if (/username/i.test(msg)) setError("username", { type: "manual", message: msg });
      }
    } finally {
      setLoading(false);
    }
  };

  const Icon = isAdminRegistration ? ShieldCheck : UserPlus;

  return (
    <div className="font-poppins pb-6">
      <WorkspacePageHeader
        eyebrow="Teachers & staff"
        title={isEdit ? `Edit ${roleLabel.toLowerCase()}` : `Add a ${roleLabel.toLowerCase()}`}
        description={
          isAdminRegistration
            ? "Admins manage the school in this console. They can sign in as soon as they're created."
            : isHeadTeacherRegistration
              ? "Head teachers coordinate across classes and approve lessons. They can sign in as soon as they're created."
              : "Step 1 of 2 — personal details. Next you'll choose their classes and subjects."
        }
        icon={Icon}
        back={{ to: "/admin/registration/teacher", label: "Teachers & staff" }}
      />

      <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
        <form onSubmit={handleSubmit(handleRegister)} className="tc-card space-y-5 p-5 sm:p-6" noValidate>
          {errorMsg && (
            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-700">
              <Info className="mt-0.5 size-4 shrink-0" />
              <span>{errorMsg}</span>
            </div>
          )}
          {!errorMsg && successMsg && (
            <div role="status" className="flex items-start gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-[12.5px] text-emerald-800">
              <Check className="mt-0.5 size-4 shrink-0" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="First name" required error={errors.firstName?.message}>
              <input {...register("firstName")} placeholder="Enter first name" autoComplete="off" aria-invalid={!!errors.firstName} className={cn(tcInput, errors.firstName && "border-rose-300")} />
            </Field>
            <Field label="Last name" required error={errors.lastName?.message}>
              <input {...register("lastName")} placeholder="Enter last name" autoComplete="off" aria-invalid={!!errors.lastName} className={cn(tcInput, errors.lastName && "border-rose-300")} />
            </Field>
          </div>

          <div className="grid gap-4 sm:grid-cols-2">
            <Field label="Email" required error={errors.email?.message}>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-[var(--tc-subtle)]" />
                <input {...register("email")} type="email" placeholder="name@school.edu" autoComplete="off" aria-invalid={!!errors.email} className={cn(tcInput, "pl-9", errors.email && "border-rose-300")} />
              </div>
            </Field>

            <Controller
              name="dateOfBirth"
              control={control}
              render={({ field }) => (
                <Field label="Date of birth" required error={errors.dateOfBirth?.message}>
                  <Popover open={dobOpen} onOpenChange={setDobOpen}>
                    <PopoverTrigger asChild>
                      <button type="button" aria-invalid={!!errors.dateOfBirth} className={cn(tcInput, "flex items-center gap-2 text-left", !field.value && "text-[var(--tc-subtle)]", errors.dateOfBirth && "border-rose-300")}>
                        <CalendarIcon className="size-4 shrink-0 text-[var(--tc-subtle)]" />
                        {field.value ? format(new Date(field.value), "dd MMM yyyy") : "Select date of birth"}
                      </button>
                    </PopoverTrigger>
                    <PopoverContent className="w-auto rounded-xl p-0" align="start">
                      <Calendar
                        mode="single"
                        selected={field.value ? new Date(field.value) : undefined}
                        onSelect={(date) => {
                          field.onChange(date);
                          setDobOpen(false);
                        }}
                        initialFocus
                        captionLayout="dropdown"
                        fromYear={1940}
                        toYear={new Date().getFullYear()}
                      />
                    </PopoverContent>
                  </Popover>
                </Field>
              )}
            />
          </div>

          <Field
            label="Username"
            error={errors.username ? `${errors.username.message} Try adjusting the name fields to change it.` : undefined}
            hint={isEdit ? "Usernames can't be changed." : "Created from the name — also their first password."}
          >
            <input {...register("username")} readOnly placeholder="firstname.lastname" className={cn(tcInput, "bg-[var(--tc-sunken)] font-mono")} />
          </Field>

          <div className="flex justify-end border-t border-[var(--tc-line)] pt-5">
            <button type="submit" disabled={loading} className={tcBtn.primary}>
              {loading ? (
                <>
                  <Loader2 className="animate-spin" /> Saving…
                </>
              ) : isEdit ? (
                "Save changes"
              ) : createsDirectly ? (
                `Create ${roleLabel.toLowerCase()}`
              ) : (
                <>
                  Continue to classes & subjects <ArrowRight />
                </>
              )}
            </button>
          </div>
        </form>

        <aside className="tc-card p-5 lg:sticky lg:top-20" aria-label="Account preview">
          <p className="tc-eyebrow mb-3">Account preview</p>
          <div className="flex items-center gap-3">
            <span className="flex size-12 items-center justify-center rounded-full bg-[var(--tc-brand)] text-sm font-bold text-white">
              {(firstName?.[0] ?? "").toUpperCase()}
              {(lastName?.[0] ?? "").toUpperCase() || (firstName ? "" : "?")}
            </span>
            <div className="min-w-0">
              <p className="truncate text-[14px] font-semibold text-[var(--tc-ink)]">{`${firstName ?? ""} ${lastName ?? ""}`.trim() || `New ${roleLabel.toLowerCase()}`}</p>
              <p className="truncate font-mono text-[12px] text-[var(--tc-subtle)]">@{username || "firstname.lastname"}</p>
            </div>
          </div>
          <dl className="mt-4 space-y-2 text-[12.5px]">
            <div className="flex justify-between gap-2">
              <dt className="text-[var(--tc-subtle)]">Role</dt>
              <dd className="font-medium text-[var(--tc-ink)]">{roleLabel}</dd>
            </div>
            {!isEdit && (
              <div className="flex justify-between gap-2">
                <dt className="text-[var(--tc-subtle)]">First password</dt>
                <dd className="font-medium text-[var(--tc-ink)]">Same as username</dd>
              </div>
            )}
          </dl>
        </aside>
      </div>
    </div>
  );
};

export default SubjectTeacher;
