import { createClient } from "./createClient";

export const APPLICANT_KEYS = {
  access: "applicant_access_token",
  refresh: "applicant_refresh_token",
};

export const APPLICANT_EXPIRED_EVENT = "hic:applicant-session-expired";

const applicantApi = createClient({
  accessKey: APPLICANT_KEYS.access,
  refreshKey: APPLICANT_KEYS.refresh,
  refreshPath: "/admissions/auth/refresh/",
  expiredEvent: APPLICANT_EXPIRED_EVENT,
});

export default applicantApi;
