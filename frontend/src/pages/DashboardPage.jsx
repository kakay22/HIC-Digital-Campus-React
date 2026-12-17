
import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  BookOpen,
  CalendarDays,
  GraduationCap,
  Users,
  ArrowUpRight,
  ClipboardList,
  MessageSquareText,
  RefreshCw,
  AlertCircle,
  CheckCircle2,
  Clock3,
  MessageCircle,
  UserPlus,
  Wifi,
  WifiOff,
} from "lucide-react";
import { Link } from "react-router-dom";
import { useAuth } from "../context/AuthContext";
import { useChatOptional } from "../context/ChatContext";
import api from "../services/api";
import { adminAdmissionService } from "../services/adminAdmissionService";
import { StatusBadge } from "../components/admissions/ui";
import { Avatar } from "../components/chat/ConversationList";
import { listTime } from "../components/chat/chatUtils";

const quickLinks = [
  {
    title: "Applications",
    description: "Review and decide on applicants.",
    icon: ClipboardList,
    path: "/dashboard/admissions",
    badge: "attention",
  },
  {
    title: "Messages",
    description: "Reply to applicants in real time.",
    icon: MessageCircle,
    path: "/dashboard/messages",
    badge: "unread",
  },
  {
    title: "New walk-in application",
    description: "Encode an applicant at the desk.",
    icon: UserPlus,
    path: "/dashboard/admissions?new=walk-in",
  },
  {
    title: "Exam Schedules",
    description: "Set entrance exam sessions.",
    icon: CalendarDays,
    path: "/dashboard/exams",
  },
  {
    title: "Manage Teachers",
    description: "Add and update teacher records.",
    icon: Users,
    path: "/dashboard/teachers",
  },
  {
    title: "Evaluation Periods",
    description: "Manage academic years and semesters.",
    icon: CalendarDays,
    path: "/dashboard/periods",
  },
  {
    title: "Evaluation Results",
    description: "Review teacher evaluation results.",
    icon: Activity,
    path: "/dashboard/results",
  },
  {
    title: "Student Suggestions",
    description: "Review submitted suggestions.",
    icon: MessageSquareText,
    path: "/dashboard/suggestions",
  },
];

const statisticConfig = [
  {
    key: "total_teachers",
    label: "Total Teachers",
    description: "Active teacher records",
    icon: Users,
    color: "bg-brand-50 text-brand-600",
  },
  {
    key: "total_evaluations",
    label: "Evaluations",
    description: "Submitted evaluations",
    icon: Activity,
    color: "bg-sky-50 text-sky-600",
  },
  {
    key: "total_students",
    label: "Registered Students",
    description: "Student records",
    icon: GraduationCap,
    color: "bg-indigo-50 text-indigo-600",
  },
  {
    key: "total_subjects",
    label: "Subjects",
    description: "Available subjects",
    icon: BookOpen,
    color: "bg-amber-50 text-amber-600",
  },
];

function formatDate(value) {
  if (!value) return "Date unavailable";

  return new Date(value).toLocaleDateString("en-PH", {
    month: "short",
    day: "numeric",
    year: "numeric",
  });
}

function StatusRow({ label, ok, okText, badText, icon: Icon }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-sm text-slate-600">{label}</span>
      <span className={`flex items-center gap-1.5 text-xs font-semibold ${ok ? "text-emerald-600" : "text-amber-600"}`}>
        {Icon ? <Icon size={13} aria-hidden="true" /> : <span className={`h-2 w-2 rounded-full ${ok ? "bg-emerald-500" : "bg-amber-500"}`} />}
        {ok ? okText : badText}
      </span>
    </div>
  );
}

