/**
 * Illustrative visuals for the landing pages.
 *
 * The mock-ups are built from real components (no screenshots), so they stay
 * sharp at any size and use the same colours as the product. They are purely
 * decorative: every one is hidden from screen readers.
 */
import { Bell, Check, FileCheck2, Star } from "lucide-react";

import { Badge, cn } from "../ui";

/* --------------------------------------------------------------- chips */

export function FloatingChip({ icon: Icon, children, className = "", delay = 0 }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "glass flex items-center gap-2 rounded-full py-1.5 pl-1.5 pr-4 text-[13px] font-medium text-zinc-800 shadow-raise animate-float",
        className
      )}
      style={{ animationDelay: `${delay}ms` }}
    >
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-brand-100 text-brand-700">
        <Icon size={14} />
      </span>
      {children}
    </div>
  );
}

/* ------------------------------------------------------------- mock UIs */

// "Rate your teacher": the evaluation experience in miniature.
export function RatingMock() {
  return (
    <div
      aria-hidden="true"
      className="relative h-full overflow-hidden rounded-xl bg-gradient-to-b from-brand-50/80 to-zinc-50 ring-1 ring-inset ring-zinc-200/70"
    >
      <div className="absolute inset-x-5 top-5 rounded-xl bg-white p-4 shadow-raise ring-1 ring-zinc-200/80 transition duration-500 ease-out-expo group-hover:-translate-y-1">
        <div className="flex items-center gap-3">
          <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-brand-100 text-[11px] font-semibold text-brand-700">
            MD
          </span>
          <div className="min-w-0 flex-1">
            <div className="h-2.5 w-28 rounded-full bg-zinc-800/80" />
            <div className="mt-1.5 h-2 w-20 rounded-full bg-zinc-200" />
          </div>
          <span className="rounded-full bg-zinc-100 px-2 py-0.5 text-[10px] font-medium text-zinc-500">
            3 / 24
          </span>
        </div>

        <p className="mt-4 text-[12px] font-medium text-zinc-700">Explains lessons clearly</p>
        <div className="mt-2 flex gap-1">
          {[1, 2, 3, 4, 5].map((n) => (
            <Star
              key={n}
              size={21}
              className={n <= 4 ? "fill-gold-400 text-gold-400" : "text-zinc-300"}
            />
          ))}
        </div>

        <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-zinc-100">
          <div className="h-full w-[13%] rounded-full bg-brand-600" />
        </div>
      </div>
    </div>
  );
}

const DEFAULT_STEPS = [
  { label: "Application submitted", state: "done" },
  { label: "Documents accepted", state: "done" },
  { label: "Under review", state: "current" },
  { label: "Decision", state: "todo" },
];

function StepDot({ state }) {
  if (state === "done") {
    return (
      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-brand-600 text-white">
        <Check size={12} strokeWidth={3} />
      </span>
    );
  }

  if (state === "current") {
    return (
      <span className="relative flex h-5 w-5 items-center justify-center">
        <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-amber-400/60" />
        <span className="relative h-3 w-3 rounded-full bg-amber-500 ring-4 ring-amber-100" />
      </span>
    );
  }

  return <span className="h-5 w-5 rounded-full border-2 border-zinc-200 bg-white" />;
}

// The application-status timeline.
export function StatusMock({ steps = DEFAULT_STEPS, framed = true, compact = false, className = "" }) {
  const card = (
    <div className={cn("rounded-xl bg-white p-4 shadow-raise ring-1 ring-zinc-200/80", className)}>
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-medium uppercase tracking-wider text-zinc-400">Application</p>
          <p className="font-mono text-[12px] font-medium text-zinc-800">HIC-2027-000142</p>
        </div>
        <Badge tone="amber" dot>Under review</Badge>
      </div>

      <ol className={cn("space-y-3", compact ? "mt-3" : "mt-4")}>
        {steps.map((step, index) => (
          <li key={step.label} className="relative flex items-center gap-3">
            {index < steps.length - 1 && (
              <span
                className={cn(
                  "absolute left-[9.5px] top-5 h-3.5 w-px",
                  step.state === "done" ? "bg-brand-300" : "bg-zinc-200"
                )}
              />
            )}
            <StepDot state={step.state} />
            <span
              className={cn(
                "text-[13px]",
                step.state === "todo" ? "text-zinc-400" : "font-medium text-zinc-800"
              )}
            >
              {step.label}
            </span>
          </li>
        ))}
      </ol>
    </div>
  );

  if (!framed) return <div aria-hidden="true">{card}</div>;

  return (
    <div
      aria-hidden="true"
      className="relative h-full overflow-hidden rounded-xl bg-gradient-to-b from-zinc-50 to-brand-50/60 ring-1 ring-inset ring-zinc-200/70"
    >
      <div className="absolute inset-x-5 top-4 transition duration-500 ease-out-expo group-hover:-translate-y-1">
        {card}
      </div>
    </div>
  );
}

