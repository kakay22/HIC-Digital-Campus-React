import { useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate, useSearchParams } from "react-router-dom";
import { Loader2 } from "lucide-react";

import { useApplicant } from "../../context/ApplicantAuthContext";
import {
  admissionErrorMessage,
  admissionFieldErrors,
  admissionService,
} from "../../services/admissionService";
import {
  Alert,
  AuthShell,
  Field,
  PrimaryButton,
  inputClass,
} from "../../components/admissions/ui";

/* ------------------------------------------------------------ register */

export function ApplicantRegisterPage() {
  const [form, setForm] = useState({
    first_name: "",
    last_name: "",
    email: "",
    mobile: "",
    password: "",
    confirm_password: "",
    consent: false,
  });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [emailSent, setEmailSent] = useState(true);
  const [resent, setResent] = useState("");
  const [busy, setBusy] = useState(false);

  const set = (key) => (event) =>
    setForm((f) => ({
      ...f,
      [key]: event.target.type === "checkbox" ? event.target.checked : event.target.value,
    }));

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage("");

    try {
      const result = await admissionService.register(form);
      setEmailSent(result.email_sent !== false);
      setDone(true);
    } catch (error) {
      setErrors(admissionFieldErrors(error));
      setMessage(admissionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    setResent("");
    try {
      await admissionService.resendVerification(form.email.trim());
      setResent("Sent again. It can take a minute to arrive; check your spam folder too.");
    } catch (error) {
      setResent(admissionErrorMessage(error));
    }
  };

  if (done) {
    return (
      <AuthShell title="Check your email">
        {emailSent ? (
          <Alert kind="success">
            We sent a verification link to <strong>{form.email}</strong>. Open it
            to activate your account, then sign in.
          </Alert>
        ) : (
          <Alert kind="warning" title="Account created, email not sent">
            We could not send the verification email to <strong>{form.email}</strong>.
            Try again below, or contact the guidance office if it keeps failing.
          </Alert>
        )}

        {resent && <Alert kind="info">{resent}</Alert>}

        <button
          type="button"
          onClick={resend}
          className="w-full text-center text-sm font-medium text-brand-700 hover:underline"
        >
          Didn&apos;t get it? Resend email
        </button>

        <Link
          to="/admission/login"
          className="block text-center text-sm font-medium text-zinc-600 hover:text-zinc-900"
        >
          Go to sign in
        </Link>
      </AuthShell>
    );
  }

  return (
    <AuthShell
      title="Create an applicant account"
      subtitle="Use an email address you check often. We send updates there."
      footer={
        <>
          Already have an account?{" "}
          <Link to="/admission/login" className="font-semibold text-brand-800 hover:underline">
            Sign in
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4" noValidate>
        {message && <Alert>{message}</Alert>}

        <div className="grid gap-4 sm:grid-cols-2">
          <Field label="First name" error={errors.first_name} required>
            <input className={inputClass} value={form.first_name} onChange={set("first_name")} autoComplete="given-name" required />
          </Field>
          <Field label="Last name" error={errors.last_name} required>
            <input className={inputClass} value={form.last_name} onChange={set("last_name")} autoComplete="family-name" required />
          </Field>
        </div>

        <Field label="Email" error={errors.email} required>
          <input type="email" className={inputClass} value={form.email} onChange={set("email")} autoComplete="email" required />
        </Field>

        <Field label="Mobile number" error={errors.mobile} required>
          <input type="tel" className={inputClass} value={form.mobile} onChange={set("mobile")} autoComplete="tel" required />
        </Field>

        <Field label="Password" error={errors.password} hint="At least 8 characters, not a common password." required>
          <input type="password" className={inputClass} value={form.password} onChange={set("password")} autoComplete="new-password" required />
        </Field>

        <Field label="Confirm password" error={errors.confirm_password} required>
          <input type="password" className={inputClass} value={form.confirm_password} onChange={set("confirm_password")} autoComplete="new-password" required />
        </Field>

        <div>
          <label className="flex items-start gap-3 text-sm text-zinc-700">
            <input
              type="checkbox"
              checked={form.consent}
              onChange={set("consent")}
              className="mt-0.5 h-4 w-4 rounded border-zinc-300 text-brand-700 focus:ring-brand-600"
            />
            <span>
              I agree that Holy Infant College may collect and process the
              personal information I submit, including documents, to evaluate
              my admission application, as described under the Data Privacy
              Act of 2012.
            </span>
          </label>
          {errors.consent && (
            <p role="alert" className="mt-1 text-xs font-medium text-red-600">{errors.consent}</p>
          )}
        </div>

        <PrimaryButton type="submit" disabled={busy} className="mt-2 w-full">
          {busy && <Loader2 size={16} className="animate-spin" />}
          Create account
        </PrimaryButton>
      </form>
    </AuthShell>
  );
}

/* --------------------------------------------------------------- login */

export function ApplicantLoginPage() {
  const { login, applicant } = useApplicant();
  const navigate = useNavigate();
  const location = useLocation();
  const target = location.state?.from || "/admission/portal";

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [message, setMessage] = useState("");
  const [info, setInfo] = useState("");
  const [needsVerify, setNeedsVerify] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (applicant) navigate(target, { replace: true });
  }, [applicant, navigate, target]);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    setInfo("");
    setNeedsVerify(false);

    try {
      await login(email.trim(), password);
      navigate(target, { replace: true });
    } catch (error) {
      const text = admissionErrorMessage(
        error,
        "Incorrect email or password."
      );
      const data = error?.response?.data;
      const raw = JSON.stringify(data || "");

      // simplejwt reports bad credentials as 401 with a generic message.
      setMessage(
        error?.response?.status === 401
          ? "Incorrect email or password."
          : text
      );
      setNeedsVerify(/verify your email/i.test(raw));
    } finally {
      setBusy(false);
    }
  };

  const resend = async () => {
    try {
      await admissionService.resendVerification(email.trim());
      setInfo("If that account needs verification, a new link is on its way.");
    } catch (error) {
      setMessage(admissionErrorMessage(error));
    }
  };

  return (
    <AuthShell
      title="Applicant sign in"
      subtitle="Continue your application or check its status."
      footer={
        <>
          New here?{" "}
          <Link to="/admission/register" className="font-semibold text-brand-800 hover:underline">
            Create an account
          </Link>
        </>
      }
    >
      <form onSubmit={submit} className="space-y-4">
        {message && <Alert>{message}</Alert>}
        {info && <Alert kind="success">{info}</Alert>}

        <Field label="Email">
          <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} autoComplete="username" required />
        </Field>

        <Field label="Password">
          <input type="password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" required />
        </Field>

        <PrimaryButton type="submit" disabled={busy} className="w-full">
          {busy && <Loader2 size={16} className="animate-spin" />}
          Sign in
        </PrimaryButton>

        {needsVerify && (
          <button type="button" onClick={resend} className="w-full text-center text-sm font-semibold text-brand-800 hover:underline">
            Resend verification email
          </button>
        )}

        <Link to="/admission/forgot-password" className="block text-center text-sm text-zinc-600 hover:text-brand-800">
          Forgot your password?
        </Link>
      </form>
    </AuthShell>
  );
}

