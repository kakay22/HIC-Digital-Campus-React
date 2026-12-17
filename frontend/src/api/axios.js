import { createClient } from "./createClient";

export const ADMIN_EXPIRED_EVENT = "hic:admin-session-expired";

// Administrator client. Public student and admission pages are excluded
// so a stored (possibly expired) admin token is never sent to them.
const api = createClient({
  accessKey: "access_token",
  refreshKey: "refresh_token",
  refreshPath: "/auth/refresh/",
  expiredEvent: ADMIN_EXPIRED_EVENT,
  skipAuthPrefixes: ["/student/", "/admissions/"],
});

export default api;
