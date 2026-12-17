import { adminAdmissionService } from "../../services/adminAdmissionService";
import { admissionService } from "../../services/admissionService";
import NotificationBell from "./NotificationBell";

// Applicant bell: brand colours, applicant API.
export function ApplicantBell() {
  const api = admissionService.notifications;
  return <NotificationBell load={api.list} markRead={api.read} markAllRead={api.readAll} tone="brand" />;
}

// Administrator bell: violet to match the admin console, staff API.
export function AdminBell() {
  const api = adminAdmissionService.notifications;
  return <NotificationBell load={api.list} markRead={api.read} markAllRead={api.readAll} tone="violet" />;
}
