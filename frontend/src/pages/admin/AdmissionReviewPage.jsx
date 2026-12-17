import { useCallback, useEffect, useState } from "react";
import { Link, useParams } from "react-router-dom";
import { ArrowLeft, Check, Download, LoaderCircle, CalendarDays, MessageCircle, X } from "lucide-react";
import toast from "react-hot-toast";

import { adminAdmissionService } from "../../services/adminAdmissionService";
import {
  admissionErrorMessage,
  admissionFieldErrors,
  saveBlob,
} from "../../services/admissionService";
import {
  StatusBadge,
  STATUS_LABELS,
  formatBytes,
  formatDate,
  formatDateTime,
} from "../../components/admissions/ui";

const NOTE_REQUIRED = ["REJECTED", "DOCUMENTS_REQUIRED", "WAITLISTED"];

const ACTION_STYLE = {
  APPROVED: "bg-green-600 text-white hover:bg-green-700",
  REJECTED: "bg-red-600 text-white hover:bg-red-700",
  UNDER_REVIEW: "bg-brand-600 text-white hover:bg-brand-700",
  DOCUMENTS_REQUIRED: "bg-orange-500 text-white hover:bg-orange-600",
  WAITLISTED: "bg-slate-700 text-white hover:bg-slate-800",
};

const ACTION_LABEL = {
  UNDER_REVIEW: "Start review",
  DOCUMENTS_REQUIRED: "Request documents",
  APPROVED: "Approve",
  WAITLISTED: "Waitlist",
  REJECTED: "Reject",
};

function Info({ label, children }) {
  return (
    <div>
      <dt className="text-xs font-medium text-slate-500">{label}</dt>
      <dd className="mt-0.5 break-words text-sm text-slate-900">{children || "—"}</dd>
    </div>
  );
}

function Card({ title, children }) {
  return (
    <section className="card p-5">
      <h2 className="text-sm font-semibold text-slate-900">{title}</h2>
      <div className="mt-4">{children}</div>
    </section>
  );
}

