import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Bell,
  BellRing,
  CheckCheck,
  FileCheck2,
  FileText,
  RefreshCw,
  UserMinus,
  UserPlus,
} from "lucide-react";
import toast from "react-hot-toast";

const POLL_MS = 30000;

const KIND_ICONS = {
  STATUS: FileText,
  DOCUMENT: FileCheck2,
  NEW_APPLICATION: UserPlus,
  RESUBMITTED: RefreshCw,
  WITHDRAWN: UserMinus,
};

// Accent colours so the bell matches the surface it sits on.
const TONES = {
  brand: {
    badge: "bg-brand-600 text-white",
    dot: "bg-brand-600",
    icon: "bg-brand-50 text-brand-700 ring-brand-200/70",
    link: "text-brand-700 hover:text-brand-800",
    unreadRow: "bg-brand-50/40",
  },
  violet: {
    badge: "bg-brand-600 text-white",
    dot: "bg-brand-600",
    icon: "bg-brand-50 text-brand-700 ring-brand-200/70",
    link: "text-brand-700 hover:text-brand-800",
    unreadRow: "bg-brand-50/40",
  },
};

export function timeAgo(iso, now = Date.now()) {
  const seconds = Math.max(0, (now - new Date(iso).getTime()) / 1000);

  if (seconds < 60) return "Just now";
  if (seconds < 3600) return `${Math.floor(seconds / 60)}m ago`;
  if (seconds < 86400) return `${Math.floor(seconds / 3600)}h ago`;
  if (seconds < 604800) return `${Math.floor(seconds / 86400)}d ago`;

  return new Date(iso).toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

/**
 * The notification bell. Works for applicants and administrators: the caller
 * passes the matching API functions. New notifications arrive by polling
 * (every 30 s while the tab is visible, and whenever the tab regains focus)
 * and also pop up as a toast.
 */
export default function NotificationBell({
  load,
  markRead,
  markAllRead,
  tone = "brand",
  panelClassName = "",
}) {
  const navigate = useNavigate();
  const colors = TONES[tone];

  const [open, setOpen] = useState(false);
  const [items, setItems] = useState([]);
  const [unread, setUnread] = useState(0);
  const [loading, setLoading] = useState(true);
  const [failed, setFailed] = useState(false);

  const known = useRef(null); // ids we have already shown
  const wrapRef = useRef(null);

  const refresh = useCallback(async () => {
    try {
      const data = await load();

      setItems(data.results);
      setUnread(data.unread_count);
      setFailed(false);

      if (known.current === null) {
        // First load: everything already there is not "new".
        known.current = new Set(data.results.map((n) => n.id));
      } else {
        const fresh = data.results.filter((n) => !known.current.has(n.id) && !n.is_read);
        fresh.reverse().forEach((n) =>
          toast(n.title, { icon: <BellRing size={16} aria-hidden="true" /> })
        );
        data.results.forEach((n) => known.current.add(n.id));
      }
    } catch {
      setFailed(true);
    } finally {
      setLoading(false);
    }
  }, [load]);

  // Poll while visible; refresh when the tab comes back.
  useEffect(() => {
    refresh();

    const tick = () => {
      if (document.visibilityState === "visible") refresh();
    };
    const timer = setInterval(tick, POLL_MS);
    document.addEventListener("visibilitychange", tick);
    window.addEventListener("focus", tick);

    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", tick);
      window.removeEventListener("focus", tick);
    };
  }, [refresh]);

  // Close on outside click and Escape.
  useEffect(() => {
    if (!open) return undefined;

    const onPointer = (event) => {
      if (wrapRef.current && !wrapRef.current.contains(event.target)) setOpen(false);
    };
    const onKey = (event) => {
      if (event.key === "Escape") setOpen(false);
    };

    document.addEventListener("mousedown", onPointer);
    document.addEventListener("keydown", onKey);

    return () => {
      document.removeEventListener("mousedown", onPointer);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  const toggle = () => {
    setOpen((value) => {
      if (!value) refresh();
      return !value;
    });
  };

  const openItem = async (notification) => {
    setOpen(false);

    if (!notification.is_read) {
      setItems((list) => list.map((n) => (n.id === notification.id ? { ...n, is_read: true } : n)));
      setUnread((count) => Math.max(0, count - 1));
      markRead(notification.id).catch(() => {});
    }

    if (notification.link) navigate(notification.link);
  };

  const readAll = async () => {
    setItems((list) => list.map((n) => ({ ...n, is_read: true })));
    setUnread(0);
    markAllRead().catch(() => refresh());
  };

  return (
    <div ref={wrapRef} className="relative">
      <button
        type="button"
        onClick={toggle}
        aria-haspopup="dialog"
        aria-expanded={open}
        aria-label={unread > 0 ? `Notifications, ${unread} unread` : "Notifications"}
        className={`relative flex h-10 w-10 items-center justify-center rounded-full text-zinc-600 transition duration-200 hover:bg-zinc-100 hover:text-zinc-900 active:scale-95 ${
          open ? "bg-zinc-100 text-zinc-900" : ""
        }`}
      >
        <Bell size={19} aria-hidden="true" />
        {unread > 0 && (
          <span
            className={`absolute right-1 top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full px-1 text-[10px] font-semibold leading-none ring-2 ring-white animate-pop-in ${colors.badge}`}
          >
            {unread > 9 ? "9+" : unread}
          </span>
        )}
      </button>

      {open && (
        <div
          role="dialog"
          aria-label="Notifications"
          className={`fixed inset-x-3 top-[4.25rem] z-50 origin-top-right overflow-hidden rounded-2xl border border-zinc-200/80 bg-white shadow-pop animate-pop-in sm:absolute sm:inset-x-auto sm:right-0 sm:top-full sm:mt-2 sm:w-[24rem] ${panelClassName}`}
        >
          <div className="flex items-center justify-between border-b border-zinc-100 px-4 py-3">
            <h2 className="text-sm font-semibold text-zinc-900">Notifications</h2>
            {unread > 0 && (
              <button
                type="button"
                onClick={readAll}
                className={`inline-flex items-center gap-1.5 text-xs font-medium transition ${colors.link}`}
              >
                <CheckCheck size={14} aria-hidden="true" /> Mark all as read
              </button>
            )}
          </div>

          <div className="max-h-[min(26rem,65vh)] overflow-y-auto">
            {loading ? (
              <div className="space-y-3 p-4" aria-hidden="true">
                <div className="skeleton h-12" />
                <div className="skeleton h-12" />
              </div>
            ) : failed && items.length === 0 ? (
              <p className="px-4 py-10 text-center text-sm text-zinc-500">
                Notifications could not be loaded.
              </p>
            ) : items.length === 0 ? (
              <div className="flex flex-col items-center px-6 py-12 text-center">
                <span className="flex h-11 w-11 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
                  <Bell size={20} aria-hidden="true" />
                </span>
                <p className="mt-3 text-sm font-medium text-zinc-900">You&apos;re all caught up</p>
                <p className="mt-1 text-xs text-zinc-500">New updates will appear here.</p>
              </div>
            ) : (
              <ul className="divide-y divide-zinc-100">
                {items.map((n) => {
                  const Icon = KIND_ICONS[n.kind] || Bell;

                  return (
                    <li key={n.id}>
                      <button
                        type="button"
                        onClick={() => openItem(n)}
                        className={`flex w-full items-start gap-3 px-4 py-3 text-left transition hover:bg-zinc-50 ${
                          n.is_read ? "" : colors.unreadRow
                        }`}
                      >
                        <span
                          className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ring-1 ring-inset ${colors.icon}`}
                        >
                          <Icon size={15} aria-hidden="true" />
                        </span>
                        <span className="min-w-0 flex-1">
                          <span className="flex items-start justify-between gap-2">
                            <span className={`text-[13px] leading-snug text-zinc-900 ${n.is_read ? "font-medium" : "font-semibold"}`}>
                              {n.title}
                            </span>
                            {!n.is_read && (
                              <span className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${colors.dot}`} aria-label="Unread" />
                            )}
                          </span>
                          {n.body && (
                            <span className="mt-0.5 line-clamp-2 block text-xs leading-relaxed text-zinc-600">
                              {n.body}
                            </span>
                          )}
                          <span className="mt-1 block text-[11px] text-zinc-400">{timeAgo(n.created_at)}</span>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
