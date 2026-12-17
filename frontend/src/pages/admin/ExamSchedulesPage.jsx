import { useCallback, useEffect, useState } from "react";
import { X } from "lucide-react";
import toast from "react-hot-toast";
import { Plus } from "lucide-react";
import { adminAdmissionService } from "../../services/adminAdmissionService";
import { admissionErrorMessage } from "../../services/admissionService";
import { Modal, MonthCalendar, dateKey, longDate, timeRange } from "../../components/admissions/ExamCalendar";
import { Link } from "react-router-dom";

const input = "mt-1 w-full rounded-lg border border-slate-300 bg-white px-3 py-2.5 text-base sm:text-sm";
const btn = "min-h-[44px] rounded-lg border border-slate-300 px-4 text-sm font-semibold";
const primary = "min-h-[44px] rounded-lg bg-brand-600 px-4 text-sm font-semibold text-white disabled:opacity-50";
const EMPTY = {
  education_level: "COLLEGE",
  period: "",
  title: "Entrance Examination",
  exam_date: "",
  exam_dates: [],
  start_time: "08:00",
  end_time: "10:00",
  venue: "",
  capacity: 30,
  instructions: "",
  is_active: true,
};
const TIMES = [["Morning", "08:00", "10:00"], ["Late morning", "10:00", "12:00"], ["Afternoon", "13:00", "15:00"]];

