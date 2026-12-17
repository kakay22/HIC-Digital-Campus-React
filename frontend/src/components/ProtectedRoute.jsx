
import { Navigate, Outlet } from "react-router-dom";
import { useAuth } from "../context/AuthContext";

export default function ProtectedRoute() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-slate-50">
        <div className="text-center">
          <div className="mx-auto h-9 w-9 animate-spin rounded-full border-4 border-brand-200 border-t-brand-600" />
          <p className="mt-4 text-sm text-slate-500">
            Loading your account...
          </p>
        </div>
      </div>
    );
  }

  const isStaff = Boolean(user && (user.is_staff || user.is_superuser));

  return isStaff ? <Outlet /> : <Navigate to="/login" replace />;
}

