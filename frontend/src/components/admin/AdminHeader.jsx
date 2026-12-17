
import { useState } from "react";
import {
  Menu,
  LogOut,
  UserRound,
  ChevronDown,
  Search,
  X,
  BookOpen,
  ArrowLeft,
  ArrowRight,
  MessageCircle,
} from "lucide-react";

import { useAuth } from "../../context/AuthContext";
import { AdminBell } from "../notifications/Bells";
import MessagesLink from "../chat/MessagesLink";
import { replayTour } from "../ui/GuidedTour";
import { useNavigate } from "react-router-dom";

export default function AdminHeader({ onMenuClick }) {
  const { user, logout } = useAuth();
  const navigate = useNavigate();

  const [menuOpen, setMenuOpen] = useState(false);
  const [search, setSearch] = useState("");
  const [searchOpen, setSearchOpen] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);

  const destinations = [
    ["Dashboard", "/dashboard", "Overview"],
    ["Teachers", "/dashboard/teachers", "Management"],
    ["Students", "/dashboard/students", "Management"],
    ["Courses & Departments", "/dashboard/academics", "Management"],
    ["Applications", "/dashboard/admissions", "Admissions"],
    ["Messages", "/dashboard/messages", "Admissions"],
    ["Exam Schedules", "/dashboard/exams", "Admissions"],
    ["Evaluation Periods", "/dashboard/periods", "Evaluation"],
    ["Questionnaire", "/dashboard/questionnaire", "Evaluation"],
    ["Evaluation Results", "/dashboard/results", "Results"],
    ["Reports", "/dashboard/reports", "Results"],
    ["Suggestions", "/dashboard/suggestions", "Feedback"],
    ["Profile & Settings", "/dashboard/settings", "Account"],
  ];

  const matches = destinations
    .filter(([label, path, group]) =>
      `${label} ${group} ${path}`
        .toLowerCase()
        .includes(search.trim().toLowerCase())
    )
    .slice(0, 7);

  const displayName =
    user?.full_name ||
    [user?.first_name, user?.last_name].filter(Boolean).join(" ") ||
    user?.username ||
    "Administrator";

  const handleNavigate = (path) => {
    navigate(path);
    setSearch("");
    setSearchOpen(false);
    setMobileSearchOpen(false);
    setMenuOpen(false);
  };

  const handleLogout = async () => {
    setMenuOpen(false);

    try {
      await logout();
    } catch (error) {
      console.error("Logout error:", error);
    } finally {
      navigate("/login", { replace: true });
    }
  };

  const handleReplayGuide = () => {
    replayTour("hic_admin_guide_v2");
  };

  const handleSearchKeyDown = (e) => {
    if (e.key === "Escape") {
      setSearchOpen(false);
    }

    if (e.key === "Enter" && matches[0]) {
      handleNavigate(matches[0][1]);
    }
  };

  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-2 border-b border-slate-200 bg-white/95 px-3 backdrop-blur sm:gap-3 sm:px-6 lg:px-8">

      {/* LEFT: BRAND AND MENU */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        <button
          type="button"
          onClick={onMenuClick}
          className="flex h-10 w-10 items-center justify-center rounded-lg text-slate-600 transition hover:bg-slate-100 lg:hidden"
          aria-label="Open navigation"
        >
          <Menu size={22} />
        </button>

        <div className="hidden sm:block">
          <p className="text-xs text-slate-400">
            Administration
          </p>
          <p className="text-sm font-semibold text-slate-800">
            Management Portal
          </p>
        </div>

        <div className="sm:hidden">
          <p className="text-sm font-bold text-slate-900">
            HIC Admin
          </p>
        </div>
      </div>

      {/* RIGHT: SEARCH AND ACCOUNT */}
      <div className="relative flex min-w-0 flex-1 items-center justify-end gap-1.5 sm:gap-3">

        {/* DESKTOP SEARCH */}
        <div className="relative mr-auto ml-2 hidden w-full max-w-sm sm:ml-6 sm:block">
          <div data-tour="header-search" className="flex h-10 items-center gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3 transition focus-within:border-brand-300 focus-within:bg-white focus-within:ring-4 focus-within:ring-brand-500/10">
            <Search
              size={17}
              className="shrink-0 text-slate-400"
            />

            <input
              value={search}
              onChange={(e) => {
                setSearch(e.target.value);
                setSearchOpen(true);
              }}
              onFocus={() => setSearchOpen(true)}
              onKeyDown={handleSearchKeyDown}
              placeholder="Search admin pages..."
              aria-label="Search admin pages"
              className="min-w-0 flex-1 bg-transparent text-sm text-slate-700 outline-none placeholder:text-slate-400"
            />

            {search && (
              <button
                type="button"
                onClick={() => {
                  setSearch("");
                  setSearchOpen(false);
                }}
                aria-label="Clear search"
                className="shrink-0 text-slate-400 hover:text-slate-700"
              >
                <X size={15} />
              </button>
            )}
          </div>

          {searchOpen && search.trim() && (
            <>
              <button
                type="button"
                className="fixed inset-0 z-30 cursor-default"
                aria-label="Close search results"
                onClick={() => setSearchOpen(false)}
              />

              <div className="absolute left-0 right-0 top-12 z-40 overflow-hidden rounded-2xl border border-slate-200 bg-white p-2 shadow-xl">
                <p className="px-3 py-2 text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  Quick navigation
                </p>

                {matches.length ? (
                  matches.map(([label, path, group]) => (
                    <button
                      type="button"
                      key={path}
                      onClick={() => handleNavigate(path)}
                      className="flex w-full items-center justify-between rounded-xl px-3 py-2.5 text-left transition hover:bg-brand-50"
                    >
                      <span className="flex items-center text-sm font-semibold text-slate-700">
                        <BookOpen
                          size={15}
                          className="text-brand-500"
                        />
                        {label}
                      </span>

                      <span className="text-xs text-slate-400">
                        {group}
                      </span>
                    </button>
                  ))
                ) : (
                  <p className="px-3 py-4 text-sm text-slate-500">
                    No matching admin pages.
                  </p>
                )}
              </div>
            </>
          )}
        </div>

        {/* MOBILE SEARCH ICON */}
        <button
          type="button"
          onClick={() => {
            setMobileSearchOpen(true);
            setSearchOpen(false);
          }}
          aria-label="Open search"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-brand-50 hover:text-brand-700 sm:hidden"
        >
          <Search size={21} />
        </button>

        {/* REPLAY ADMIN GUIDE */}
        <button
          type="button"
          onClick={handleReplayGuide}
          data-tour="header-replay"
          title="Replay admin guide"
          aria-label="Replay admin guide"
          className="hidden h-10 w-10 shrink-0 items-center justify-center rounded-xl border border-slate-200 text-slate-500 transition hover:bg-slate-50 sm:flex"
        >
          <BookOpen size={17} />
        </button>

        {/* MESSAGES */}
        <MessagesLink
          to="/dashboard/messages"
          data-tour="header-messages"
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-slate-600 transition hover:bg-brand-50 hover:text-brand-700"
        >
          <MessageCircle size={20} aria-hidden="true" />
        </MessagesLink>

        {/* NOTIFICATIONS */}
        <div data-tour="header-bell" className="flex h-10 w-10 shrink-0 items-center justify-center">
          <AdminBell />
        </div>

        {/* ADMIN NAME */}
        <div className="hidden shrink-0 text-right sm:block">
          <p className="text-sm font-semibold text-slate-800">
            {displayName}
          </p>
          <p className="text-xs text-slate-400">
            Administrator
          </p>
        </div>

        {/* PROFILE */}
        <button
          type="button"
          onClick={() => setMenuOpen((previous) => !previous)}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full bg-brand-100 text-brand-700 transition hover:bg-brand-200"
          aria-label="Administrator menu"
          aria-expanded={menuOpen}
        >
          <UserRound size={19} />
        </button>

        {/* DESKTOP DROPDOWN ARROW */}
        <button
          type="button"
          onClick={() => setMenuOpen((previous) => !previous)}
          className="hidden h-10 shrink-0 items-center gap-1 rounded-lg px-2 text-slate-500 transition hover:bg-slate-100 sm:flex"
          aria-label="Toggle administrator menu"
          aria-expanded={menuOpen}
        >
          <ChevronDown size={15} />
        </button>

        {/* PROFILE MENU */}
        {menuOpen && (
          <>
            <button
              type="button"
              className="fixed inset-0 z-40 cursor-default"
              onClick={() => setMenuOpen(false)}
              aria-label="Close menu"
            />

            <div className="absolute right-0 top-12 z-50 w-56 rounded-xl border border-slate-200 bg-white p-2 shadow-xl">
              <div className="border-b border-slate-100 px-3 py-2">
                <p className="text-sm font-semibold text-slate-800">
                  {displayName}
                </p>
                <p className="text-xs text-slate-400">
                  Administrator
                </p>
              </div>

              <button
                type="button"
                onClick={handleLogout}
                className="flex w-full items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium text-red-600 transition hover:bg-red-50"
              >
                <LogOut size={17} />
                Sign out
              </button>
            </div>
          </>
        )}
      </div>

      {/* MOBILE FULL-SCREEN SEARCH */}
      {mobileSearchOpen && (
        <div
          className="fixed inset-0 z-[9999] h-[100dvh] w-screen overflow-hidden bg-white text-slate-900 sm:hidden"
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            width: "100vw",
            height: "100dvh",
            backgroundColor: "#ffffff",
            zIndex: 99999,
          }}
        >
          <div className="flex h-full w-full flex-col bg-white">

            {/* HEADER */}
            <div className="flex shrink-0 items-center gap-3 border-b border-slate-200 bg-white px-4 py-4 shadow-sm">

              <button
                type="button"
                onClick={() => {
                  setMobileSearchOpen(false);
                  setSearch("");
                }}
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-slate-100 text-slate-700 active:bg-slate-200"
                aria-label="Close search"
              >
                <ArrowLeft size={22} />
              </button>

              <div className="flex h-12 min-w-0 flex-1 items-center gap-3 rounded-xl border border-brand-200 bg-slate-50 px-4 focus-within:border-brand-400 focus-within:ring-4 focus-within:ring-brand-500/10">

                <Search size={19} className="shrink-0 text-brand-600" />

                <input
                  autoFocus
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  onKeyDown={handleSearchKeyDown}
                  placeholder="Search admin pages..."
                  className="min-w-0 flex-1 bg-transparent text-base text-slate-800 outline-none placeholder:text-slate-400"
                />

                {search && (
                  <button
                    type="button"
                    onClick={() => setSearch("")}
                    className="shrink-0 rounded-full p-1 text-slate-400 hover:bg-slate-200"
                    aria-label="Clear search"
                  >
                    <X size={18} />
                  </button>
                )}
              </div>
            </div>

            {/* SEARCH CONTENT */}
            <div className="min-h-0 flex-1 overflow-y-auto bg-slate-50 px-4 py-6">

              <div className="mb-5">
                <p className="text-xs font-bold uppercase tracking-widest text-brand-600">
                  {search.trim() ? "Search results" : "Quick navigation"}
                </p>

                <p className="mt-1 text-sm text-slate-500">
                  {search.trim()
                    ? `Results for "${search}"`
                    : "Find your way around the administration portal."}
                </p>
              </div>

              <div className="space-y-3">
                {(search.trim()
                  ? matches
                  : destinations
                ).map(([label, path, group]) => (
                  <button
                    type="button"
                    key={path}
                    onClick={() => handleNavigate(path)}
                    className="flex w-full items-center justify-between rounded-2xl border border-slate-200 bg-white p-4 text-left shadow-sm transition active:scale-[0.98] hover:border-brand-300 hover:bg-brand-50"
                  >
                    <div className="flex min-w-0 items-center gap-3">

                      <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-brand-100 text-brand-700">
                        <BookOpen size={20} />
                      </div>

                      <div className="min-w-0">
                        <p className="text-sm font-bold text-slate-800">
                          {label}
                        </p>

                        <p className="mt-1 text-xs text-slate-400">
                          {group}
                        </p>
                      </div>
                    </div>

                    <ArrowRight
                      size={18}
                      className="ml-3 shrink-0 text-slate-400"
                    />
                  </button>
                ))}

                {search.trim() && matches.length === 0 && (
                  <div className="rounded-2xl border border-slate-200 bg-white px-5 py-12 text-center shadow-sm">
                    <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-2xl bg-slate-100 text-slate-400">
                      <Search size={25} />
                    </div>

                    <h3 className="mt-4 font-bold text-slate-800">
                      No results found
                    </h3>

                    <p className="mt-1 text-sm text-slate-500">
                      Try searching with another keyword.
                    </p>
                  </div>
                )}
              </div>
            </div>

            {/* FOOTER */}
            <div className="shrink-0 border-t border-slate-200 bg-white px-4 py-4">
              <p className="text-center text-xs font-medium text-slate-400">
                HIC Digital Campus · Administration
              </p>
            </div>
          </div>
        </div>
      )}
    </header>
  );
}
