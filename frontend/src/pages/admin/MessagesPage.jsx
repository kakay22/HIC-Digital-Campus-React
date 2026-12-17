
import { useParams } from "react-router-dom";

import Messenger from "../../components/chat/Messenger";
import { useAuth } from "../../context/AuthContext";

export default function MessagesPage() {
  const { appId } = useParams();
  const { user } = useAuth();

  return (
    <div className="w-full min-w-0 overflow-hidden">
      <Messenger
        basePath="/dashboard/messages"
        selectedId={appId ? Number(appId) : null}
        meId={user?.id}
        applicationLink={(id) => `/dashboard/admissions/${id}`}
        className="
          h-[calc(100dvh-5rem)]
          min-h-[500px]
          sm:h-[calc(100dvh-6rem)]
          lg:h-[calc(100dvh-7.5rem)]
          w-full
          min-w-0
          overflow-hidden
          rounded-xl
          border border-zinc-200
          bg-white
          shadow-sm
          sm:rounded-2xl
        "
      />
    </div>
  );
}
