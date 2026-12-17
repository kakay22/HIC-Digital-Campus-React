import { useEffect, useMemo, useState } from "react";
import { createPortal } from "react-dom";
import { CheckCircle2, LoaderCircle, Printer, X } from "lucide-react";
import { useNavigate } from "react-router-dom";
import toast from "react-hot-toast";

import { adminAdmissionService } from "../../services/adminAdmissionService";
import {
  admissionErrorMessage,
  admissionFieldErrors,
} from "../../services/admissionService";

const inputClass =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-sm text-slate-800 outline-none transition focus:border-brand-500 focus:ring-2 focus:ring-brand-500/15";

const LEVELS = {
  COLLEGE: ["1st Year", "2nd Year", "3rd Year", "4th Year", "5th Year"],
  BASIC: ["Kindergarten", ...Array.from({ length: 12 }, (_, i) => `Grade ${i + 1}`)],
};

const emptyForm = {
  education_level: "COLLEGE",
  period: "",
  applicant_type: "NEW",
  first_name: "",
  middle_name: "",
  last_name: "",
  suffix: "",
  birth_date: "",
  sex: "",
  nationality: "Filipino",
  address: "",
  mobile: "",
  email: "",
  guardian_name: "",
  guardian_relationship: "",
  guardian_mobile: "",
  previous_school: "",
  previous_school_address: "",
  last_level_completed: "",
  lrn: "",
  year_level_applying: "",
  first_choice: "",
  second_choice: "",
};

