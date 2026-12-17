import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useApplicant } from "../context/ApplicantAuthContext";
import { ChatProvider } from "../context/ChatContext";
import { APPLICANT_KEYS } from "../api/applicantClient";
import { applicantChat } from "../services/chatService";

export default function ApplicantRoute() {
  const { applicant, loading } = useApplicant();
  const location = useLocation();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#f7faf7]">
        <div className="h-9 w-9 animate-spin rounded-full border-4 border-green-200 border-t-green-600" />
      </div>
    );
  }

  return applicant ? (
    <ChatProvider role="APPLICANT" service={applicantChat} accessKey={APPLICANT_KEYS.access}>
      <Outlet />
    </ChatProvider>
  ) : (
    <Navigate to="/admission/login" replace state={{ from: location.pathname }} />
  );
}
