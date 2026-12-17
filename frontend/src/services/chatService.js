import api from "../api/axios";
import applicantApi from "../api/applicantClient";

/**
 * Messenger API. Applicants and staff use the same shapes on different
 * routes (and different sign-in sessions), so one factory serves both.
 */
function make(client, base) {
  return {
    client,
    conversations: (params) =>
      client.get(`${base}/conversations/`, { params }).then((r) => r.data),
    unread: () => client.get(`${base}/unread/`).then((r) => r.data),
    thread: (applicationId, params) =>
      client
        .get(`${base}/applications/${applicationId}/messages/`, { params })
        .then((r) => r.data),
    send: (applicationId, body, clientId) =>
      client
        .post(`${base}/applications/${applicationId}/messages/`, {
          body,
          client_id: clientId,
        })
        .then((r) => r.data),
    markRead: (applicationId) =>
      client.post(`${base}/applications/${applicationId}/read/`).then((r) => r.data),
  };
}

export const applicantChat = make(applicantApi, "/admissions/chat");
export const staffChat = make(api, "/admin/admissions/chat");

export function chatErrorMessage(error) {
  const data = error?.response?.data;
  if (error?.response?.status === 429) {
    return "You are sending messages too quickly. Please wait a moment.";
  }
  if (data?.detail) return String(data.detail);
  if (!error?.response) return "Could not reach the server. Check your connection.";
  return "Something went wrong. Please try again.";
}
