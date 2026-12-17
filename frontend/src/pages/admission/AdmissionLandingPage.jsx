import { useEffect, useState } from "react";
import { Link } from "react-router-dom";
import { Bell, FileCheck2, GraduationCap, MailCheck, School } from "lucide-react";

import { useApplicant } from "../../context/ApplicantAuthContext";
import { admissionService } from "../../services/admissionService";
import { formatDate } from "../../components/admissions/ui";
import { ApplicantBell } from "../../components/notifications/Bells";
import {
  Badge,
  Button,
  PublicFooter,
  PublicNav,
  Reveal,
  Skeleton,
} from "../../components/ui";
import {
  BellMock,
  BrowserFrame,
  CampusPhoto,
  NotificationMock,
  StatusMock,
} from "../../components/visuals";

const DIVISIONS = [
  { level: "COLLEGE", title: "College", subtitle: "Degree programs", icon: GraduationCap },
  { level: "BASIC", title: "Basic Education", subtitle: "Kindergarten to Grade 12", icon: School },
];

const STEPS = [
  { title: "Create your account", text: "Sign up with your email and confirm it from your inbox." },
  { title: "Fill in your application", text: "Enter your details. Save a draft and come back any time." },
  { title: "Upload your documents", text: "Add PDF or photo copies of the documents we ask for." },
  { title: "Follow your status", text: "See each decision here and get an email when it changes." },
];

function DivisionStatus({ division, period, loading, applicant }) {
  const Icon = division.icon;
  const open = Boolean(period);

  return (
    <div className="card flex flex-col p-6 sm:p-7">
      <div className="flex items-start justify-between gap-3">
        <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100 text-brand-700 shadow-card ring-1 ring-inset ring-brand-200/70">
          <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
        </span>
        {loading ? (
          <Skeleton className="h-6 w-24 !rounded-full" />
        ) : open ? (
          <Badge tone="brand" dot>Open</Badge>
        ) : (
          <Badge>Closed</Badge>
        )}
      </div>

      <h3 className="mt-6 text-xl font-semibold text-zinc-950">{division.title}</h3>
      <p className="mt-1 text-sm text-zinc-500">{division.subtitle}</p>

      <p className="mt-4 min-h-[2.75rem] text-sm leading-relaxed text-zinc-600">
        {loading && "Checking availability…"}
        {!loading && open && (
          <>
            Accepting applications for <span className="font-medium text-zinc-900">{period.label}</span> until{" "}
            {formatDate(period.end_date)}.
          </>
        )}
        {!loading && !open && "Applications for this division are not open right now. Please check back soon."}
      </p>

      {open ? (
        <Button
          as={Link}
          to={applicant ? "/admission/portal" : "/admission/register"}
          className="mt-6 w-full"
        >
          {applicant ? "Go to my applications" : "Start application"}
        </Button>
      ) : (
        <Button variant="secondary" disabled className="mt-6 w-full">
          Not accepting applications
        </Button>
      )}
    </div>
  );
}

