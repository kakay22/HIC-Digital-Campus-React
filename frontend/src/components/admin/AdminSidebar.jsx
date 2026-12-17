
import { NavLink } from "react-router-dom";
import { LogoMark } from "../ui";
import { UnreadPill } from "../chat/MessagesLink";
import {
  Activity,
  BookOpen,
  CalendarDays,
  FileBarChart,
  ClipboardList,
  GraduationCap,
  LayoutDashboard,
  MessageCircle,
  MessageSquareText,
  Settings,
  Users,
  X,
} from "lucide-react";

const navigation = [
  {
    title: "OVERVIEW",
    items: [
      { label: "Dashboard", path: "/dashboard", icon: LayoutDashboard, end: true },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      { label: "Teachers", path: "/dashboard/teachers", icon: Users },
      { label: "Students", path: "/dashboard/students", icon: GraduationCap },
      {
          label: "Courses & Departments",
          path: "/dashboard/academics",
          icon: BookOpen,
      },
    ],
  },
  {
    title: "ADMISSIONS",
    items: [
      { label: "Applications", path: "/dashboard/admissions", icon: ClipboardList },
      { label: "Messages", path: "/dashboard/messages", icon: MessageCircle, badge: true },
      { label: "Exam schedules", path: "/dashboard/exams", icon: CalendarDays },
    ],
  },
  {
    title: "EVALUATION",
    items: [
      { label: "Evaluation Periods", path: "/dashboard/periods", icon: CalendarDays },
      { label: "Questionnaire", path: "/dashboard/questionnaire", icon: BookOpen },
    ],
  },
  {
    title: "RESULTS & FEEDBACK",
    items: [
      { label: "Evaluation Results", path: "/dashboard/results", icon: Activity },
      { label: "Reports", path: "/dashboard/reports", icon: FileBarChart },
      { label: "Suggestions", path: "/dashboard/suggestions", icon: MessageSquareText },
    ],
  },
  {
    title: "ACCOUNT",
    items: [
      { label: "Profile & Settings", path: "/dashboard/settings", icon: Settings },
    ],
  },
];

export default function AdminSidebar({ isOpen, onClose }) {
  return (
    <>
      {/* Mobile backdrop */}
      <div
        onClick={onClose}
        className={`fixed inset-0 z-40 bg-slate-950/40 transition-opacity lg:hidden ${
          isOpen ? "visible opacity-100" : "invisible opacity-0"
        }`}
      />

      <aside
        className={`fixed inset-y-0 left-0 z-50 flex w-64 flex-col border-r border-slate-200 bg-white transition-transform duration-300 lg:translate-x-0 ${
          isOpen ? "translate-x-0" : "-translate-x-full"
        }`}
      >
        {/* Brand */}
        <div className="flex h-16 shrink-0 items-center justify-between border-b border-slate-100 px-5">
          <div className="flex min-w-0 items-center gap-3">
            <LogoMark size={42} />

            <div className="min-w-0">
              <p className="truncate text-sm font-bold leading-tight tracking-tight text-slate-900">
                Holy Infant College
              </p>
              <p className="text-[11px] font-medium text-slate-400">
                Administration
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="rounded-lg p-2 text-slate-400 hover:bg-slate-100 lg:hidden"
            aria-label="Close navigation"
          >
            <X size={20} />
          </button>
        </div>

        {/* Navigation */}
        <nav className="flex-1 space-y-6 overflow-y-auto px-3 py-6">
          {navigation.map((group) => (
            <div key={group.title}>
              <p className="mb-2 px-3 text-[10px] font-bold tracking-[0.12em] text-slate-400">
                {group.title}
              </p>

              <div className="space-y-1">
                {group.items.map((item) => {
                  const Icon = item.icon;

                  return (
                    <NavLink
                      key={item.path}
                      to={item.path}
                      end={item.end}
                      data-tour={`nav-${item.path.split("/").pop()}`}
                      onClick={onClose}
                      className={({ isActive }) =>
                        `flex items-center gap-3 rounded-xl px-3 py-2.5 text-[13px] font-medium transition ${
                          isActive
                            ? "bg-brand-50 text-brand-700"
                            : "text-slate-600 hover:bg-slate-50 hover:text-slate-900"
                        }`
                      }
                    >
                      <Icon size={18} strokeWidth={1.9} />
                      <span className="flex-1">{item.label}</span>
                      {item.badge && <UnreadPill />}
                    </NavLink>
                  );
                })}
              </div>
            </div>
          ))}
        </nav>

        {/* Sidebar footer */}
        <div className="border-t border-slate-100 p-4">
          <p className="text-center text-[10px] font-medium tracking-wide text-slate-400">
            HIC Digital Campus
          </p>
        </div>
      </aside>
    </>
  );
}
