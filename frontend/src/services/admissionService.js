import axios from "axios";
import api from "../api/applicantClient";
import { API_BASE } from "../api/createClient";

const BASE = "/admissions";

// Public endpoints use plain axios so no token is attached.
const publicApi = axios.create({ baseURL: API_BASE });

export const admissionService = {
  getSetup: (division) =>
    publicApi
      .get(`${BASE}/setup/`, { params: division ? { division } : {} })
      .then((r) => r.data),

  // accounts
  register: (payload) => publicApi.post(`${BASE}/auth/register/`, payload).then((r) => r.data),
  verifyEmail: (token) => publicApi.post(`${BASE}/auth/verify-email/`, { token }).then((r) => r.data),
  resendVerification: (email) =>
    publicApi.post(`${BASE}/auth/resend-verification/`, { email }).then((r) => r.data),
  forgotPassword: (email) =>
    publicApi.post(`${BASE}/auth/forgot-password/`, { email }).then((r) => r.data),
  resetPassword: (payload) =>
    publicApi.post(`${BASE}/auth/reset-password/`, payload).then((r) => r.data),
  login: (username, password) =>
    publicApi.post(`${BASE}/auth/login/`, { username, password }).then((r) => r.data),
  logout: (refresh) => api.post(`${BASE}/auth/logout/`, { refresh }),
  me: () => api.get(`${BASE}/auth/me/`).then((r) => r.data),

  // notifications
  notifications: {
    list: () => api.get(`${BASE}/notifications/`).then((r) => r.data),
    read: (id) => api.post(`${BASE}/notifications/${id}/read/`).then((r) => r.data),
    readAll: () => api.post(`${BASE}/notifications/read-all/`).then((r) => r.data),
  },

  // applications
  list: () => api.get(`${BASE}/applications/`).then((r) => r.data),
  get: (id) => api.get(`${BASE}/applications/${id}/`).then((r) => r.data),
  create: (payload) => api.post(`${BASE}/applications/`, payload).then((r) => r.data),
  update: (id, payload) => api.patch(`${BASE}/applications/${id}/`, payload).then((r) => r.data),
  submit: (id) => api.post(`${BASE}/applications/${id}/submit/`).then((r) => r.data),
  withdraw: (id, note = "") =>
    api.post(`${BASE}/applications/${id}/withdraw/`, { note }).then((r) => r.data),
  examSchedules: (id) => api.get(`${BASE}/applications/${id}/exam-schedules/`).then((r) => r.data),
  bookExam: (id, scheduleId) => api.post(`${BASE}/applications/${id}/exam-booking/`, { schedule_id: scheduleId }).then((r) => r.data),

  // documents
  uploadDocument: (id, docType, file) => {
    const form = new FormData();
    form.append("doc_type", docType);
    form.append("file", file);
    return api.post(`${BASE}/applications/${id}/documents/`, form).then((r) => r.data);
  },
  deleteDocument: (id, docId) =>
    api.delete(`${BASE}/applications/${id}/documents/${docId}/`),
  downloadDocument: (id, docId) =>
    api
      .get(`${BASE}/applications/${id}/documents/${docId}/`, { responseType: "blob" })
      .then((r) => r.data),
};

// Turns a DRF error response into one readable sentence.
export function admissionErrorMessage(error, fallback = "Something went wrong. Please try again.") {
  const status = error?.response?.status;
  const data = error?.response?.data;

  if (status === 429) return "Too many attempts. Please wait a moment and try again.";
  if (!data) return error?.message === "Network Error" ? "Cannot reach the server." : fallback;
  if (typeof data === "string") return fallback;
  if (data.detail) return String(data.detail);

  const first = Object.values(data)[0];
  const text = Array.isArray(first) ? first[0] : first;
  if (typeof text === "object" && text !== null) return fallback;
  return text ? String(text) : fallback;
}

// Field -> message map for inline form errors.
export function admissionFieldErrors(error) {
  const data = error?.response?.data;
  if (!data || typeof data !== "object") return {};
  const out = {};
  Object.entries(data).forEach(([key, value]) => {
    out[key] = Array.isArray(value) ? value[0] : String(value);
  });
  return out;
}

// Saves a blob the browser downloaded through an authenticated request.
export function saveBlob(blob, filename) {
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename || "document";
  document.body.appendChild(link);
  link.click();
  link.remove();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
