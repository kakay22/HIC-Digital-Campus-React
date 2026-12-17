import {
  useCallback,
  useEffect,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  Check,
  CheckCheck,
  ExternalLink,
  Loader2,
  RotateCcw,
  SendHorizontal,
  WifiOff,
  X,
} from "lucide-react";

import { useChat } from "../../context/ChatContext";
import { chatErrorMessage } from "../../services/chatService";
import { Avatar } from "./ConversationList";
import {
  MAX_LENGTH,
  QUICK_REPLIES,
  buildRows,
  newClientId,
  timeLabel,
} from "./chatUtils";

// Unsent text per conversation, kept while you switch between threads.
const drafts = new Map();

const isServerId = (m) => typeof m.id === "number";

function sortMessages(list) {
  const server = list.filter(isServerId).sort((a, b) => a.id - b.id);
  const local = list
    .filter((m) => !isServerId(m))
    .sort((a, b) => new Date(a.created_at) - new Date(b.created_at));
  return [...server, ...local];
}

/** Add or replace messages, matching on id or on the sender's client_id. */
function merge(previous, incoming) {
  const kept = previous.filter(
    (m) =>
      !incoming.some(
        (i) => i.id === m.id || (i.client_id && m.client_id && i.client_id === m.client_id)
      )
  );
  return sortMessages([...kept, ...incoming]);
}

function TypingBubble() {
  return (
    <div className="mt-3 flex justify-start" aria-hidden="true">
      <div className="flex items-center gap-1 rounded-2xl rounded-bl-md bg-white px-4 py-3 ring-1 ring-zinc-200">
        {[0, 150, 300].map((delay) => (
          <span
            key={delay}
            className="h-1.5 w-1.5 animate-bounce rounded-full bg-zinc-400"
            style={{ animationDelay: `${delay}ms`, animationDuration: "1s" }}
          />
        ))}
      </div>
    </div>
  );
}

function Bubble({ row, isLatestMine, role, onRetry, onDiscard }) {
  const { message, mine, first, last } = row;
  const showName = !mine && first && role === "STAFF";

  const shape = mine
    ? `rounded-2xl rounded-br-md ${first ? "" : "rounded-tr-md"}`
    : `rounded-2xl rounded-bl-md ${first ? "" : "rounded-tl-md"}`;

  let status = null;
  if (mine && message.local && message.status === "sending") {
    status = (
      <span className="inline-flex items-center gap-1">
        <Loader2 size={11} className="animate-spin" aria-hidden="true" /> Sending…
      </span>
    );
  } else if (mine && message.local && message.status === "failed") {
    status = (
      <span className="inline-flex flex-wrap items-center justify-end gap-x-2 gap-y-1 text-red-600">
        <span className="inline-flex items-center gap-1">
          <AlertCircle size={12} aria-hidden="true" /> Not sent
        </span>
        <button
          type="button"
          onClick={() => onRetry(message)}
          className="inline-flex items-center gap-1 font-semibold underline-offset-2 hover:underline"
        >
          <RotateCcw size={11} aria-hidden="true" /> Retry
        </button>
        <button
          type="button"
          onClick={() => onDiscard(message)}
          className="inline-flex items-center gap-1 font-semibold text-zinc-500 underline-offset-2 hover:underline"
        >
          <X size={11} aria-hidden="true" /> Delete
        </button>
      </span>
    );
  } else if (mine && isLatestMine) {
    status = message.read_at ? (
      <span className="inline-flex items-center gap-1 text-brand-700">
        <CheckCheck size={13} aria-hidden="true" /> Seen
      </span>
    ) : (
      <span className="inline-flex items-center gap-1">
        <Check size={13} aria-hidden="true" /> Sent
      </span>
    );
  }

  return (
    <div className={`flex ${mine ? "justify-end" : "justify-start"} ${first ? "mt-3" : "mt-0.5"}`}>
      <div className={`max-w-[84%] sm:max-w-[72%] ${mine ? "items-end" : "items-start"}`}>
        {showName && (
          <p className="mb-0.5 ml-3 text-[11px] font-medium text-zinc-500">
            {message.sender_name}
          </p>
        )}
        <div
          className={`whitespace-pre-wrap break-words px-3.5 py-2 text-[14.5px] leading-[1.45] ${shape} ${
            mine
              ? `bg-brand-700 text-white ${message.status === "failed" ? "opacity-60" : ""}`
              : "bg-white text-zinc-900 ring-1 ring-zinc-200"
          } ${message.status === "sending" ? "opacity-80" : ""}`}
        >
          {message.body}
        </div>

        {(last || status) && (
          <p
            className={`mt-1 px-1 text-[11px] text-zinc-400 ${mine ? "text-right" : "text-left"}`}
          >
            {!message.local && <span>{timeLabel(message.created_at)}</span>}
            {status && (
              <span className={!message.local ? "ml-2" : ""}>{status}</span>
            )}
          </p>
        )}
      </div>
    </div>
  );
}