export default function ExamSchedulesPage() {
  const [items, setItems] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [view, setView] = useState("upcoming");
  const [day, setDay] = useState("");
  const [form, setForm] = useState(null);
  const [rosterId, setRosterId] = useState(null);
  const [search, setSearch] = useState("");
  const [busy, setBusy] = useState(false);
  const today = dateKey(new Date());
  const [deleteTarget, setDeleteTarget] = useState(null);

  const toggleDate = (key) => {
    if (!form || form.id) return;

    const existingSchedule = items.some((s) => s.exam_date === key);

    if (existingSchedule) {
      toast.error("An exam schedule already exists on this date.");
      return;
    }

    setForm((current) => {
      const dates = current.exam_dates || [];

      return {
        ...current,
        exam_dates: dates.includes(key)
          ? dates.filter((date) => date !== key)
          : [...dates, key].sort(),
      };
    });
  };

  const deleteExam = async () => {
    if (!deleteTarget) return;

    const target = deleteTarget;

    if (Number(target.booked_count || 0) > 0) {
      toast.error("Cannot delete an exam with booked examinees.");
      setDeleteTarget(null);
      return;
    }

    await run(
      () => adminAdmissionService.deleteExamSchedule(target.id),
      "Exam schedule deleted successfully"
    );

    setDeleteTarget(null);
  };

  const load = useCallback(async () => {
    try {
      const [s, p] = await Promise.all([adminAdmissionService.examSchedules(), adminAdmissionService.periods()]);
      setItems(s); setPeriods(p);
    } catch { toast.error("Unable to load exam schedules."); } finally { setLoading(false); }
  }, []);
  useEffect(() => { load(); }, [load]);

  const run = async (action, message) => {
    setBusy(true);
    try { await action(); toast.success(message); setForm(null); await load(); }
    catch (e) { toast.error(admissionErrorMessage(e)); }
    finally { setBusy(false); }
  };

  const save = (e) => {
    e.preventDefault();

    if (form.end_time <= form.start_time) {
      return toast.error("End time must be after the start time.");
    }

    const { exam_dates = [], ...rest } = form;

    const data = {
      ...rest,
      period: Number(form.period),
      capacity: Number(form.capacity),
    };

    // EDIT: Update only the existing exam schedule.
    if (form.id) {
      if (!form.exam_date) {
        return toast.error("Please select an exam date.");
      }

      const occupied = items.some(
        (s) => s.exam_date === form.exam_date && s.id !== form.id
      );

      if (occupied) {
        return toast.error("Another exam is already scheduled on this date.");
      }

      return run(
        () =>
          adminAdmissionService.updateExamSchedule(form.id, {
            ...data,
            exam_date: form.exam_date,
          }),
        "Exam schedule updated"
      );
    }

    // ADD: Create separate schedules for all selected dates.
    const dates = [...new Set(exam_dates)].sort();

    if (!dates.length) {
      return toast.error("Please select at least one exam date.");
    }

    const occupiedDates = dates.filter((date) =>
      items.some((s) => s.exam_date === date)
    );

    if (occupiedDates.length) {
      return toast.error("Some selected dates already have exam schedules.");
    }

    return run(async () => {
      const result = await adminAdmissionService.createExamSchedule({
        ...data,
        exam_dates: dates,
      });

      if (result.skipped?.length) {
        toast(
          `${result.skipped.length} date(s) skipped because identical exams already exist.`,
          { icon: "ℹ️" }
        );
      }
    }, dates.length === 1 ? "Exam created" : `${dates.length} exams created`);
  };

  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value, ...(k === "education_level" ? { period: "" } : {}) });
  const field = (label, k, props = {}) => (
    <label className="block text-sm font-medium text-slate-700">{label}<input required className={input} value={form[k]} onChange={set(k)} {...props} /></label>
  );

  const shown = view === "calendar" ? items.filter((s) => s.exam_date === day) : items.filter((s) => s.exam_date >= today);
  const roster = items.find((s) => s.id === rosterId);
  const people = (roster?.examinees || []).filter((a) => `$ ${a.reference_no}`.toLowerCase().includes(search.toLowerCase()));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-slate-900">Exam schedules</h1>
        <button type="button" className={`${primary} flex items-center gap-2`} onClick={() => setForm({ ...EMPTY, exam_date: view === "calendar" && day >= today ? day : "" })}><Plus size={18} /> Add exam</button>
      </div>
      <div className="grid grid-cols-2 gap-1 rounded-xl bg-slate-100 p-1 sm:w-80">
        {[["upcoming", "Upcoming"], ["calendar", "Calendar"]].map(([v, l]) => <button key={v} type="button" aria-pressed={view === v} onClick={() => setView(v)} className={`min-h-[44px] rounded-lg text-sm font-semibold ${view === v ? "bg-white shadow" : "text-slate-600"}`}>{l}</button>)}
      </div>
      <div className={view === "calendar" ? "grid items-start gap-4 lg:grid-cols-2" : ""}>
        {view === "calendar" && (
          <div className="card p-3 sm:p-5">
            <p className="mb-3 text-sm text-slate-600">Tap a date to see or add exams.</p>
            <MonthCalendar selected={day} onSelect={setDay} info={(key) => {
              const count = items.filter((s) => s.exam_date === key).length;

              return {
                text: count ? `${count} exam${count > 1 ? "s" : ""}` : "",
                disabled: key < today && !count,
              };
            }} />
          </div>
        )}
        <ul className="space-y-3">
          {loading && <li className="text-sm text-slate-500">Loading…</li>}
          {!loading && !shown.length && <li className="card p-5 text-sm text-slate-600">{view === "calendar" && !day ? "Choose a date on the calendar." : "No exams here yet. Tap “Add exam” to create one."}</li>}
          {shown.map((s) => (
            <li key={s.id} className="card p-4">
              <p className="font-semibold text-slate-900">{longDate(s.exam_date)}</p>
              <p className="text-sm text-slate-600">{timeRange(s)}, {s.venue}</p>
              <p className="text-sm text-slate-600">{s.title} ({s.period_label}){!s.is_active && " · Hidden from students"}</p>
              <progress className="mt-2 h-2 w-full accent-brand-600" value={s.booked_count} max={s.capacity} aria-label="Seats booked" />
              <p className="text-sm font-medium text-slate-800">{s.booked_count} of {s.capacity} seats booked</p>
              <div className="mt-3 flex flex-wrap gap-2">
                <button type="button" className={btn} onClick={() => { setRosterId(s.id); setSearch(""); }}>View attendees</button>
                <button
                  type="button"
                  className={btn}
                  onClick={() =>
                    setForm({
                      ...s,
                      period: String(s.period),
                      exam_date: s.exam_date,
                      exam_dates: [],
                    })
                  }
                >
                  Edit
                </button>
                <button
                  type="button"
                  className="min-h-[44px] rounded-lg border border-red-200 px-4 text-sm font-semibold text-red-600 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40"
                  disabled={Number(s.booked_count || 0) > 0}
                  onClick={() => setDeleteTarget(s)}
                  title={
                    Number(s.booked_count || 0) > 0
                      ? "Cannot delete an exam with booked examinees"
                      : "Delete exam schedule"
                  }
                >
                  Delete
                </button>
              </div>
            </li>
          ))}
        </ul>
      </div>

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? "Edit exam" : "Add exam"}>
        {form && (
          <form onSubmit={save} className="grid gap-3 sm:grid-cols-2">
            <label className="block text-sm font-medium text-slate-700">Division<select className={input} value={form.education_level} onChange={set("education_level")}><option value="COLLEGE">College</option><option value="BASIC">Basic Education</option></select></label>
            <label className="block text-sm font-medium text-slate-700">Admission period<select required className={input} value={form.period} onChange={set("period")}><option value="">Choose one</option>{periods.filter((p) => p.education_level === form.education_level).map((p) => <option key={p.id} value={p.id}>{p.label}</option>)}</select></label>
            <div className="sm:col-span-2">
              <p className="text-sm font-semibold text-slate-700">
                {form.id ? "Exam date" : "Exam dates"}
              </p>

              <p className="mt-1 text-xs text-slate-500">
                {form.id
                  ? "Choose one date for this exam."
                  : "Select one or multiple dates for new exam schedules."}
              </p>

              <div className="mt-3 rounded-xl border border-slate-200 p-2 sm:p-3">
                {form.id ? (
                  <MonthCalendar
                    selected={form.exam_date}
                    initial={form.exam_date}
                    onSelect={(key) => {
                      const occupied = items.some(
                        (s) => s.exam_date === key && s.id !== form.id
                      );

                      if (occupied) {
                        toast.error("Another exam is already scheduled on this date.");
                        return;
                      }

                      setForm((current) => ({
                        ...current,
                        exam_date: key,
                      }));
                    }}
                    info={(key) => {
                      const occupied = items.some(
                        (s) => s.exam_date === key && s.id !== form.id
                      );

                      return {
                        text: occupied ? "Exam scheduled" : "",
                        disabled: key < today && key !== form.exam_date || occupied,
                      };
                    }}
                  />
                ) : (
                  <MonthCalendar
                    selected={form.exam_dates || []}
                    initial={form.exam_dates?.[0] || undefined}
                    onSelect={toggleDate}
                    info={(key) => {
                      const occupied = items.some(
                        (s) => s.exam_date === key
                      );

                      return {
                        text: occupied ? "Exam scheduled" : "",
                        disabled: key < today || occupied,
                      };
                    }}
                  />
                )}
              </div>

              {form.id ? (
                <div className="mt-3 rounded-lg bg-brand-50 p-3 text-sm font-semibold text-brand-800">
                  Selected date: {longDate(form.exam_date)}
                </div>
              ) : (
                <>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {(form.exam_dates || []).map((d) => (
                      <span
                        key={d}
                        className="inline-flex items-center gap-1 rounded-full bg-brand-50 py-1 pl-3 pr-1 text-xs font-semibold text-brand-800"
                      >
                        {longDate(d)}

                        <button
                          type="button"
                          onClick={() => toggleDate(d)}
                          aria-label={`Remove ${longDate(d)}`}
                          className="grid h-7 w-7 place-items-center rounded-full hover:bg-brand-100"
                        >
                          <X size={13} />
                        </button>
                      </span>
                    ))}
                  </div>

                  <div className="mt-2 flex items-center justify-between">
                    <span className="text-xs text-slate-500">
                      {(form.exam_dates || []).length} date(s) selected
                    </span>

                    {(form.exam_dates || []).length > 0 && (
                      <button
                        type="button"
                        onClick={() =>
                          setForm((current) => ({
                            ...current,
                            exam_dates: [],
                          }))
                        }
                        className="text-xs font-semibold text-slate-500 underline"
                      >
                        Clear all
                      </button>
                    )}
                  </div>
                </>
              )}
            </div>
            {field("Seats available", "capacity", { type: "number", min: Math.max(1, form.booked_count || 0) })}
            <div className="flex flex-wrap gap-2 sm:col-span-2">
              {TIMES.map(([l, a, b]) => <button key={l} type="button" className={`${btn} ${form.start_time.slice(0, 5) === a ? "border-brand-600 bg-brand-50" : ""}`} onClick={() => setForm({ ...form, start_time: a, end_time: b })}>{l}</button>)}
            </div>
            {field("Starts", "start_time", { type: "time" })}
            {field("Ends", "end_time", { type: "time" })}
            {field("Room or venue", "venue")}
            {field("Exam name", "title")}
            <label className="block text-sm font-medium text-slate-700 sm:col-span-2">Instructions for students (optional)<textarea className={input} rows={2} value={form.instructions} onChange={set("instructions")} /></label>
            <label className="flex min-h-[44px] items-center gap-2 text-sm sm:col-span-2"><input type="checkbox" checked={form.is_active} onChange={(e) => setForm({ ...form, is_active: e.target.checked })} /> Students can book this exam</label>
            <button disabled={busy} className={`${primary} sm:col-span-2`}>{busy ? "Saving…" : "Save exam"}</button>

          </form>
        )}
      </Modal>

      <Modal
        open={!!deleteTarget}
        onClose={() => !busy && setDeleteTarget(null)}
        title="Delete exam schedule"
      >
        {deleteTarget && (
          <div className="space-y-4">
            <div className="flex items-start gap-3 rounded-xl border border-red-100 bg-red-50 p-4">
              <div className="rounded-full bg-red-100 p-2 text-red-600">
                <X size={20} />
              </div>

              <div>
                <p className="font-semibold text-slate-900">
                  Are you sure you want to delete this exam?
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {longDate(deleteTarget.exam_date)}
                </p>
                <p className="mt-1 text-sm text-slate-600">
                  {deleteTarget.title} · {timeRange(deleteTarget)}
                </p>
              </div>
            </div>

            <p className="text-sm text-slate-500">
              This action cannot be undone. The exam schedule will be permanently deleted.
            </p>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                className={btn}
                disabled={busy}
                onClick={() => setDeleteTarget(null)}
              >
                Cancel
              </button>

              <button
                type="button"
                disabled={busy}
                onClick={deleteExam}
                className="min-h-[44px] rounded-lg bg-red-600 px-4 text-sm font-semibold text-white disabled:opacity-50"
              >
                {busy ? "Deleting..." : "Yes, delete exam"}
              </button>
            </div>
          </div>
        )}
      </Modal>

      <Modal open={!!roster} onClose={() => setRosterId(null)} title={roster ? `Attendees, ${longDate(roster.exam_date)}` : ""}>
        <input className={input} placeholder="Search name or reference number" aria-label="Search attendees" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ul className="mt-2 divide-y divide-slate-100">
          {people.map((a) => (
            <li key={a.application_id} className="py-3 text-sm">
              <Link
                to={`/dashboard/messages/${a.application_id}`}
                className="font-semibold text-brand-700 underline decoration-brand-300 underline-offset-2 hover:text-brand-800"
              >
                {a.full_name}
              </Link>
              <p className="text-slate-500">{a.reference_no}</p>
              <p className="break-all">{a.mobile && <a className="mr-3" href={`tel:${a.mobile}`}>{a.mobile}</a>}{a.email}</p>
            </li>
          ))}
          {!people.length && <li className="py-4 text-sm text-slate-500">{search ? "No attendee matches that search." : "No one has booked this exam yet."}</li>}
        </ul>
      </Modal>
    </div>
  );
}