function AdmissionsOverview({ summary, recent, conversations, loading, failed, onRetry }) {
  const chat = useChatOptional();
  const unread = chat?.unread || 0;
  const by = summary?.by_status || {};

  const tiles = [
    { label: "Needs review", value: summary?.needs_attention, hint: "Submitted or under review", tone: "bg-amber-50 text-amber-700", to: "/dashboard/admissions" },
    { label: "Total applications", value: summary?.total, hint: "All submitted", tone: "bg-brand-50 text-brand-700", to: "/dashboard/admissions" },
    { label: "Approved", value: by.APPROVED, hint: "Awaiting enrollment", tone: "bg-sky-50 text-sky-700", to: "/dashboard/admissions" },
    { label: "Unread messages", value: unread, hint: "From applicants", tone: "bg-indigo-50 text-indigo-700", to: "/dashboard/messages" },
  ];

  return (
    <section>
      <div className="mb-4 flex flex-wrap items-end justify-between gap-2">
        <div>
          <h2 className="text-base font-semibold text-slate-800">Admissions</h2>
          <p className="mt-1 text-sm text-slate-500">Applications and applicant messages.</p>
        </div>
        <Link
          to="/dashboard/admissions"
          className="inline-flex items-center gap-1 text-sm font-semibold text-brand-700 hover:text-brand-800"
        >
          View all applications <ArrowUpRight size={15} />
        </Link>
      </div>

      {failed && (
        <div className="mb-4 flex items-center justify-between gap-3 rounded-xl border border-amber-200 bg-amber-50 p-3 text-sm text-amber-900">
          <span>Admissions data could not be loaded.</span>
          <button type="button" onClick={onRetry} className="font-semibold hover:underline">
            Try again
          </button>
        </div>
      )}

      <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
        {tiles.map((tile) => (
          <Link
            key={tile.label}
            to={tile.to}
            className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5"
          >
            <p className="text-xs font-medium text-slate-500 sm:text-sm">{tile.label}</p>
            <div className="mt-2 flex items-end justify-between gap-2">
              <p className="text-3xl font-bold tracking-tight text-slate-900">
                {loading ? "—" : Number(tile.value ?? 0).toLocaleString()}
              </p>
              <span className={`rounded-lg px-2 py-1 text-[10px] font-bold uppercase tracking-wide ${tile.tone}`}>
                {tile.label.split(" ")[0]}
              </span>
            </div>
            <p className="mt-2 text-[11px] text-slate-400">{tile.hint}</p>
          </Link>
        ))}
      </div>

      <div className="mt-4 grid grid-cols-1 gap-4 xl:grid-cols-5">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-3">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Latest applications</h3>
            {summary?.open_periods?.length > 0 && (
              <span className="rounded-full bg-brand-50 px-2.5 py-1 text-[11px] font-semibold text-brand-700">
                {summary.open_periods.length} open period{summary.open_periods.length > 1 ? "s" : ""}
              </span>
            )}
          </div>

          {loading ? (
            <div className="mt-4 space-y-3" aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          ) : recent.length === 0 ? (
            <p className="py-10 text-center text-sm text-slate-400">No applications yet.</p>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {recent.map((a) => (
                <li key={a.id}>
                  <Link
                    to={`/dashboard/admissions/${a.id}`}
                    className="flex items-center justify-between gap-3 rounded-lg py-3 transition hover:bg-slate-50 sm:px-2"
                  >
                    <div className="min-w-0">
                      <p className="truncate text-sm font-semibold text-slate-800">{a.full_name || "Unnamed applicant"}</p>
                      <p className="mt-0.5 truncate text-xs text-slate-400">
                        {a.reference_no} · {a.education_level_label}
                        {a.source === "WALK_IN" ? " · Walk-in" : ""}
                      </p>
                    </div>
                    <StatusBadge status={a.status} label={a.status_label} />
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2">
          <div className="flex items-center justify-between">
            <h3 className="font-semibold text-slate-900">Messages</h3>
            <Link to="/dashboard/messages" className="text-sm font-semibold text-brand-700 hover:text-brand-800">
              Open inbox
            </Link>
          </div>

          {loading ? (
            <div className="mt-4 space-y-3" aria-hidden="true">
              {[0, 1, 2].map((i) => <div key={i} className="h-12 animate-pulse rounded-xl bg-slate-100" />)}
            </div>
          ) : conversations.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500">No conversations yet.</p>
              <p className="mt-1 text-xs text-slate-400">Applicant messages appear here instantly.</p>
            </div>
          ) : (
            <ul className="mt-3 divide-y divide-slate-100">
              {conversations.map((c) => (
                <li key={c.application_id}>
                  <Link
                    to={`/dashboard/messages/${c.application_id}`}
                    className="flex items-center gap-3 rounded-lg py-3 transition hover:bg-slate-50 sm:px-2"
                  >
                    <Avatar name={c.applicant_name} size={38} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-baseline justify-between gap-2">
                        <p className={`truncate text-sm ${c.unread_count ? "font-semibold text-slate-900" : "font-medium text-slate-700"}`}>
                          {c.applicant_name}
                        </p>
                        <span className="shrink-0 text-[11px] text-slate-400">{listTime(c.last_message?.created_at)}</span>
                      </div>
                      <p className="truncate text-xs text-slate-500">{c.last_message?.body}</p>
                    </div>
                    {c.unread_count > 0 && (
                      <span className="flex h-5 min-w-5 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white">
                        {c.unread_count}
                      </span>
                    )}
                  </Link>
                </li>
              ))}
            </ul>
          )}
        </div>
      </div>
    </section>
  );
}

function DivisionCard({ title, data, accent }) {
  const hasActivePeriod = Boolean(data?.active_period);
  const period = data?.active_period;

  return (
    <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm">
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-sm font-semibold text-slate-900">{title}</p>
          <p className="mt-1 text-xs text-slate-500">
            Division overview
          </p>
        </div>

        <span className={`h-3 w-3 rounded-full ${accent}`} />
      </div>

      <div className="mt-5 grid grid-cols-2 gap-4">
        <div>
          <p className="text-xs text-slate-500">Active teachers</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {data?.teachers ?? 0}
          </p>
        </div>

        <div>
          <p className="text-xs text-slate-500">Evaluations</p>
          <p className="mt-1 text-2xl font-bold text-slate-900">
            {data?.evaluations ?? 0}
          </p>
        </div>
      </div>

      <div className="mt-5 border-t border-slate-100 pt-4">
        <div className="flex items-center gap-2">
          {hasActivePeriod ? (
            <CheckCircle2 size={16} className="text-emerald-600" />
          ) : (
            <Clock3 size={16} className="text-amber-500" />
          )}

          <span className="text-xs font-semibold text-slate-700">
            {hasActivePeriod ? "Active evaluation period" : "No active period"}
          </span>
        </div>

        {period && (
          <div className="mt-3 rounded-xl bg-slate-50 p-3">
            <p className="text-sm font-semibold text-slate-800">
              {period.academic_year}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              {period.semester}
            </p>
            <p className="mt-2 text-xs text-slate-400">
              {formatDate(period.start_date)} – {formatDate(period.end_date)}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}

function ActivityChart({ activity = [] }) {
  const maximum = Math.max(
    1,
    ...activity.map((item) => Number(item.total) || 0)
  );

  return (
    <div className="mt-6">
      {activity.length === 0 ? (
        <div className="flex min-h-52 items-center justify-center text-sm text-slate-400">
          No evaluation activity available.
        </div>
      ) : (
        <>
          <div className="flex h-48 items-end gap-3 sm:gap-5">
            {activity.map((item) => {
              const total = Number(item.total) || 0;
              const height = total > 0
                ? Math.max((total / maximum) * 100, 5)
                : 2;

              return (
                <div
                  key={item.month}
                  className="flex min-w-0 flex-1 flex-col items-center justify-end gap-2"
                >
                  <span className="text-xs font-semibold text-slate-600">
                    {total}
                  </span>

                  <div className="flex h-36 w-full items-end justify-center">
                    <div
                      className="w-full max-w-12 rounded-t-lg bg-brand-500 transition-all duration-500 hover:bg-brand-600"
                      style={{ height: `${height}%` }}
                      title={`${item.month}: ${total} evaluations`}
                    />
                  </div>

                  <span className="w-full truncate text-center text-[10px] text-slate-400 sm:text-xs">
                    {item.month}
                  </span>
                </div>
              );
            })}
          </div>
        </>
      )}
    </div>
  );
}

function EmptyActivity() {
  return (
    <div className="flex min-h-48 flex-col items-center justify-center text-center">
      <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-50 text-slate-400">
        <ClipboardList size={26} />
      </div>

      <p className="mt-4 text-sm font-semibold text-slate-700">
        No recent evaluations
      </p>

      <p className="mt-1 max-w-xs text-xs leading-5 text-slate-400">
        Student evaluation submissions will appear here.
      </p>
    </div>
  );
}

export default function DashboardPage() {
  const { user } = useAuth();

  const [dashboard, setDashboard] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [error, setError] = useState("");

  const chat = useChatOptional();
  const [admissions, setAdmissions] = useState({ summary: null, recent: [], conversations: [] });
  const [admissionsLoading, setAdmissionsLoading] = useState(true);
  const [admissionsFailed, setAdmissionsFailed] = useState(false);

  const firstName =
    user?.first_name ||
    user?.full_name?.split(" ")[0] ||
    user?.username ||
    "Administrator";

  const fetchDashboard = useCallback(async (isRefresh = false) => {
    try {
      if (isRefresh) {
        setRefreshing(true);
      } else {
        setLoading(true);
      }

      setError("");

      const response = await api.get("/admin/dashboard/summary/");
      setDashboard(response.data);
    } catch (err) {
      console.error("Dashboard loading error:", err);

      setError(
        err.response?.data?.detail ||
        "Unable to load dashboard information. Please try again."
      );
    } finally {
      setLoading(false);
      setRefreshing(false);
    }
  }, []);

  useEffect(() => {
    fetchDashboard();
  }, [fetchDashboard]);

  // Admissions loads independently: a problem there never blanks the rest.
  const fetchAdmissions = useCallback(async () => {
    setAdmissionsFailed(false);
    try {
      const [summary, list, chats] = await Promise.all([
        adminAdmissionService.summary(),
        adminAdmissionService.list({ page_size: 5 }),
        chat ? chat.service.conversations({ limit: 4 }) : Promise.resolve({ results: [] }),
      ]);
      setAdmissions({
        summary,
        recent: list.results || [],
        conversations: chats.results || [],
      });
    } catch (err) {
      console.error("Admissions overview error:", err);
      setAdmissionsFailed(true);
    } finally {
      setAdmissionsLoading(false);
    }
  }, [chat]);

  useEffect(() => {
    fetchAdmissions();
  }, [fetchAdmissions]);

  // Keep the cards live: any new message or a reconnect refreshes them.
  useEffect(() => {
    if (!chat) return undefined;
    return chat.subscribe((event) => {
      if (event.type === "message" || event.type === "resync") fetchAdmissions();
    });
  }, [chat, fetchAdmissions]);

  const statistics = dashboard?.statistics || {};
  const activity = dashboard?.evaluation_activity || [];
  const divisions = dashboard?.division_summary || {};
  const recentActivity = dashboard?.recent_activity || [];

  return (
    <div className="space-y-7">

      {/* Error state */}
      {error && (
        <div className="flex flex-col gap-3 rounded-xl border border-red-200 bg-red-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-start gap-2">
            <AlertCircle size={18} className="mt-0.5 shrink-0 text-red-600" />
            <p className="text-sm text-red-700">{error}</p>
          </div>

          <button
            type="button"
            onClick={() => fetchDashboard()}
            className="text-left text-sm font-semibold text-red-700 hover:underline"
          >
            Try again
          </button>
        </div>
      )}

      {/* Statistics */}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-800">
            System Overview
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Current records from your database.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
          {statisticConfig.map((item) => {
            const Icon = item.icon;

            return (
              <div
                key={item.key}
                className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md"
              >
                <div className="flex items-center justify-between">
                  <div>
                    <p className="text-sm font-medium text-slate-500">
                      {item.label}
                    </p>

                    <p className="mt-3 text-3xl font-bold tracking-tight text-slate-900">
                      {loading
                        ? "—"
                        : Number(statistics[item.key] ?? 0).toLocaleString()}
                    </p>
                  </div>

                  <div className={`flex h-11 w-11 items-center justify-center rounded-xl ${item.color}`}>
                    <Icon size={21} />
                  </div>
                </div>

                <p className="mt-3 text-xs text-slate-400">
                  {item.description}
                </p>
              </div>
            );
          })}
        </div>
      </section>

      <AdmissionsOverview
        summary={admissions.summary}
        recent={admissions.recent}
        conversations={admissions.conversations}
        loading={admissionsLoading}
        failed={admissionsFailed}
        onRetry={fetchAdmissions}
      />

      {/* Division summaries */}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-800">
            Division Overview
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            College and Basic Education evaluation status.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
          <DivisionCard
            title="College"
            data={divisions.college}
            accent="bg-brand-500"
          />

          <DivisionCard
            title="Basic Education"
            data={divisions.basic}
            accent="bg-sky-500"
          />
        </div>
      </section>

      {/* Activity and system status */}
      <section className="grid grid-cols-1 gap-5 xl:grid-cols-3">
        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm xl:col-span-2 sm:p-6">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="font-semibold text-slate-900">
                Evaluation Activity
              </h2>
              <p className="mt-1 text-xs text-slate-400">
                Monthly submissions over the last six months.
              </p>
            </div>

            <div className="rounded-lg bg-brand-50 p-2 text-brand-600">
              <Activity size={19} />
            </div>
          </div>

          {loading ? (
            <div className="flex min-h-52 items-center justify-center">
              <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
            </div>
          ) : (
            <ActivityChart activity={activity} />
          )}
        </div>

        <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
          <h2 className="font-semibold text-slate-900">
            System Status
          </h2>

          <p className="mt-1 text-xs text-slate-400">
            Administration overview
          </p>

          <div className="mt-6 space-y-4">
            <StatusRow label="Backend API" ok={!error} okText="Responding" badText="Not responding" />
            <div className="h-px bg-slate-100" />
            <StatusRow
              label="Live messaging"
              ok={chat?.status === "online"}
              okText="Connected"
              badText={chat?.status === "connecting" ? "Connecting…" : "Reconnecting"}
              icon={chat?.status === "online" ? Wifi : WifiOff}
            />
            <div className="h-px bg-slate-100" />
            <StatusRow
              label="Email notifications"
              ok={admissions.summary?.email_configured}
              okText="Configured"
              badText={admissionsLoading ? "Checking…" : "Not set up"}
            />
            <div className="h-px bg-slate-100" />
            <StatusRow
              label="Admissions"
              ok={(admissions.summary?.open_periods?.length || 0) > 0}
              okText={`${admissions.summary?.open_periods?.length} open`}
              badText={admissionsLoading ? "Checking…" : "Closed"}
            />
          </div>

          <div className="mt-7 rounded-xl bg-brand-50 p-4">
            <p className="text-sm font-semibold text-brand-900">
              Administration portal
            </p>
            <p className="mt-1 text-xs leading-5 text-brand-700">
              Manage teachers, students, evaluation periods,
              questionnaires, and results in one place.
            </p>
          </div>
        </div>
      </section>

      {/* Recent activity */}
      <section className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-6">
        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
          <div>
            <h2 className="font-semibold text-slate-900">
              Recent Evaluations
            </h2>
            <p className="mt-1 text-xs text-slate-400">
              Latest five student submissions.
            </p>
          </div>

          <Link
            to="/dashboard/results"
            className="inline-flex items-center gap-1 text-sm font-semibold text-brand-600 hover:text-brand-700"
          >
            View results <ArrowUpRight size={15} />
          </Link>
        </div>

        {loading ? (
          <div className="flex min-h-36 items-center justify-center">
            <div className="h-7 w-7 animate-spin rounded-full border-2 border-brand-200 border-t-brand-600" />
          </div>
        ) : recentActivity.length === 0 ? (
          <EmptyActivity />
        ) : (
          <div className="mt-5 divide-y divide-slate-100">
            {recentActivity.map((item) => (
              <div
                key={item.id}
                className="flex flex-col gap-3 py-4 sm:flex-row sm:items-center sm:justify-between"
              >
                <div className="flex min-w-0 items-center gap-3">
                  <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                    <GraduationCap size={19} />
                  </div>

                  <div className="min-w-0">
                    <p className="truncate text-sm font-semibold text-slate-800">
                      {item.teacher || "Unknown teacher"}
                    </p>
                    <p className="mt-1 text-xs text-slate-400">
                      {item.division === "COLLEGE"
                        ? "College"
                        : "Basic Education"}{" "}
                      · {formatDate(item.submitted_at)}
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 pl-13 sm:pl-0">
                  <span className="rounded-lg bg-brand-50 px-3 py-1.5 text-xs font-semibold text-brand-700">
                    {item.overall_rating ?? "N/A"} / 5
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </section>

      {/* Quick access */}
      <section>
        <div className="mb-4">
          <h2 className="text-base font-semibold text-slate-800">
            Quick Access
          </h2>
          <p className="mt-1 text-sm text-slate-500">
            Common administration tasks.
          </p>
        </div>

        <div data-tour="quick-access" className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          {quickLinks.map((item) => {
            const Icon = item.icon;
            const count =
              item.badge === "unread"
                ? chat?.unread || 0
                : item.badge === "attention"
                ? admissions.summary?.needs_attention || 0
                : 0;

            return (
              <Link
                key={item.title}
                to={item.path}
                className="group flex items-start gap-3 rounded-2xl border border-slate-200 bg-white p-4 transition hover:border-brand-200 hover:shadow-sm"
              >
                <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-600">
                  <Icon size={19} />
                </div>

                <div className="min-w-0 flex-1">
                  <p className="flex items-center gap-2 text-sm font-semibold text-slate-800">
                    {item.title}
                    {count > 0 && (
                      <span className="rounded-full bg-brand-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white">
                        {count}
                      </span>
                    )}
                  </p>
                  <p className="mt-1 text-xs leading-5 text-slate-500">
                    {item.description}
                  </p>
                </div>

                <ArrowUpRight
                  size={16}
                  className="shrink-0 text-slate-300 transition group-hover:text-brand-600"
                />
              </Link>
            );
          })}
        </div>
      </section>
    </div>
  );
}
