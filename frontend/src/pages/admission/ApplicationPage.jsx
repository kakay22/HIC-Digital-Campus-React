import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useParams } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  CheckCircle2,
  Clock,
  Download,
  FileUp,
  Loader2,
  MessageCircle,
  Trash2,
} from "lucide-react";

import {
  admissionErrorMessage,
  admissionFieldErrors,
  admissionService,
  saveBlob,
} from "../../services/admissionService";
import { ApplicantBell } from "../../components/notifications/Bells";
import MessagesLink from "../../components/chat/MessagesLink";
import {
  Alert,
  Field,
  PrimaryButton,
  SecondaryButton,
  StatusBadge,
  formatBytes,
  formatDate,
  formatDateTime,
  inputClass,
} from "../../components/admissions/ui";

import { Modal, MonthCalendar, longDate, timeRange } from "../../components/admissions/ExamCalendar";

const FIELDS = [
  "first_name", "middle_name", "last_name", "suffix", "birth_date", "sex",
  "nationality", "address", "mobile", "email",
  "guardian_name", "guardian_relationship", "guardian_mobile",
  "previous_school", "previous_school_address", "last_level_completed", "lrn",
  "applicant_type", "year_level_applying", "first_choice", "second_choice",
];

const NOTE_STATUSES = ["DOCUMENTS_REQUIRED", "REJECTED", "WAITLISTED"];
const WITHDRAWABLE = ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "DOCUMENTS_REQUIRED", "WAITLISTED", "APPROVED"];

function toForm(app) {
  const form = {};
  FIELDS.forEach((key) => {
    const value = app[key];
    form[key] = value === null || value === undefined ? "" : value;
  });
  return form;
}

function toPayload(form) {
  const payload = { ...form };
  ["first_choice", "second_choice"].forEach((key) => {
    payload[key] = form[key] === "" ? null : Number(form[key]);
  });
  if (payload.birth_date === "") payload.birth_date = null;
  return payload;
}

/* ------------------------------------------------------------ documents */

