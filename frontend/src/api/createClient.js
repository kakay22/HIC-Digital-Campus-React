import axios from "axios";

// Same-origin by default: in production nginx serves the site and proxies
// /api and /ws to Django; in development Vite does the same (vite.config.js).
// Set VITE_API_URL only if the API lives on a different address.
export const API_BASE = (import.meta.env.VITE_API_URL || "/api").replace(/\/+$/, "");

/** WebSocket address of the messenger, derived from the API address. */
export function chatSocketUrl() {
  const explicit = import.meta.env.VITE_WS_URL;
  if (explicit) return explicit;

  const base = new URL(API_BASE, window.location.href);
  const protocol = base.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${base.host}/ws/chat/`;
}

/**
 * Builds an axios client that
 *  - attaches the stored access token,
 *  - silently exchanges the refresh token when the access token expires
 *    (once, shared by all requests that fail at the same moment), then
 *    retries the failed request,
 *  - announces an expired session with a window event so the matching
 *    context can sign the person out.
 *
 * Administrators and applicants each get their own client with their own
 * storage keys, so the two sessions can never mix.
 */
export function createClient({
  accessKey,
  refreshKey,
  refreshPath,
  expiredEvent,
  skipAuthPrefixes = [],
}) {
  const client = axios.create({
    baseURL: API_BASE,
    headers: { "Content-Type": "application/json" },
  });

  let refreshing = null;

  const skipsAuth = (url = "") =>
    skipAuthPrefixes.some((prefix) => url.startsWith(prefix));

  client.interceptors.request.use((config) => {
    // Let the browser set the multipart boundary for file uploads.
    if (config.data instanceof FormData) {
      config.headers.delete("Content-Type");
    }

    // Public pages never send a stored token. An expired token on a
    // public endpoint would otherwise be answered with 401.
    if (skipsAuth(config.url)) return config;

    const token = sessionStorage.getItem(accessKey);
    if (token) config.headers.Authorization = `Bearer ${token}`;

    return config;
  });

  async function refreshAccessToken() {
    const refresh = sessionStorage.getItem(refreshKey);
    if (!refresh) throw new Error("No refresh token");

    // Plain axios: this call must not go through the interceptors.
    const { data } = await axios.post(`${API_BASE}${refreshPath}`, { refresh });

    sessionStorage.setItem(accessKey, data.access);
    // The server rotates refresh tokens; keep the new one.
    if (data.refresh) sessionStorage.setItem(refreshKey, data.refresh);

    return data.access;
  }

  client.interceptors.response.use(
    (response) => response,
    async (error) => {
      const original = error.config;
      const url = original?.url || "";

      const canRetry =
        error.response?.status === 401 &&
        original &&
        !original._retried &&
        !skipsAuth(url) &&
        !url.includes("/auth/login/") &&
        !url.includes("/auth/refresh/") &&
        sessionStorage.getItem(refreshKey);

      if (!canRetry) return Promise.reject(error);

      original._retried = true;

      try {
        refreshing =
          refreshing ||
          refreshAccessToken().finally(() => {
            refreshing = null;
          });

        const access = await refreshing;
        original.headers.Authorization = `Bearer ${access}`;

        return client(original);
      } catch {
        sessionStorage.removeItem(accessKey);
        sessionStorage.removeItem(refreshKey);
        window.dispatchEvent(new Event(expiredEvent));

        return Promise.reject(error);
      }
    }
  );

  // Lets the messenger renew its socket's token before the old one expires,
  // sharing the same single in-flight refresh as ordinary requests.
  client.refreshAccess = () => {
    refreshing =
      refreshing ||
      refreshAccessToken().finally(() => {
        refreshing = null;
      });
    return refreshing;
  };

  return client;
}