/* -------------------------------------------------------- verify email */

export function VerifyEmailPage() {
  const [params] = useSearchParams();
  const token = params.get("token");
  const [state, setState] = useState(token ? "working" : "missing");
  const [message, setMessage] = useState("");
  const started = useRef(false);

  useEffect(() => {
    // React StrictMode runs effects twice in development; a verification
    // link should only be spent once.
    if (!token || started.current) return;
    started.current = true;

    admissionService
      .verifyEmail(token)
      .then((data) => {
        setMessage(data.detail);
        setState("ok");
      })
      .catch((error) => {
        setMessage(admissionErrorMessage(error));
        setState("failed");
      });
  }, [token]);

  return (
    <AuthShell title="Email verification">
      {state === "working" && (
        <div className="flex items-center justify-center gap-2 text-sm text-zinc-600">
          <Loader2 size={18} className="animate-spin" /> Verifying…
        </div>
      )}
      {state === "missing" && <Alert>This verification link is incomplete.</Alert>}
      {state === "ok" && <Alert kind="success">{message}</Alert>}
      {state === "failed" && <Alert>{message}</Alert>}

      {(state === "ok" || state === "failed" || state === "missing") && (
        <Link
          to="/admission/login"
          className="block text-center text-sm font-semibold text-brand-800 hover:underline"
        >
          Go to sign in
        </Link>
      )}
    </AuthShell>
  );
}

/* ----------------------------------------------------- forgot / reset */

export function ForgotPasswordPage() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setMessage("");

    try {
      await admissionService.forgotPassword(email.trim());
      setSent(true);
    } catch (error) {
      setMessage(admissionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthShell
      title="Reset your password"
      subtitle="Enter your account email and we will send a reset link."
    >
      {sent ? (
        <Alert kind="success">
          If an account exists for that email, a reset link has been sent. It
          is valid for one hour.
        </Alert>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {message && <Alert>{message}</Alert>}
          <Field label="Email">
            <input type="email" className={inputClass} value={email} onChange={(e) => setEmail(e.target.value)} required />
          </Field>
          <PrimaryButton type="submit" disabled={busy} className="w-full">
            {busy && <Loader2 size={16} className="animate-spin" />}
            Send reset link
          </PrimaryButton>
        </form>
      )}
      <Link to="/admission/login" className="block text-center text-sm font-semibold text-brand-800 hover:underline">
        Back to sign in
      </Link>
    </AuthShell>
  );
}

export function ResetPasswordPage() {
  const [params] = useSearchParams();
  const token = params.get("token") || "";
  const [form, setForm] = useState({ new_password: "", confirm_password: "" });
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    setMessage("");

    try {
      await admissionService.resetPassword({ token, ...form });
      setDone(true);
    } catch (error) {
      setErrors(admissionFieldErrors(error));
      setMessage(admissionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  if (!token) {
    return (
      <AuthShell title="Choose a new password">
        <Alert>This reset link is incomplete.</Alert>
      </AuthShell>
    );
  }

  return (
    <AuthShell title="Choose a new password">
      {done ? (
        <>
          <Alert kind="success">Password updated. You can now sign in.</Alert>
          <Link to="/admission/login" className="block text-center text-sm font-semibold text-brand-800 hover:underline">
            Go to sign in
          </Link>
        </>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          {message && !errors.new_password && !errors.confirm_password && <Alert>{message}</Alert>}
          <Field label="New password" error={errors.new_password} required>
            <input type="password" className={inputClass} value={form.new_password} onChange={(e) => setForm({ ...form, new_password: e.target.value })} autoComplete="new-password" required />
          </Field>
          <Field label="Confirm new password" error={errors.confirm_password} required>
            <input type="password" className={inputClass} value={form.confirm_password} onChange={(e) => setForm({ ...form, confirm_password: e.target.value })} autoComplete="new-password" required />
          </Field>
          <PrimaryButton type="submit" disabled={busy} className="w-full">
            {busy && <Loader2 size={16} className="animate-spin" />}
            Update password
          </PrimaryButton>
        </form>
      )}
    </AuthShell>
  );
}
