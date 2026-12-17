import { useMemo, useState } from "react";
import { Outlet } from "react-router-dom";
import AdminSidebar from "../components/admin/AdminSidebar";
import AdminHeader from "../components/admin/AdminHeader";
import GuidedTour from "../components/ui/GuidedTour";
import { ChatProvider } from "../context/ChatContext";
import { staffChat } from "../services/chatService";

export default function AdminLayout() {
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // On a phone the menu is a drawer; the tour opens it while it points at items inside.
  const tourSteps = useMemo(() => {
    const inMenu = {
      onEnter: () => setSidebarOpen(window.innerWidth < 1024),
      onLeave: () => setSidebarOpen(false),
    };
    const inHeader = { onEnter: () => setSidebarOpen(false) };

    return [
      { target: "[data-tour='nav-dashboard']", title: "Dashboard", text: "Your daily snapshot: applications, messages and evaluations.", placement: "right", ...inMenu },
      { target: "[data-tour='nav-admissions']", title: "Applications", text: "Review applicants, check documents and set their status.", placement: "right", ...inMenu },
      { target: "[data-tour='nav-messages']", title: "Messages", text: "Chat live with applicants. A green badge means unread.", placement: "right", ...inMenu },
      { target: "[data-tour='nav-teachers']", title: "Teachers", text: "Add and manage teacher records.", placement: "right", ...inMenu },
      { target: "[data-tour='nav-results']", title: "Evaluation results", text: "See how teachers were rated.", placement: "right", ...inMenu },
      { target: "[data-tour='header-search']", title: "Search", text: "Type a page name to jump straight to it.", ...inHeader },
      { target: "[data-tour='header-messages']", title: "Quick messages", text: "Open your inbox from anywhere.", ...inHeader },
      { target: "[data-tour='header-bell']", title: "Notifications", text: "New applications and resubmissions show up here.", ...inHeader },
      { target: "[data-tour='header-replay']", title: "Replay this tour", text: "Press here any time to see it again.", ...inHeader },
    ];
  }, []);

  return (
    <ChatProvider role="STAFF" service={staffChat} accessKey="access_token">
      <div className="min-h-screen bg-slate-50">
        <AdminSidebar isOpen={sidebarOpen} onClose={() => setSidebarOpen(false)} />

        <GuidedTour
          storageKey="hic_admin_guide_v2"
          title="Welcome to the Admin Portal"
          description="A 30-second tour. We will point at each tool."
          steps={tourSteps}
        />

        <div className="min-h-screen lg:pl-64">
          <AdminHeader onMenuClick={() => setSidebarOpen(true)} />

          <main className="mx-auto w-full max-w-[1600px] p-4 sm:p-6 lg:p-8">
            <Outlet />
          </main>
        </div>
      </div>
    </ChatProvider>
  );
}
