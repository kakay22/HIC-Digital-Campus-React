import { useCallback, useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { ArrowLeft, LoaderCircle } from "lucide-react";
import toast from "react-hot-toast";

import { adminAdmissionService } from "../../services/adminAdmissionService";
import {
  admissionErrorMessage,
  admissionFieldErrors,
} from "../../services/admissionService";
import { Modal } from "../../components/admissions/ExamCalendar";
import { formatDate } from "../../components/admissions/ui";

const input =
  "w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm focus:border-brand-500 focus:outline-none focus:ring-2 focus:ring-brand-500/20";

const LEVEL = { COLLEGE: "College", BASIC: "Basic Education" };

function Label({ text, error, children }) {
  return (
    <label className="block">
      <span className="mb-1 block text-xs font-medium text-slate-600">{text}</span>
      {children}
      {error && <span role="alert" className="mt-1 block text-xs font-medium text-red-600">{error}</span>}
    </label>
  );
}

function PeriodsCard() {
  const [open, setOpen] = useState(false);
  const empty = {
    education_level: "COLLEGE", school_year: "", intake: "",
    start_date: "", end_date: "",
  };
  const [periods, setPeriods] = useState([]);
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setPeriods(await adminAdmissionService.periods());
    } catch {
      toast.error("Unable to load admission periods.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await adminAdmissionService.createPeriod(form);
      toast.success("Admission period created."); setOpen(false);
      setForm(empty);
      await load();
    } catch (error) {
      setErrors(admissionFieldErrors(error));
      toast.error(admissionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (period) => {
    try {
      if (period.is_open) await adminAdmissionService.closePeriod(period.id);
      else await adminAdmissionService.openPeriod(period.id);
      toast.success(period.is_open ? "Period closed." : "Period opened. Any other open period for this division was closed.");
      await load();
    } catch (error) {
      toast.error(admissionErrorMessage(error));
    }
  };

  return (
    <section className="card p-5">
      <h2 className="text-base font-semibold text-slate-900">Admission periods</h2>
      <p className="mt-1 text-sm text-slate-500">
        Applicants can only apply while a period is open and today falls between its dates.
      </p>

      {loading ? (
        <LoaderCircle className="mx-auto my-8 animate-spin text-slate-400" />
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {periods.length === 0 && <li className="py-4 text-sm text-slate-500">No periods yet.</li>}
          {periods.map((p) => (
            <li key={p.id} className="flex flex-col gap-2 py-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <p className="text-sm font-medium text-slate-900">{p.label}</p>
                <p className="text-xs text-slate-500">
                  {formatDate(p.start_date)} to {formatDate(p.end_date)}
                  {p.is_open && (p.is_accepting ? " · accepting now" : " · open, but outside its dates")}
                </p>
              </div>
              <button
                type="button"
                onClick={() => toggle(p)}
                className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${p.is_open ? "bg-slate-200 text-slate-800 hover:bg-slate-300" : "bg-brand-600 text-white hover:bg-brand-700"}`}
              >
                {p.is_open ? "Close" : "Open"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <button type="button" onClick={() => setOpen(true)} className="mt-4 min-h-[44px] w-full rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white sm:w-auto">Add period</button>
<Modal open={open} onClose={() => setOpen(false)} title="Add period">
<form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
        <Label text="Division">
          <select className={input} value={form.education_level} onChange={(e) => setForm({ ...form, education_level: e.target.value })}>
            {Object.entries(LEVEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Label>
        <Label text="School year" error={errors.school_year}>
          <input className={input} placeholder="2027-2028" value={form.school_year} onChange={(e) => setForm({ ...form, school_year: e.target.value })} required />
        </Label>
        <Label text="Intake (optional)" error={errors.intake}>
          <input className={input} placeholder="1st Semester" value={form.intake} onChange={(e) => setForm({ ...form, intake: e.target.value })} />
        </Label>
        <div className="hidden sm:block" />
        <Label text="Applications open" error={errors.start_date}>
          <input type="date" className={input} value={form.start_date} onChange={(e) => setForm({ ...form, start_date: e.target.value })} required />
        </Label>
        <Label text="Applications close" error={errors.end_date}>
          <input type="date" className={input} value={form.end_date} onChange={(e) => setForm({ ...form, end_date: e.target.value })} required />
        </Label>
        {errors.non_field_errors && <p role="alert" className="text-xs font-medium text-red-600 sm:col-span-2">{errors.non_field_errors}</p>}
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
            Add period
          </button>
        </div>
      </form>
</Modal>
    </section>
  );
}

function ProgramsCard() {
  const [open, setOpen] = useState(false);
  const empty = { education_level: "COLLEGE", name: "", code: "" };
  const [programs, setPrograms] = useState([]);
  const [form, setForm] = useState(empty);
  const [errors, setErrors] = useState({});
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);

  const load = useCallback(async () => {
    try {
      setPrograms(await adminAdmissionService.programs());
    } catch {
      toast.error("Unable to load programs.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const create = async (event) => {
    event.preventDefault();
    setBusy(true);
    setErrors({});
    try {
      await adminAdmissionService.createProgram(form);
      toast.success("Program added."); setOpen(false);
      setForm({ ...empty, education_level: form.education_level });
      await load();
    } catch (error) {
      setErrors(admissionFieldErrors(error));
      toast.error(admissionErrorMessage(error));
    } finally {
      setBusy(false);
    }
  };

  const toggle = async (program) => {
    try {
      await adminAdmissionService.updateProgram(program.id, { is_active: !program.is_active });
      await load();
    } catch (error) {
      toast.error(admissionErrorMessage(error));
    }
  };

  return (
    <section className="card p-5">
      <h2 className="text-base font-semibold text-slate-900">Programs</h2>
      <p className="mt-1 text-sm text-slate-500">
        Degree programs college applicants choose from. Deactivate a program instead of deleting it.
      </p>

      {loading ? (
        <LoaderCircle className="mx-auto my-8 animate-spin text-slate-400" />
      ) : (
        <ul className="mt-4 divide-y divide-slate-100">
          {programs.length === 0 && <li className="py-4 text-sm text-slate-500">No programs yet. Add the programs applicants can choose.</li>}
          {programs.map((p) => (
            <li key={p.id} className="flex items-center justify-between gap-3 py-3">
              <div className="min-w-0">
                <p className={`text-sm font-medium ${p.is_active ? "text-slate-900" : "text-slate-400 line-through"}`}>
                  {p.code ? `${p.code} · ` : ""}{p.name}
                </p>
                <p className="text-xs text-slate-500">{LEVEL[p.education_level]}</p>
              </div>
              <button type="button" onClick={() => toggle(p)} className="shrink-0 rounded-lg border border-slate-300 px-3 py-1.5 text-xs font-semibold text-slate-700 hover:bg-slate-50">
                {p.is_active ? "Deactivate" : "Activate"}
              </button>
            </li>
          ))}
        </ul>
      )}

      <button type="button" onClick={() => setOpen(true)} className="mt-4 min-h-[44px] w-full rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white sm:w-auto">Add program</button>
<Modal open={open} onClose={() => setOpen(false)} title="Add program">
<form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
        <Label text="Division">
          <select className={input} value={form.education_level} onChange={(e) => setForm({ ...form, education_level: e.target.value })}>
            {Object.entries(LEVEL).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
          </select>
        </Label>
        <Label text="Code (optional)" error={errors.code}>
          <input className={input} placeholder="BSN" value={form.code} onChange={(e) => setForm({ ...form, code: e.target.value })} />
        </Label>
        <div className="sm:col-span-2">
          <Label text="Program name" error={errors.name || errors.non_field_errors}>
            <input className={input} placeholder="Bachelor of Science in Nursing" value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} required />
          </Label>
        </div>
        <div className="sm:col-span-2">
          <button type="submit" disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-700 disabled:opacity-60">
            Add program
          </button>
        </div>
      </form>
</Modal>
    </section>
  );
}

function RequirementsCard() {
  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]); const [busy, setBusy] = useState(false);
  const [form, setForm] = useState({ education_level: "COLLEGE", applicant_type: "NEW", doc_type: "BIRTH_CERT", label: "", description: "", is_required: true, is_active: true, allow_multiple: false, sort_order: 0 });
  const load = useCallback(async () => { try { setItems(await adminAdmissionService.requirements()); } catch { toast.error("Unable to load admission requirements."); } }, []);
  useEffect(() => { load(); }, [load]);
  const create = async (e) => { e.preventDefault(); setBusy(true); try { await adminAdmissionService.createRequirement(form); toast.success("Requirement added."); setOpen(false); await load(); } catch (err) { toast.error(admissionErrorMessage(err)); } finally { setBusy(false); } };
  const toggle = async (item) => { try { await adminAdmissionService.updateRequirement(item.id, { is_active: !item.is_active }); await load(); } catch (err) { toast.error(admissionErrorMessage(err)); } };
  const docs = [{ value: "BIRTH_CERT", label: "PSA birth certificate" }, { value: "REPORT_CARD", label: "Report card (Form 138)" }, { value: "FORM_137", label: "Form 137" }, { value: "TOR", label: "Transcript of records" }, { value: "HONORABLE_DISMISSAL", label: "Honorable dismissal" }, { value: "GOOD_MORAL", label: "Good moral certificate" }, { value: "ID_PHOTO", label: "2x2 ID photo" }, { value: "OTHER", label: "Other supporting document" }];
  return <section className="card p-5"><h2 className="text-base font-semibold text-slate-900">Admission requirements</h2><p className="mt-1 text-sm text-slate-500">Configure documents by division and applicant type. Inactive requirements are not requested.</p>
    <div className="mt-3 divide-y divide-slate-100">{items.map(x => <div key={x.id} className="flex items-center justify-between gap-3 py-2"><div><p className="text-sm font-medium text-slate-800">{x.label || x.doc_type_label}</p><p className="text-xs text-slate-500">{LEVEL[x.education_level]} · {x.applicant_type} · {x.is_required ? "Required" : "Optional"}</p></div><button type="button" onClick={() => toggle(x)} className="rounded-lg border px-3 py-1.5 text-xs font-semibold">{x.is_active ? "Deactivate" : "Activate"}</button></div>)}</div>
    <button type="button" onClick={() => setOpen(true)} className="mt-4 min-h-[44px] w-full rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white sm:w-auto">Add requirement</button>
<Modal open={open} onClose={() => setOpen(false)} title="Add requirement">
<form onSubmit={create} className="grid gap-3 sm:grid-cols-2">
      <Label text="Division"><select className={input} value={form.education_level} onChange={e => setForm({ ...form, education_level: e.target.value })}><option value="COLLEGE">College</option><option value="BASIC">Basic Education</option></select></Label>
      <Label text="Applicant type"><select className={input} value={form.applicant_type} onChange={e => setForm({ ...form, applicant_type: e.target.value })}><option value="NEW">New student</option><option value="TRANSFEREE">Transferee</option><option value="RETURNEE">Returning student</option></select></Label>
      <Label text="Document"><select className={input} value={form.doc_type} onChange={e => setForm({ ...form, doc_type: e.target.value, label: docs.find(d => d.value === e.target.value)?.label || "" })}>{docs.map(d => <option key={d.value} value={d.value}>{d.label}</option>)}</select></Label>
      <Label text="Display label"><input className={input} value={form.label} onChange={e => setForm({ ...form, label: e.target.value })} placeholder="Optional custom label" /></Label>
      <Label text="Instructions"><input className={input} value={form.description} onChange={e => setForm({ ...form, description: e.target.value })} placeholder="Optional instructions" /></Label>
      <div className="flex flex-wrap items-center gap-4 text-sm"><label className="flex items-center gap-2"><input type="checkbox" checked={form.is_required} onChange={e => setForm({ ...form, is_required: e.target.checked })} /> Required</label><label className="flex items-center gap-2"><input type="checkbox" checked={form.allow_multiple} onChange={e => setForm({ ...form, allow_multiple: e.target.checked })} /> Multiple files</label></div>
      <div className="sm:col-span-2"><button disabled={busy} className="rounded-lg bg-brand-600 px-4 py-2 text-sm font-semibold text-white">Add requirement</button></div>
    </form>
</Modal>
  </section>;
}

export default function AdmissionSettingsPage() {
  return (
    <div className="animate-fade-up space-y-6">
      <Link to="/dashboard/admissions" className="inline-flex items-center gap-2 text-sm font-medium text-slate-600 hover:text-brand-700">
        <ArrowLeft size={16} /> Admissions
      </Link>
      <div>
        <h1 className="text-2xl font-semibold tracking-[-0.03em] text-slate-900 sm:text-[28px]">Admission settings &amp; examinations</h1>
        <p className="mt-1 text-sm text-slate-500">Manage online application windows, admission requirements, programs, and limited-capacity entrance examinations.</p>
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <PeriodsCard />
        <ProgramsCard />
      </div>
      <div className="grid gap-6 xl:grid-cols-2">
        <RequirementsCard />
        <section className="card p-5"><h2 className="text-base font-semibold text-slate-900">Entrance exams</h2><p className="mt-1 text-sm text-slate-500">Set exam dates and see who is attending.</p><Link to="/dashboard/exams" className="mt-3 inline-block rounded-lg bg-brand-600 px-4 py-3 text-sm font-semibold text-white">Open exam schedules</Link></section>
      </div>
    </div>
  );
}
