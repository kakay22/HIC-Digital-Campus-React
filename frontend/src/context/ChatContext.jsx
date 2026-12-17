import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";

import { chatSocketUrl } from "../api/createClient";

/**
 * One WebSocket per signed-in person.
 *
 * - Sends the access token as the FIRST frame (never in the URL).
 * - Renews the token on the open socket before it expires.
 * - Reconnects with exponential backoff, and while disconnected falls back
 *   to polling, so the messenger keeps working on networks that block
 *   WebSockets.
 * - Keeps the global unread count the sidebar / header badges show.
 * - Lets screens subscribe to events with `subscribe(handler)`. A synthetic
 *   { type: "resync" } event tells them to re-fetch what they may have
 *   missed (after a reconnect, or on every poll while offline).
 */

const ChatContext = createContext(null);

const PING_MS = 25_000;
const POLL_MS = 8_000;
const MAX_BACKOFF_MS = 30_000;
const CLOSE_UNAUTHORIZED = 4401;

function tokenExpiry(token) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return payload.exp ? payload.exp * 1000 : 0;
  } catch {
    return 0;
  }
}

export function ChatProvider({ role, service, accessKey, children }) {
  const [status, setStatus] = useState("connecting"); // connecting | online | offline
  const [unread, setUnread] = useState(0);

  const listeners = useRef(new Set());
  const socketRef = useRef(null);
  const unreadRef = useRef(0);

  const setUnreadSafe = useCallback((value) => {
    const next = Math.max(0, value);
    unreadRef.current = next;
    setUnread(next);
  }, []);

  const emit = useCallback((event) => {
    listeners.current.forEach((handler) => {
      try {
        handler(event);
      } catch (error) {
        console.error("Chat listener failed:", error);
      }
    });
  }, []);

  const refreshUnread = useCallback(async () => {
    try {
      const data = await service.unread();
      setUnreadSafe(data.unread_count);
    } catch {
      /* the next poll or event will try again */
    }
  }, [service, setUnreadSafe]);

  useEffect(() => {
    let stopped = false;
    let socket = null;
    let attempt = 0;
    let retryTimer = null;
    let pingTimer = null;
    let reauthTimer = null;
    let pollTimer = null;

    const clearTimers = () => {
      clearTimeout(retryTimer);
      clearInterval(pingTimer);
      clearTimeout(reauthTimer);
    };

    const startPolling = () => {
      if (pollTimer) return;
      pollTimer = setInterval(() => {
        if (document.hidden) return;
        refreshUnread();
        emit({ type: "resync" });
      }, POLL_MS);
    };

    const stopPolling = () => {
      clearInterval(pollTimer);
      pollTimer = null;
    };

    const scheduleReauth = () => {
      clearTimeout(reauthTimer);
      const token = sessionStorage.getItem(accessKey);
      const expiry = token ? tokenExpiry(token) : 0;
      if (!expiry) return;

      const wait = Math.max(5_000, expiry - Date.now() - 60_000);
      reauthTimer = setTimeout(async () => {
        try {
          const fresh = await service.client.refreshAccess();
          if (socket && socket.readyState === WebSocket.OPEN) {
            socket.send(JSON.stringify({ type: "auth", token: fresh }));
          }
          scheduleReauth();
        } catch {
          /* session ended; the socket closes at expiry and the app signs out */
        }
      }, wait);
    };

    const scheduleReconnect = () => {
      if (stopped) return;
      setStatus("offline");
      startPolling();
      const delay = Math.min(MAX_BACKOFF_MS, 1_000 * 2 ** attempt) * (0.7 + Math.random() * 0.6);
      attempt += 1;
      retryTimer = setTimeout(connect, delay);
    };

    function connect() {
      if (stopped) return;
      const token = sessionStorage.getItem(accessKey);
      if (!token) {
        setStatus("offline");
        return;
      }

      setStatus((current) => (current === "online" ? current : "connecting"));

      try {
        socket = new WebSocket(chatSocketUrl());
      } catch {
        scheduleReconnect();
        return;
      }
      socketRef.current = socket;

      socket.onopen = () => {
        socket.send(JSON.stringify({ type: "auth", token }));
      };

      socket.onmessage = (frame) => {
        let event;
        try {
          event = JSON.parse(frame.data);
        } catch {
          return;
        }

        if (event.type === "ready") {
          attempt = 0;
          setStatus("online");
          stopPolling();
          clearInterval(pingTimer);
          pingTimer = setInterval(() => {
            if (socket.readyState === WebSocket.OPEN) {
              socket.send(JSON.stringify({ type: "ping" }));
            }
          }, PING_MS);
          scheduleReauth();
          // Anything sent while we were disconnected.
          refreshUnread();
          emit({ type: "resync" });
          return;
        }

        if (event.type === "pong") return;

        // Keep the global badge in step without a request per message.
        if (event.type === "message" && event.message.sender_role !== role) {
          setUnreadSafe(unreadRef.current + 1);
        }
        if (event.type === "read" && event.reader === role) {
          setUnreadSafe(unreadRef.current - event.message_ids.length);
        }

        emit(event);
      };

      socket.onclose = async (closeEvent) => {
        clearInterval(pingTimer);
        clearTimeout(reauthTimer);
        socketRef.current = null;
        if (stopped) return;

        if (closeEvent.code === CLOSE_UNAUTHORIZED) {
          // Token lapsed (or was rejected). Try to renew it once, then reconnect.
          try {
            await service.client.refreshAccess();
          } catch {
            /* the REST layer will sign the person out */
          }
        }
        scheduleReconnect();
      };

      socket.onerror = () => {
        /* onclose follows and handles the retry */
      };
    }

    refreshUnread();
    connect();

    // Wake up quickly when the phone/laptop comes back.
    const wake = () => {
      if (document.hidden) return;
      refreshUnread();
      emit({ type: "resync" });
      if (!socket || socket.readyState === WebSocket.CLOSED) {
        clearTimeout(retryTimer);
        attempt = 0;
        connect();
      }
    };
    document.addEventListener("visibilitychange", wake);
    window.addEventListener("online", wake);

    return () => {
      stopped = true;
      clearTimers();
      stopPolling();
      document.removeEventListener("visibilitychange", wake);
      window.removeEventListener("online", wake);
      if (socket) {
        socket.onclose = null;
        socket.close(1000);
      }
      socketRef.current = null;
    };
  }, [accessKey, emit, refreshUnread, role, service, setUnreadSafe]);

  const subscribe = useCallback((handler) => {
    listeners.current.add(handler);
    return () => listeners.current.delete(handler);
  }, []);

  const sendTyping = useCallback((applicationId, isTyping) => {
    const socket = socketRef.current;
    if (socket && socket.readyState === WebSocket.OPEN) {
      socket.send(
        JSON.stringify({ type: "typing", application_id: applicationId, is_typing: isTyping })
      );
    }
  }, []);

  const value = useMemo(
    () => ({ role, service, status, unread, subscribe, sendTyping, refreshUnread }),
    [role, service, status, unread, subscribe, sendTyping, refreshUnread]
  );

  return <ChatContext.Provider value={value}>{children}</ChatContext.Provider>;
}

export function useChat() {
  const context = useContext(ChatContext);
  if (!context) throw new Error("useChat must be used inside <ChatProvider>.");
  return context;
}

/** Same as useChat but returns null outside a provider (for optional badges). */
export function useChatOptional() {
  return useContext(ChatContext);
}
