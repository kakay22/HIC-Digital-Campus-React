import { Link } from "react-router-dom";
import { MessageCircle } from "lucide-react";

import { useChatOptional } from "../../context/ChatContext";

/** Icon link to the messenger with a live unread badge. */
export default function MessagesLink({ to, className = "", children, label = "Messages", ...rest }) {
  const chat = useChatOptional();
  const unread = chat?.unread || 0;

  return (
    <Link
      to={to}
      aria-label={unread ? `${label}, ${unread} unread` : label}
      title={label}
      className={`relative ${className}`}
      {...rest}
    >
      {children || <MessageCircle size={19} aria-hidden="true" />}
      {unread > 0 && (
        <span className="absolute -right-1 -top-1 flex h-[18px] min-w-[18px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-bold text-white ring-2 ring-white">
          {unread > 99 ? "99+" : unread}
        </span>
      )}
    </Link>
  );
}

/** Small inline count for sidebars and cards. */
export function UnreadPill({ className = "" }) {
  const chat = useChatOptional();
  const unread = chat?.unread || 0;
  if (!unread) return null;
  return (
    <span className={`rounded-full bg-brand-600 px-2 py-0.5 text-[11px] font-bold text-white ${className}`}>
      {unread > 99 ? "99+" : unread}
    </span>
  );
}