function Field({ label, error, children, required = false, className = "" }) {
  return (
    <label className={`block ${className}`}>
      <span className="mb-1.5 block text-xs font-semibold text-slate-600">
        {label}{required && <span className="text-red-500"> *</span>}
      </span>
      {children}
      {error && <span className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

export default function WalkInApplicationModal({ onClose, onCreated }) {
  const navigate = useNavigate();
  const [form, setForm] = useState(emptyForm);
  const [periods, setPeriods] = useState([]);
  const [programs, setPrograms] = useState([]);
  const [loadingLookups, setLoadingLookups] = useState(true);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState({});
  const [created, setCreated] = useState(null);

  useEffect(() => {
    let alive = true;
    Promise.all([adminAdmissionService.periods(), adminAdmissionService.programs()])
      .then(([periodRows, programRows]) => {
        if (!alive) return;
        setPeriods(periodRows);
        setPrograms(programRows);
      })
      .catch((error) => toast.error(admissionErrorMessage(error, "Unable to load admission options.")))
      .finally(() => alive && setLoadingLookups(false));
    return () => { alive = false; };
  }, []);

  const acceptingPeriods = useMemo(
    () => periods.filter((p) => p.education_level === form.education_level && p.is_accepting),
    [periods, form.education_level],
  );
  const availablePrograms = useMemo(
    () => programs.filter((p) => p.education_level === form.education_level && p.is_active),
    [programs, form.education_level],
  );

  const update = (key, value) => {
    setForm((current) => ({ ...current, [key]: value }));
    setErrors((current) => ({ ...current, [key]: undefined }));
  };

  const changeDivision = (education_level) => {
    setForm((current) => ({
      ...current,
      education_level,
      period: "",
      year_level_applying: "",
      first_choice: "",
      second_choice: "",
    }));
    setErrors({});
  };

  const submit = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    const payload = { ...form };
    delete payload.education_level;
    payload.first_choice = payload.first_choice || null;
    payload.second_choice = payload.second_choice || null;
    try {
      const application = await adminAdmissionService.createWalkIn(payload);
      setCreated(application);
      onCreated?.(application);
      toast.success("Walk-in application recorded.");
    } catch (error) {
      setErrors(admissionFieldErrors(error));
      toast.error(admissionErrorMessage(error, "Unable to create the walk-in application."));
    } finally {
      setBusy(false);
    }
  };

  const printReceipt = () => window.print();

  return createPortal(
    <div className="walkin-overlay fixed inset-0 z-[9999] flex items-center justify-center bg-slate-950/55 p-3 backdrop-blur-sm sm:p-4">
      <style>{`
        @media print {
          body * { visibility: hidden !important; }
          .walkin-overlay, .walkin-panel, .walkin-scroll { position: static !important; display: block !important; max-height: none !important; overflow: visible !important; backdrop-filter: none !important; }
          .walkin-print-area, .walkin-print-area * { visibility: visible !important; }
          .walkin-print-area { position: absolute !important; inset: 0 auto auto 0 !important; width: 100% !important; margin: 0 !important; border: 0 !important; box-shadow: none !important; }
          .walkin-no-print { display: none !important; }
        }
      `}</style>
      <div className="walkin-panel flex max-h-full w-full max-w-3xl flex-col overflow-hidden rounded-2xl bg-white shadow-2xl sm:max-h-[min(850px,94dvh)]">
        <div className="walkin-no-print flex shrink-0 items-start justify-between gap-3 border-b border-slate-200 bg-white px-5 py-4 sm:px-6">
          <div>
            <h2 className="mt-1 text-lg font-semibold text-slate-900">
              {created ? "Walk-in acknowledgment" : "Walk-in application"}
            </h2>
            <p className="mt-1 text-sm text-slate-500">
              {created ? "The record has been created. Print this acknowledgment for the applicant." : "Encode the applicant's information. An applicant portal account and email address are not required."}
            </p>
          </div>
          <button type="button" onClick={onClose} className="shrink-0 rounded-lg p-2 text-slate-500 hover:bg-slate-100" aria-label="Close">
            <X size={19} />
          </button>
        </div>

        {created ? (
          <div className="walkin-scroll min-h-0 flex-1 overflow-y-auto p-5 sm:p-6">
            <div className="walkin-print-area mx-auto max-w-xl rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
              <div className="text-center">
                <p className="text-xs font-bold uppercase tracking-[0.18em] text-slate-500">Holy Infant College</p>
                <h3 className="mt-2 text-xl font-bold text-slate-900">Admissions Acknowledgment</h3>
                <p className="mt-1 text-xs text-slate-500">Walk-in application record</p>
              </div>
              <div className="my-6 rounded-lg border-2 border-dashed border-brand-300 bg-brand-50 px-4 py-4 text-center">
                <p className="text-[11px] font-bold uppercase tracking-wider text-brand-700">Application reference number</p>
                <p className="mt-1 font-mono text-2xl font-bold tracking-wide text-brand-950">{created.reference_no}</p>
              </div>
              <dl className="grid grid-cols-2 gap-x-5 gap-y-4 text-sm">
                <div className="col-span-2"><dt className="text-xs text-slate-500">Applicant</dt><dd className="mt-0.5 font-semibold text-slate-900">{created.full_name}</dd></div>
                <div><dt className="text-xs text-slate-500">Division</dt><dd className="mt-0.5 font-medium text-slate-900">{created.education_level_label}</dd></div>
                <div><dt className="text-xs text-slate-500">Applicant type</dt><dd className="mt-0.5 font-medium text-slate-900">{created.applicant_type}</dd></div>
                <div><dt className="text-xs text-slate-500">Applying for</dt><dd className="mt-0.5 font-medium text-slate-900">{created.year_level_applying || "—"}</dd></div>
                <div><dt className="text-xs text-slate-500">Admission period</dt><dd className="mt-0.5 font-medium text-slate-900">{created.period_label}</dd></div>
                <div><dt className="text-xs text-slate-500">Date recorded</dt><dd className="mt-0.5 font-medium text-slate-900">{new Date().toLocaleDateString("en-PH", { year: "numeric", month: "long", day: "numeric" })}</dd></div>
                <div><dt className="text-xs text-slate-500">Submission channel</dt><dd className="mt-0.5 font-semibold text-slate-900">Walk-in</dd></div>
              </dl>
              <div className="mt-6 border-t border-slate-200 pt-4 text-xs leading-5 text-slate-600">
                This acknowledges that the Guidance Office has recorded the applicant's walk-in information. Keep this reference number for follow-up. Admission is not yet approved, and examination scheduling is subject to completion and verification of requirements.
              </div>
              <div className="mt-8 grid grid-cols-2 gap-8 text-center text-xs text-slate-500">
                <div className="border-t border-slate-400 pt-2">Applicant / Guardian</div>
                <div className="border-t border-slate-400 pt-2">Guidance office</div>
              </div>
            </div>
            <div className="walkin-no-print mt-5 flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
              <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Close</button>
              <button type="button" onClick={() => { onClose(); navigate(`/dashboard/admissions/${created.id}`); }} className="rounded-lg border border-brand-200 px-4 py-2.5 text-sm font-semibold text-brand-700 hover:bg-brand-50">Open application</button>
              <button type="button" onClick={printReceipt} className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-brand-700"><Printer size={16} /> Print acknowledgment</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} className="min-h-0 flex-1 overflow-y-auto overscroll-contain p-5 sm:p-6">
            {loadingLookups ? (
              <div className="flex justify-center py-16"><LoaderCircle className="animate-spin text-brand-600" /></div>
            ) : (
              <div className="space-y-6">
                <section>
                  <h3 className="text-sm font-semibold text-slate-900">Admission details</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Field label="Division" required>
                      <select className={inputClass} value={form.education_level} onChange={(e) => changeDivision(e.target.value)}>
                        <option value="COLLEGE">College</option><option value="BASIC">Basic Education</option>
                      </select>
                    </Field>
                    <Field label="Admission period" required error={errors.period}>
                      <select className={inputClass} value={form.period} onChange={(e) => update("period", e.target.value)} required>
                        <option value="">Select open period</option>
                        {acceptingPeriods.map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}
                      </select>
                      {acceptingPeriods.length === 0 && <span className="mt-1 block text-xs text-amber-700">No accepting period for this division.</span>}
                    </Field>
                    <Field label="Applicant type" required>
                      <select className={inputClass} value={form.applicant_type} onChange={(e) => update("applicant_type", e.target.value)}>
                        <option value="NEW">New student</option><option value="TRANSFEREE">Transferee</option><option value="RETURNEE">Returning student</option>
                      </select>
                    </Field>
                    <Field label={form.education_level === "COLLEGE" ? "Year level applying" : "Grade level applying"} required error={errors.year_level_applying}>
                      <select className={inputClass} value={form.year_level_applying} onChange={(e) => update("year_level_applying", e.target.value)} required>
                        <option value="">Select level</option>{LEVELS[form.education_level].map((level) => <option key={level}>{level}</option>)}
                      </select>
                    </Field>
                    {form.education_level === "COLLEGE" && <>
                      <Field label="First-choice program" required error={errors.first_choice}>
                        <select className={inputClass} value={form.first_choice} onChange={(e) => update("first_choice", e.target.value)} required>
                          <option value="">Select program</option>{availablePrograms.map((p) => <option key={p.id} value={p.id}>{p.code ? `${p.code} — ` : ""}{p.name}</option>)}
                        </select>
                      </Field>
                      <Field label="Second-choice program" error={errors.second_choice}>
                        <select className={inputClass} value={form.second_choice} onChange={(e) => update("second_choice", e.target.value)}>
                          <option value="">None</option>{availablePrograms.filter((p) => String(p.id) !== form.first_choice).map((p) => <option key={p.id} value={p.id}>{p.code ? `${p.code} — ` : ""}{p.name}</option>)}
                        </select>
                      </Field>
                    </>}
                  </div>
                </section>

                <section className="border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-semibold text-slate-900">Applicant information</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                    <Field label="First name" required error={errors.first_name}><input className={inputClass} value={form.first_name} onChange={(e) => update("first_name", e.target.value)} required /></Field>
                    <Field label="Middle name"><input className={inputClass} value={form.middle_name} onChange={(e) => update("middle_name", e.target.value)} /></Field>
                    <Field label="Last name" required error={errors.last_name}><input className={inputClass} value={form.last_name} onChange={(e) => update("last_name", e.target.value)} required /></Field>
                    <Field label="Suffix"><input className={inputClass} placeholder="Jr., III" value={form.suffix} onChange={(e) => update("suffix", e.target.value)} /></Field>
                    <Field label="Birth date" required error={errors.birth_date}><input type="date" className={inputClass} value={form.birth_date} onChange={(e) => update("birth_date", e.target.value)} required /></Field>
                    <Field label="Sex" required error={errors.sex}><select className={inputClass} value={form.sex} onChange={(e) => update("sex", e.target.value)} required><option value="">Select</option><option value="MALE">Male</option><option value="FEMALE">Female</option></select></Field>
                    <Field label="Nationality"><input className={inputClass} value={form.nationality} onChange={(e) => update("nationality", e.target.value)} /></Field>
                    <Field label="Mobile number" required error={errors.mobile}><input className={inputClass} value={form.mobile} onChange={(e) => update("mobile", e.target.value)} required /></Field>
                    <Field label="Email address (optional)" error={errors.email}><input type="email" className={inputClass} value={form.email} onChange={(e) => update("email", e.target.value)} /></Field>
                    <Field label="LRN (12 digits)" error={errors.lrn}><input inputMode="numeric" maxLength={12} className={inputClass} value={form.lrn} onChange={(e) => update("lrn", e.target.value.replace(/\D/g, ""))} /></Field>
                    <Field label="Home address" required error={errors.address} className="sm:col-span-2 lg:col-span-4"><textarea rows={2} className={inputClass} value={form.address} onChange={(e) => update("address", e.target.value)} required /></Field>
                  </div>
                </section>

                {form.education_level === "BASIC" && <section className="border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-semibold text-slate-900">Parent or guardian</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-3">
                    <Field label="Guardian name" required error={errors.guardian_name}><input className={inputClass} value={form.guardian_name} onChange={(e) => update("guardian_name", e.target.value)} required /></Field>
                    <Field label="Relationship"><input className={inputClass} value={form.guardian_relationship} onChange={(e) => update("guardian_relationship", e.target.value)} /></Field>
                    <Field label="Guardian mobile" required error={errors.guardian_mobile}><input className={inputClass} value={form.guardian_mobile} onChange={(e) => update("guardian_mobile", e.target.value)} required /></Field>
                  </div>
                </section>}

                <section className="border-t border-slate-100 pt-5">
                  <h3 className="text-sm font-semibold text-slate-900">Previous school</h3>
                  <div className="mt-3 grid gap-3 sm:grid-cols-2">
                    <Field label="Previous school" required error={errors.previous_school}><input className={inputClass} value={form.previous_school} onChange={(e) => update("previous_school", e.target.value)} required /></Field>
                    <Field label="Last level completed" required error={errors.last_level_completed}><input className={inputClass} value={form.last_level_completed} onChange={(e) => update("last_level_completed", e.target.value)} required /></Field>
                    <Field label="School address" error={errors.previous_school_address} className="sm:col-span-2"><input className={inputClass} value={form.previous_school_address} onChange={(e) => update("previous_school_address", e.target.value)} /></Field>
                  </div>
                </section>

                {errors.non_field_errors && <p role="alert" className="text-sm text-red-600">{errors.non_field_errors}</p>}
                <div className="flex flex-col-reverse gap-2 border-t border-slate-100 pt-4 sm:flex-row sm:justify-end">
                  <button type="button" onClick={onClose} className="rounded-lg border border-slate-300 px-4 py-2.5 text-sm font-semibold text-slate-700 hover:bg-slate-50">Cancel</button>
                  <button type="submit" disabled={busy || !acceptingPeriods.length} className="inline-flex items-center justify-center gap-2 rounded-lg bg-brand-600 px-5 py-2.5 text-sm font-semibold text-white hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-50">
                    {busy ? <LoaderCircle size={16} className="animate-spin" /> : <CheckCircle2 size={16} />}
                    {busy ? "Creating record…" : "Create walk-in record"}
                  </button>
                </div>
              </div>
            )}
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}