import { lazy, Suspense } from "react";
import { BrowserRouter, Route, Routes } from "react-router-dom";

import { AuthProvider } from "./context/AuthContext";
import { ApplicantAuthProvider } from "./context/ApplicantAuthContext";
import ProtectedRoute from "./components/ProtectedRoute";
import ApplicantRoute from "./components/ApplicantRoute";
import ErrorBoundary from "./components/ErrorBoundary";
import PageLoader from "./components/PageLoader";

import AdminLayout from "./layouts/AdminLayout";

// Public student pages stay in the main bundle: students open them first,
// usually on a phone.
import PortalPage from "./pages/PortalPage";
import LandingPage from "./pages/LandingPage";
import DivisionPage from "./pages/DivisionPage";
import LoginPage from "./pages/LoginPage";
import NotFoundPage from "./pages/NotFoundPage";

// Kept as a normal import: the file name contains a space.
import EvaluationPeriodsPage from "./pages/admin/EvaluationPeriodsPage";

// Everything behind a login is loaded on demand.
const DashboardPage = lazy(() => import("./pages/DashboardPage"));
const TeachersPage = lazy(() => import("./pages/admin/TeachersPage"));
const TeacherProfilePage = lazy(() => import("./pages/admin/TeacherProfilePage"));
const StudentsPage = lazy(() => import("./pages/admin/StudentsPage"));
const QuestionnairePage = lazy(() => import("./pages/admin/QuestionnairePage"));
const EvaluationResultsPage = lazy(() => import("./pages/admin/EvaluationResultsPage"));
const EvaluationReportPage = lazy(() => import("./pages/admin/EvaluationReportPage"));
const InstitutionalReportsPage = lazy(() => import("./pages/admin/InstitutionalReportsPage"));
const SuggestionsPage = lazy(() => import("./pages/admin/SuggestionsPage"));
const ProfileSettingsPage = lazy(() => import("./pages/admin/ProfileSettingsPage"));

const AdmissionsPage = lazy(() => import("./pages/admin/AdmissionsPage"));
const AdmissionReviewPage = lazy(() => import("./pages/admin/AdmissionReviewPage"));
const AdmissionSettingsPage = lazy(() => import("./pages/admin/AdmissionSettingsPage"));
const ExamSchedulesPage = lazy(() => import("./pages/admin/ExamSchedulesPage"));

// Applicant (admission) pages
const AdmissionLandingPage = lazy(() => import("./pages/admission/AdmissionLandingPage"));
const ApplicantPortalPage = lazy(() => import("./pages/admission/ApplicantPortalPage"));
const ApplicationPage = lazy(() => import("./pages/admission/ApplicationPage"));
const ApplicantRegisterPage = lazy(() =>
  import("./pages/admission/ApplicantAuthPages").then((m) => ({ default: m.ApplicantRegisterPage }))
);
const ApplicantLoginPage = lazy(() =>
  import("./pages/admission/ApplicantAuthPages").then((m) => ({ default: m.ApplicantLoginPage }))
);
const VerifyEmailPage = lazy(() =>
  import("./pages/admission/ApplicantAuthPages").then((m) => ({ default: m.VerifyEmailPage }))
);
const ForgotPasswordPage = lazy(() =>
  import("./pages/admission/ApplicantAuthPages").then((m) => ({ default: m.ForgotPasswordPage }))
);
const ResetPasswordPage = lazy(() =>
  import("./pages/admission/ApplicantAuthPages").then((m) => ({ default: m.ResetPasswordPage }))
);

const MessagesPage = lazy(() => import("./pages/admin/MessagesPage"));
const ApplicantMessagesPage = lazy(() => import("./pages/admission/ApplicantMessagesPage"));
const AcademicsPage = lazy(() => import("./pages/admin/AcademicsPage"));

function AppRoutes() {
  return (
    <Suspense fallback={<PageLoader />}>
      <Routes>
        {/* Portal: choose to evaluate a teacher or apply for admission */}
        <Route path="/" element={<PortalPage />} />

        {/* Public student pages */}
        <Route path="/evaluate" element={<LandingPage />} />

        <Route
          path="/college"
          element={<DivisionPage division="college" />}
        />

        <Route
          path="/basic-ed"
          element={<DivisionPage division="basic-ed" />}
        />

        {/* Administrator login */}
        <Route path="/login" element={<LoginPage />} />

        {/* Public admission pages */}
        <Route path="/admission" element={<AdmissionLandingPage />} />
        <Route path="/admission/register" element={<ApplicantRegisterPage />} />
        <Route path="/admission/login" element={<ApplicantLoginPage />} />
        <Route path="/admission/verify-email" element={<VerifyEmailPage />} />
        <Route path="/admission/forgot-password" element={<ForgotPasswordPage />} />
        <Route path="/admission/reset-password" element={<ResetPasswordPage />} />

        {/* Signed-in applicant pages */}
        <Route element={<ApplicantRoute />}>
          <Route path="/admission/portal" element={<ApplicantPortalPage />} />
          <Route path="/admission/applications/:id" element={<ApplicationPage />} />
          <Route path="/admission/messages" element={<ApplicantMessagesPage />} />
          <Route path="/admission/messages/:appId" element={<ApplicantMessagesPage />} />
        </Route>

        {/* Protected administration pages */}
        <Route element={<ProtectedRoute />}>
          <Route path="/dashboard" element={<AdminLayout />}>
            <Route path="academics" element={<AcademicsPage />} />
            <Route index element={<DashboardPage />} />

            <Route path="teachers" element={<TeachersPage />} />
            <Route path="teachers/:id" element={<TeacherProfilePage />} />

            <Route path="students" element={<StudentsPage />} />

            <Route path="periods" element={<EvaluationPeriodsPage />} />

            <Route path="results" element={<EvaluationResultsPage />} />

            {/* Individual evaluation report */}
            <Route
              path="evaluations/:id"
              element={<EvaluationReportPage />}
            />

            <Route
              path="questionnaire"
              element={<QuestionnairePage />}
            />

            {/* Institutional reports */}
            <Route
              path="reports"
              element={<InstitutionalReportsPage />}
            />

            <Route path="suggestions" element={<SuggestionsPage />} />

            {/* Admissions */}
            <Route path="admissions" element={<AdmissionsPage />} />
            <Route path="admissions/:id" element={<AdmissionReviewPage />} />
            <Route path="messages" element={<MessagesPage />} />
            <Route path="messages/:appId" element={<MessagesPage />} />
            <Route path="exams" element={<ExamSchedulesPage />} />
            <Route path="admission-settings" element={<AdmissionSettingsPage />} />

            <Route path="settings" element={<ProfileSettingsPage />} />
          </Route>
        </Route>

        {/* Unknown routes */}
        <Route path="*" element={<NotFoundPage />} />
      </Routes>
    </Suspense>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <ApplicantAuthProvider>
          <BrowserRouter>
            <AppRoutes />
          </BrowserRouter>
        </ApplicantAuthProvider>
      </AuthProvider>
    </ErrorBoundary>
  );
}
