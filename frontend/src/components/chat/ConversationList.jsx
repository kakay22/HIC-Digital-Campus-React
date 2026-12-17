
import { Loader2, Search, X } from "lucide-react";

import { LogoMark } from "../ui";
import { StatusBadge } from "../admissions/ui";
import { initials, listTime } from "./chatUtils";

export function Avatar({ name, office = false, size = 44, className = "" }) {
  if (office) {
    return (
      <span
        className={`flex shrink-0 items-center justify-center rounded-full bg-white ring-1 ring-zinc-200 ${className}`}
        style={{ width: size, height: size }}
      >
        <LogoMark size={Math.round(size * 0.82)} />
      </span>
    );
  }

  return (
    <span
      aria-hidden="true"
      className={`flex shrink-0 items-center justify-center rounded-full bg-brand-100 font-semibold text-brand-800 ${className}`}
      style={{
        width: size,
        height: size,
        fontSize: size * 0.36,
      }}
    >
      {initials(name)}
    </span>
  );
}

function Row({ conversation, active, onSelect, role }) {
  const { last_message: last, unread_count: unread } = conversation;
  const office = role === "APPLICANT";

  const preview = last
    ? `${last.sender_role === role ? "You: " : ""}${last.body}`
    : "No messages yet";

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(conversation.application_id)}
        aria-current={active ? "true" : undefined}
        className={`
          flex w-full min-w-0 items-center gap-3
          px-3 py-3.5 sm:px-4
          text-left transition
          active:bg-brand-50
          focus-visible:outline-none focus-visible:ring-2
          focus-visible:ring-inset focus-visible:ring-brand-500
          ${active ? "bg-brand-50 lg:bg-brand-50" : "hover:bg-zinc-50"}
        `}
      >
        <Avatar
          name={conversation.applicant_name}
          office={office}
          size={48}
        />

        <span className="min-w-0 flex-1">
          <span className="flex items-center justify-between gap-2">
            <span
              className={`truncate text-sm ${
                unread
                  ? "font-bold text-zinc-950"
                  : "font-semibold text-zinc-800"
              }`}
            >
              {conversation.applicant_name}
            </span>

            <span
              className={`shrink-0 text-[11px] ${
                unread
                  ? "font-semibold text-brand-700"
                  : "text-zinc-400"
              }`}
            >
              {listTime(last?.created_at)}
            </span>
          </span>

          <span className="mt-1 flex items-center gap-2">
            <span
              className={`min-w-0 flex-1 truncate text-[13px] ${
                unread
                  ? "font-medium text-zinc-800"
                  : "text-zinc-500"
              }`}
            >
              {preview}
            </span>

            {unread > 0 && (
              <span
                className="flex h-5 min-w-5 shrink-0 items-center justify-center rounded-full bg-brand-600 px-1.5 text-[11px] font-bold text-white"
                aria-label={`${unread} unread`}
              >
                {unread > 99 ? "99+" : unread}
              </span>
            )}
          </span>

          <span className="mt-1.5 flex min-w-0 items-center gap-2 text-[11px] text-zinc-400">
            <span className="min-w-0 truncate">
              {conversation.reference_no || "Not yet submitted"}
              {" · "}
              {conversation.education_level_label}
            </span>

            {role === "STAFF" && (
              <span className="shrink-0">
                <StatusBadge
                  status={conversation.status}
                  label={conversation.status_label}
                />
              </span>
            )}
          </span>
        </span>
      </button>
    </li>
  );
}

function RowSkeleton() {
  return (
    <div className="flex items-center gap-3 px-3 py-4 sm:px-4">
      <div className="h-12 w-12 shrink-0 animate-pulse rounded-full bg-zinc-100" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="h-3.5 w-2/5 animate-pulse rounded bg-zinc-100" />
        <div className="h-3 w-4/5 animate-pulse rounded bg-zinc-100" />
      </div>
    </div>
  );
}

