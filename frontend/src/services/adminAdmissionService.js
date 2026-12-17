import api from "../api/axios";

const BASE = "/admin/admissions";

export const adminAdmissionService = {
  summary: () => api.get(`${BASE}/summary/`).then((r) => r.data),
  requirements: () => api.get(`${BASE}/requirements/`).then((r) => r.data),
  createRequirement: (data) => api.post(`${BASE}/requirements/`, data).then((r) => r.data),
  updateRequirement: (id, data) => api.patch(`${BASE}/requirements/${id}/`, data).then((r) => r.data),
  deleteRequirement: (id) => api.delete(`${BASE}/requirements/${id}/`),
  examSchedules: () => api.get(`${BASE}/exam-schedules/`).then((r) => r.data),
  createExamSchedule: (data) => api.post(`${BASE}/exam-schedules/`, data).then((r) => r.data),
  updateExamSchedule: (id, data) => api.patch(`${BASE}/exam-schedules/${id}/`, data).then((r) => r.data),
  deleteExamSchedule: (id) => api.delete(`${BASE}/exam-schedules/${id}/`),

  updateWalkIn: (id, payload) =>
  api.patch(`${BASE}/applications/${id}/walk-in-edit/`, payload).then((r) => r.data),

  notifications: {
    list: () => api.get(`${BASE}/notifications/`).then((r) => r.data),
    read: (id) => api.post(`${BASE}/notifications/${id}/read/`).then((r) => r.data),
    readAll: () => api.post(`${BASE}/notifications/read-all/`).then((r) => r.data),
  },

  list: (params) => api.get(`${BASE}/applications/`, { params }).then((r) => r.data),
  createWalkIn: (payload) => api.post(`${BASE}/applications/walk-in/`, payload).then((r) => r.data), updateWalkIn: (id, payload) =>
    api.patch(
      `${BASE}/applications/${id}/walk-in-edit/`,
      payload
    ).then((r) => r.data),
  get: (id) => api.get(`${BASE}/applications/${id}/`).then((r) => r.data),
  submitWalkIn: (id) => api.post(`${BASE}/applications/${id}/submit/`).then((r) => r.data),
  updateWalkInRequirement: (id, data) => api.post(`${BASE}/applications/${id}/requirement-checks/`, data).then((r) => r.data),
  bookExam: (id, scheduleId) =>
    api.post(`${BASE}/applications/${id}/exam-booking/`, { schedule_id: scheduleId }).then((r) => r.data),
  setStatus: (id, status, note = "") =>
    api.post(`${BASE}/applications/${id}/status/`, { status, note }).then((r) => r.data),
  enroll: (id, studentId) =>
    api.post(`${BASE}/applications/${id}/enroll/`, { student_id: studentId }).then((r) => r.data),

  reviewDocument: (docId, status, remarks = "") =>
    api.patch(`${BASE}/documents/${docId}/`, { status, remarks }).then((r) => r.data),
  downloadDocument: (docId) =>
    api.get(`${BASE}/documents/${docId}/file/`, { responseType: "blob" }).then((r) => r.data),

  periods: () => api.get(`${BASE}/periods/`).then((r) => r.data),
  createPeriod: (payload) => api.post(`${BASE}/periods/`, payload).then((r) => r.data),
  updatePeriod: (id, payload) => api.patch(`${BASE}/periods/${id}/`, payload).then((r) => r.data),
  openPeriod: (id) => api.post(`${BASE}/periods/${id}/open/`).then((r) => r.data),
  closePeriod: (id) => api.post(`${BASE}/periods/${id}/close/`).then((r) => r.data),

  programs: () => api.get(`${BASE}/programs/`).then((r) => r.data),
  createProgram: (payload) => api.post(`${BASE}/programs/`, payload).then((r) => r.data),
  updateProgram: (id, payload) => api.patch(`${BASE}/programs/${id}/`, payload).then((r) => r.data),
};