function Composer({ applicationId, disabled, disabledReason, onSend, onTyping, staff }) {
  const key = `${staff ? "S" : "A"}:${applicationId}`;
  const [text, setText] = useState(() => drafts.get(key) || "");
  const ref = useRef(null);

  // Switching conversation swaps the draft.
  useEffect(() => {
    setText(drafts.get(key) || "");
  }, [key]);

  const resize = useCallback(() => {
    const el = ref.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight, 144)}px`;
  }, []);

  useLayoutEffect(resize, [text, resize]);

  const change = (value) => {
    setText(value);
    if (value) drafts.set(key, value);
    else drafts.delete(key);
    onTyping(Boolean(value.trim()));
  };

  const submit = () => {
    const body = text.trim();
    if (!body || body.length > MAX_LENGTH || disabled) return;
    onSend(body);
    drafts.delete(key);
    setText("");
    onTyping(false);
    ref.current?.focus();
  };

  const onKeyDown = (event) => {
    if (event.key !== "Enter" || event.shiftKey || event.nativeEvent.isComposing) return;
    // On phones Enter is a new line; the button sends.
    if (window.matchMedia("(pointer: coarse)").matches) return;
    event.preventDefault();
    submit();
  };

  const over = text.length > MAX_LENGTH;
  const canSend = text.trim() && !over && !disabled;

  return (
    <div className="shrink-0 border-t border-zinc-200 bg-white px-3 pb-[max(0.75rem,env(safe-area-inset-bottom))] pt-2.5 sm:px-4">
      {staff && !disabled && (
        <div
          className="-mx-1 mb-2 flex gap-1.5 overflow-x-auto px-1 pb-1"
          role="group"
          aria-label="Quick replies"
        >
          {QUICK_REPLIES.map((reply) => (
            <button
              key={reply}
              type="button"
              onClick={() => change(reply)}
              title={reply}
              className="max-w-[15rem] shrink-0 truncate rounded-full border border-zinc-200 bg-zinc-50 px-3 py-1.5 text-xs font-medium text-zinc-600 transition hover:border-brand-300 hover:bg-brand-50 hover:text-brand-800"
            >
              {reply}
            </button>
          ))}
        </div>
      )}

      {disabled ? (
        <p className="rounded-xl bg-amber-50 px-4 py-3 text-sm leading-5 text-amber-900">
          {disabledReason}
        </p>
      ) : (
        <div className="flex items-end gap-2">
          <div className="min-w-0 flex-1">
            <textarea
              ref={ref}
              rows={1}
              value={text}
              onChange={(e) => change(e.target.value)}
              onKeyDown={onKeyDown}
              onBlur={() => onTyping(false)}
              placeholder="Write a message…"
              aria-label="Message"
              aria-invalid={over}
              className={`block max-h-36 w-full resize-none rounded-2xl border bg-zinc-50 px-4 py-2.5 text-[15px] leading-6 text-zinc-900 outline-none transition placeholder:text-zinc-400 focus:bg-white focus:ring-4 ${
                over
                  ? "border-red-400 focus:border-red-500 focus:ring-red-500/10"
                  : "border-zinc-200 focus:border-brand-500 focus:ring-brand-500/10"
              }`}
            />
            {text.length > MAX_LENGTH * 0.8 && (
              <p
                className={`mt-1 px-2 text-right text-[11px] ${
                  over ? "font-semibold text-red-600" : "text-zinc-400"
                }`}
              >
                {text.length} / {MAX_LENGTH}
              </p>
            )}
          </div>

          <button
            type="button"
            onClick={submit}
            disabled={!canSend}
            aria-label="Send message"
            className="mb-0.5 flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-700 text-white shadow-brand transition hover:bg-brand-600 active:scale-95 disabled:cursor-not-allowed disabled:bg-zinc-200 disabled:text-zinc-400 disabled:shadow-none"
          >
            <SendHorizontal size={19} aria-hidden="true" />
          </button>
        </div>
      )}
    </div>
  );
}

export default function ChatThread({
  applicationId,
  meId,
  onBack,
  onConversation,
  applicationLink,
}) {
  const { role, service, status, subscribe, sendTyping } = useChat();
  const staff = role === "STAFF";

  const [conversation, setConversation] = useState(null);
  const [messages, setMessages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [hasMore, setHasMore] = useState(false);
  const [loadingOlder, setLoadingOlder] = useState(false);
  const [typingName, setTypingName] = useState("");
  const [newBelow, setNewBelow] = useState(0);

  const scrollRef = useRef(null);
  const stickRef = useRef(true);
  const restoreRef = useRef(null);
  const activeId = useRef(applicationId);
  const messagesRef = useRef([]);
  const readTimer = useRef(null);
  const typingTimer = useRef(null);
  const typingSent = useRef({ at: 0, on: false });

  messagesRef.current = messages;

  const isMine = useCallback(
    (m) =>
      role === "APPLICANT"
        ? m.sender_role === "APPLICANT"
        : m.sender_role === "STAFF" && (m.local || m.sender_id === meId),
    [role, meId]
  );

  const report = useCallback(
    (next) => {
      setConversation(next);
      onConversation?.(next);
    },
    [onConversation]
  );

  const scrollToBottom = useCallback((smooth = false) => {
    const el = scrollRef.current;
    if (!el) return;
    el.scrollTo({ top: el.scrollHeight, behavior: smooth ? "smooth" : "auto" });
    setNewBelow(0);
  }, []);

  // ---------------------------------------------------------- read state

  const markReadSoon = useCallback(() => {
    clearTimeout(readTimer.current);
    readTimer.current = setTimeout(async () => {
      if (document.hidden) return;
      const waiting = messagesRef.current.some(
        (m) => isServerId(m) && !m.read_at && !isMine(m)
      );
      if (!waiting) return;

      try {
        const data = await service.markRead(activeId.current);
        const stamp = new Date().toISOString();
        setMessages((prev) =>
          prev.map((m) => (isServerId(m) && !m.read_at && !isMine(m) ? { ...m, read_at: stamp } : m))
        );
        report(data.conversation);
      } catch {
        /* retried on the next message or when the tab is shown again */
      }
    }, 350);
  }, [isMine, report, service]);

  // ------------------------------------------------------------- loading

  const load = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const data = await service.thread(applicationId);
      if (activeId.current !== applicationId) return;
      stickRef.current = true;
      setMessages(data.messages);
      setHasMore(data.has_more);
      report(data.conversation);
    } catch (e) {
      if (activeId.current === applicationId) setError(chatErrorMessage(e));
    } finally {
      if (activeId.current === applicationId) setLoading(false);
    }
  }, [applicationId, report, service]);

  useEffect(() => {
    activeId.current = applicationId;
    setMessages([]);
    setConversation(null);
    setTypingName("");
    setNewBelow(0);
    setHasMore(false);
    load();
    return () => {
      clearTimeout(readTimer.current);
      clearTimeout(typingTimer.current);
    };
  }, [applicationId, load]);

  const catchUp = useCallback(async () => {
    const id = activeId.current;
    const known = messagesRef.current.filter(isServerId);
    const lastId = known.length ? known[known.length - 1].id : null;

    try {
      const data = await service.thread(id, lastId ? { after: lastId, limit: 100 } : undefined);
      if (activeId.current !== id) return;
      if (data.messages.length) setMessages((prev) => merge(prev, data.messages));
      report(data.conversation);
      markReadSoon();
    } catch {
      /* the next poll or reconnect tries again */
    }
  }, [markReadSoon, report, service]);

  const loadOlder = async () => {
    const first = messagesRef.current.find(isServerId);
    if (!first || loadingOlder) return;
    setLoadingOlder(true);
    try {
      const data = await service.thread(applicationId, { before: first.id });
      const el = scrollRef.current;
      restoreRef.current = el ? { height: el.scrollHeight, top: el.scrollTop } : null;
      setMessages((prev) => merge(prev, data.messages));
      setHasMore(data.has_more);
    } catch (e) {
      setError(chatErrorMessage(e));
    } finally {
      setLoadingOlder(false);
    }
  };

  // ---------------------------------------------------------- live events

  useEffect(
    () =>
      subscribe((event) => {
        if (event.type === "resync") {
          catchUp();
          return;
        }

        const target = event.message?.application_id ?? event.application_id;
        if (target !== activeId.current) return;

        if (event.type === "message") {
          const incoming = event.message;
          setConversation(event.conversation);
          setMessages((prev) => merge(prev, [incoming]));

          if (!isMine(incoming)) {
            setTypingName("");
            if (!stickRef.current) setNewBelow((n) => n + 1);
            markReadSoon();
          }
        } else if (event.type === "read") {
          if (event.reader !== role) {
            const ids = new Set(event.message_ids);
            setMessages((prev) =>
              prev.map((m) => (ids.has(m.id) ? { ...m, read_at: event.read_at } : m))
            );
          }
          setConversation((prev) =>
            prev
              ? {
                  ...prev,
                  unread_count: staff
                    ? event.conversation_unread.staff
                    : event.conversation_unread.applicant,
                }
              : prev
          );
        } else if (event.type === "typing" && event.role !== role) {
          clearTimeout(typingTimer.current);
          if (event.is_typing) {
            setTypingName(event.name);
            typingTimer.current = setTimeout(() => setTypingName(""), 4500);
          } else {
            setTypingName("");
          }
        }
      }),
    [catchUp, isMine, markReadSoon, role, staff, subscribe]
  );

  // Mark messages read when the person comes back to this tab.
  useEffect(() => {
    const onVisible = () => !document.hidden && markReadSoon();
    document.addEventListener("visibilitychange", onVisible);
    window.addEventListener("focus", onVisible);
    return () => {
      document.removeEventListener("visibilitychange", onVisible);
      window.removeEventListener("focus", onVisible);
    };
  }, [markReadSoon]);

  useEffect(() => {
    if (!loading) markReadSoon();
  }, [loading, markReadSoon]);

  // -------------------------------------------------------------- scrolling

  useLayoutEffect(() => {
    const el = scrollRef.current;
    if (!el) return;

    if (restoreRef.current) {
      // Older messages were added above: keep what the person was reading in place.
      el.scrollTop = el.scrollHeight - restoreRef.current.height + restoreRef.current.top;
      restoreRef.current = null;
      return;
    }
    if (stickRef.current) scrollToBottom();
  }, [messages, typingName, loading, scrollToBottom]);

  const onScroll = () => {
    const el = scrollRef.current;
    if (!el) return;
    const near = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
    stickRef.current = near;
    if (near) setNewBelow(0);
  };

  // ----------------------------------------------------------------- sending

  const send = useCallback(
    async (text, existingClientId) => {
      const clientId = existingClientId || newClientId();
      const id = activeId.current;
      const local = {
        id: `local-${clientId}`,
        local: true,
        status: "sending",
        client_id: clientId,
        application_id: id,
        sender_role: role,
        sender_id: meId,
        sender_name: "You",
        body: text,
        created_at: new Date().toISOString(),
        read_at: null,
      };

      stickRef.current = true;
      setMessages((prev) => merge(prev, [local]));

      try {
        const data = await service.send(id, text, clientId);
        if (activeId.current !== id) return;
        setMessages((prev) => merge(prev, [data.message]));
        report(data.conversation);
      } catch (e) {
        if (activeId.current !== id) return;
        setMessages((prev) =>
          prev.map((m) =>
            m.client_id === clientId && m.local
              ? { ...m, status: "failed", error: chatErrorMessage(e) }
              : m
          )
        );
      }
    },
    [meId, report, role, service]
  );

  const retry = (message) => send(message.body, message.client_id);
  const discard = (message) =>
    setMessages((prev) => prev.filter((m) => m.client_id !== message.client_id));

  const onTyping = useCallback(
    (isTyping) => {
      const now = Date.now();
      const state = typingSent.current;
      if (isTyping) {
        if (!state.on || now - state.at > 2500) {
          sendTyping(activeId.current, true);
          typingSent.current = { at: now, on: true };
        }
      } else if (state.on) {
        sendTyping(activeId.current, false);
        typingSent.current = { at: now, on: false };
      }
    },
    [sendTyping]
  );

  // --------------------------------------------------------------- render

  const rows = useMemo(() => buildRows(messages, isMine), [messages, isMine]);
  const latestMineId = useMemo(() => {
    const mineMessages = messages.filter((m) => isMine(m));
    return mineMessages.length ? mineMessages[mineMessages.length - 1].id : null;
  }, [messages, isMine]);

  const name = conversation?.applicant_name || (loading ? "" : "Conversation");
  const canMessage = conversation ? conversation.can_message : true;
  const offline = status !== "online";
  const linkable = conversation && !(staff && conversation.status === "DRAFT");

  return (
    <div className="flex h-full min-h-0 flex-col bg-zinc-50">
      {/* Header */}
      <header className="flex shrink-0 items-center gap-3 border-b border-zinc-200 bg-white px-3 py-3 sm:px-5">
        {onBack && (
          <button
            type="button"
            onClick={onBack}
            aria-label="Back to conversations"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-zinc-600 transition hover:bg-zinc-100 lg:hidden"
          >
            <ArrowLeft size={20} />
          </button>
        )}

        <Avatar name={name} office={!staff} size={42} />

        <div className="min-w-0 flex-1">
          <h2 className="truncate text-[15px] font-semibold text-zinc-950">{name || "\u00A0"}</h2>
          <p className="truncate text-xs text-zinc-500" aria-live="polite">
            {typingName ? (
              <span className="font-medium text-brand-700">typing…</span>
            ) : conversation ? (
              <>
                {conversation.reference_no || "Not yet submitted"} · {conversation.education_level_label} ·{" "}
                {conversation.status_label}
              </>
            ) : (
              "\u00A0"
            )}
          </p>
        </div>

        {linkable && applicationLink && (
          <Link
            to={applicationLink}
            className="inline-flex h-9 shrink-0 items-center gap-1.5 rounded-lg border border-zinc-200 px-3 text-xs font-semibold text-zinc-700 transition hover:bg-zinc-50"
          >
            <span className="hidden sm:inline">{staff ? "View application" : "My application"}</span>
            <ExternalLink size={14} aria-hidden="true" className="sm:hidden" />
            <ExternalLink size={13} aria-hidden="true" className="hidden sm:block" />
          </Link>
        )}
      </header>

      {offline && (
        <div
          role="status"
          className="flex shrink-0 items-center gap-2 bg-amber-50 px-4 py-2 text-xs font-medium text-amber-900"
        >
          <WifiOff size={14} aria-hidden="true" />
          {status === "connecting"
            ? "Connecting to live messaging…"
            : "Live updates paused. Reconnecting — your messages still send."}
        </div>
      )}

      {/* Messages */}
      <div className="relative min-h-0 flex-1">
        <div
          ref={scrollRef}
          onScroll={onScroll}
          role="log"
          aria-live="polite"
          aria-label="Conversation"
          className="h-full overflow-y-auto overscroll-contain px-3 py-4 sm:px-5"
        >
          {loading ? (
            <div className="flex h-full items-center justify-center">
              <Loader2 className="animate-spin text-zinc-400" aria-label="Loading messages" />
            </div>
          ) : error && messages.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center gap-3 text-center">
              <AlertCircle className="text-red-500" aria-hidden="true" />
              <p className="max-w-xs text-sm text-zinc-600">{error}</p>
              <button
                type="button"
                onClick={load}
                className="rounded-lg bg-brand-700 px-4 py-2 text-sm font-semibold text-white hover:bg-brand-600"
              >
                Try again
              </button>
            </div>
          ) : (
            <>
              {hasMore && (
                <div className="pb-2 text-center">
                  <button
                    type="button"
                    onClick={loadOlder}
                    disabled={loadingOlder}
                    className="inline-flex items-center gap-2 rounded-full bg-white px-4 py-1.5 text-xs font-semibold text-zinc-600 shadow-card ring-1 ring-zinc-200 transition hover:bg-zinc-50 disabled:opacity-60"
                  >
                    {loadingOlder && <Loader2 size={13} className="animate-spin" />}
                    Load earlier messages
                  </button>
                </div>
              )}

              {messages.length === 0 && (
                <div className="flex h-full min-h-60 flex-col items-center justify-center px-6 text-center">
                  <Avatar name={name} office={!staff} size={64} />
                  <p className="mt-4 text-[15px] font-semibold text-zinc-900">
                    {staff ? `Start a conversation with ${name}` : "Message the Admissions Office"}
                  </p>
                  <p className="mt-1 max-w-xs text-[13px] leading-5 text-zinc-500">
                    {staff
                      ? "They will see your message instantly and get an email if they are away."
                      : "Ask about requirements, your exam schedule or your application status. Replies appear here."}
                  </p>
                </div>
              )}

              {rows.map((row) =>
                row.kind === "day" ? (
                  <div key={row.key} className="my-4 flex justify-center first:mt-0">
                    <span className="rounded-full bg-zinc-200/70 px-3 py-1 text-[11px] font-semibold text-zinc-600">
                      {row.label}
                    </span>
                  </div>
                ) : (
                  <Bubble
                    key={row.key}
                    row={row}
                    role={role}
                    isLatestMine={row.message.id === latestMineId}
                    onRetry={retry}
                    onDiscard={discard}
                  />
                )
              )}

              {typingName && <TypingBubble />}
            </>
          )}
        </div>

        {newBelow > 0 && (
          <button
            type="button"
            onClick={() => scrollToBottom(true)}
            className="absolute bottom-3 left-1/2 inline-flex -translate-x-1/2 items-center gap-1.5 rounded-full bg-zinc-900 px-4 py-2 text-xs font-semibold text-white shadow-pop transition hover:bg-zinc-800"
          >
            <ArrowDown size={14} aria-hidden="true" />
            {newBelow} new message{newBelow > 1 ? "s" : ""}
          </button>
        )}
      </div>

      <Composer
        applicationId={applicationId}
        staff={staff}
        disabled={!canMessage}
        disabledReason="This is a walk-in application with no portal account, so it cannot receive messages. Contact the applicant directly."
        onSend={send}
        onTyping={onTyping}
      />
    </div>
  );
}
