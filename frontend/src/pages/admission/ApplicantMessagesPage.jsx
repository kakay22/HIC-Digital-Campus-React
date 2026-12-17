
import { useParams } from "react-router-dom";
import { LogOut } from "lucide-react";

import Messenger from "../../components/chat/Messenger";
import { useApplicant } from "../../context/ApplicantAuthContext";
import { ApplicantBell } from "../../components/notifications/Bells";
import { Button, PublicNav } from "../../components/ui";

export default function ApplicantMessagesPage() {
  const { appId } = useParams();
  const { logout } = useApplicant();

  return (
    <div className="flex h-dvh min-h-0 w-full flex-col overflow-hidden bg-page">
      <div className="z-20 shrink-0">
        <PublicNav
          backTo="/admission/portal"
          backLabel="Back to my applications"
          right={
            <>
              <ApplicantBell />
              <Button
                variant="ghost"
                size="sm"
                icon={LogOut}
                onClick={logout}
              >
                <span className="hidden sm:inline">Sign out</span>
              </Button>
            </>
          }
        />
      </div>

      <main className="mx-auto flex min-h-0 w-full min-w-0 flex-1 overflow-hidden sm:max-w-5xl sm:px-4 sm:py-3">
        <Messenger
          basePath="/admission/messages"
          selectedId={appId ? Number(appId) : null}
          applicationLink={(id) => `/admission/applications/${id}`}
          className="
            h-full
            min-h-0
            min-w-0
            w-full
            overflow-hidden
            bg-white
            sm:rounded-2xl
            sm:border
            sm:border-zinc-200
            sm:shadow-card
          "
        />
      </main>
    </div>
  );
}
