
import { useCallback, useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import { MessageCircle } from "lucide-react";

import { useChat } from "../../context/ChatContext";
import ChatThread from "./ChatThread";
import ConversationList from "./ConversationList";
import { upsertConversation } from "./chatUtils";

const PAGE = 30;

export default function Messenger({
  basePath,
  selectedId,
  meId,
  applicationLink,
  className = "",
}) {
  const { role, service, subscribe, unread } = useChat();
  const navigate = useNavigate();
  const staff = role === "STAFF";

  const [conversations, setConversations] = useState([]);
  const [loading, setLoading] = useState(true);
  const [hasMore, setHasMore] = useState(false);
  const [loadingMore, setLoadingMore] = useState(false);
  const [search, setSearch] = useState("");
  const [debounced, setDebounced] = useState("");
  const [filter, setFilter] = useState("all");

  const queryRef = useRef({ search: "", filter: "all" });
  queryRef.current = { search: debounced, filter };

  useEffect(() => {
    const timer = setTimeout(() => setDebounced(search.trim()), 250);
    return () => clearTimeout(timer);
  }, [search]);

  const fetchList = useCallback(
    async ({ append = false, offset = 0 } = {}) => {
      const { search: q, filter: f } = queryRef.current;

      const params = { limit: PAGE, offset };
      if (q) params.search = q;
      if (f === "unread") params.unread = 1;

      try {
        const data = await service.conversations(params);

        if (
          queryRef.current.search !== q ||
          queryRef.current.filter !== f
        ) return;

        setConversations((prev) =>
          append ? [...prev, ...data.results] : data.results
        );

        setHasMore(data.has_more);
      } catch {
        // Preserve existing conversations if refresh fails.
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [service]
  );

  useEffect(() => {
    setLoading(true);
    fetchList();
  }, [debounced, filter, fetchList]);

  // Automatically open an applicant's only conversation.
  useEffect(() => {
    if (!staff && !selectedId && !loading && conversations.length === 1) {
      navigate(
        `${basePath}/${conversations[0].application_id}`,
        { replace: true }
      );
    }
  }, [staff, selectedId, loading, conversations, basePath, navigate]);

  const applyConversation = useCallback((conversation) => {
    const { search: q, filter: f } = queryRef.current;

    setConversations((prev) => {
      const exists = prev.some(
        (c) => c.application_id === conversation.application_id
      );

      if (!exists && (q || f === "unread")) return prev;

      return upsertConversation(prev, conversation);
    });
  }, []);

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === "resync") {
          fetchList();
        } else if (event.type === "message") {
          applyConversation(event.conversation);
        } else if (event.type === "read") {
          const count = staff
            ? event.conversation_unread.staff
            : event.conversation_unread.applicant;

          setConversations((prev) =>
            prev.map((c) =>
              c.application_id === event.application_id
                ? { ...c, unread_count: count }
                : c
            )
          );
        }
      }),
    [applyConversation, fetchList, staff, subscribe]
  );

  const select = (id) => navigate(`${basePath}/${id}`);

  const backToInbox = () => navigate(basePath);

  return (
    <div
      className={`
        grid
        grid-cols-1
        grid-rows-[minmax(0,1fr)]
        lg:grid-cols-[21rem_minmax(0,1fr)]
        lg:grid-rows-1
        w-full
        h-full
        min-h-0
        min-w-0
        overflow-hidden
        bg-white
        ${className}
      `}
    >
      {/* CONVERSATION SIDEBAR */}
      <aside
        className={`
          h-full
          min-h-0
          min-w-0
          overflow-hidden
          border-zinc-200
          lg:border-r
          ${selectedId ? "hidden lg:flex lg:flex-col" : "flex flex-col"}
        `}
      >
        <div className="flex-1 min-h-0 min-w-0 overflow-hidden">
          <ConversationList
            role={role}
            conversations={conversations}
            selectedId={selectedId}
            onSelect={select}
            loading={loading}
            search={search}
            onSearch={setSearch}
            filter={filter}
            onFilter={setFilter}
            hasMore={hasMore}
            loadingMore={loadingMore}
            onLoadMore={() => {
              setLoadingMore(true);
              fetchList({ append: true, offset: conversations.length });
            }}
            unreadTotal={unread}
          />
        </div>
      </aside>

      {/* CHAT WINDOW */}
      <main
        className={`
          h-full
          min-h-0
          min-w-0
          overflow-hidden
          ${selectedId ? "flex flex-col" : "hidden lg:flex lg:flex-col"}
        `}
      >
        {selectedId ? (
          <ChatThread
            key={selectedId}
            applicationId={selectedId}
            meId={meId}
            onBack={backToInbox}
            onConversation={applyConversation}
            applicationLink={applicationLink?.(selectedId)}
          />
        ) : (
          <div className="flex flex-1 min-h-0 flex-col items-center justify-center bg-zinc-50 px-6 text-center">
            <span className="flex h-16 w-16 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <MessageCircle size={28} aria-hidden="true" />
            </span>

            <p className="mt-4 text-[15px] font-semibold text-zinc-900">
              Select a conversation
            </p>

            <p className="mt-1 max-w-xs text-[13px] leading-5 text-zinc-500">
              {staff
                ? "Choose an applicant to read and reply in real time."
                : "Choose a conversation to read and reply."}
            </p>
          </div>
        )}
      </main>
    </div>
  );
}
