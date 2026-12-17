
import { useCallback, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import {
  ChevronLeft,
  ChevronRight,
  Inbox,
  LoaderCircle,
  MailWarning,
  Search,
  Settings2,
  UserPlus,
  FileText,
  CalendarDays,
  GraduationCap,
} from "lucide-react";
import toast from "react-hot-toast";

import { adminAdmissionService } from "../../services/adminAdmissionService";
import {
  StatusBadge,
  STATUS_LABELS,
  formatDate,
} from "../../components/admissions/ui";
import WalkInApplicationModal from "./WalkInApplicationModal";

const STATUS_ORDER = [
  "DRAFT",
  "SUBMITTED",
  "UNDER_REVIEW",
  "DOCUMENTS_REQUIRED",
  "APPROVED",
  "WAITLISTED",
  "REJECTED",
  "ENROLLED",
  "WITHDRAWN",
];

const selectClass =
  "w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 py-3 text-sm text-slate-700 outline-none transition focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10 sm:w-auto sm:min-w-[160px]";

export default function AdmissionsPage() {
  const [summary, setSummary] = useState(null);
  const [rows, setRows] = useState([]);
  const [count, setCount] = useState(0);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);

  const [division, setDivision] = useState("");
  const [status, setStatus] = useState("");
  const [search, setSearch] = useState("");
  const [query, setQuery] = useState("");

  const [searchParams, setSearchParams] = useSearchParams();
  const [walkInOpen, setWalkInOpen] = useState(
    searchParams.get("new") === "walk-in"
  );

  const PAGE_SIZE = 20;

  // Quick-access link from the dashboard opens the form once.
  useEffect(() => {
    if (searchParams.get("new")) {
      setSearchParams({}, { replace: true });
    }
  }, [searchParams, setSearchParams]);

  // Debounce search.
  useEffect(() => {
    const timer = setTimeout(() => {
      setQuery(search.trim());
      setPage(1);
    }, 350);

    return () => clearTimeout(timer);
  }, [search]);

  const loadSummary = useCallback(async () => {
    try {
      setSummary(await adminAdmissionService.summary());
    } catch {
      toast.error("Unable to load the admissions summary.");
    }
  }, []);

  const loadRows = useCallback(async () => {
    setLoading(true);

    try {
      const data = await adminAdmissionService.list({
        division: division || undefined,
        status: status || undefined,
        search: query || undefined,
        page,
      });

      setRows(data.results || []);
      setCount(data.count || 0);
    } catch {
      toast.error("Unable to load applications.");
    } finally {
      setLoading(false);
    }
  }, [division, status, query, page]);

  useEffect(() => {
    loadSummary();
  }, [loadSummary]);

  useEffect(() => {
    loadRows();
  }, [loadRows]);

  const pages = Math.max(1, Math.ceil(count / PAGE_SIZE));

  const clearFilters = () => {
    setSearch("");
    setQuery("");
    setDivision("");
    setStatus("");
    setPage(1);
  };

  const hasFilters = Boolean(search || division || status);

  return (
    <div className="mx-auto w-full min-w-0 max-w-[1600px] animate-fade-up space-y-5 pb-6 sm:space-y-6">

      {/* Header */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
              <GraduationCap size={21} />
            </div>

            <div className="min-w-0">
              <h1 className="text-xl font-bold tracking-tight text-slate-900 sm:text-2xl">
                Admissions
              </h1>
              <p className="text-xs text-slate-500 sm:text-sm">
                Application management
              </p>
            </div>
          </div>

          <p className="mt-3 max-w-2xl text-sm leading-6 text-slate-500">
            Review online and walk-in applications. Applicants are not
            students until enrollment is confirmed.
          </p>
        </div>

        <div className="grid grid-cols-2 gap-2 sm:flex sm:shrink-0">
          <button
            type="button"
            onClick={() => setWalkInOpen(true)}
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl bg-brand-600 px-3 py-2.5 text-xs font-semibold text-white shadow-sm transition hover:bg-brand-700 active:scale-[0.98] sm:px-4 sm:text-sm"
          >
            <UserPlus size={17} />
            <span>Walk-in application</span>
          </button>

          <Link
            to="/dashboard/admission-settings"
            className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-slate-200 bg-white px-3 py-2.5 text-xs font-semibold text-slate-700 transition hover:bg-slate-50 active:scale-[0.98] sm:px-4 sm:text-sm"
          >
            <Settings2 size={17} />
            <span>Settings</span>
          </Link>
        </div>
      </section>

      {/* Information */}
      <div className="rounded-xl border border-slate-200 bg-slate-50 px-4 py-3">
        <p className="text-xs leading-5 text-slate-600 sm:text-sm">
          Online submissions and staff-encoded walk-in applications are
          kept in one admissions register. Walk-in records do not require
          an applicant account.
        </p>
      </div>

      {/* Email configuration warning */}
      {summary?.email_configured === false && (
        <div
          role="alert"
          className="flex gap-3 rounded-xl border border-red-200 bg-red-50 p-3.5 text-sm text-red-900 sm:p-4"
        >
          <MailWarning
            size={19}
            className="mt-0.5 shrink-0 text-red-600"
            aria-hidden="true"
          />

          <div className="min-w-0">
            <p className="font-semibold">
              Email is not configured.
            </p>

            <p className="mt-1 text-xs leading-5 text-red-800 sm:text-sm">
              Applicants are not receiving verification links or email
              updates. On the server, run{" "}
              <code className="rounded bg-red-100 px-1.5 py-0.5 font-mono text-xs">
                python manage.py setup_email
              </code>{" "}
              and restart it. In-app notifications still work.
            </p>
          </div>
        </div>
      )}

      {/* Summary cards */}
      {summary && (
        <section>
          <div className="mb-3 flex items-center justify-between">
            <h2 className="text-sm font-semibold text-slate-800">
              Admissions overview
            </h2>

            <span className="text-xs text-slate-400">
              Current records
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
            <div className="rounded-2xl border border-brand-200 bg-brand-50 p-4">
              <p className="text-xs font-medium text-brand-800">
                Needs attention
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-brand-900 sm:text-3xl">
                {summary.needs_attention ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-brand-700">
                Pending action
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">
                Total applications
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl">
                {summary.total ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                All submissions
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">
                Approved
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl">
                {summary.by_status?.APPROVED ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Not yet enrolled
              </p>
            </div>

            <div className="rounded-2xl border border-slate-200 bg-white p-4 shadow-sm">
              <p className="text-xs font-medium text-slate-500">
                Enrolled
              </p>
              <p className="mt-2 text-2xl font-bold tabular-nums text-slate-900 sm:text-3xl">
                {summary.by_status?.ENROLLED ?? 0}
              </p>
              <p className="mt-1 text-[11px] text-slate-400">
                Confirmed enrollment
              </p>
            </div>
          </div>
        </section>
      )}

      {/* No open admission period */}
      {summary && (summary.open_periods || []).length === 0 && (
        <div className="flex flex-col gap-2 rounded-xl border border-amber-200 bg-amber-50 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm leading-5 text-amber-900">
            No admission period is open, so applicants cannot start new
            applications.
          </p>

          <Link
            to="/dashboard/admission-settings"
            className="inline-flex shrink-0 items-center gap-1 text-sm font-semibold text-amber-900 underline underline-offset-2"
          >
            Open one
            <ChevronRight size={15} />
          </Link>
        </div>
      )}

      {/* Applications section */}
      <section className="min-w-0 space-y-4">

        {/* Section heading */}
        <div className="flex items-center justify-between gap-3">
          <div>
            <h2 className="text-base font-semibold text-slate-900 sm:text-lg">
              Applications
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Search and manage applicant records
            </p>
          </div>

          <span className="rounded-full bg-slate-100 px-3 py-1.5 text-xs font-semibold tabular-nums text-slate-600">
            {count} records
          </span>
        </div>

        {/* Filters */}
        <div className="rounded-2xl border border-slate-200 bg-white p-3 shadow-sm sm:p-4">
          <div className="flex flex-col gap-3 lg:flex-row">
            <div className="relative min-w-0 flex-1">
              <Search
                size={17}
                className="absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400"
                aria-hidden="true"
              />

              <input
                type="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder="Search name, reference or email..."
                aria-label="Search applications"
                className="min-h-11 w-full rounded-xl border border-slate-200 bg-slate-50 py-2.5 pl-10 pr-3 text-sm outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:bg-white focus:ring-4 focus:ring-brand-500/10"
              />
            </div>

            <div className="grid grid-cols-2 gap-2 lg:flex">
              <select
                value={division}
                onChange={(e) => {
                  setDivision(e.target.value);
                  setPage(1);
                }}
                className={selectClass}
                aria-label="Filter by division"
              >
                <option value="">All divisions</option>
                <option value="COLLEGE">College</option>
                <option value="BASIC">Basic Education</option>
              </select>

              <select
                value={status}
                onChange={(e) => {
                  setStatus(e.target.value);
                  setPage(1);
                }}
                className={selectClass}
                aria-label="Filter by status"
              >
                <option value="">All statuses</option>
                {STATUS_ORDER.map((s) => (
                  <option key={s} value={s}>
                    {STATUS_LABELS[s] || s}
                  </option>
                ))}
              </select>
            </div>
          </div>

          {hasFilters && (
            <div className="mt-3 flex justify-end">
              <button
                type="button"
                onClick={clearFilters}
                className="text-xs font-semibold text-brand-700 hover:text-brand-800"
              >
                Clear filters
              </button>
            </div>
          )}
        </div>

        {/* Loading */}
        {loading ? (
          <div className="flex min-h-52 flex-col items-center justify-center rounded-2xl border border-slate-200 bg-white">
            <LoaderCircle
              size={28}
              className="animate-spin text-brand-600"
            />
            <p className="mt-3 text-sm text-slate-500">
              Loading applications...
            </p>
          </div>
        ) : rows.length === 0 ? (
          /* Empty state */
          <div className="flex min-h-64 flex-col items-center justify-center rounded-2xl border border-dashed border-slate-300 bg-white px-5 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
              <Inbox size={27} />
            </div>

            <h3 className="mt-4 text-sm font-semibold text-slate-800">
              No applications found
            </h3>

            <p className="mt-1 max-w-sm text-xs leading-5 text-slate-500">
              No applications match your current search or filters.
              Try changing your search criteria.
            </p>

            {hasFilters && (
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-lg bg-brand-50 px-4 py-2.5 text-xs font-semibold text-brand-700 hover:bg-brand-100"
              >
                Clear all filters
              </button>
            )}
          </div>
        ) : (
          <>
            {/* Mobile applicant cards */}
            <div className="grid min-w-0 grid-cols-1 gap-3 md:hidden">
              {rows.map((r) => (
                <article
                  key={r.id}
                  className="min-w-0 overflow-hidden rounded-2xl border border-slate-200 bg-white p-4 shadow-sm transition hover:border-slate-300"
                >
                  <div className="flex min-w-0 items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        to={`/dashboard/admissions/${r.id}`}
                        className="block break-words text-sm font-semibold leading-5 text-brand-700 hover:underline"
                      >
                        {r.full_name || "(no name)"}
                      </Link>

                      <p className="mt-1 break-all font-mono text-[11px] text-slate-400">
                        {r.reference_no}
                      </p>
                    </div>

                    <div className="shrink-0">
                      <StatusBadge
                        status={r.status}
                        label={r.status_label}
                      />
                    </div>
                  </div>

                  <div className="my-3 border-t border-slate-100" />

                  <div className="grid grid-cols-2 gap-x-3 gap-y-4">
                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Division
                      </p>
                      <p className="mt-1 break-words text-xs font-medium text-slate-700">
                        {r.education_level_label || "—"}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Source
                      </p>
                      <span
                        className={`mt-1 inline-flex rounded-full px-2 py-1 text-[10px] font-semibold ${
                          r.source === "WALK_IN"
                            ? "bg-brand-50 text-brand-800"
                            : "bg-slate-100 text-slate-700"
                        }`}
                      >
                        {r.source_label ||
                          (r.source === "WALK_IN" ? "Walk-in" : "Online")}
                      </span>
                    </div>

                    <div className="col-span-2 min-w-0">
                      <p className="text-[10px] font-semibold uppercase tracking-wider text-slate-400">
                        Applying for
                      </p>
                      <p className="mt-1 break-words text-xs font-medium text-slate-700">
                        {r.first_choice_name || r.year_level_applying || "—"}
                      </p>
                      {r.first_choice_name && r.year_level_applying && (
                        <p className="mt-0.5 text-[11px] text-slate-400">
                          {r.year_level_applying}
                        </p>
                      )}
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-slate-400">
                        <CalendarDays size={12} />
                        <p className="text-[10px] font-semibold uppercase tracking-wider">
                          Submitted
                        </p>
                      </div>
                      <p className="mt-1 text-xs text-slate-700">
                        {formatDate(r.submitted_at || r.created_at)}
                      </p>
                    </div>

                    <div className="min-w-0">
                      <div className="flex items-center gap-1 text-slate-400">
                        <FileText size={12} />
                        <p className="text-[10px] font-semibold uppercase tracking-wider">
                          Documents
                        </p>
                      </div>

                      <p className="mt-1 text-xs font-medium text-slate-700">
                        {r.documents_total ?? 0} submitted
                      </p>

                      {r.documents_pending > 0 && (
                        <p className="mt-0.5 text-[10px] font-medium text-amber-700">
                          {r.documents_pending}{" "}
                          {r.source === "WALK_IN"
                            ? "not yet received"
                            : "to review"}
                        </p>
                      )}
                    </div>
                  </div>

                  <Link
                    to={`/dashboard/admissions/${r.id}`}
                    className="mt-4 flex min-h-10 w-full items-center justify-center gap-2 rounded-xl border border-brand-200 bg-brand-50 px-3 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-100"
                  >
                    View application
                    <ChevronRight size={15} />
                  </Link>
                </article>
              ))}
            </div>

            {/* Desktop table */}
            <div className="hidden overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-sm md:block">
              <div className="overflow-x-auto">
                <table className="min-w-full divide-y divide-slate-200 text-sm">
                  <thead className="bg-slate-50 text-left text-[10px] font-semibold uppercase tracking-wider text-slate-500">
                    <tr>
                      <th scope="col" className="px-5 py-4">Applicant</th>
                      <th scope="col" className="px-5 py-4">Source</th>
                      <th scope="col" className="px-5 py-4">Division</th>
                      <th scope="col" className="px-5 py-4">Applying for</th>
                      <th scope="col" className="px-5 py-4">Submitted</th>
                      <th scope="col" className="px-5 py-4">Documents</th>
                      <th scope="col" className="px-5 py-4">Status</th>
                    </tr>
                  </thead>

                  <tbody className="divide-y divide-slate-100">
                    {rows.map((r) => (
                      <tr
                        key={r.id}
                        className="transition hover:bg-slate-50/80"
                      >
                        <td className="max-w-[240px] px-5 py-4">
                          <Link
                            to={`/dashboard/admissions/${r.id}`}
                            className="break-words font-semibold text-brand-700 hover:underline"
                          >
                            {r.full_name || "(no name)"}
                          </Link>
                          <p className="mt-1 break-all font-mono text-[11px] text-slate-400">
                            {r.reference_no}
                          </p>
                        </td>

                        <td className="px-5 py-4">
                          <span
                            className={`rounded-full px-2.5 py-1 text-xs font-semibold ${
                              r.source === "WALK_IN"
                                ? "bg-brand-100 text-brand-800"
                                : "bg-slate-100 text-slate-700"
                            }`}
                          >
                            {r.source_label ||
                              (r.source === "WALK_IN" ? "Walk-in" : "Online")}
                          </span>
                        </td>

                        <td className="px-5 py-4 text-slate-700">
                          {r.education_level_label || "—"}
                        </td>

                        <td className="max-w-[220px] px-5 py-4 text-slate-700">
                          <p className="break-words">
                            {r.first_choice_name ||
                              r.year_level_applying ||
                              "—"}
                          </p>
                          {r.first_choice_name && (
                            <p className="mt-1 text-xs text-slate-400">
                              {r.year_level_applying}
                            </p>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-slate-600">
                          {formatDate(r.submitted_at || r.created_at)}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4 text-slate-700">
                          {r.documents_total ?? 0}
                          {r.documents_pending > 0 && (
                            <span className="ml-2 rounded-full bg-amber-100 px-2 py-1 text-[10px] font-semibold text-amber-800">
                              {r.documents_pending}{" "}
                              {r.source === "WALK_IN"
                                ? "not received"
                                : "to review"}
                            </span>
                          )}
                        </td>

                        <td className="whitespace-nowrap px-5 py-4">
                          <StatusBadge
                            status={r.status}
                            label={r.status_label}
                          />
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </>
        )}

        {/* Pagination */}
        <div className="flex flex-col gap-3 rounded-xl border border-slate-200 bg-white px-3 py-3 sm:flex-row sm:items-center sm:justify-between sm:px-4">
          <p className="text-center text-xs text-slate-500 sm:text-left">
            Showing{" "}
            <span className="font-semibold text-slate-700">
              {count === 0 ? 0 : (page - 1) * PAGE_SIZE + 1}
              {"–"}
              {Math.min(page * PAGE_SIZE, count)}
            </span>{" "}
            of{" "}
            <span className="font-semibold text-slate-700">{count}</span>{" "}
            applications
          </p>

          <div className="flex items-center justify-center gap-3">
            <button
              type="button"
              onClick={() => setPage((p) => Math.max(1, p - 1))}
              disabled={page <= 1 || loading}
              aria-label="Previous page"
              className="flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronLeft size={18} />
            </button>

            <span className="min-w-[90px] text-center text-xs font-medium tabular-nums text-slate-600">
              Page {page} of {pages}
            </span>

            <button
              type="button"
              onClick={() => setPage((p) => Math.min(pages, p + 1))}
              disabled={page >= pages || loading}
              aria-label="Next page"
              className="flex min-h-10 min-w-10 items-center justify-center rounded-xl border border-slate-200 text-slate-600 transition hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-40"
            >
              <ChevronRight size={18} />
            </button>
          </div>
        </div>
      </section>

      {/* Walk-in modal */}
      {walkInOpen && (
        <WalkInApplicationModal
          onClose={() => setWalkInOpen(false)}
          onCreated={() => {
            loadRows();
            loadSummary();
          }}
        />
      )}
    </div>
  );
}
