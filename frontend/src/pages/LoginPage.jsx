import { useState } from "react";
import { Navigate, useNavigate } from "react-router-dom";
import {
  BarChart3,
  ClipboardList,
  Eye,
  EyeOff,
  LockKeyhole,
  Mail,
  Users,
} from "lucide-react";
import toast from "react-hot-toast";

import { useAuth } from "../context/AuthContext";
import { AuthLayout, Button, inputClass } from "../components/ui";

const ASIDE = {
  eyebrow: "Administration",
  heading: "Everything you manage, in one console.",
  points: [
    { icon: BarChart3, text: "Teacher evaluation results, reports and suggestions." },
    { icon: ClipboardList, text: "Review admission applications and confirm enrollment." },
    { icon: Users, text: "Manage teachers, students and evaluation periods." },
  ],
};

export default function LoginPage() {
  const { user, login } = useAuth();
  const navigate = useNavigate();

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  if (user) {
    return <Navigate to="/dashboard" replace />;
  }

  const handleSubmit = async (event) => {
    event.preventDefault();

    if (!username.trim() || !password) {
      toast.error("Please enter your username and password.");
      return;
    }

    try {
      setSubmitting(true);

      await login(username.trim(), password);

      toast.success("Welcome back!");
      navigate("/dashboard", { replace: true });
    } catch (error) {
      const message =
        error.response?.status === 429
          ? "Too many attempts. Please wait a minute and try again."
          : error.response?.data?.detail ||
            error.response?.data?.non_field_errors?.[0] ||
            "Invalid username or password.";

      toast.error(message);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <AuthLayout
      title="Staff sign in"
      subtitle="Use your administrator account to continue."
      backTo="/"
      backLabel="Back to portal"
      aside={ASIDE}
    >
      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label htmlFor="username" className="mb-1.5 block text-[13px] font-medium text-zinc-700">
            Username or email
          </label>
          <div className="relative">
            <Mail
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              id="username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(event) => setUsername(event.target.value)}
              placeholder="you@example.com"
              className={`${inputClass} pl-10`}
              disabled={submitting}
            />
          </div>
        </div>

        <div>
          <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-zinc-700">
            Password
          </label>
          <div className="relative">
            <LockKeyhole
              size={17}
              aria-hidden="true"
              className="pointer-events-none absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-400"
            />
            <input
              id="password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(event) => setPassword(event.target.value)}
              placeholder="Enter your password"
              className={`${inputClass} pl-10 pr-12`}
              disabled={submitting}
            />
            <button
              type="button"
              onClick={() => setShowPassword(!showPassword)}
              className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-lg text-zinc-400 transition hover:bg-zinc-100 hover:text-zinc-700"
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={17} /> : <Eye size={17} />}
            </button>
          </div>
        </div>

        <Button type="submit" size="lg" loading={submitting} className="w-full">
          {submitting ? "Signing in" : "Sign in"}
        </Button>
      </form>
    </AuthLayout>
  );
}
