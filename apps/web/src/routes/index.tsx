
import Auth from '@/pages/auth';
import NotFound from '@/component/not-found';
import { createBrowserRouter, Navigate } from 'react-router-dom';
import ClassRoom from '@/layouts/teacher/class/class-room';
import StudentBoardRoom from '@/layouts/student/board/student-class-room';
import TeacherLiveClassRoom from '@/layouts/teacher/live-class/live-class-room';
import StudentLiveClassRoom from '@/layouts/student/live-class/student-live-class-room';
import TeacherLiveClassIndex from '@/pages/teacher/live-class';
import CreateLiveClass from '@/pages/teacher/live-class/create';
import LiveClassEndSummary from '@/pages/teacher/live-class/end-summary';
import Replay from '@/component/reply';
import { Provider } from 'react-redux';
import { store } from '@/store';
import { ErrorBoundary } from '@/component/ErrorBoundary';
import AdminLayout from '@/layouts/admin/admin-layout';
import AdminDashboard from '@/pages/admin/dashboard';
import TeacherLayout from '@/layouts/teacher/class/dashboard';
import TeacherDashboard from '@/pages/teacher/dashboard';
import RecordedLayout from '@/layouts/teacher/class/recorded/recorded';
import RecordedMain from '@/pages/teacher/recorded/recorded-main';
import Selectclass from '@/pages/teacher/recorded/select-class';
import Scheduleclass from '@/pages/teacher/recorded/schedule-class';
import SubmissionPortal from '@/pages/teacher/recorded/submission-portal';
import ApprovalStatus from '@/pages/teacher/recorded/approval-status';
import ApprovalStatusId from '@/pages/teacher/recorded/approval-status-Id';
import ResumeClass from '@/pages/teacher/component/resume-class';
import ClassInfo from '@/pages/teacher/component/class-info';
import StudenLayout from '@/pages/admin/registration/student/layout';
import CreateParentPage from '@/pages/admin/registration/parent/create-parent';
import SearchParentsPage from '@/pages/admin/registration/parent/search-parents';
import AttachStudentPage from '@/pages/admin/registration/parent/attach-student';
import Student from '@/pages/admin/registration/student/student';
import Enrollment from '@/pages/admin/registration/student/enrollment';
import EditStudent from '@/pages/admin/registration/student/edit-student';
// import CourseLayout from '@/pages/admin/registration/course/layout';
import CoursesMain from '@/pages/admin/registration/course/main';
import Teacherlayout from '@/pages/admin/registration/teacher/layout';
import TeacherMain from '@/pages/admin/registration/teacher/main';
import SubjectTeacher from '@/pages/admin/registration/teacher/subject-teacher';
import HeadTeacher from '@/pages/admin/registration/teacher/head-teacher';
import TeacherEditProfile from '@/pages/admin/registration/teacher/edit-profile';
import EmailModal from '@/pages/admin/registration/teacher/email-modal';
import ClassRegistration from '@/pages/admin/registration/course/class/class-registration';
import StudentsLayout from '@/layouts/student';
import ParentLayout from '@/layouts/parent';
import ParentProtectedRoute from '@/component/protected-routes/parent-routes';
import ParentDashboard from '@/pages/parent/dashboard';
import ParentAttendance from '@/pages/parent/attendance';
import ParentQuickAssessment from '@/pages/parent/quick-assessment';
import ParentPracticeQuizLayout from '@/pages/parent/practice-quiz/layout';
import ParentPracticeQuizCreate from '@/pages/parent/practice-quiz';
import ParentPracticeQuizList from '@/pages/parent/practice-quiz/quizzes';
import ParentPracticeQuizReview from '@/pages/parent/practice-quiz/review';
import ParentPracticeQuizTaught from '@/pages/parent/practice-quiz/taught';
import StudentParentQuizLayout from '@/pages/student/parent-quiz/layout';
import StudentParentQuizList from '@/pages/student/parent-quiz';
import StudentParentQuizAttempt from '@/pages/student/parent-quiz/attempt';
import StudentParentQuizResult from '@/pages/student/parent-quiz/result';
import StudentIndex from '@/pages/student/component/main';
import StudyGroupsIndex from '@/pages/student/study-groups';
import StudyGroupDetailPage from '@/pages/student/study-groups/group-detail';
import SubmitGroupContentPage from '@/pages/student/study-groups/submit-content';
import StudentGroupRecordingViewer from '@/pages/admin/approvals/group-recording-viewer';
import StudentSettings from '@/pages/student/settings';
import ProfileLayout from '@/pages/student/profile/layout';
import Profile from '@/pages/student/profile/profile';
import ClassIndex from '@/pages/student/class';
import ClassLayout from '@/pages/student/class/layout';
import ClassRoomlayout from '@/pages/student/class-room/layout';
import CreateclassRoom from '@/pages/student/class-room/create-class-room';
import ClassQuiz from '@/pages/student/class-room/quiz';
import ClassAssessment from '@/pages/student/class-room/assessment';
import ClassSubject from '@/pages/student/class-room/subject';
import WatchClass from '@/pages/student/class/watch-class';
import StudentReplay from '@/pages/student/class/student-replay';
import StudentQuizzes from '@/pages/student/quizzes';
import StudentQuizPage from '@/pages/student/quiz';
import StudentAssessmentList from '@/pages/student/assessment';
import StudentAssessmentDetail from '@/pages/student/assessment/detail';
import StudentAssessmentAttempt from '@/pages/student/assessment/attempt';
import StudentAssessmentResult from '@/pages/student/assessment/result';
import StudentSubjectScores from '@/pages/student/assessment/subject-scores';
import StudentSubtopicScores from '@/pages/student/assessment/subtopic-scores';
import StudentAssessmentScore from '@/pages/student/assessment/assessment-score';
import Assessment from '@/pages/teacher/component/assessment';
import CreateQuizQuestion from '@/pages/teacher/component/create-quiz';
import TopicQuestionList from '@/pages/teacher/component/topic-question-list';
import SubtopicQuestionList from '@/pages/teacher/component/subtopic-question-list';
import ViewQuestions from '@/pages/teacher/component/view-questions';
// import AssessmentConfig from '@/pages/teacher/component/assessment-config';
import GenerateQuiz from '@/pages/teacher/component/generate-quiz';
import Login from '@/pages/auth/login';
import NewPassword from '@/pages/auth/new-password';
import ForgotPassword from '@/pages/auth/forgot-password';
import ResetPassword from '@/pages/auth/reset-password';
import AdminProtectedRoute from '@/component/protected-routes/admin-routes';
import { PublicRoute } from '@/component/protected-routes/public-route';
import StudentProtectedRoute from '@/component/protected-routes/student-routes';
import UploadScan from '@/pages/teacher/component/upload-scan';
import MyUploads from '@/pages/teacher/component/my-uploads';
import AdminPermissions from '@/pages/admin/admin-permissions';
import AdminSettings from '@/pages/admin/settings';
import AdminRole from '@/pages/admin/registration/admin-role-management/admin-role';
import ViewAllSubject from '@/pages/admin/registration/course/class/view-all-subject';
import RegisterTeacherRole from '@/pages/admin/registration/teacher/assign-role';
import UnlockUser from '@/pages/admin/registration/student/unlock-user';
import RegisterNewSubject from '@/pages/admin/registration/course/class/register-new-subject';
import RegisterNewClass from '@/pages/admin/registration/course/class/register-new-class';
import ClassviewAll from '@/pages/admin/registration/course/class/class-view-all';
import LessonApproval from '@/pages/admin/dashboard/lesson-approval';
import MyLesson from '@/pages/teacher/component/my-lesson';
import SubmitLesson from '@/pages/teacher/component/submit-lesson';
import StartClass from '@/pages/teacher/component/start-class';
import QuizIndex from '@/pages/teacher/quiz';
import QuizDetailView from '@/pages/teacher/quiz/quiz-detail';
import MySyllabus from '@/pages/teacher/Syllabus/my-syllabus';
import CreateSyllabus from '@/pages/teacher/Syllabus/create-syllabus';
import ApprovalsPage from '@/pages/admin/approvals';
import GroupRecordingViewer from '@/pages/admin/approvals/group-recording-viewer';
import TeacherProtectedRoute from '@/component/protected-routes/teacher-routes';
// import IdbViewer from '@/pages/dev/idb-viewer';
import BoardPreview from '@/pages/dev/board-preview';
import DraftLessons from '@/pages/teacher/drafts';
import PendingUploads from '@/pages/teacher/pending-uploads';
import ModulePage from '@/pages/module';
import StudentMyClassroom from '@/pages/student/module';
import MyClassroomPage from '@/pages/teacher/my-classroom';
import ModuleQuiz from '@/pages/teacher/module/quiz';
import ModuleQuizGrading from '@/pages/teacher/module/quiz-grading';
import ModuleAssessment from '@/pages/teacher/module/assessment';
import ModuleSubject from '@/pages/teacher/module/subject';
import ModuleClassroomSubjects from '@/pages/teacher/module/classroom-subjects';
import ModuleAttendance from '@/pages/teacher/module/attendance';
import QuestionBankScan from '@/pages/teacher/question-bank';
import AssessmentSettings from '@/pages/teacher/assessment-settings';
import AssignAssessmentToStudent from '@/pages/teacher/assessment/assign-student';
import ManageAssessments from '@/pages/teacher/assessment/manage';
import PendingGrading from '@/pages/teacher/assessment/pending-grading';
import ExamFocus from '@/pages/teacher/assessment/exam-focus';
import AdminAnalytics from '@/pages/admin/dashboard/analytics-page';
import ReportCardSettingsPage from '@/pages/reports/settings';
import ReportCardSubjectScoresPage from '@/pages/reports/subject-scores';
import ReportCardClassCardsPage from '@/pages/reports/class-cards';
import ReportCardEditorPage from '@/pages/reports/card-editor';
import ReportCardApprovalsPage from '@/pages/reports/approvals';
import ReportCardPrintPage from '@/pages/reports/print/card-print';
import ReportCardClassPrintPage from '@/pages/reports/print/class-print';
import VerifyReportCardPage from '@/pages/verify/report-card';
import StudentReportCardsPage from '@/pages/student/report-cards';
import ParentReportCardsPage from '@/pages/parent/report-cards';
import TeacherAnalytics from '@/pages/teacher/dashboard/analytics-page';
import Attendance from '@/pages/teacher/attendance';
import GradesProgress from '@/pages/student/component/grades-progress';
import CourseIndex from '@/pages/student/courses';
import Course from '@/pages/student/courses/component/course';
import SubjectList from '@/pages/student/courses/component/subject-list';
import AssessmentByClass from '@/pages/admin/assessment/by-class';
import AssessmentBySubject from '@/pages/admin/assessment/by-subject';
import AssessmentByStudent from '@/pages/admin/assessment/by-student';
import QuizByClass from '@/pages/admin/quiz/by-class';
import QuizBySubject from '@/pages/admin/quiz/by-subject';
import QuizByStudent from '@/pages/admin/quiz/by-student';
import AttendanceAnalytics from '@/pages/admin/attendance-analytics';
import UploadSchoolLogoPage from '@/component/upload-school-logo-page';
import OfflineStudentPage from '@/pages/offline/student';
import { CalendarProtectedRoute, CalendarSetupProtectedRoute } from '@/component/protected-routes/calendar-routes';
import CalendarLayout from '@/pages/calendar/layout';
import CalendarPage from '@/pages/calendar';
import CalendarSetupWizard from '@/pages/calendar/setup';