function DocumentReview({ doc, onChanged }) {
  const [rejecting, setRejecting] = useState(false);
  const [remarks, setRemarks] = useState("");
  const [busy, setBusy] = useState(false);

  const review = async (status, text = "") => {
    setBusy(true);
    try {
      await adminAdmissionService.reviewDocument(doc.id, status, text);
      setRejecting(false);
      setRemarks("");
      await onChanged();
    } catch (error) {
      toast.error(admissionFieldErrors(error).remarks || admissionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const download = async () => {
    try {
      saveBlob(await adminAdmissionService.downloadDocument(doc.id), doc.original_name);
    } catch (error) {
      toast.error(admissionErrorMessage(error));
    }
  };

  return (
    <li className="py-3">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <p className="text-sm font-medium text-slate-900">{doc.doc_type_label}</p>
          <p className="break-all text-xs text-slate-500">
            {doc.original_name} · {formatBytes(doc.size)} · {formatDateTime(doc.uploaded_at)}
          </p>
          {doc.status === "REJECTED" && doc.remarks && (
            <p className="mt-1 text-xs text-red-700">Needs replacement: {doc.remarks}</p>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`rounded-full px-2 py-0.5 text-xs font-semibold ${doc.status === "ACCEPTED" ? "bg-green-100 text-green-800"
              : doc.status === "REJECTED" ? "bg-red-100 text-red-700"
                : "bg-slate-100 text-slate-700"
              }`}
          >
            {doc.status === "PENDING" ? "Received · pending review" : doc.status === "ACCEPTED" ? "Received" : "Needs replacement"}
          </span>
          <button type="button" onClick={download} className="inline-flex items-center gap-1 rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50">
            <Download size={13} /> Open
          </button>
          <button type="button" disabled={busy || doc.status === "ACCEPTED"} onClick={() => review("ACCEPTED")} className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-40">
            <Check size={13} /> Mark received
          </button>
          <button type="button" disabled={busy || doc.status === "REJECTED"} onClick={() => setRejecting((v) => !v)} className="inline-flex items-center gap-1 rounded-lg bg-red-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-40">
            <X size={13} /> Needs replacement
          </button>
        </div>
      </div>

      {rejecting && (
        <div className="mt-3 flex flex-col gap-2 sm:flex-row">
          <input
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Explain what must be corrected or replaced (required)"
            aria-label="Rejection reason"
            className="flex-1 rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
          />
          <button type="button" disabled={busy || !remarks.trim()} onClick={() => review("REJECTED", remarks)} className="rounded-lg bg-red-600 px-3 py-2 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-40">
            Confirm rejection
          </button>
        </div>
      )}
    </li>
  );
}

function RequirementChecklist({ app, onChanged }) {
  const [busyType, setBusyType] = useState("");
  const [remarksByType, setRemarksByType] = useState({});
  const isWalkIn = app.source === "WALK_IN";
  const canCheck = isWalkIn && [
    "DRAFT", "SUBMITTED", "UNDER_REVIEW", "DOCUMENTS_REQUIRED",
  ].includes(app.status);
  const requirements = app.required_documents || [];

  const updateCheck = async (docType, status) => {
    const remarks = (remarksByType[docType] || "").trim();
    if (status === "NEEDS_REPLACEMENT" && !remarks) {
      toast.error("Please explain what must be corrected or replaced.");
      return;
    }
    setBusyType(docType);
    try {
      await adminAdmissionService.updateWalkInRequirement(app.id, {
        doc_type: docType,
        status,
        remarks: status === "NEEDS_REPLACEMENT" ? remarks : "",
      });
      toast.success(status === "RECEIVED" ? "Hard-copy requirement marked as received." : "Requirement marked for replacement.");
      await onChanged();
    } catch (error) {
      toast.error(admissionErrorMessage(error, "Unable to update this requirement."));
    } finally {
      setBusyType("");
    }
  };

  if (!requirements.length) {
    return <p className="text-sm text-slate-500">No document requirements are configured for this applicant type. Check Admission Settings.</p>;
  }

  return (
    <div>
      {isWalkIn && (
        <div className="mb-3 rounded-xl border border-sky-200 bg-sky-50 p-3 text-xs leading-5 text-sky-900">
          The applicant submitted physical hard copies at the Guidance Office. Check each paper document and record its status below. Scanning or uploading files is not required.
        </div>
      )}
      <ul className="divide-y divide-slate-100">
        {requirements.map((requirement) => {
          const check = (app.requirement_checks || []).find((item) => item.doc_type === requirement.doc_type);
          const docs = (app.documents || []).filter((doc) => doc.doc_type === requirement.doc_type);
          const accepted = isWalkIn
            ? check?.status === "RECEIVED"
            : docs.some((doc) => doc.status === "ACCEPTED");
          const pending = !isWalkIn && docs.some((doc) => doc.status === "PENDING");
          const rejected = isWalkIn
            ? check?.status === "NEEDS_REPLACEMENT"
            : docs.some((doc) => doc.status === "REJECTED");
          const state = accepted ? "Received" : pending ? "Received · pending review" : rejected ? "Needs replacement" : "Missing";
          const stateClass = accepted ? "bg-green-100 text-green-800" : pending ? "bg-amber-100 text-amber-800" : rejected ? "bg-red-100 text-red-700" : "bg-slate-100 text-slate-700";
          const busy = busyType === requirement.doc_type;
          return (
            <li key={requirement.doc_type} className="py-3">
              <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                <div className="min-w-0">
                  <p className="text-sm font-medium text-slate-900">{requirement.label || requirement.doc_type}</p>
                  {requirement.description && <p className="mt-0.5 text-xs text-slate-500">{requirement.description}</p>}
                  {!requirement.required && <p className="mt-0.5 text-xs text-slate-400">Optional</p>}
                  {isWalkIn && check?.remarks && <p className="mt-1 text-xs text-red-700">Staff note: {check.remarks}</p>}
                  {isWalkIn && check?.checked_by_name && <p className="mt-1 text-[11px] text-slate-400">Checked by {check.checked_by_name} · {formatDateTime(check.checked_at)}</p>}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <span className={`rounded-full px-2.5 py-1 text-xs font-semibold ${stateClass}`}>{state}</span>
                  {canCheck && (
                    <>
                      <button type="button" disabled={busy || accepted} onClick={() => updateCheck(requirement.doc_type, "RECEIVED")} className="inline-flex items-center gap-1 rounded-lg bg-green-600 px-2.5 py-1.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-40">
                        {busy ? <LoaderCircle size={13} className="animate-spin" /> : <Check size={13} />} Mark received
                      </button>
                      <button type="button" disabled={busy || accepted} onClick={() => updateCheck(requirement.doc_type, "NEEDS_REPLACEMENT")} className="inline-flex items-center gap-1 rounded-lg border border-red-200 px-2.5 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50 disabled:opacity-40">
                        <X size={13} /> Needs replacement
                      </button>
                    </>
                  )}
                </div>
              </div>
              {canCheck && !accepted && (
                <input
                  value={remarksByType[requirement.doc_type] ?? check?.remarks ?? ""}
                  onChange={(event) => setRemarksByType((current) => ({ ...current, [requirement.doc_type]: event.target.value }))}
                  placeholder="If replacement is needed, enter the reason here"
                  aria-label={`Staff note for ${requirement.label || requirement.doc_type}`}
                  className="mt-2 w-full rounded-lg border border-slate-200 px-3 py-2 text-xs outline-none focus:border-brand-400 focus:ring-2 focus:ring-brand-100"
                />
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}

export default function AdmissionReviewPage() {
  const { id } = useParams();
  const [app, setApp] = useState(null);
  const [loading, setLoading] = useState(true);

  const [pending, setPending] = useState(null); // status being applied
  const [note, setNote] = useState("");
  const [noteError, setNoteError] = useState("");
  const [busy, setBusy] = useState(false);
  const [finalizing, setFinalizing] = useState(false);
  const [schedules, setSchedules] = useState([]);
  const [scheduleId, setScheduleId] = useState("");
  const [bookingBusy, setBookingBusy] = useState(false);
  const [editingWalkIn, setEditingWalkIn] = useState(false);
  const [editBusy, setEditBusy] = useState(false);
  const [editForm, setEditForm] = useState({});
  const [editErrors, setEditErrors] = useState({});


  const load = useCallback(async () => {
    try {
      const [application, scheduleRows] = await Promise.all([
        adminAdmissionService.get(id),
        adminAdmissionService.examSchedules(),
      ]);
      setApp(application);
      setSchedules(scheduleRows);
    } catch (error) {
      toast.error(admissionErrorMessage(error, "Application not found."));
    } finally {
      setLoading(false);
    }
  }, [id]);

  useEffect(() => { load(); }, [load]);

  const applyStatus = async () => {
    if (NOTE_REQUIRED.includes(pending) && !note.trim()) {
      setNoteError("A note is required for this decision. The applicant will see it.");
      return;
    }
    setBusy(true);
    setNoteError("");
    try {
      setApp(await adminAdmissionService.setStatus(id, pending, note.trim()));
      toast.success(`Marked as ${STATUS_LABELS[pending].toLowerCase()}.`);
      setPending(null);
      setNote("");
    } catch (error) {
      setNoteError(admissionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const finalizeWalkIn = async () => {
    setFinalizing(true);
    try {
      setApp(await adminAdmissionService.submitWalkIn(id));
      toast.success("Walk-in application submitted to the admissions register.");
    } catch (error) {
      const fields = admissionFieldErrors(error);
      const message = Object.values(fields).flat().filter(Boolean).join(" ") || admissionErrorMessage(error);
      toast.error(message);
    } finally {
      setFinalizing(false);
    }
  };

  const assignExam = async () => {
    if (!scheduleId) return;
    setBookingBusy(true);
    try {
      setApp(await adminAdmissionService.bookExam(id, scheduleId));
      toast.success("Entrance examination schedule assigned.");
      setScheduleId("");
    } catch (error) {
      toast.error(admissionErrorMessage(error, "Unable to assign this examination session."));
    } finally {
      setBookingBusy(false);
    }
  };

  const openWalkInEditor = () => {
    setEditForm({
      first_name: app.first_name || "",
      middle_name: app.middle_name || "",
      last_name: app.last_name || "",
      suffix: app.suffix || "",
      birth_date: app.birth_date || "",
      sex: app.sex || "",
      nationality: app.nationality || "",
      address: app.address || "",
      mobile: app.mobile || "",
      email: app.email || "",
      guardian_name: app.guardian_name || "",
      guardian_relationship: app.guardian_relationship || "",
      guardian_mobile: app.guardian_mobile || "",
      previous_school: app.previous_school || "",
      previous_school_address: app.previous_school_address || "",
      last_level_completed: app.last_level_completed || "",
      lrn: app.lrn || "",
      applicant_type: app.applicant_type || "",
      year_level_applying: app.year_level_applying || "",
      first_choice: app.first_choice || "",
      second_choice: app.second_choice || "",
    });
    setEditErrors({});
    setEditingWalkIn(true);
  };

  const saveWalkInApplicant = async (event) => {
    event.preventDefault();
    setEditBusy(true);
    setEditErrors({});

    const payload = { ...editForm };

    // Convert empty program choices to null instead of sending empty strings.
    payload.first_choice = payload.first_choice || null;
    payload.second_choice = payload.second_choice || null;

    try {
      const updated = await adminAdmissionService.updateWalkIn(id, payload);
      setApp(updated);
      setEditingWalkIn(false);
      toast.success("Walk-in applicant information updated.");
    } catch (error) {
      const fields = admissionFieldErrors(error);
      setEditErrors(fields);
      const message = Object.values(fields).flat().filter(Boolean).join(" ");
      toast.error(message || admissionErrorMessage(error, "Unable to update applicant information."));
    } finally {
      setEditBusy(false);
    }
  };

  const updateEditField = (field, value) => {
    setEditForm((current) => ({ ...current, [field]: value }));
    setEditErrors((current) => ({ ...current, [field]: undefined }));
  };



  if (loading) {
    return <div className="flex justify-center py-20"><LoaderCircle className="animate-spin text-slate-400" /></div>;
  }

  if (!app) {
    return (
      <div className="space-y-3">
        <p className="text-sm text-slate-600">This application could not be found.</p>
        <Link to="/dashboard/admissions" className="text-sm font-semibold text-brand-700 hover:underline">Back to admissions</Link>
      </div>
    );
  }

  const isCollege = app.education_level === "COLLEGE";
  const localNow = new Date();
  const localToday = `${localNow.getFullYear()}-${String(localNow.getMonth() + 1).padStart(2, "0")}-${String(localNow.getDate()).padStart(2, "0")}`;

  return (
    <div className="animate-fade-up space-y-6">
      <Link to="/dashboard/admissions" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft size={16} /> All applications
      </Link>

      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
        <div className="min-w-0">
          <h1 className="text-2xl font-semibold tracking-[-0.03em] text-slate-900 sm:text-[28px]">
            {[app.first_name, app.middle_name, app.last_name, app.suffix].filter(Boolean).join(" ")}
          </h1>
          <p className="mt-1 text-sm text-slate-500">
            {app.reference_no} · {app.source_label || "Online"} · {app.education_level_label} · {app.period_label}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-3">
          {app.source !== "WALK_IN" && (
            <Link
              to={`/dashboard/messages/${app.id}`}
              className="inline-flex h-10 items-center gap-2 rounded-xl bg-brand-700 px-4 text-sm font-semibold text-white shadow-brand transition hover:bg-brand-600"
            >
              <MessageCircle size={16} aria-hidden="true" /> Message applicant
            </Link>
          )}
          <StatusBadge status={app.status} label={app.status_label} />
        </div>
      </div>

      {/* Clear review guidance */}
      <Card title="Application review progress">
        <div className="grid gap-3 sm:grid-cols-3">
          <div className={`rounded-xl border p-3 ${app.source === "WALK_IN" ? "border-sky-200 bg-sky-50" : app.documents.some((doc) => doc.status === "PENDING") ? "border-amber-200 bg-amber-50" : "border-emerald-200 bg-emerald-50"}`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">{app.source === "WALK_IN" ? "Physical documents" : "Uploaded documents"}</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{app.source === "WALK_IN" ? `${(app.requirement_checks || []).filter((item) => item.status === "RECEIVED").length} requirements received` : app.documents.filter((doc) => doc.status === "PENDING").length > 0 ? `${app.documents.filter((doc) => doc.status === "PENDING").length} pending review` : "Review submitted files"}</p>
            <p className="mt-1 text-xs text-slate-600">{app.source === "WALK_IN" ? "Staff records which hard copies were physically checked." : "Open each document below and mark it accepted or rejected with a clear reason."}</p>
          </div>
          <div className={`rounded-xl border p-3 ${app.status === "APPROVED" ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Application decision</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{app.status_label}</p>
            <p className="mt-1 text-xs text-slate-600">Use the decision actions below only after checking the applicant details and requirements.</p>
          </div>
          <div className={`rounded-xl border p-3 ${app.exam_booking ? "border-emerald-200 bg-emerald-50" : "border-slate-200 bg-slate-50"}`}>
            <p className="text-xs font-semibold uppercase tracking-wide text-slate-500">Entrance examination</p>
            <p className="mt-1 text-sm font-semibold text-slate-900">{app.exam_booking ? "Schedule booked" : app.source === "WALK_IN" ? "Staff scheduling after requirements" : app.status === "APPROVED" ? "Awaiting student booking" : "Available after approval"}</p>
            <p className="mt-1 text-xs text-slate-600">Exam scheduling is separate from admission approval and enrollment.</p>
          </div>
        </div>
      </Card>

      {/* Decision actions */}
      <Card title="Application decision">
        {app.status === "ENROLLED" ? (
          <p className="text-sm text-slate-700">
            Enrolled on {formatDate(app.enrolled_at)} with Student ID{" "}
            <strong className="font-mono">{app.student_id}</strong>.
          </p>
        ) : (
          <div className="space-y-4">
            {app.source === "WALK_IN" && ["DRAFT", "DOCUMENTS_REQUIRED"].includes(app.status) && (
              <div className="rounded-xl border border-brand-200 bg-brand-50 p-4">
                <p className="text-sm font-semibold text-brand-950">Complete walk-in intake</p>
                <p className="mt-1 text-xs leading-5 text-brand-900">Check the applicant’s physical hard copies and mark each required document as Received. If a document is missing or needs replacement, record the reason below. No scan or upload is required.</p>
                {Object.keys(app.submit_errors || {}).length > 0 && (
                  <ul className="mt-3 list-disc space-y-1 pl-5 text-xs text-brand-900">
                    {Object.values(app.submit_errors).map((message, index) => <li key={index}>{Array.isArray(message) ? message.join(" ") : message}</li>)}
                  </ul>
                )}
                <button type="button" onClick={finalizeWalkIn} disabled={finalizing || Object.keys(app.submit_errors || {}).length > 0} className="mt-3 inline-flex items-center gap-2 rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50">
                  {finalizing && <LoaderCircle size={15} className="animate-spin" />}
                  {app.status === "DRAFT" ? "Submit walk-in application" : "Resubmit updated application"}
                </button>
              </div>
            )}
            {app.allowed_next.length > 0 ? (
              <div className="flex flex-wrap gap-2">
                {app.allowed_next.map((status) => (
                  <button
                    key={status}
                    type="button"
                    onClick={() => { setPending(status); setNote(""); setNoteError(""); }}
                    className={`rounded-lg px-3.5 py-2 text-sm font-semibold ${ACTION_STYLE[status]} ${pending === status ? "ring-2 ring-offset-2 ring-slate-400" : ""}`}
                  >
                    {ACTION_LABEL[status]}
                  </button>
                ))}
              </div>
            ) : (
              !(["DRAFT", "DOCUMENTS_REQUIRED"].includes(app.status) && app.source === "WALK_IN") && app.status !== "APPROVED" && (
                <p className="text-sm text-slate-500">No further decisions are available for this status.</p>
              )
            )}

            {pending && (
              <div className="rounded-xl bg-slate-50 p-4">
                <label className="block text-sm font-medium text-slate-700" htmlFor="note">
                  Note to the applicant{NOTE_REQUIRED.includes(pending) ? " (required)" : " (optional)"}
                </label>
                <textarea
                  id="note"
                  rows={3}
                  value={note}
                  onChange={(e) => setNote(e.target.value)}
                  className="mt-1.5 w-full rounded-lg border border-slate-300 px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20"
                />
                {noteError && <p role="alert" className="mt-1 text-sm font-medium text-red-600">{noteError}</p>}
                <div className="mt-3 flex gap-2">
                  <button type="button" onClick={applyStatus} disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
                    Confirm: {ACTION_LABEL[pending]}
                  </button>
                  <button type="button" onClick={() => setPending(null)} className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-white">
                    Cancel
                  </button>
                </div>
              </div>
            )}

            {app.status === "APPROVED" && (
              <div className="rounded-xl border border-green-200 bg-green-50 p-4 text-sm text-green-900">
                <p className="font-semibold">Application approved</p>

                <p className="mt-1">
                  {app.source === "WALK_IN"
                    ? "The application has been approved. The Guidance Office staff will assign an available entrance examination schedule. Once assigned, the examination details will automatically be sent to the applicant's provided email address, if available."
                    : "The applicant can now choose an available entrance examination schedule through their applicant portal."}
                </p>

                {app.exam_booking && (
                  <p className="mt-2">
                    Examination schedule: {formatDate(app.exam_booking.exam_date)} ·{" "}
                    {app.exam_booking.start_time?.slice(0, 5)} · {app.exam_booking.venue}
                  </p>
                )}

                {app.source === "WALK_IN" && !app.exam_booking && (
                  <p className="mt-2 font-medium">
                    Awaiting examination schedule assignment by staff.
                  </p>
                )}
              </div>
            )}
          </div>
        )}
        {app.decision_reason && (
          <p className="mt-4 text-sm text-slate-600"><span className="font-medium">Last note:</span> {app.decision_reason}</p>
        )}
      </Card>

      <div className="grid gap-6 lg:grid-cols-2">
        <Card title="Personal information">
          {app.source === "WALK_IN" && !["ENROLLED", "WITHDRAWN"].includes(app.status) && (
            <div className="mb-4 flex justify-end">
              <button
                type="button"
                onClick={openWalkInEditor}
                className="rounded-lg bg-brand-600 px-3.5 py-2 text-sm font-semibold text-white hover:bg-brand-700"
              >
                Edit applicant
              </button>
            </div>
          )}

          <dl className="grid gap-4 sm:grid-cols-2">
            <Info label="Birth date">{formatDate(app.birth_date)}</Info>
            <Info label="Sex">{app.sex}</Info>
            <Info label="Nationality">{app.nationality}</Info>
            <Info label="Mobile">{app.mobile}</Info>
            <Info label="Email">{app.email}</Info>
            <Info label="Applicant account">
              {app.source === "WALK_IN" && !app.account_email ? "No portal account (walk-in)" : `${app.account_email || "—"} ${app.email_verified ? "(verified)" : "(not verified)"}`}
            </Info>
            <div className="sm:col-span-2"><Info label="Address">{app.address}</Info></div>
          </dl>
          {app.source === "WALK_IN" && !app.email && (
            <p className="mt-4 rounded-lg bg-amber-50 px-3 py-2 text-xs leading-5 text-amber-800">
              No email address was provided. The guidance office must contact the applicant directly with examination and admission updates.
            </p>
          )}
        </Card>

        <Card title="Applying for">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Info label="Applicant type">{app.applicant_type}</Info>
            <Info label={isCollege ? "Year level" : "Grade level"}>{app.year_level_applying}</Info>
            {isCollege && <Info label="First choice">{app.first_choice_name}</Info>}
            {isCollege && <Info label="Second choice">{app.second_choice_name}</Info>}
            <Info label="Previous school">{app.previous_school}</Info>
            <Info label="School address">{app.previous_school_address}</Info>
            <Info label="Last level completed">{app.last_level_completed}</Info>
            <Info label="LRN">{app.lrn}</Info>
          </dl>
        </Card>

        <Card title="Parent or guardian">
          <dl className="grid gap-4 sm:grid-cols-2">
            <Info label="Name">{app.guardian_name}</Info>
            <Info label="Relationship">{app.guardian_relationship}</Info>
            <Info label="Mobile">{app.guardian_mobile}</Info>
          </dl>
        </Card>

        <Card title="History">
          <ol className="space-y-3">
            {app.history.map((h) => (
              <li key={h.id} className="text-sm">
                <div className="flex flex-wrap items-center gap-2">
                  <StatusBadge status={h.to_status} />
                  <span className="text-xs text-slate-500">
                    {formatDateTime(h.created_at)} · {h.changed_by_name}
                  </span>
                </div>
                {h.note && <p className="mt-1 text-slate-600">{h.note}</p>}
              </li>
            ))}
          </ol>
        </Card>
      </div>

      <Card title={app.source === "WALK_IN" ? "Physical hard-copy requirements" : "Requirement checklist"}>
        <p className="mb-2 text-xs text-slate-500">{app.source === "WALK_IN" ? "Record the documents physically submitted and checked at your Office. The system keeps the staff verification record; it does not require a digital copy." : "Review the files uploaded by the online applicant and mark each document accepted or rejected."}</p>
        <RequirementChecklist app={app} onChanged={load} />
      </Card>

      {app.source !== "WALK_IN" && (
        <Card title={`Uploaded documents (${app.documents.length})`}>
          {app.documents.length === 0 ? (
            <p className="text-sm text-slate-500">No documents were uploaded.</p>
          ) : (
            <ul className="divide-y divide-slate-100">
              {app.documents.map((doc) => (
                <DocumentReview key={doc.id} doc={doc} onChanged={load} />
              ))}
            </ul>
          )}
        </Card>
      )}

      <Card title="Entrance examination scheduling">
        {app.exam_booking ? (
          <div className="rounded-xl border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900">
            <p className="font-semibold">Examination session assigned</p>
            <p className="mt-1">{app.exam_booking.title} · {formatDate(app.exam_booking.exam_date)} · {app.exam_booking.start_time?.slice(0, 5)}–{app.exam_booking.end_time?.slice(0, 5)}</p>
            <p className="mt-1">{app.exam_booking.venue}</p>
          </div>
        ) : (app.source === "WALK_IN" && ["SUBMITTED", "UNDER_REVIEW", "APPROVED"].includes(app.status)) || (app.source !== "WALK_IN" && app.status === "APPROVED") ? (
          <div className="space-y-3">
            <p className="text-sm text-slate-600">Assign an available session with remaining seats. Walk-in applicants must have all required documents marked Received first.</p>
            <div className="flex flex-col gap-2 sm:flex-row">
              <select className="min-w-0 flex-1 rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-700 focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20" value={scheduleId} onChange={(e) => setScheduleId(e.target.value)}>
                <option value="">Select an examination session</option>
                {schedules.filter((s) => s.education_level === app.education_level && s.period === app.period && s.is_active && s.seats_remaining > 0 && s.exam_date >= localToday).map((s) => (
                  <option key={s.id} value={s.id}>{formatDate(s.exam_date)} · {s.start_time?.slice(0, 5)} · {s.venue} · {s.seats_remaining} seat(s) left</option>
                ))}
              </select>
              <button type="button" onClick={assignExam} disabled={!scheduleId || bookingBusy} className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-50">
                {bookingBusy ? <LoaderCircle size={15} className="animate-spin" /> : <CalendarDays size={15} />} Assign exam
              </button>
            </div>
            {schedules.filter((s) => s.education_level === app.education_level && s.period === app.period && s.is_active && s.seats_remaining > 0 && s.exam_date >= localToday).length === 0 && <p className="text-xs text-amber-700">No active examination sessions with available seats are configured for this admission period.</p>}
          </div>
        ) : (
          <p className="text-sm text-slate-500">Examination scheduling is available after the application reaches the appropriate review stage.</p>
        )}
      </Card>

      {editingWalkIn && (
        <div className="fixed inset-0 z-[100] flex items-center justify-center overflow-y-auto bg-slate-950/60 p-3 sm:p-6">
          <div className="my-auto w-full max-w-3xl overflow-hidden rounded-2xl bg-white shadow-2xl">
            <div className="flex items-center justify-between border-b border-slate-200 px-5 py-4 sm:px-6">
              <div>
                <h2 className="text-lg font-semibold text-slate-900">
                  Edit walk-in applicant
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Correct the information recorded by the Admissions Office.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setEditingWalkIn(false)}
                disabled={editBusy}
                className="rounded-lg p-2 text-slate-500 hover:bg-slate-100 hover:text-slate-900 disabled:opacity-50"
                aria-label="Close editor"
              >
                <X size={20} />
              </button>
            </div>

            <form onSubmit={saveWalkInApplicant}>
              <div className="max-h-[70vh] space-y-6 overflow-y-auto px-5 py-5 sm:px-6">
                <div>
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">
                    Personal information
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ["first_name", "First name", "text"],
                      ["middle_name", "Middle name", "text"],
                      ["last_name", "Last name", "text"],
                      ["suffix", "Suffix", "text"],
                      ["birth_date", "Birth date", "date"],
                      ["sex", "Sex", "text"],
                      ["nationality", "Nationality", "text"],
                      ["mobile", "Mobile number", "tel"],
                      ["email", "Email address", "email"],
                      ["lrn", "LRN", "text"],
                    ].map(([field, label, type]) => (
                      <div key={field}>
                        <label
                          htmlFor={`walkin-${field}`}
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          {label}
                        </label>
                        <input
                          id={`walkin-${field}`}
                          type={type}
                          value={editForm[field] ?? ""}
                          onChange={(event) =>
                            updateEditField(field, event.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                        {editErrors[field] && (
                          <p className="mt-1 text-xs text-red-600">
                            {Array.isArray(editErrors[field])
                              ? editErrors[field].join(" ")
                              : editErrors[field]}
                          </p>
                        )}
                      </div>
                    ))}

                    <div className="sm:col-span-2">
                      <label
                        htmlFor="walkin-address"
                        className="mb-1 block text-xs font-medium text-slate-600"
                      >
                        Home address
                      </label>
                      <textarea
                        id="walkin-address"
                        rows={2}
                        value={editForm.address ?? ""}
                        onChange={(event) =>
                          updateEditField("address", event.target.value)
                        }
                        className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                      />
                      {editErrors.address && (
                        <p className="mt-1 text-xs text-red-600">
                          {editErrors.address}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">
                    Parent or guardian
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ["guardian_name", "Parent or guardian name"],
                      ["guardian_relationship", "Relationship"],
                      ["guardian_mobile", "Guardian mobile number"],
                    ].map(([field, label]) => (
                      <div key={field}>
                        <label
                          htmlFor={`walkin-${field}`}
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          {label}
                        </label>
                        <input
                          id={`walkin-${field}`}
                          type="text"
                          value={editForm[field] ?? ""}
                          onChange={(event) =>
                            updateEditField(field, event.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                        {editErrors[field] && (
                          <p className="mt-1 text-xs text-red-600">
                            {editErrors[field]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                <div className="border-t border-slate-100 pt-5">
                  <h3 className="mb-3 text-sm font-semibold text-slate-900">
                    Previous education
                  </h3>
                  <div className="grid gap-3 sm:grid-cols-2">
                    {[
                      ["previous_school", "Previous school"],
                      ["previous_school_address", "School address"],
                      ["last_level_completed", "Last level completed"],
                      ["year_level_applying", "Year or grade level applying for"],
                      ["applicant_type", "Applicant type"],
                    ].map(([field, label]) => (
                      <div key={field}>
                        <label
                          htmlFor={`walkin-${field}`}
                          className="mb-1 block text-xs font-medium text-slate-600"
                        >
                          {label}
                        </label>
                        <input
                          id={`walkin-${field}`}
                          type="text"
                          value={editForm[field] ?? ""}
                          onChange={(event) =>
                            updateEditField(field, event.target.value)
                          }
                          className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                        />
                        {editErrors[field] && (
                          <p className="mt-1 text-xs text-red-600">
                            {editErrors[field]}
                          </p>
                        )}
                      </div>
                    ))}
                  </div>
                </div>

                {isCollege && (
                  <div className="border-t border-slate-100 pt-5">
                    <h3 className="mb-1 text-sm font-semibold text-slate-900">
                      College program choices
                    </h3>
                    <p className="mb-3 text-xs leading-5 text-slate-500">
                      Enter the program record IDs for the first and second
                      choices. Leave the second choice blank if there is none.
                    </p>
                    <div className="grid gap-3 sm:grid-cols-2">
                      {[
                        ["first_choice", "First-choice program ID"],
                        ["second_choice", "Second-choice program ID"],
                      ].map(([field, label]) => (
                        <div key={field}>
                          <label
                            htmlFor={`walkin-${field}`}
                            className="mb-1 block text-xs font-medium text-slate-600"
                          >
                            {label}
                          </label>
                          <input
                            id={`walkin-${field}`}
                            type="number"
                            min="1"
                            value={editForm[field] ?? ""}
                            onChange={(event) =>
                              updateEditField(field, event.target.value)
                            }
                            className="w-full rounded-lg border border-slate-300 px-3 py-2.5 text-sm outline-none focus:border-brand-500 focus:ring-2 focus:ring-brand-500/20"
                          />
                          {editErrors[field] && (
                            <p className="mt-1 text-xs text-red-600">
                              {editErrors[field]}
                            </p>
                          )}
                        </div>
                      ))}
                    </div>
                  </div>
                )}

                <div className="rounded-xl border border-sky-100 bg-sky-50 p-3 text-xs leading-5 text-sky-900">
                  Updating this information does not create an applicant
                  account or require the applicant to upload documents again.
                  The physical hard-copy checklist remains intact.
                </div>
              </div>

              <div className="flex flex-col-reverse gap-2 border-t border-slate-200 bg-slate-50 px-5 py-4 sm:flex-row sm:justify-end sm:px-6">
                <button
                  type="button"
                  onClick={() => setEditingWalkIn(false)}
                  disabled={editBusy}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-100 disabled:opacity-50"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={editBusy}
                  className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {editBusy && (
                    <LoaderCircle size={15} className="animate-spin" />
                  )}
                  {editBusy ? "Saving changes..." : "Save applicant information"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
