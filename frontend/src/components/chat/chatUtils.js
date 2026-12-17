/** Small helpers shared by the messenger screens. */

export const MAX_LENGTH = 2000;

export function newClientId() {
  if (typeof crypto !== "undefined" && crypto.randomUUID) return crypto.randomUUID();
  return `${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 12)}`;
}

const sameDay = (a, b) =>
  a.getFullYear() === b.getFullYear() &&
  a.getMonth() === b.getMonth() &&
  a.getDate() === b.getDate();

export function timeLabel(iso) {
  return new Date(iso).toLocaleTimeString("en-PH", { hour: "numeric", minute: "2-digit" });
}

export function dayLabel(iso, now = new Date()) {
  const date = new Date(iso);
  const yesterday = new Date(now);
  yesterday.setDate(now.getDate() - 1);

  if (sameDay(date, now)) return "Today";
  if (sameDay(date, yesterday)) return "Yesterday";

  const opts = { weekday: "short", month: "short", day: "numeric" };
  if (date.getFullYear() !== now.getFullYear()) opts.year = "numeric";
  return date.toLocaleDateString("en-PH", opts);
}

/** Compact timestamp for the conversation list. */
export function listTime(iso, now = new Date()) {
  if (!iso) return "";
  const date = new Date(iso);
  const days = Math.floor((now - date) / 86_400_000);

  if (sameDay(date, now)) return timeLabel(iso);
  if (days < 2 && sameDay(date, new Date(now.getTime() - 86_400_000))) return "Yesterday";
  if (days < 7) return date.toLocaleDateString("en-PH", { weekday: "short" });
  return date.toLocaleDateString("en-PH", { month: "short", day: "numeric" });
}

export function initials(name = "") {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return "?";
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return (parts[0][0] + parts[parts.length - 1][0]).toUpperCase();
}

/**
 * Turns a flat message list into render rows: day dividers, and bubbles
 * tagged with where they sit in a run from the same sender (so the UI can
 * round corners, show the name once and the time on the last bubble).
 */
export function buildRows(messages, isMine) {
  const rows = [];
  let lastDay = "";
  let previous = null;

  messages.forEach((message, index) => {
    const day = new Date(message.created_at).toDateString();
    if (day !== lastDay) {
      rows.push({ kind: "day", key: `day-${day}`, label: dayLabel(message.created_at) });
      lastDay = day;
      previous = null;
    }

    const mine = isMine(message);
    const next = messages[index + 1];
    const nextSameDay = next && new Date(next.created_at).toDateString() === day;

    const closeInTime = (a, b) =>
      Math.abs(new Date(b.created_at) - new Date(a.created_at)) < 5 * 60_000;

    const groupedWithPrevious =
      previous &&
      previous.sender === (mine ? "me" : message.sender_name) &&
      closeInTime(previous.message, message);

    const groupedWithNext =
      nextSameDay &&
      (isMine(next) ? "me" : next.sender_name) === (mine ? "me" : message.sender_name) &&
      closeInTime(message, next);

    rows.push({
      kind: "message",
      key: message.client_id || message.id,
      message,
      mine,
      first: !groupedWithPrevious,
      last: !groupedWithNext,
    });

    previous = { sender: mine ? "me" : message.sender_name, message };
  });

  return rows;
}

/** Newest message first -> list ordering used by the inbox. */
export function sortConversations(list) {
  return [...list].sort((a, b) => {
    const at = a.last_message?.created_at || "";
    const bt = b.last_message?.created_at || "";
    if (at === bt) return b.application_id - a.application_id;
    return at < bt ? 1 : -1;
  });
}

export function upsertConversation(list, conversation) {
  const without = list.filter((c) => c.application_id !== conversation.application_id);
  return sortConversations([conversation, ...without]);
}

export const QUICK_REPLIES = [
  "We received your documents and will review them shortly.",
  "Please upload a clearer copy of the document.",
  "Your application is under review. We will post any update here.",
  "Please visit the Admissions Office with your original documents.",
];