export default function AdmissionLandingPage() {
  const { applicant } = useApplicant();
  const [setup, setSetup] = useState(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    admissionService.getSetup().then(setSetup).catch(() => setFailed(true));
  }, []);

  const periodFor = (level) => setup?.periods.find((p) => p.education_level === level);

  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-page">
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[40rem]" aria-hidden="true" />
      <div
        className="pointer-events-none absolute left-1/2 top-20 h-64 w-[34rem] max-w-[120vw] -translate-x-1/2 rounded-full bg-brand-300/15 blur-[110px] animate-drift sm:h-72 sm:w-[40rem] sm:bg-brand-300/20"
        aria-hidden="true"
      />

      <PublicNav
        backTo="/"
        backLabel="Back to portal"
        right={
          applicant ? (
            <>
              <ApplicantBell />
              <Button as={Link} to="/admission/portal" size="sm">
                My applications
              </Button>
            </>
          ) : (
            <>
              <Button as={Link} to="/admission/login" variant="ghost" size="sm">
                Sign in
              </Button>
              <Button as={Link} to="/admission/register" size="sm" className="hidden sm:inline-flex">
                Create account
              </Button>
            </>
          )
        }
      />

      <main className="relative z-10 mx-auto w-full max-w-5xl flex-1 px-5 pb-24 pt-14 sm:px-8 sm:pt-20">
        <div className="mx-auto max-w-2xl text-center">
          <Reveal>
            <p className="eyebrow">Online admission</p>
          </Reveal>
          <Reveal delay={70}>
            <h1 className="mt-4 text-5xl font-semibold leading-[1.03] tracking-[-0.045em] text-zinc-950 sm:text-6xl">
              Apply to Holy&nbsp;Infant&nbsp;College
            </h1>
          </Reveal>
          <Reveal delay={140}>
            <p className="mx-auto mt-5 max-w-xl text-lg leading-relaxed text-zinc-600">
              Apply from any device. Fill in your application, upload your documents, and follow every
              step of the process without visiting the campus.
            </p>
          </Reveal>
        </div>

        {failed && (
          <p className="mt-10 text-center text-sm text-red-700">
            Admission information could not be loaded. Please try again later.
          </p>
        )}

        <Reveal delay={220} className="mt-14 grid gap-5 sm:grid-cols-2 sm:gap-6">
          {DIVISIONS.map((division) => (
            <DivisionStatus
              key={division.level}
              division={division}
              period={periodFor(division.level)}
              loading={!setup && !failed}
              applicant={applicant}
            />
          ))}
        </Reveal>

        <section className="mt-28" aria-labelledby="stay">
          <div className="grid items-center gap-14 lg:grid-cols-[minmax(0,1fr)_minmax(0,1.1fr)]">
            <Reveal delay={260}>
              <p className="eyebrow">Stay informed</p>
              <h2 id="stay" className="mt-3 text-4xl font-semibold leading-[1.08] tracking-[-0.04em] text-zinc-950">
                Always know where you stand
              </h2>
              <p className="mt-4 text-lg leading-relaxed text-zinc-600">
                No more guessing or follow-up visits. Your application page shows every step, and we tell
                you the moment something changes.
              </p>
              <ul className="mt-8 space-y-4">
                {[
                  { icon: Bell, text: "In-app notifications for every status change" },
                  { icon: MailCheck, text: "An email to your inbox at each step" },
                  { icon: FileCheck2, text: "Document-by-document feedback, with clear reasons" },
                ].map(({ icon: Icon, text }) => (
                  <li key={text} className="flex items-center gap-3 text-[15px] text-zinc-700">
                    <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200/70">
                      <Icon size={17} aria-hidden="true" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
            </Reveal>

            <Reveal delay={340} className="relative pb-8 sm:pl-6">
              <div
                className="pointer-events-none absolute inset-x-8 inset-y-6 rounded-[2rem] bg-gradient-to-br from-brand-300/30 via-brand-200/20 to-gold-300/20 blur-3xl"
                aria-hidden="true"
              />
              <BrowserFrame url="hic.edu.ph/admission" className="relative">
                <div className="mb-4 flex items-center justify-between">
                  <p className="text-sm font-semibold text-zinc-900">My application</p>
                  <BellMock />
                </div>
                <StatusMock framed={false} />
              </BrowserFrame>
              <NotificationMock className="absolute -bottom-3 right-0 hidden sm:flex sm:-right-4" />
            </Reveal>
          </div>
        </section>

        <section className="mt-28" aria-labelledby="how">
          <Reveal delay={300} className="mx-auto max-w-xl text-center">
            <p className="eyebrow">How it works</p>
            <h2 id="how" className="mt-3 text-3xl font-semibold tracking-[-0.035em] text-zinc-950">
              Four steps, start to finish
            </h2>
          </Reveal>

          <ol className="mt-12 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {STEPS.map((step, index) => (
              <Reveal key={step.title} as="li" delay={360 + index * 70} className="card p-6">
                <span className="flex h-8 w-8 items-center justify-center rounded-full bg-zinc-950 font-mono text-xs font-medium text-white">
                  {index + 1}
                </span>
                <h3 className="mt-5 text-[15px] font-semibold text-zinc-950">{step.title}</h3>
                <p className="mt-1.5 text-sm leading-relaxed text-zinc-600">{step.text}</p>
              </Reveal>
            ))}
          </ol>
        </section>

        <Reveal className="mt-28">
          <CampusPhoto
            eyebrow="Ready when you are"
            title="Start your application today"
            caption="It takes a few minutes, and you can save a draft and finish later."
            height="h-[22rem] sm:h-[24rem]"
          >
            <Button
              as={Link}
              to={applicant ? "/admission/portal" : "/admission/register"}
              size="lg"
              className="!bg-white !text-zinc-900 !shadow-pop !ring-0 hover:!bg-zinc-100"
            >
              {applicant ? "Go to my applications" : "Create your account"}
            </Button>
          </CampusPhoto>
        </Reveal>
      </main>

      <PublicFooter />
    </div>
  );
}