function DocumentRow({ appId, docType, label, docs, editable, setup, onChanged, multiple, required = true, description = "" }) {
  const inputRef = useRef(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const choose = async (event) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    const maxBytes = (setup?.upload?.max_mb || 5) * 1024 * 1024;
    const ext = `.${file.name.split(".").pop().toLowerCase()}`;

    if (!(setup?.upload?.extensions || [".pdf", ".jpg", ".jpeg", ".png"]).includes(ext)) {
      setError("Only PDF, JPG and PNG files are accepted.");
      return;
    }
    if (file.size > maxBytes) {
      setError(`The file is too large. Maximum size is ${setup?.upload?.max_mb || 5} MB.`);
      return;
    }

    setBusy(true);
    setError("");
    try {
      await admissionService.uploadDocument(appId, docType, file);
      await onChanged();
    } catch (err) {
      setError(admissionFieldErrors(err).file || admissionErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const download = async (doc) => {
    try {
      saveBlob(await admissionService.downloadDocument(appId, doc.id), doc.original_name);
    } catch (err) {
      setError(admissionErrorMessage(err));
    }
  };

  const remove = async (doc) => {
    setBusy(true);
    setError("");
    try {
      await admissionService.deleteDocument(appId, doc.id);
      await onChanged();
    } catch (err) {
      setError(admissionErrorMessage(err));
    } finally {
      setBusy(false);
    }
  };

  const canAdd = editable && (multiple || docs.length === 0 || docs.every((d) => d.status !== "ACCEPTED"));

  return (
    <li className="py-4">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <p className="flex items-center gap-2 text-sm font-semibold text-zinc-900">
            {!multiple && docs.length > 0 && (
              docs.some((d) => d.status === "ACCEPTED") ? (
                <CheckCircle2 size={16} className="text-brand-600" aria-label="Accepted" />
              ) : docs.some((d) => d.status === "REJECTED") ? (
                <AlertCircle size={16} className="text-red-600" aria-label="Needs attention" />
              ) : (
                <Clock size={16} className="text-zinc-400" aria-label="Awaiting review" />
              )
            )}
            {label}
            <span className={`text-[10px] font-semibold uppercase tracking-wide ${required ? "text-red-600" : "text-zinc-400"}`}>{required ? "Required" : "Optional"}</span>
          </p>
          {description && <p className="mt-0.5 text-xs text-zinc-500">{description}</p>}

          {docs.length === 0 && (
            <p className="mt-0.5 text-sm text-zinc-500">{required ? "Not uploaded yet" : "You may upload this if applicable."}</p>
          )}

          {docs.map((doc) => (
            <div key={doc.id} className="mt-2 rounded-xl bg-zinc-50 p-3 text-sm">
              <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
                <span className="break-all font-medium text-zinc-800">{doc.original_name}</span>
                <span className="text-zinc-500">{formatBytes(doc.size)}</span>
                <span
                  className={`rounded-full px-2 py-0.5 text-xs font-semibold ${
                    doc.status === "ACCEPTED" ? "bg-brand-100 text-brand-800"
                    : doc.status === "REJECTED" ? "bg-red-100 text-red-700"
                    : "bg-zinc-200 text-zinc-700"
                  }`}
                >
                  {doc.status === "PENDING" ? "Awaiting review" : doc.status === "ACCEPTED" ? "Accepted" : "Rejected"}
                </span>
              </div>

              {doc.status === "REJECTED" && doc.remarks && (
                <p className="mt-1.5 text-red-700">Reason: {doc.remarks}</p>
              )}

              <div className="mt-2 flex gap-4">
                <button type="button" onClick={() => download(doc)} className="inline-flex items-center gap-1 font-medium text-brand-800 hover:underline">
                  <Download size={14} /> Download
                </button>
                {editable && doc.status !== "ACCEPTED" && (
                  <button type="button" onClick={() => remove(doc)} disabled={busy} className="inline-flex items-center gap-1 font-medium text-red-700 hover:underline disabled:opacity-50">
                    <Trash2 size={14} /> Remove
                  </button>
                )}
              </div>
            </div>
          ))}

          {error && <p role="alert" className="mt-2 text-sm font-medium text-red-600">{error}</p>}
        </div>

        {canAdd && (
          <div className="shrink-0">
            <input ref={inputRef} type="file" accept=".pdf,.jpg,.jpeg,.png" onChange={choose} className="sr-only" aria-label={`Upload ${label}`} />
            <SecondaryButton onClick={() => inputRef.current?.click()} disabled={busy}>
              {busy ? <Loader2 size={16} className="animate-spin" /> : <FileUp size={16} />}
              {docs.length && !multiple ? "Replace" : "Upload"}
            </SecondaryButton>
          </div>
        )}
      </div>
    </li>
  );
}

/* ----------------------------------------------------------------- page */

function Section({ title, children }) {
  return (
    <section className="card p-5 sm:p-7">
      <h2 className="text-[15px] font-semibold text-zinc-900">{title}</h2>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">{children}</div>
    </section>
  );
}

function ExamBooking({ app, onBooked }) {
  const [schedules, setSchedules] = useState([]);
  const [loading, setLoading] = useState(true);
  const [open, setOpen] = useState(false);
  const [date, setDate] = useState("");
  const [picked, setPicked] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const load = useCallback(async () => {
    try { setSchedules(await admissionService.examSchedules(app.id)); setError(""); }
    catch (e) { setError(admissionErrorMessage(e)); }
    finally { setLoading(false); }
  }, [app.id]);
  useEffect(() => { if (!app.exam_booking) load(); }, [load, app.exam_booking]);
  const free = schedules.filter((s) => !s.is_full);
  const slot = free.find((s) => s.id === picked);
  const start = () => { setDate(""); setPicked(null); setError(""); setOpen(true); load(); };
  const book = async () => {
    setBusy(true); setError("");
    try { await admissionService.bookExam(app.id, picked); setOpen(false); await onBooked(); }
    catch (e) { await load(); setError(admissionErrorMessage(e)); }
    finally { setBusy(false); }
  };
  const b = app.exam_booking;
  return (
    <section className="card p-5 sm:p-7">
      <h2 className="text-[15px] font-semibold text-zinc-900">Entrance examination</h2>
      {b ? (
        <div className="mt-3 rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
          <p className="font-semibold">You are booked for {longDate(b.exam_date)}</p>
          <p>{timeRange(b)}, {b.venue}</p>
          <p className="mt-2">To change your schedule, contact the Guidance office.</p>
        </div>
      ) : loading ? <p className="mt-3 text-sm text-zinc-500">Loading…</p> : (
        <>
          <p className="mt-1 text-sm text-zinc-600">{free.length ? "Pick the date and time that suit you." : "No exam dates are open yet. Please check again later."}</p>
          <button type="button" onClick={start} className="mt-3 min-h-[44px] w-full rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white sm:w-auto">Choose exam schedule</button>
        </>
      )}
      {error && !open && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
      <Modal open={open && !b} onClose={() => setOpen(false)} title="Choose your exam schedule">
        <p className="mb-3 text-sm text-zinc-600">1. Tap a highlighted date. 2. Pick a time. 3. Confirm.</p>
        <MonthCalendar key={free[0]?.exam_date || "none"} initial={free[0]?.exam_date} selected={date} onSelect={(k) => { setDate(k); setPicked(null); }}
          info={(k) => { const open = free.some((s) => s.exam_date === k); return { text: open ? "Open" : "", disabled: !open }; }} />
        <div className="mt-4 space-y-2">
          {date && <p className="font-semibold">{longDate(date)}</p>}
          {free.filter((s) => s.exam_date === date).map((s) => (
            <button key={s.id} type="button" aria-pressed={picked === s.id} onClick={() => setPicked(s.id)} className={`w-full rounded-xl border p-3 text-left text-sm ${picked === s.id ? "border-brand-700 bg-brand-50 ring-2 ring-brand-200" : "border-zinc-200"}`}>
              <strong className="block">{timeRange(s)}</strong>
              <span className="block text-zinc-600">{s.venue}, {s.seats_remaining} seats left</span>
              {s.instructions && <span className="block text-zinc-500">{s.instructions}</span>}
            </button>
          ))}
        </div>
        {error && <p role="alert" className="mt-3 text-sm text-red-600">{error}</p>}
        <button type="button" disabled={!slot || busy} onClick={book} className="mt-4 min-h-[44px] w-full rounded-xl bg-brand-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-50">
          {busy ? "Confirming…" : slot ? `Confirm ${longDate(slot.exam_date)}` : "Select a date and time"}
        </button>
      </Modal>
    </section>
  );
}

export default function ApplicationPage() {
  const { id } = useParams();

  const [app, setApp] = useState(null);
  const [setup, setSetup] = useState(null);
  const [form, setForm] = useState({});
  const [errors, setErrors] = useState({});
  const [message, setMessage] = useState({ kind: "error", text: "" });
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);

  const load = useCallback(async () => {
    try {
      const [data, setupData] = await Promise.all([
        admissionService.get(id),
        admissionService.getSetup(),
      ]);
      setApp(data);
      setSetup(setupData);
      setForm(toForm(data));
    } catch (error) {
      setMessage({ kind: "error", text: admissionErrorMessage(error, "Application not found.") });
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => {
    load();
  }, [load]);

  // Reload only the application (after a document change), keep unsaved edits.
  const reloadApp = useCallback(async () => {
    const data = await admissionService.get(id);
    setApp(data);
  }, [id]);

  const set = (key) => (event) => setForm((f) => ({ ...f, [key]: event.target.value }));

  const programs = useMemo(
    () => (setup?.programs || []).filter((p) => p.education_level === app?.education_level),
    [setup, app]
  );
  const yearLevels = setup?.year_levels?.[app?.education_level] || [];
  const isCollege = app?.education_level === "COLLEGE";
  const editable = Boolean(app?.can_edit);

  const save = async () => {
    setSaving(true);
    setErrors({});
    try {
      const data = await admissionService.update(id, toPayload(form));
      setApp(data);
      setForm(toForm(data));
      setMessage({ kind: "success", text: "Saved." });
      return true;
    } catch (error) {
      setErrors(admissionFieldErrors(error));
      setMessage({ kind: "error", text: admissionErrorMessage(error) });
      return false;
    } finally {
      setSaving(false);
    }
  };

  const submit = async () => {
    setSubmitting(true);
    setMessage({ kind: "error", text: "" });
    try {
      if (!(await save())) return;
      const data = await admissionService.submit(id);
      setApp(data);
      setForm(toForm(data));
      setMessage({ kind: "success", text: "Your application was submitted. We will email you about updates." });
      window.scrollTo({ top: 0, behavior: "smooth" });
    } catch (error) {
      const fieldErrors = admissionFieldErrors(error);
      setErrors(fieldErrors);
      setMessage({ kind: "error", text: "Your application is not complete yet. Please review the items below." });
    } finally {
      setSubmitting(false);
    }
  };

  const withdraw = async () => {
    if (!window.confirm("Withdraw this application? This cannot be undone.")) return;
    try {
      const data = await admissionService.withdraw(id);
      setApp(data);
      setMessage({ kind: "info", text: "Your application was withdrawn." });
    } catch (error) {
      setMessage({ kind: "error", text: admissionErrorMessage(error) });
    }
  };

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-page">
        <Loader2 className="animate-spin text-zinc-400" />
      </div>
    );
  }

  if (!app) {
    return (
      <div className="mx-auto max-w-md p-8">
        <Alert>{message.text || "Application not found."}</Alert>
        <Link to="/admission/portal" className="mt-4 block text-center text-sm font-semibold text-brand-800 hover:underline">
          Back to my applications
        </Link>
      </div>
    );
  }

  const docsByType = (type) => app.documents.filter((d) => d.doc_type === type);
  const showNote = NOTE_STATUSES.includes(app.status) && app.decision_reason;
  const pendingItems = Object.entries(app.submit_errors || {});
  const disabled = !editable;

  return (
    <div className="min-h-screen bg-page pb-32">
      <header className="sticky top-0 z-30 border-b border-zinc-200/60 bg-white/70 backdrop-blur-xl backdrop-saturate-150">
        <div className="mx-auto flex max-w-3xl items-center justify-between gap-4 px-5 py-4">
          <Link to="/admission/portal" className="inline-flex items-center gap-2 text-sm font-medium text-zinc-600 hover:text-brand-800">
            <ArrowLeft size={16} /> My applications
          </Link>
          <div className="flex items-center gap-2">
            <StatusBadge status={app.status} label={app.status_label} />
            <MessagesLink
              to={`/admission/messages/${app.id}`}
              label="Message the Admissions Office"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-600 transition hover:bg-zinc-100"
            />
            <ApplicantBell />
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-3xl animate-fade-up space-y-5 px-5 py-8">
        <div>
          <h1 className="text-3xl font-semibold tracking-[-0.035em] text-zinc-900">
            {app.education_level_label} application
          </h1>
          <p className="mt-1 text-sm text-zinc-600">
            {app.period_label}
            {app.reference_no && (
              <>
                {" · Reference "}
                <span className="whitespace-nowrap font-mono text-[13px]">{app.reference_no}</span>
              </>
            )}
          </p>
        </div>

        {message.text && <Alert kind={message.kind}>{message.text}</Alert>}

        {showNote && (
          <Alert kind={app.status === "REJECTED" ? "error" : "warning"}>
            <strong className="block">Message from the Guidance office</strong>
            {app.decision_reason}
          </Alert>
        )}

        {app.status === "DOCUMENTS_REQUIRED" && (
          <Link
            to={`/admission/messages/${app.id}`}
            className="inline-flex items-center gap-2 text-sm font-semibold text-brand-800 hover:underline"
          >
            <MessageCircle size={15} aria-hidden="true" /> Not sure what to upload? Message the Admissions Office
          </Link>
        )}

        {app.status === "ENROLLED" && (
          <Alert kind="success">Your enrollment is confirmed. Welcome to Holy Infant College!</Alert>
        )}

        {app.status === "APPROVED" && <ExamBooking app={app} onBooked={reloadApp} />}

        {/* ------------------------------------------------ the form */}
        <Section title="Personal information">
          <Field label="First name" error={errors.first_name} required>
            <input className={inputClass} value={form.first_name} onChange={set("first_name")} disabled={disabled} />
          </Field>
          <Field label="Middle name" error={errors.middle_name}>
            <input className={inputClass} value={form.middle_name} onChange={set("middle_name")} disabled={disabled} />
          </Field>
          <Field label="Last name" error={errors.last_name} required>
            <input className={inputClass} value={form.last_name} onChange={set("last_name")} disabled={disabled} />
          </Field>
          <Field label="Suffix" error={errors.suffix} hint="Jr., III, etc.">
            <input className={inputClass} value={form.suffix} onChange={set("suffix")} disabled={disabled} />
          </Field>
          <Field label="Birth date" error={errors.birth_date} required>
            <input type="date" className={inputClass} value={form.birth_date} onChange={set("birth_date")} disabled={disabled} />
          </Field>
          <Field label="Sex" error={errors.sex} required>
            <select className={inputClass} value={form.sex} onChange={set("sex")} disabled={disabled}>
              <option value="">Select</option>
              <option value="FEMALE">Female</option>
              <option value="MALE">Male</option>
            </select>
          </Field>
          <Field label="Nationality" error={errors.nationality}>
            <input className={inputClass} value={form.nationality} onChange={set("nationality")} disabled={disabled} />
          </Field>
          <Field label="Mobile number" error={errors.mobile} required>
            <input type="tel" className={inputClass} value={form.mobile} onChange={set("mobile")} disabled={disabled} />
          </Field>
          <div className="sm:col-span-2">
            <Field label="Email" error={errors.email} required>
              <input type="email" className={inputClass} value={form.email} onChange={set("email")} disabled={disabled} />
            </Field>
          </div>
          <div className="sm:col-span-2">
            <Field label="Home address" error={errors.address} required>
              <textarea rows={2} className={inputClass} value={form.address} onChange={set("address")} disabled={disabled} />
            </Field>
          </div>
        </Section>

        <Section title="Parent or guardian">
          <Field label="Full name" error={errors.guardian_name} required={!isCollege}>
            <input className={inputClass} value={form.guardian_name} onChange={set("guardian_name")} disabled={disabled} />
          </Field>
          <Field label="Relationship" error={errors.guardian_relationship}>
            <input className={inputClass} value={form.guardian_relationship} onChange={set("guardian_relationship")} disabled={disabled} />
          </Field>
          <Field label="Mobile number" error={errors.guardian_mobile} required={!isCollege}>
            <input type="tel" className={inputClass} value={form.guardian_mobile} onChange={set("guardian_mobile")} disabled={disabled} />
          </Field>
        </Section>

        <Section title="Previous school">
          <Field label="School name" error={errors.previous_school} required>
            <input className={inputClass} value={form.previous_school} onChange={set("previous_school")} disabled={disabled} />
          </Field>
          <Field label="School address" error={errors.previous_school_address}>
            <input className={inputClass} value={form.previous_school_address} onChange={set("previous_school_address")} disabled={disabled} />
          </Field>
          <Field label="Last level completed" error={errors.last_level_completed} hint="Example: Grade 12" required>
            <input className={inputClass} value={form.last_level_completed} onChange={set("last_level_completed")} disabled={disabled} />
          </Field>
          <Field label="Learner Reference Number (LRN)" error={errors.lrn} hint="12 digits, if you have one">
            <input inputMode="numeric" maxLength={12} className={inputClass} value={form.lrn} onChange={set("lrn")} disabled={disabled} />
          </Field>
        </Section>

        <Section title="What you are applying for">
          <Field label="Applicant type" error={errors.applicant_type} required>
            <select className={inputClass} value={form.applicant_type} onChange={set("applicant_type")} disabled={disabled}>
              {(setup?.applicant_types || []).map((t) => (
                <option key={t.value} value={t.value}>{t.label}</option>
              ))}
            </select>
          </Field>
          <Field label={isCollege ? "Year level" : "Grade level"} error={errors.year_level_applying} required>
            <select className={inputClass} value={form.year_level_applying} onChange={set("year_level_applying")} disabled={disabled}>
              <option value="">Select</option>
              {yearLevels.map((level) => (
                <option key={level} value={level}>{level}</option>
              ))}
            </select>
          </Field>

          {isCollege && (
            <>
              <Field label="First-choice program" error={errors.first_choice} required>
                <select className={inputClass} value={form.first_choice} onChange={set("first_choice")} disabled={disabled}>
                  <option value="">Select a program</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>
              <Field label="Second-choice program" error={errors.second_choice}>
                <select className={inputClass} value={form.second_choice} onChange={set("second_choice")} disabled={disabled}>
                  <option value="">None</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>{p.name}</option>
                  ))}
                </select>
              </Field>
            </>
          )}
        </Section>

        {/* ------------------------------------------------ documents */}
        <section className="card p-5 sm:p-7">
          <h2 className="text-[15px] font-semibold text-zinc-900">Documents</h2>
          <p className="mt-1 text-sm text-zinc-600">
            PDF, JPG or PNG, up to {setup?.upload?.max_mb || 5} MB each.
          </p>
          {errors.documents && (
            <p role="alert" className="mt-2 text-sm font-medium text-red-600">{errors.documents}</p>
          )}

          <ul className="mt-2 divide-y divide-zinc-100">
            {app.required_documents.map((doc) => (
              <DocumentRow
                key={doc.doc_type}
                appId={app.id}
                docType={doc.doc_type}
                label={doc.label}
                docs={docsByType(doc.doc_type)}
                editable={editable}
                setup={setup}
                onChanged={reloadApp}
                multiple={doc.allow_multiple}
                required={doc.required !== false}
                description={doc.description}
              />
            ))}
            <DocumentRow
              appId={app.id}
              docType="OTHER"
              label="Other supporting documents"
              docs={docsByType("OTHER")}
              editable={editable}
              setup={setup}
              onChanged={reloadApp}
              multiple
            />
          </ul>
        </section>

        {/* ------------------------------------------------ progress */}
        <section className="card p-5 sm:p-7">
          <h2 className="text-[15px] font-semibold text-zinc-900">Progress</h2>
          <ol className="mt-4 space-y-4 border-l-2 border-zinc-200 pl-5">
            {app.history.map((h) => (
              <li key={h.id} className="relative">
                <span className="absolute -left-[27px] top-1.5 h-3 w-3 rounded-full border-2 border-white bg-brand-600" aria-hidden="true" />
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={h.to_status} />
                  <span className="text-xs text-zinc-500">{formatDateTime(h.created_at)}</span>
                </div>
                {h.note && <p className="mt-1 text-sm text-zinc-600">{h.note}</p>}
              </li>
            ))}
          </ol>
          {app.submitted_at && (
            <p className="mt-4 text-xs text-zinc-500">Submitted on {formatDate(app.submitted_at)}.</p>
          )}
        </section>

        {/* ------------------------------------------------ actions */}
        {WITHDRAWABLE.includes(app.status) && (
          <div className="text-center">
            <button type="button" onClick={withdraw} className="text-sm font-medium text-red-700 hover:underline">
              Withdraw application
            </button>
          </div>
        )}
      </main>

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-20 border-t border-zinc-200/70 bg-white/80 backdrop-blur-xl backdrop-saturate-150 pb-[env(safe-area-inset-bottom)]">
          <div className="mx-auto flex max-w-3xl flex-col gap-3 px-5 py-3 sm:flex-row sm:items-center sm:justify-between">
            <p className="text-xs text-zinc-600" aria-live="polite">
              {pendingItems.length === 0
                ? "Everything required is filled in."
                : `${pendingItems.length} item${pendingItems.length > 1 ? "s" : ""} still needed before you can submit.`}
            </p>
            <div className="flex gap-3">
              <SecondaryButton onClick={save} disabled={saving || submitting} className="flex-1 sm:flex-none">
                {saving && !submitting ? <Loader2 size={16} className="animate-spin" /> : null}
                Save draft
              </SecondaryButton>
              <PrimaryButton onClick={submit} disabled={saving || submitting} className="flex-1 sm:flex-none">
                {submitting ? <Loader2 size={16} className="animate-spin" /> : null}
                {app.status === "DOCUMENTS_REQUIRED" ? "Resubmit" : "Submit application"}
              </PrimaryButton>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
