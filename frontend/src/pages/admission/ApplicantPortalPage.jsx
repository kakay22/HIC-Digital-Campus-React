import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import { ArrowRight, FileText, LogOut, MessageCircle, Plus } from "lucide-react";

import { useApplicant } from "../../context/ApplicantAuthContext";
import {
  admissionErrorMessage,
  admissionService,
} from "../../services/admissionService";
import { StatusBadge, formatDate } from "../../components/admissions/ui";
import { ApplicantBell } from "../../components/notifications/Bells";
import MessagesLink, { UnreadPill } from "../../components/chat/MessagesLink";
import {
  Alert,
  Button,
  PublicNav,
  Reveal,
  Skeleton,
} from "../../components/ui";

function ListSkeleton() {
  return (
    <div className="space-y-3" aria-hidden="true">
      <Skeleton className="h-[84px]" />
      <Skeleton className="h-[84px]" />
    </div>
  );
}

export default function ApplicantPortalPage() {
  const { applicant, logout } = useApplicant();
  const navigate = useNavigate();

  const [applications, setApplications] = useState([]);
  const [periods, setPeriods] = useState([]);
  const [loading, setLoading] = useState(true);
  const [message, setMessage] = useState("");
  const [starting, setStarting] = useState(null);

  const load = useCallback(async () => {
    try {
      const [apps, setup] = await Promise.all([
        admissionService.list(),
        admissionService.getSetup(),
      ]);
      // The list endpoint is not paginated.
      setApplications(Array.isArray(apps) ? apps : apps.results || []);
      setPeriods(setup.periods);
    } catch (error) {
      setMessage(admissionErrorMessage(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const start = async (period) => {
    setStarting(period.id);
    setMessage("");

    try {
      const created = await admissionService.create({ period: period.id });
      navigate(`/admission/applications/${created.id}`);
    } catch (error) {
      setMessage(admissionErrorMessage(error));
      setStarting(null);
    }
  };

  // A period is "taken" when a live application already exists for it.
  const liveLabels = new Set(
    applications.filter((a) => a.status !== "WITHDRAWN").map((a) => a.period_label)
  );
  const available = periods.filter((p) => !liveLabels.has(p.label));

  return (
    <div className="min-h-screen bg-page">
      <PublicNav
        backTo="/admission"
        backLabel="Admission home"
        right={
          <>
            <MessagesLink
              to="/admission/messages"
              className="flex h-10 w-10 items-center justify-center rounded-xl text-zinc-600 transition hover:bg-zinc-100"
            />
            <ApplicantBell />
            <Button variant="ghost" size="sm" icon={LogOut} onClick={logout}>
              Sign out
            </Button>
          </>
        }
      />

      <main className="mx-auto max-w-3xl px-5 pb-24 pt-12 sm:px-8">
        <Reveal>
          <p className="eyebrow">Applicant portal</p>
          <h1 className="mt-3 text-4xl font-semibold tracking-[-0.04em] text-zinc-950">
            Welcome, {applicant?.first_name}
          </h1>
          <p className="mt-2 text-base text-zinc-600">
            Start a new application or continue one you already began.
          </p>
        </Reveal>

        {message && <Alert className="mt-6">{message}</Alert>}

        {applications.length > 0 && (
          <Link
            to="/admission/messages"
            className="card-interactive mt-8 flex items-center gap-4 p-4 sm:p-5"
          >
            <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-brand-50 text-brand-700">
              <MessageCircle size={20} aria-hidden="true" />
            </span>
            <span className="min-w-0 flex-1">
              <span className="block text-[15px] font-semibold text-zinc-950">
                Message the Admissions Office
              </span>
              <span className="block text-sm text-zinc-500">
                Ask a question or get updates in real time.
              </span>
            </span>
            <UnreadPill />
            <ArrowRight size={16} aria-hidden="true" className="text-zinc-300" />
          </Link>
        )}

        <section className="mt-10" aria-labelledby="mine">
          <h2 id="mine" className="text-sm font-semibold text-zinc-900">
            Your applications
          </h2>

          <div className="mt-3">
            {loading ? (
              <ListSkeleton />
            ) : applications.length === 0 ? (
              <Reveal className="card flex flex-col items-center px-6 py-12 text-center">
                <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-zinc-100 text-zinc-400">
                  <FileText size={22} aria-hidden="true" />
                </span>
                <p className="mt-4 text-[15px] font-medium text-zinc-900">No applications yet</p>
                <p className="mt-1 max-w-xs text-sm text-zinc-500">
                  When you start an application it will appear here.
                </p>
              </Reveal>
            ) : (
              <ul className="space-y-3">
                {applications.map((a, index) => (
                  <Reveal as="li" key={a.id} delay={index * 60}>
                    <Link
                      to={`/admission/applications/${a.id}`}
                      className="card-interactive group flex flex-col gap-3 p-5 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-zinc-950">
                          {a.period_label}
                        </p>
                        <p className="mt-0.5 text-sm text-zinc-500">
                          {a.reference_no ? (
                            <span className="font-mono text-[13px]">{a.reference_no}</span>
                          ) : (
                            "Not yet submitted"
                          )}
                          {a.submitted_at && ` · Submitted ${formatDate(a.submitted_at)}`}
                        </p>
                      </div>
                      <div className="flex items-center gap-3">
                        <StatusBadge status={a.status} label={a.status_label} />
                        <ArrowRight
                          size={16}
                          aria-hidden="true"
                          className="hidden text-zinc-300 transition duration-300 ease-out-expo group-hover:translate-x-1 group-hover:text-zinc-500 sm:block"
                        />
                      </div>
                    </Link>
                  </Reveal>
                ))}
              </ul>
            )}
          </div>
        </section>

        {!loading && available.length > 0 && (
          <section className="mt-12" aria-labelledby="new">
            <h2 id="new" className="text-sm font-semibold text-zinc-900">
              Open for applications
            </h2>
            <ul className="mt-3 space-y-3">
              {available.map((p) => (
                <li key={p.id} className="card flex flex-col gap-4 p-5 sm:flex-row sm:items-center sm:justify-between">
                  <div>
                    <p className="font-semibold text-zinc-950">{p.label}</p>
                    <p className="text-sm text-zinc-500">Apply by {formatDate(p.end_date)}</p>
                  </div>
                  <Button icon={Plus} loading={starting === p.id} onClick={() => start(p)}>
                    Start application
                  </Button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
    </div>
  );
}