export default function ConversationList({
  role,
  conversations,
  selectedId,
  onSelect,
  loading,
  search,
  onSearch,
  filter,
  onFilter,
  hasMore,
  onLoadMore,
  loadingMore,
  unreadTotal,
}) {
  const staff = role === "STAFF";

  return (
    <section className="flex h-full min-h-0 min-w-0 flex-col overflow-hidden bg-white">
      {/* Inbox header */}
      <header className="shrink-0 border-b border-zinc-100 px-4 pb-3 pt-4 sm:px-5 sm:pt-5">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold tracking-tight text-zinc-950">
              Messages
            </h2>
            <p className="mt-0.5 text-xs text-zinc-500">
              {staff
                ? "Communicate with applicants"
                : "Contact the Admissions Office"}
            </p>
          </div>

          {unreadTotal > 0 && (
            <span className="shrink-0 rounded-full bg-brand-50 px-3 py-1 text-xs font-semibold text-brand-700">
              {unreadTotal} unread
            </span>
          )}
        </div>

        {staff && (
          <>
            {/* Search */}
            <div className="relative mt-4">
              <Search
                size={18}
                className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 text-zinc-400"
                aria-hidden="true"
              />

              <input
                value={search}
                onChange={(e) => onSearch(e.target.value)}
                placeholder="Search applicants..."
                aria-label="Search conversations"
                className="
                  h-11 w-full rounded-xl
                  border border-zinc-200
                  bg-zinc-50
                  pl-10 pr-10
                  text-base sm:text-sm
                  text-zinc-900 outline-none
                  transition
                  placeholder:text-zinc-400
                  focus:border-brand-500
                  focus:bg-white
                  focus:ring-4 focus:ring-brand-500/10
                "
              />

              {search && (
                <button
                  type="button"
                  onClick={() => onSearch("")}
                  aria-label="Clear search"
                  className="absolute right-2 top-1/2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-200"
                >
                  <X size={16} />
                </button>
              )}
            </div>

            {/* Filters */}
            <div
              className="mt-3 flex gap-2"
              role="tablist"
              aria-label="Filter conversations"
            >
              {[
                ["all", "All"],
                ["unread", "Unread"],
              ].map(([value, label]) => (
                <button
                  key={value}
                  type="button"
                  role="tab"
                  aria-selected={filter === value}
                  onClick={() => onFilter(value)}
                  className={`
                    min-h-9 rounded-full px-4
                    text-xs font-semibold transition
                    ${
                      filter === value
                        ? "bg-brand-700 text-white"
                        : "bg-zinc-100 text-zinc-600 hover:bg-zinc-200"
                    }
                  `}
                >
                  {label}
                </button>
              ))}
            </div>
          </>
        )}
      </header>

      {/* Conversation list */}
      <div className="min-h-0 min-w-0 flex-1 overflow-x-hidden overflow-y-auto overscroll-contain">
        {loading ? (
          <>
            <RowSkeleton />
            <RowSkeleton />
            <RowSkeleton />
            <RowSkeleton />
          </>
        ) : conversations.length === 0 ? (
          <div className="flex h-full flex-col items-center justify-center px-6 py-12 text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-zinc-100">
              <Search size={23} className="text-zinc-400" />
            </div>

            <p className="mt-4 text-sm font-semibold text-zinc-800">
              {search
                ? "No applicants match your search"
                : filter === "unread"
                  ? "You are all caught up"
                  : "No conversations yet"}
            </p>

            <p className="mt-1 max-w-[17rem] text-[13px] leading-5 text-zinc-500">
              {staff
                ? search
                  ? "Try another applicant name or reference number."
                  : "Open an application and choose Message to start a conversation."
                : "Start an application to message the Admissions Office."}
            </p>
          </div>
        ) : (
          <ul className="divide-y divide-zinc-100">
            {conversations.map((conversation) => (
              <Row
                key={conversation.application_id}
                conversation={conversation}
                role={role}
                active={conversation.application_id === selectedId}
                onSelect={onSelect}
              />
            ))}
          </ul>
        )}

        {hasMore && !loading && (
          <div className="p-4 text-center">
            <button
              type="button"
              onClick={onLoadMore}
              disabled={loadingMore}
              className="inline-flex min-h-10 items-center gap-2 rounded-xl px-4 py-2 text-xs font-semibold text-brand-700 transition hover:bg-brand-50 disabled:opacity-60"
            >
              {loadingMore && (
                <Loader2 size={15} className="animate-spin" />
              )}
              Load more conversations
            </button>
          </div>
        )}
      </div>
    </section>
  );
}
