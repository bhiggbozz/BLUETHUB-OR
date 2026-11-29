import { useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { Controller, useForm, type Resolver } from "react-hook-form";
import { yupResolver } from "@hookform/resolvers/yup";
import { format } from "date-fns";
import { motion } from "framer-motion";
import toast from "react-hot-toast";
import { ArrowRight, CalendarIcon, Check, Copy, Info, KeyRound, Plus, UserPlus, UsersRound } from "lucide-react";
import { Calendar, Popover, PopoverContent, PopoverTrigger } from "@bluethub/ui-kit";
import { cn } from "@/lib/utils";
import { type IcreateUserRequest } from "@/services/auth";
import type { SchoolInfo } from "@/services";
import { Hashing, localData } from "@/utils";
import type { Tuser } from "@/utils/decode";
import { studentFormSchema, UserRole, type StudentFormValues } from "@/utils/validate";
import { WorkspacePageHeader, tcBtn, tcInput } from "@/pages/teacher/component/ui/primitives";
import ClassDialog from "./class-dialog";

interface Registered {
    name: string;
    username: string;
    className: string;
}

function Field({ label, error, required, hint, children }: { label: string; error?: string; required?: boolean; hint?: string; children: React.ReactNode }) {
    return (
        <div className="space-y-1.5">
            <label className="flex items-center gap-1 text-[12.5px] font-semibold text-[var(--tc-ink)]">
                {label}
                {required && <span className="text-rose-500">*</span>}
            </label>
            {children}
            {error ? (
                <p role="alert" className="text-[11.5px] font-medium text-rose-600">{error}</p>
            ) : hint ? (
                <p className="text-[11.5px] text-[var(--tc-subtle)]">{hint}</p>
            ) : null}
        </div>
    );
}

function Steps({ step }: { step: 1 | 2 | 3 }) {
    const items = ["Student details", "Class & subjects", "Done"];
    return (
        <ol className="mb-4 flex items-center gap-2 text-[12px] font-semibold">
            {items.map((label, i) => {
                const n = i + 1;
                const done = n < step;
                const current = n === step;
                return (
                    <li key={label} className="flex items-center gap-2">
                        <span
                            className={cn(
                                "flex size-6 items-center justify-center rounded-full text-[11px]",
                                done ? "bg-emerald-500 text-white" : current ? "bg-[var(--tc-brand)] text-white" : "bg-[var(--tc-sunken)] text-[var(--tc-subtle)] ring-1 ring-[var(--tc-line)]",
                            )}
                        >
                            {done ? <Check className="size-3.5" /> : n}
                        </span>
                        <span className={cn("hidden sm:inline", current ? "text-[var(--tc-ink)]" : "text-[var(--tc-subtle)]")}>{label}</span>
                        {n < items.length && <span className="h-px w-6 bg-[var(--tc-line-strong)] sm:w-10" />}
                    </li>
                );
            })}
        </ol>
    );
}

const Enrollment = () => {
    const navigate = useNavigate();
    const [classDialogOpen, setClassDialogOpen] = useState(false);
    const [registered, setRegistered] = useState<Registered | null>(null);
    const [errorMsg, setErrorMsg] = useState("");

    const {
        register,
        handleSubmit,
        control,
        watch,
        setValue,
        reset,
        formState: { errors },
    } = useForm<StudentFormValues>({
        resolver: yupResolver(studentFormSchema) as Resolver<StudentFormValues>,
        defaultValues: { firstName: "", lastName: "" },
    });

    const firstName = watch("firstName");
    const lastName = watch("lastName");
    const dob = watch("dateOfBirth");
    const studentName = `${firstName ?? ""} ${lastName ?? ""}`.trim();
    const username = `${firstName ?? ""}.${lastName ?? ""}`.toLowerCase().trim();

    // The username (and first password) is derived from the name.
    useEffect(() => {
        if (firstName || lastName) setValue("username", `${firstName ?? ""}.${lastName ?? ""}`.toLowerCase().trim());
    }, [firstName, lastName, setValue]);

    const school = localData.retrieve("schoolInfo") as SchoolInfo;
    const createdBy = localData.retrieve("user") as Tuser;

    const handleRegister = async (data: StudentFormValues) => {
        if (!school?.id) {
            setErrorMsg("School details are missing. Sign out and back in, then try again.");
            return;
        }
        setErrorMsg("");
        const userName = `${data.firstName.toLowerCase()}.${data.lastName.toLowerCase()}`.trim();
        const payload: IcreateUserRequest = {
            createdby: createdBy.id,
            firstName: data.firstName,
            lastName: data.lastName,
            hashPassword: await Hashing(userName),
            emailAddress: "",
            isActive: true,
            hasAccess: true,
            userName,
            schoolId: school.id,
            dob: format(new Date(data.dateOfBirth!), "yyyy-MM-dd"),
            role: UserRole.Student,
        };
        // Handed to step 2 (ClassDialog), which creates the account.
        localData.save("th_student", payload);
        setClassDialogOpen(true);
    };

    const addAnother = () => {
        reset();
        setRegistered(null);
    };

    const copy = async (text: string) => {
        try {
            await navigator.clipboard.writeText(text);
            toast.success("Copied");
        } catch {
            toast.error("Couldn't copy — select and copy it manually");
        }
    };

    return (
        <div className="font-poppins pb-6">
            <WorkspacePageHeader
                eyebrow="Users"
                title="Register a student"
                description="Add the student's details, then choose their class and subjects."
                icon={UserPlus}
                back={{ to: "/admin/registration/student", label: "Students" }}
            />

            <Steps step={registered ? 3 : classDialogOpen ? 2 : 1} />

            {registered ? (
                <motion.section initial={{ opacity: 0, y: 8 }} animate={{ opacity: 1, y: 0 }} className="tc-card mx-auto max-w-xl p-6 text-center sm:p-8">
                    <motion.span
                        initial={{ scale: 0.6, opacity: 0 }}
                        animate={{ scale: 1, opacity: 1 }}
                        transition={{ type: "spring", stiffness: 380, damping: 22 }}
                        className="mx-auto mb-3 flex size-14 items-center justify-center rounded-2xl bg-emerald-50 text-emerald-600"
                    >
                        <Check className="size-7" />
                    </motion.span>
                    <h2 className="tc-display text-xl font-semibold text-[var(--tc-ink)]">{registered.name} is registered</h2>
                    <p className="mt-1 text-[13px] text-[var(--tc-muted)]">
                        Added to <span className="font-semibold text-[var(--tc-ink)]">{registered.className || "their class"}</span>.
                    </p>

                    <div className="mt-5 space-y-2 rounded-2xl border border-[var(--tc-line)] bg-[var(--tc-sunken)] p-4 text-left">
                        <p className="tc-eyebrow flex items-center gap-1.5">
                            <KeyRound className="size-3.5" /> Sign-in details to share
                        </p>
                        {[
                            { label: "Username", value: registered.username },
                            { label: "First password", value: registered.username },
                        ].map((row) => (
                            <div key={row.label} className="flex items-center justify-between gap-3 rounded-xl bg-[var(--tc-surface)] px-3 py-2">
                                <div className="min-w-0">
                                    <p className="text-[11px] text-[var(--tc-subtle)]">{row.label}</p>
                                    <p className="truncate font-mono text-[13.5px] font-semibold text-[var(--tc-ink)]">{row.value}</p>
                                </div>
                                <button type="button" onClick={() => copy(row.value)} aria-label={`Copy ${row.label.toLowerCase()}`} className={cn(tcBtn.ghost, tcBtn.sm)}>
                                    <Copy /> Copy
                                </button>
                            </div>
                        ))}
                        <p className="text-[11.5px] text-[var(--tc-subtle)]">The first password is the same as the username. Ask the student to change it after signing in.</p>
                    </div>

                    <div className="mt-5 flex flex-col gap-2 sm:flex-row">
                        <button type="button" onClick={addAnother} className={cn(tcBtn.secondary, "flex-1")}>
                            <Plus /> Add another student
                        </button>
                        <button type="button" onClick={() => navigate("/admin/registration/student")} className={cn(tcBtn.primary, "flex-1")}>
                            <UsersRound /> View all students
                        </button>
                    </div>
                    <p className="mt-3 text-[11.5px] text-[var(--tc-subtle)]">
                        To record a guardian, open the student from <Link to="/admin/registration/student" className="font-semibold text-[var(--tc-brand)] hover:underline">Students</Link> and choose Edit.
                    </p>
                </motion.section>
            ) : (
                <div className="grid gap-4 lg:grid-cols-[minmax(0,1fr)_300px] lg:items-start">
                    <form onSubmit={handleSubmit(handleRegister)} className="tc-card space-y-5 p-5 sm:p-6" noValidate>
                        {errorMsg && (
                            <div role="alert" className="flex items-start gap-2 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-[12.5px] text-rose-700">
                                <Info className="mt-0.5 size-4 shrink-0" />
                                <span>{errorMsg}</span>
                            </div>
                        )}

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="First name" required error={errors.firstName?.message}>
                                <input {...register("firstName")} placeholder="e.g. Amaka" autoComplete="off" aria-invalid={!!errors.firstName} className={cn(tcInput, errors.firstName && "border-rose-300")} />
                            </Field>
                            <Field label="Last name" required error={errors.lastName?.message}>
                                <input {...register("lastName")} placeholder="e.g. Okafor" autoComplete="off" aria-invalid={!!errors.lastName} className={cn(tcInput, errors.lastName && "border-rose-300")} />
                            </Field>
                        </div>

                        <div className="grid gap-4 sm:grid-cols-2">
                            <Field label="Username" hint="Created from the name — also their first password.">
                                <input readOnly placeholder="firstname.lastname" {...register("username")} className={cn(tcInput, "bg-[var(--tc-sunken)] font-mono")} />
                            </Field>

                            <Controller
                                name="dateOfBirth"
                                control={control}
                                render={({ field }) => (
                                    <Field label="Date of birth" required error={errors.dateOfBirth?.message}>
                                        <Popover>
                                            <PopoverTrigger asChild>
                                                <button
                                                    type="button"
                                                    aria-invalid={!!errors.dateOfBirth}
                                                    className={cn(tcInput, "flex items-center gap-2 text-left", !field.value && "text-[var(--tc-subtle)]", errors.dateOfBirth && "border-rose-300")}
                                                >
                                                    <CalendarIcon className="size-4 shrink-0 text-[var(--tc-subtle)]" />
                                                    {field.value ? format(new Date(field.value), "dd MMM yyyy") : "Select date of birth"}
                                                </button>
                                            </PopoverTrigger>
                                            <PopoverContent className="w-auto rounded-xl p-0" align="start">
                                                <Calendar
                                                    mode="single"
                                                    selected={field.value}
                                                    onSelect={field.onChange}
                                                    initialFocus
                                                    captionLayout="dropdown"
                                                    fromYear={1990}
                                                    toYear={new Date().getFullYear()}
                                                />
                                            </PopoverContent>
                                        </Popover>
                                    </Field>
                                )}
                            />
                        </div>

                        <div className="flex flex-col-reverse gap-3 border-t border-[var(--tc-line)] pt-5 sm:flex-row sm:items-center sm:justify-between">
                            <p className="flex items-center gap-1.5 text-[12px] text-[var(--tc-subtle)]">
                                <Info className="size-3.5 shrink-0" /> You can register several students one after another.
                            </p>
                            <button type="submit" className={tcBtn.primary}>
                                Continue to class & subjects <ArrowRight />
                            </button>
                        </div>
                    </form>

                    {/* Live preview */}
                    <aside className="tc-card p-5 lg:sticky lg:top-20" aria-label="Account preview">
                        <p className="tc-eyebrow mb-3">Account preview</p>
                        <div className="flex items-center gap-3">
                            <span className="flex size-12 items-center justify-center rounded-full bg-[var(--tc-brand)] text-sm font-bold text-white">
                                {(firstName?.[0] ?? "").toUpperCase()}
                                {(lastName?.[0] ?? "").toUpperCase() || (firstName ? "" : "?")}
                            </span>
                            <div className="min-w-0">
                                <p className="truncate text-[14px] font-semibold text-[var(--tc-ink)]">{studentName || "New student"}</p>
                                <p className="truncate font-mono text-[12px] text-[var(--tc-subtle)]">@{username !== "." ? username : "firstname.lastname"}</p>
                            </div>
                        </div>
                        <dl className="mt-4 space-y-2 text-[12.5px]">
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--tc-subtle)]">Date of birth</dt>
                                <dd className="font-medium text-[var(--tc-ink)]">{dob ? format(new Date(dob), "dd MMM yyyy") : "—"}</dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--tc-subtle)]">School</dt>
                                <dd className="truncate font-medium text-[var(--tc-ink)]">{school?.schoolName ?? "—"}</dd>
                            </div>
                            <div className="flex justify-between gap-2">
                                <dt className="text-[var(--tc-subtle)]">Class</dt>
                                <dd className="font-medium text-[var(--tc-ink)]">Chosen next</dd>
                            </div>
                        </dl>
                    </aside>
                </div>
            )}

            <ClassDialog
                open={classDialogOpen}
                onOpenChange={setClassDialogOpen}
                studentName={studentName}
                studentUsername={username}
                studentDob={dob ? format(new Date(dob), "dd MMM yyyy") : "—"}
                onSave={(payload, info) => {
                    setRegistered({ name: studentName, username: payload.userName, className: info.className });
                    toast.success(`${studentName} registered`);
                }}
            />
        </div>
    );
};

export default Enrollment;
