/**
 * Admissions-specific helpers. Visual primitives come from the shared design
 * system (components/ui); this file keeps the names the admissions pages
 * already use and adds the status vocabulary.
 */
import { FileCheck2, Mail, ShieldCheck } from "lucide-react";

import {
  Alert,
  AuthLayout,
  Badge,
  Button,
  Field,
  inputClass,
} from "../ui";

export { Alert, Field, inputClass };

/* ------------------------------------------------------------ statuses */

export const STATUS_LABELS = {
  DRAFT: "Draft",
  SUBMITTED: "Submitted",
  UNDER_REVIEW: "Under review",
  DOCUMENTS_REQUIRED: "Documents required",
  APPROVED: "Approved",
  WAITLISTED: "Waitlisted",
  REJECTED: "Not accepted",
  ENROLLED: "Enrolled",
  WITHDRAWN: "Withdrawn",
};

const STATUS_TONES = {
  DRAFT: "neutral",
  SUBMITTED: "sky",
  UNDER_REVIEW: "amber",
  DOCUMENTS_REQUIRED: "amber",
  APPROVED: "brand",
  WAITLISTED: "violet",
  REJECTED: "red",
  ENROLLED: "brand",
  WITHDRAWN: "neutral",
};

export function StatusBadge({ status, label }) {
  return (
    <Badge tone={STATUS_TONES[status] || "neutral"} dot>
      {label || STATUS_LABELS[status] || status}
    </Badge>
  );
}

/* ------------------------------------------------------------- buttons */

export function PrimaryButton(props) {
  return <Button variant="primary" {...props} />;
}

export function SecondaryButton(props) {
  return <Button variant="secondary" {...props} />;
}

/* ------------------------------------------------------------ auth page */

const APPLICANT_ASIDE = {
  eyebrow: "Online admission",
  heading: "Your application, all in one place.",
  points: [
    { icon: Mail, text: "Updates sent straight to your inbox at every step." },
    { icon: FileCheck2, text: "Upload your documents once and see when each one is accepted." },
    { icon: ShieldCheck, text: "Your personal information is kept private and secure." },
  ],
};

export function AuthShell({ title, subtitle, children, footer }) {
  return (
    <AuthLayout
      title={title}
      subtitle={subtitle}
      footer={footer}
      backTo="/admission"
      backLabel="Admission home"
      aside={APPLICANT_ASIDE}
    >
      {children}
    </AuthLayout>
  );
}

/* ------------------------------------------------------------ formatting */

export function formatDate(value) {
  if (!value) return "—";
  return new Date(value).toLocaleDateString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
}

export function formatDateTime(value) {
  if (!value) return "—";
  return new Date(value).toLocaleString("en-PH", {
    year: "numeric",
    month: "short",
    day: "numeric",
    hour: "numeric",
    minute: "2-digit",
  });
}

export function formatBytes(bytes) {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