// A notification as it appears in the bell.
export function NotificationMock({ className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={cn(
        "flex w-72 items-start gap-3 rounded-2xl bg-white p-3.5 shadow-pop ring-1 ring-zinc-200/80 animate-float",
        className
      )}
    >
      <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700 ring-1 ring-inset ring-brand-200/70">
        <FileCheck2 size={17} />
      </span>
      <div className="min-w-0">
        <p className="text-[13px] font-semibold text-zinc-900">Document accepted</p>
        <p className="mt-0.5 text-xs leading-relaxed text-zinc-600">
          Your PSA birth certificate was accepted.
        </p>
        <p className="mt-1 text-[11px] text-zinc-400">Just now</p>
      </div>
      <span className="ml-auto mt-1 h-2 w-2 shrink-0 rounded-full bg-brand-600" />
    </div>
  );
}

export function BellMock({ className = "" }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        "relative flex h-10 w-10 items-center justify-center rounded-full bg-white text-zinc-600 shadow-raise ring-1 ring-zinc-200/80",
        className
      )}
    >
      <Bell size={18} />
      <span className="absolute right-1 top-1 flex h-[17px] min-w-[17px] items-center justify-center rounded-full bg-brand-600 px-1 text-[10px] font-semibold text-white ring-2 ring-white">
        2
      </span>
    </span>
  );
}

/* ---------------------------------------------------------- frame / photo */

export function BrowserFrame({ url, children, className = "" }) {
  return (
    <div
      aria-hidden="true"
      className={cn("overflow-hidden rounded-2xl bg-white shadow-pop ring-1 ring-zinc-200/80", className)}
    >
      <div className="flex items-center gap-3 border-b border-zinc-200/70 bg-zinc-50/80 px-4 py-3">
        <span className="flex gap-1.5">
          <i className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
          <i className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
          <i className="h-2.5 w-2.5 rounded-full bg-zinc-300" />
        </span>
        <span className="mx-auto flex h-6 w-56 max-w-[60%] items-center justify-center rounded-md bg-white text-[11px] text-zinc-400 ring-1 ring-zinc-200/80">
          {url}
        </span>
        <span className="w-12" />
      </div>
      <div className="bg-gradient-to-b from-white to-zinc-50/60 p-5 sm:p-6">{children}</div>
    </div>
  );
}

// The real campus photo, with a slow drift and a legible caption.
export function CampusPhoto({
  eyebrow = "Our campus",
  title = "Holy Infant College of Tacloban",
  caption = "Since 1924",
  height = "h-[20rem] sm:h-[26rem]",
  children,
  className = "",
}) {
  return (
    <figure
      className={cn(
        "relative isolate overflow-hidden rounded-3xl bg-zinc-200 shadow-pop ring-1 ring-black/5",
        height,
        className
      )}
    >
      <img
        src="/hic_admin.jpg"
        alt="The Holy Infant College campus, with the LHIC sign in the foreground"
        loading="lazy"
        decoding="async"
        className="absolute inset-0 h-full w-full animate-kenburns object-cover object-[50%_62%]"
      />
      <div className="absolute inset-0 bg-gradient-to-t from-zinc-950/80 via-zinc-950/15 to-transparent" />

      <figcaption className="absolute inset-x-0 bottom-0 flex flex-col gap-4 p-6 text-white sm:flex-row sm:items-end sm:justify-between sm:p-8">
        <div>
          <p className="text-xs font-medium uppercase tracking-[0.14em] text-white/70">{eyebrow}</p>
          <p className="mt-1.5 text-2xl font-semibold tracking-[-0.03em] sm:text-3xl">{title}</p>
          <p className="mt-1 text-sm text-white/75">{caption}</p>
        </div>
        {children}
      </figcaption>
    </figure>
  );
}
