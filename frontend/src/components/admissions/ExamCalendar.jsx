import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { ChevronLeft, ChevronRight, X } from "lucide-react";

const pad = (n) => String(n).padStart(2, "0");
export const dateKey = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const longDate = (key) => new Date(`${key}T00:00`).toLocaleDateString("en-PH", { weekday: "long", month: "long", day: "numeric" });
export const time12 = (t) => new Date(`2000-01-01T${t}`).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
export const timeRange = (s) => `${time12(s.start_time)} to ${time12(s.end_time)}`;

/** Bottom sheet on phones, centered dialog on larger screens. */
export function Modal({ open, onClose, title, children }) {
  const ref = useRef(null);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    if (!open) return;
    const before = document.activeElement;
    const overflow = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    ref.current?.focus();
    const onKey = (e) => e.key === "Escape" && close.current();
    window.addEventListener("keydown", onKey);
    return () => { document.body.style.overflow = overflow; window.removeEventListener("keydown", onKey); before?.focus?.(); };
  }, [open]);
  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end justify-center bg-slate-900/50 sm:items-center sm:p-4">
      <div ref={ref} tabIndex={-1} role="dialog" aria-modal="true" aria-label={title} className="flex max-h-[92dvh] w-full flex-col rounded-t-2xl bg-white outline-none sm:max-w-lg sm:rounded-2xl">
        <div className="flex items-center justify-between gap-3 border-b border-slate-100 px-4 py-3">
          <h2 className="text-base font-semibold text-slate-900">{title}</h2>
          <button type="button" onClick={onClose} aria-label="Close" className="grid h-11 w-11 place-items-center rounded-full hover:bg-slate-100"><X size={20} /></button>
        </div>
        <div className="overflow-y-auto p-4 pb-[calc(1rem+env(safe-area-inset-bottom))]">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

/** info(key) returns { text, disabled } for a day. */
export function MonthCalendar({ selected, onSelect, info, initial }) {
  const [month, setMonth] = useState(() => (initial ? new Date(`${initial}T00:00`) : new Date()));
  const y = month.getFullYear(), m = month.getMonth();
  const offset = new Date(y, m, 1).getDay();
  const days = new Date(y, m + 1, 0).getDate();
  const today = dateKey(new Date());
  const nav = "grid h-11 w-11 place-items-center rounded-full border border-slate-200 hover:bg-slate-50";
  return (
    <div>
      <div className="flex items-center justify-between">
        <button type="button" aria-label="Previous month" className={nav} onClick={() => setMonth(new Date(y, m - 1, 1))}><ChevronLeft size={20} /></button>
        <p className="text-base font-semibold text-slate-900">{month.toLocaleDateString("en-PH", { month: "long", year: "numeric" })}</p>
        <button type="button" aria-label="Next month" className={nav} onClick={() => setMonth(new Date(y, m + 1, 1))}><ChevronRight size={20} /></button>
      </div>
      <div className="mt-3 grid grid-cols-7 gap-1 text-center text-xs text-slate-500">
        {["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"].map((d) => <div key={d} className="py-1">{d}</div>)}
        {Array.from({ length: offset }, (_, i) => <div key={`e${i}`} />)}
        {Array.from({ length: days }, (_, i) => {
          const key = `${y}-${pad(m + 1)}-${pad(i + 1)}`;
          const { text, disabled } = info(key);
          const on = Array.isArray(selected) ? selected.includes(key) : selected === key;
          return (
            <button key={key} type="button" disabled={disabled} aria-pressed={on} aria-label={`${longDate(key)}${text ? `, ${text}` : ""}`} onClick={() => onSelect(key)}
              className={`flex min-h-[3.25rem] flex-col items-center justify-center rounded-lg border text-sm disabled:border-transparent disabled:text-slate-300 ${on ? "border-brand-700 bg-brand-700 text-white" : text && !disabled ? "border-brand-300 bg-brand-50 text-brand-900" : "border-slate-100 text-slate-700"} ${key === today ? "font-bold underline" : ""}`}>
              {i + 1}
              {text && <span className="text-[10px] leading-tight">{text}</span>}
            </button>
          );
        })}
      </div>
    </div>
  );
}