const router = createBrowserRouter([
    {
        path: '/',
        element: <Navigate to="/auth" replace />,
    },
    {
        path: '/auth',
        element: (
            <ErrorBoundary fallbackMessage="Authentication page error">
                <PublicRoute>
                    <Auth />
                </PublicRoute>
            </ErrorBoundary>
        ),
        children: [
            {
                index: true,
                element: <Login />,
            },
            {
                path: 'new-password',
                element: <ErrorBoundary fallbackMessage="Password reset error">
                    <NewPassword />
                </ErrorBoundary>

            },
            {
                path: 'login',
                element: <ErrorBoundary fallbackMessage="Login error">
                    <Login />
                </ErrorBoundary>,
            },
            {
                path: 'forgot-password',
                element: <ErrorBoundary fallbackMessage="Forgot password error">
                    <ForgotPassword />
                </ErrorBoundary>,
            }
        ]
    },
    {
        // Top-level, not under /auth — the emailed reset link
        // (https://{tenant}.bluetsch.com/reset-password?token=...) resolves
        // the user/school from the token alone, no tenant subdomain context
        // or PublicRoute auth-redirect logic needed.
        path: '/reset-password',
        element: <ErrorBoundary fallbackMessage="Reset password error">
            <ResetPassword />
        </ErrorBoundary>,
    },
    {
        path: '/replay',
        element: <ErrorBoundary fallbackMessage="Replay page error" >
            <Provider store={store}><Replay /></Provider>
        </ErrorBoundary>
    },
    {
        // Public, no route guard — the destination of the QR code printed on
        // every report card. A stranger scanning with their own camera has no
        // session and must never be bounced to a login page.
        path: '/verify/report-card/:cardId',
        element: <ErrorBoundary fallbackMessage="Verification page error">
            <VerifyReportCardPage />
        </ErrorBoundary>
    },

    {
        path: "*",
        element: <NotFound />,
    },
    {
        path: "teacher/board",
        element: <ErrorBoundary fallbackMessage="Whiteboard error">
            <TeacherProtectedRoute><ClassRoom /></TeacherProtectedRoute>
        </ErrorBoundary>
    },
    {
        path: "teacher/live-class/room/:id",
        element: <ErrorBoundary fallbackMessage="Live class error">
            <Provider store={store}>
                <TeacherProtectedRoute><TeacherLiveClassRoom /></TeacherProtectedRoute>
            </Provider>
        </ErrorBoundary>
    },
    {
        // Dedicated student board shell (layouts/student/board) — shares the
        // canvas/toolbar/recording engine with the teacher's board (Class has
        // no teacher-vs-student behavior of its own) but has its own app bar,
        // bottom controls, and end-of-recording upload flow pointed at the
        // group-content endpoints instead of the teacher's live-session ones.
        path: "student/board",
        element: <ErrorBoundary fallbackMessage="Whiteboard error">
            <StudentProtectedRoute><StudentBoardRoom /></StudentProtectedRoute>
        </ErrorBoundary>
    },
    {
        path: "student/live-class",
        element: <ErrorBoundary fallbackMessage="Live class error">
            <Provider store={store}>
                <StudentProtectedRoute><StudentLiveClassRoom /></StudentProtectedRoute>
            </Provider>
        </ErrorBoundary>
    },

    {
        // Read-only school calendar for every signed-in role. Student, parent
        // and teacher navs link here; `/admin/calendar` (with setup) stays
        // under the admin shell.
        path: "calendar",
        element: <ErrorBoundary fallbackMessage="Calendar page error">
            <Provider store={store}>
                <CalendarProtectedRoute>
                    <CalendarLayout />
                </CalendarProtectedRoute>
            </Provider>
        </ErrorBoundary>,
        children: [{ index: true, element: <CalendarPage /> }],
    },

    // ── Dev routes (no auth) ─────────────────────────────────────────────────
    {
        path: "/dev/board-preview",
        element: <BoardPreview />,
    },
    // {
    //     path: "/dev/lesson-approval",
    //     element: <LessonApproval />,
    // },
    // {
    //     path: "/dev/submit-lesson",
    //     element: <SubmitLesson />,
    // },
    // {
    //     path: "/dev/start-class",
    //     element: <StartClass />,
    // },
    // {
    //     path: "/dev/idb",
    //     element: <IdbViewer />,
    // },

    //  admin route
    {
        path: '/admin',
        element: <ErrorBoundary fallbackMessage="Admin page error" >
            <AdminProtectedRoute>
                <AdminLayout />
            </AdminProtectedRoute>
        </ErrorBoundary>,
        children: [
            {
                index: true,
                element: <AdminDashboard />
            },
            {
                path: "registration",
                children: [
                    {
                        path: "student",
                        element: <StudenLayout />,
                        children: [
                            {
                                index: true,
                                element: <Student />,
                            },
                            {
                                path: 'new',
                                element: <Navigate to="/admin/registration/student/enrollment" replace />,
                            },
                            {
                                path: "enrollment",
                                element: <Enrollment />,
                            },
                            {
                                path: "unlock-user",
                                element: <UnlockUser />,
                            },
                            {
                                path: "all",
                                element: <Navigate to="/admin/registration/student" replace />,
                            },
                            {
                                path: "edit",
                                element: <EditStudent />,
                            },
                            {
                                path: ":studentId/edit",
                                element: <EditStudent />,
                            },
                        ],
                    },
                    {
                        path: 'analytics',
                        element: <AdminAnalytics />
                    },
                    {
                        path: "courses",
                        element: <CoursesMain />,
                    },
                    {
                        path: "courses/new",
                        element: <RegisterNewSubject />,
                    },
                    {
                        path: "courses/view-all-subject",
                        element: <ViewAllSubject />,
                    },
                    { path: "class", element: <ClassRegistration /> },
                    { path: "class/new", element: <RegisterNewClass /> },
                    { path: "class/view-all", element: <ClassviewAll /> },
                    { path: "parent", element: <CreateParentPage /> },
                    { path: "parent/search", element: <SearchParentsPage /> },
                    { path: "parent/attach", element: <AttachStudentPage /> },
                    {
                        path: "teacher",
                        element: <Teacherlayout />,
                        children: [
                            { index: true, element: <TeacherMain /> },
                            { path: "teacher", element: <SubjectTeacher /> },
                            { path: "class-teacher", element: <SubjectTeacher /> },
                            { path: "admin-user", element: <SubjectTeacher /> },
                            { path: "head-teacher", element: <HeadTeacher /> },
                            { path: ":rolePath/edit", element: <TeacherEditProfile /> },
                            { path: "admin", element: <AdminRole /> },
                            {
                                path: "email-verification",
                                element: <EmailModal />,
                            },
                            {
                                path: "assign-role",
                                element: <RegisterTeacherRole />,
                            },
                        ],
                    },
                ],

            },
            {
                path: 'module',
                element: <ModulePage />,
            },
            {
                path: 'school-branding',
                element: <UploadSchoolLogoPage />
            },
            {
                path: 'admin-permissions',
                element: <AdminPermissions />
            },
            {
                path: 'settings',
                element: <AdminSettings />
            },
            {
                path: 'lesson-approval',
                element: <LessonApproval />
            },
            {
                path: 'approvals',
                element: <ApprovalsPage />
            },
            {
                path: 'approvals/recording/:groupId/:contentId',
                element: <GroupRecordingViewer />
            },
            {
                path: 'analytics',
                element: <AdminAnalytics />
            },
            {
                path: 'attendance-analytics',
                element: <AttendanceAnalytics />
            },
                {
        // Top-level and role-agnostic — every signed-in role (Student, Parent,
        // SubjectTeacher, ClassTeacher, HeadTeacher, Administrator,
        // SuperAdministrator) can read the school calendar at the same URL,
        // reached via a "Calendar" nav item in each role's own sidebar.
        path: 'calendar',
        element: <ErrorBoundary fallbackMessage="Calendar page error">
            <Provider store={store}>
                <CalendarProtectedRoute>
                    <CalendarLayout />
                </CalendarProtectedRoute>
            </Provider>
        </ErrorBoundary>,
        children: [
            { index: true, element: <CalendarPage /> },
            {
                path: 'setup',
                element: <CalendarSetupProtectedRoute><CalendarSetupWizard /></CalendarSetupProtectedRoute>,
            },
        ],
    },
            {
                path: 'assessment',
                children: [
                    {
                        path: 'class',
                        element: <AssessmentByClass />,
                    },
                    {
                        path: 'subject',
                        element: <AssessmentBySubject />,
                    },
                    {
                        path: 'student',
                        element: <AssessmentByStudent />,
                    },
                    {
                        // Reuses the teacher-side question browse component —
                        // it already branches on isAdmin (loads all classrooms,
                        // shows the admin-only filter/badge) rather than being
                        // a separate admin-specific copy.
                        path: 'question-bank',
                        element: <ViewQuestions />,
                    },
                    {
                        // Same reuse pattern — CreateQuizQuestion already has
                        // isAdmin-aware branching (Admin Context panel) and
                        // the "Mark as admin-only" toggle only renders for admins.
                        path: 'create-question',
                        element: <CreateQuizQuestion />,
                    },
                    {
                        // UploadScan's "Mark as admin-only" checkbox is also
                        // isAdmin-gated.
                        path: 'upload-scan',
                        element: <UploadScan />,
                    },
                    {
                        // MyUploads' "Mark all as admin-only" batch toggle is
                        // also isAdmin-gated.
                        path: 'my-uploads',
                        element: <MyUploads />,
                    },
                    {
                        // GenerateQuiz only ever uses navigate(-1) for back
                        // navigation — safe to reuse with no fixes needed.
                        path: 'generate-quiz',
                        element: <GenerateQuiz />,
                    },
                    {
                        // AssessmentSettings already had isAdmin-aware data
                        // loading built in; its one cross-link to assign-student
                        // is now role-aware too.
                        path: 'config',
                        element: <AssessmentSettings />,
                    },
                    {
                        path: 'assign-student',
                        element: <AssignAssessmentToStudent />,
                    },
                    {
                        // ManageAssessments' cross-links to config/assign-student
                        // are now role-aware via its new basePath.
                        path: 'manage',
                        element: <ManageAssessments />,
                    },
                    {
                        // Only ever uses navigate(-1) — safe to reuse as-is.
                        path: 'pending-grading',
                        element: <PendingGrading />,
                    },
                    {
                        // Only ever uses navigate(-1) — safe to reuse as-is.
                        path: 'exam-focus',
                        element: <ExamFocus />,
                    },
                ],
            },
            {
                path: 'quiz',
                children: [
                    {
                        // Mirrors the teacher /quiz index route. QuizIndex now
                        // fetches its subject list school-wide via
                        // schoolService.getAllSubject() when isAdmin, instead
                        // of the teacher-only roleData.classrooms it otherwise
                        // derives from.
                        index: true,
                        element: <QuizIndex />,
                    },
                    {
                        path: ':quizCode',
                        element: <QuizDetailView />,
                    },
                    {
                        path: 'class',
                        element: <QuizByClass />,
                    },
                    {
                        path: 'subject',
                        element: <QuizBySubject />,
                    },
                    {
                        path: 'student',
                        element: <QuizByStudent />,
                    },
                ],
            },
            {
                path: 'reports',
                children: [
                    { path: 'settings', element: <ReportCardSettingsPage /> },
                    { path: 'subject-scores', element: <ReportCardSubjectScoresPage /> },
                    { path: 'class-cards', element: <ReportCardClassCardsPage /> },
                    { path: 'class-cards/:cardId', element: <ReportCardEditorPage /> },
                    { path: 'class-cards/:cardId/print', element: <ReportCardPrintPage /> },
                    { path: 'class-print', element: <ReportCardClassPrintPage /> },
                    { path: 'approvals', element: <ReportCardApprovalsPage /> },
                ],
            },
        ]
    },

    //  teacher route
    {
        path: '/teacher',
        element:
            <ErrorBoundary fallbackMessage="Teacher page error" >
                <TeacherProtectedRoute>
                    <TeacherLayout />
                </TeacherProtectedRoute>
            </ErrorBoundary>,
        children: [
            {
                index: true,
                element: <TeacherDashboard />
            },
            { path: "module", element: <MyClassroomPage /> },
            { path: "module/quiz", element: <ModuleQuiz /> },
            { path: "module/quiz-grading", element: <ModuleQuizGrading /> },
            { path: "module/assessment", element: <ModuleAssessment /> },
            { path: "module/subject", element: <ModuleSubject /> },
            { path: "module/classroom-subjects", element: <ModuleClassroomSubjects /> },
            { path: "module/attendance", element: <ModuleAttendance /> },
            { path: "resume-class", element: <ResumeClass /> },
            { path: "class-info", element: <ClassInfo /> },
            { path: "assessment", element: <Assessment /> },
            { path: "assessment/view-questions", element: <ViewQuestions /> },
            { path: "my-lessons", element: <MyLesson /> },
            { path: "submit-lesson", element: <SubmitLesson /> },
            { path: "start-class", element: <StartClass /> },
            { path: "live-class", element: <TeacherLiveClassIndex /> },
            { path: "live-class/new", element: <CreateLiveClass /> },
            { path: "live-class/:id/end", element: <LiveClassEndSummary /> },
            { path: "assessment/createQuiz", element: <CreateQuizQuestion /> },
            { path: "assessment/questionlist", element: <TopicQuestionList /> },
            { path: "assessment/questionlist/subtopic", element: <SubtopicQuestionList /> },
            { path: "assessment/generate-quiz", element: <GenerateQuiz /> },
            { path: "assessment/upload-scan", element: <UploadScan /> },
            // The old review screen was sample data only; real review/confirm lives in My Uploads.
            { path: "assessment/review", element: <Navigate to="/teacher/assessments/My-Uploads" replace /> },
            { path: "assessments/My-Uploads", element: <MyUploads /> },
            {
                path: 'recorded-class',
                element: <RecordedLayout />,
                children: [
                    { index: true, element: <RecordedMain /> },
                    { path: "select-class", element: <Selectclass /> },
                    { path: "schedule-class", element: <Scheduleclass /> },
                    { path: "class-submission-portal", element: <SubmissionPortal /> },
                    { path: "classes/approval-status", element: <ApprovalStatus /> },
                    { path: "classes/approval-status/:id", element: <ApprovalStatusId /> },
                ]
            },
            { path: "quiz", element: <QuizIndex /> },
            { path: "quiz/:quizCode", element: <QuizDetailView /> },
            { path: "syllabus", element: <MySyllabus /> },
            { path: "syllabus/create", element: <CreateSyllabus /> },
            { path: "drafts", element: <DraftLessons /> },
            { path: "pending-uploads", element: <PendingUploads /> },
            { path: "question-bank", element: <QuestionBankScan /> },
            { path: "assessment/config", element: <AssessmentSettings /> },
            { path: "assessment/assign-student", element: <AssignAssessmentToStudent /> },
            { path: "assessment/manage", element: <ManageAssessments /> },
            { path: "assessment/pending-grading", element: <PendingGrading /> },
            { path: "assessment/exam-focus", element: <ExamFocus /> },
            { path: "approvals", element: <ApprovalsPage /> },
            { path: "approvals/recording/:groupId/:contentId", element: <GroupRecordingViewer /> },
            { path: "create-syllabus", element: <CreateSyllabus /> },
            { path: "analytics", element: <TeacherAnalytics /> },
            { path: "attendance", element: <Attendance /> },
            {
                path: "reports",
                children: [
                    { path: "subject-scores", element: <ReportCardSubjectScoresPage /> },
                    { path: "class-cards", element: <ReportCardClassCardsPage /> },
                    { path: "class-cards/:cardId", element: <ReportCardEditorPage /> },
                    { path: "class-cards/:cardId/print", element: <ReportCardPrintPage /> },
                    { path: "class-print", element: <ReportCardClassPrintPage /> },
                    { path: "approvals", element: <ReportCardApprovalsPage /> },
                ],
            },
        ]
    },

    // parent route

    {
        path: "/parent",
        element: <ParentProtectedRoute><ParentLayout /></ParentProtectedRoute>,
        children: [
            { index: true, element: <ParentDashboard /> },
            { path: "attendance", element: <ParentAttendance /> },
            { path: "assessment", element: <ParentQuickAssessment /> },
            { path: "report-cards", element: <ParentReportCardsPage /> },
            { path: "report-cards/:cardId/print", element: <ReportCardPrintPage /> },
            {
                path: "practice-quiz",
                element: <ParentPracticeQuizLayout />,
                children: [
                    { index: true, element: <ParentPracticeQuizCreate /> },
                    { path: "quizzes", element: <ParentPracticeQuizList /> },
                    { path: "taught", element: <ParentPracticeQuizTaught /> },
                    { path: ":quizId", element: <ParentPracticeQuizReview /> },
                ],
            },
        ],
    },

    // student route

    {
        path: "/student",
        element: <ErrorBoundary fallbackMessage="Student page error" >
            <StudentProtectedRoute>
                <StudentsLayout />
            </StudentProtectedRoute>
        </ErrorBoundary>,
        children: [
            { index: true, element: <StudentIndex /> },
            {
                path: "recorded-class",
                element: <ClassIndex />,
                children: [{ index: true, element: <ClassLayout /> }],
            },
            {
                path: "profile",
                element: <ProfileLayout />,
                children: [{ index: true, element: <Profile /> }],
            },
            {
                path: "class-room",
                element: <ClassRoomlayout />,
                children: [
                    // The old subject-card list is superseded by My Classroom (/student/module).
                    { index: true, element: <Navigate to="/student/module" replace /> },
                    { path: "create", element: <CreateclassRoom /> },
                    { path: "quiz", element: <ClassQuiz /> },
                    { path: "assessment", element: <ClassAssessment /> },
                    { path: "subject", element: <ClassSubject /> },
                ],
            },
            { path: "module", element: <StudentMyClassroom /> },
            { path: "Settings", element: <StudentSettings /> },
            { path: "report-cards", element: <StudentReportCardsPage /> },
            { path: "report-cards/:cardId/print", element: <ReportCardPrintPage /> },
            { path: "recorded-class/:classId/watch", element: <WatchClass /> },
            { path: "recorded-class/:classId/replay", element: <StudentReplay /> },
            { path: "quiz/:quizCode", element: <StudentQuizPage /> },
            { path: "Quizzes", element: <StudentQuizzes /> },
            {
                path: "parent-quiz",
                element: <StudentParentQuizLayout />,
                children: [
                    { index: true, element: <StudentParentQuizList /> },
                    { path: ":quizId", element: <StudentParentQuizAttempt /> },
                    { path: ":quizId/result", element: <StudentParentQuizResult /> },
                ],
            },
            { path: "Grades-Progress", element: <GradesProgress /> },
            {
                path: "assessment",
                children: [
                    { index: true, element: <StudentAssessmentList /> },
                    { path: ":assessmentId", element: <StudentAssessmentDetail /> },
                    { path: ":assessmentId/attempt/:attemptId", element: <StudentAssessmentAttempt /> },
                    { path: ":assessmentId/result/:attemptId", element: <StudentAssessmentResult /> },
                    { path: "subject-scores", element: <StudentSubjectScores /> },
                    { path: "subtopic-scores", element: <StudentSubtopicScores /> },
                    { path: "assessment-score", element: <StudentAssessmentScore /> },
                ],
            },

            {
                path: 'my-course',
                element: <CourseIndex />,
                children: [
                    {
                        index: true,
                        element: <Course />
                    },
                    {
                        path: ':subjectId',
                        element: <SubjectList />
                    }
                ]
            },
            {
                path: "study-groups",
                children: [
                    { index: true, element: <StudyGroupsIndex /> },
                    { path: ':groupId', element: <StudyGroupDetailPage /> },
                    { path: ':groupId/content/new', element: <SubmitGroupContentPage /> },
                    { path: ':groupId/recording/:contentId', element: <StudentGroupRecordingViewer /> },
                ]
            }

        ],
    },



    /// offline Routes
    {
        path: "/offline/student",
        element: <OfflineStudentPage/>
    }
])


export default router



