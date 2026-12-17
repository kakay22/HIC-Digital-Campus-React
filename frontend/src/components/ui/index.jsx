/**
 * Design system primitives.
 *
 * One accent (brand emerald), neutral zinc surfaces, soft layered shadows and
 * a single easing curve. Every interactive element has a visible focus ring,
 * a hover state and a pressed state; motion respects prefers-reduced-motion
 * (handled globally in index.css).
 */
import { Link } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  CheckCircle2,
  Info,
  Loader2,
  TriangleAlert,
} from "lucide-react";

import HICLogo from "../../assets/HIC_LOGO_TRANSPARENT.png";

export const cn = (...parts) => parts.filter(Boolean).join(" ");

/* ------------------------------------------------------------- motion */

// Staggered entrance. `delay` is in milliseconds.
export function Reveal({ as: Tag = "div", delay = 0, className = "", children, ...rest }) {
  return (
    <Tag
      {...rest}
      className={cn("animate-fade-up", className)}
      style={{ animationDelay: `${delay}ms`, ...(rest.style || {}) }}
    >
      {children}
    </Tag>
  );
}

// Tracks the cursor so `.spotlight` can paint a soft glow under it.
export function Spotlight({ as: Tag = "div", className = "", children, ...rest }) {
  const onMove = (event) => {
    const box = event.currentTarget.getBoundingClientRect();
    event.currentTarget.style.setProperty("--mx", `${event.clientX - box.left}px`);
    event.currentTarget.style.setProperty("--my", `${event.clientY - box.top}px`);
  };

  return (
    <Tag {...rest} onMouseMove={onMove} className={cn("spotlight", className)}>
      {children}
    </Tag>
  );
}

/* ------------------------------------------------------------ buttons */

const BUTTON_VARIANTS = {
  primary:
    "bg-brand-700 text-white shadow-brand ring-1 ring-inset ring-white/10 hover:bg-brand-600 active:bg-brand-800",
  dark:
    "bg-zinc-950 text-white shadow-card ring-1 ring-inset ring-white/10 hover:bg-zinc-800 active:bg-black",
  secondary:
    "bg-white text-zinc-800 shadow-card ring-1 ring-inset ring-zinc-200 hover:bg-zinc-50 hover:ring-zinc-300 active:bg-zinc-100",
  ghost: "text-zinc-600 hover:bg-zinc-100 hover:text-zinc-900 active:bg-zinc-200",
  danger:
    "bg-red-600 text-white shadow-card ring-1 ring-inset ring-white/10 hover:bg-red-500 active:bg-red-700",
};

const BUTTON_SIZES = {
  sm: "h-9 gap-1.5 px-3 text-[13px]",
  md: "h-11 gap-2 px-5 text-sm",
  lg: "h-12 gap-2 px-6 text-[15px]",
};

export function Button({
  as: Tag = "button",
  variant = "primary",
  size = "md",
  loading = false,
  icon: Icon,
  iconRight: IconRight,
  className = "",
  children,
  disabled,
  ...props
}) {
  const isButton = Tag === "button";

  return (
    <Tag
      {...(isButton ? { type: props.type || "button", disabled: disabled || loading } : {})}
      {...props}
      className={cn(
        "inline-flex select-none items-center justify-center whitespace-nowrap rounded-xl font-medium tracking-[-0.01em] transition duration-200 ease-out-expo",
        "active:scale-[0.98] disabled:pointer-events-none disabled:opacity-50",
        BUTTON_VARIANTS[variant],
        BUTTON_SIZES[size],
        className
      )}
    >
      {loading ? <Loader2 size={16} className="animate-spin" aria-hidden="true" /> : Icon && <Icon size={16} aria-hidden="true" />}
      {children}
      {IconRight && !loading && <IconRight size={16} aria-hidden="true" />}
    </Tag>
  );
}

/* -------------------------------------------------------------- forms */

export const inputClass =
  "block w-full min-h-11 rounded-xl border border-zinc-200 bg-white px-3.5 py-2.5 text-sm text-zinc-900 shadow-card transition duration-200 placeholder:text-zinc-400 hover:border-zinc-300 focus:border-brand-500 focus:outline-none focus:ring-4 focus:ring-brand-500/10 disabled:cursor-not-allowed disabled:bg-zinc-50 disabled:text-zinc-500";

export function Field({ label, error, hint, required, children, className = "" }) {
  return (
    <label className={cn("block", className)}>
      <span className="mb-1.5 block text-[13px] font-medium text-zinc-700">
        {label}
        {required && <span className="ml-0.5 text-brand-700" aria-hidden="true">*</span>}
      </span>
      {children}
      {hint && !error && <span className="mt-1.5 block text-xs text-zinc-500">{hint}</span>}
      {error && (
        <span role="alert" className="mt-1.5 flex items-center gap-1.5 text-xs font-medium text-red-600">
          <AlertCircle size={13} aria-hidden="true" />
          {error}
        </span>
      )}
    </label>
  );
}

/* ------------------------------------------------------------ feedback */

const ALERT_KINDS = {
  error: { icon: AlertCircle, box: "border-red-200/80 bg-red-50/80 text-red-900", tint: "text-red-600" },
  success: { icon: CheckCircle2, box: "border-brand-200/80 bg-brand-50/80 text-brand-900", tint: "text-brand-600" },
  info: { icon: Info, box: "border-sky-200/80 bg-sky-50/80 text-sky-900", tint: "text-sky-600" },
  warning: { icon: TriangleAlert, box: "border-amber-200/80 bg-amber-50/80 text-amber-950", tint: "text-amber-600" },
};

export function Alert({ kind = "error", title, children, className = "" }) {
  const { icon: Icon, box, tint } = ALERT_KINDS[kind];

  return (
    <div
      role={kind === "error" ? "alert" : "status"}
      className={cn("flex gap-3 rounded-xl border p-3.5 text-sm leading-relaxed animate-pop-in", box, className)}
    >
      <Icon size={18} className={cn("mt-0.5 shrink-0", tint)} aria-hidden="true" />
      <div className="min-w-0">
        {title && <p className="font-semibold">{title}</p>}
        <div>{children}</div>
      </div>
    </div>
  );
}

export function Spinner({ className = "" }) {
  return <Loader2 className={cn("animate-spin text-zinc-400", className)} aria-label="Loading" />;
}

export function Skeleton({ className = "" }) {
  return <div className={cn("skeleton", className)} aria-hidden="true" />;
}

const BADGE_TONES = {
  neutral: "bg-zinc-100 text-zinc-700 ring-zinc-200",
  brand: "bg-brand-50 text-brand-800 ring-brand-200",
  amber: "bg-amber-50 text-amber-800 ring-amber-200",
  red: "bg-red-50 text-red-700 ring-red-200",
  sky: "bg-sky-50 text-sky-700 ring-sky-200",
  violet: "bg-brand-50 text-brand-700 ring-brand-200",
};

export function Badge({ tone = "neutral", dot = false, className = "", children }) {
  return (
    <span
      className={cn(
        "inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-xs font-medium ring-1 ring-inset",
        BADGE_TONES[tone],
        className
      )}
    >
      {dot && <span className="h-1.5 w-1.5 rounded-full bg-current" aria-hidden="true" />}
      {children}
    </span>
  );
}

/* ------------------------------------------------------------- brand */

export function LogoMark({ size = 36, className = "" }) {
  return (
    <img
      src={HICLogo}
      alt="Holy Infant College"
      width={size}
      height={size}
      className={cn("shrink-0 object-contain", className)}
      style={{ width: size, height: size }}
    />
  );
}

export function Wordmark({ compact = false, className = "" }) {
  return (
    <span className={cn("flex items-center gap-2.5", className)}>
      <LogoMark size={32} />
      <span className={cn("whitespace-nowrap leading-tight", compact && "hidden sm:block")}>
        <span className="block text-[15px] font-semibold tracking-[-0.02em] text-zinc-900">
          Holy Infant College
        </span>
        <span className="block text-[11px] text-zinc-500">Tacloban City</span>
      </span>
    </span>
  );
}

/* --------------------------------------------------------- navigation */

export function PublicNav({ right, backTo, backLabel }) {
  return (
    <header className="sticky top-0 z-30 border-b border-zinc-200/60 bg-white/70 backdrop-blur-xl backdrop-saturate-150">
      <div className="mx-auto flex h-16 max-w-6xl items-center justify-between gap-4 px-5 sm:px-8">
        <div className="flex min-w-0 items-center gap-3">
          {backTo && (
            <Link
              to={backTo}
              aria-label={backLabel || "Back"}
              className="flex h-9 w-9 items-center justify-center rounded-lg text-zinc-500 transition hover:bg-zinc-100 hover:text-zinc-900"
            >
              <ArrowLeft size={18} />
            </Link>
          )}
          <Link to="/" className="min-w-0 rounded-lg" aria-label="Holy Infant College home">
            {/* With a back arrow and actions beside it, phones show the logo only. */}
            <Wordmark compact={Boolean(backTo && right)} />
          </Link>
        </div>
        <div className="flex items-center gap-2">{right}</div>
      </div>
    </header>
  );
}

export function PublicFooter() {
  return (
    <footer className="border-t border-zinc-200/70">
      <div className="mx-auto flex max-w-6xl flex-col items-center justify-between gap-3 px-5 py-6 text-xs text-zinc-500 sm:flex-row sm:px-8">
        <p>© {new Date().getFullYear()} Holy Infant College of Tacloban. All rights reserved.</p>
        <Link to="/login" className="font-medium text-zinc-600 transition hover:text-zinc-900">
          Staff sign in
        </Link>
      </div>
    </footer>
  );
}

/* ------------------------------------------------------- choice cards */

export function ChoiceCard({ to, icon: Icon, title, description, chips = [], cta, badge, visual, delay = 0 }) {
  return (
    <Reveal delay={delay} className="h-full">
      <Spotlight
        as={Link}
        to={to}
        className="card-interactive group flex h-full flex-col p-7 sm:p-8 focus-visible:ring-4 focus-visible:ring-brand-500/20"
      >
        {visual ? (
          <div className="mb-6 h-52">{visual}</div>
        ) : (
          <div className="flex items-start justify-between gap-3">
            <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-gradient-to-b from-brand-50 to-brand-100 text-brand-700 shadow-card ring-1 ring-inset ring-brand-200/70 transition duration-300 ease-out-expo group-hover:scale-105 group-hover:text-brand-800">
              <Icon size={22} strokeWidth={1.75} aria-hidden="true" />
            </span>
            {badge}
          </div>
        )}

        <h2 className={`${visual ? "" : "mt-7"} flex items-center gap-2.5 text-[22px] font-semibold leading-tight text-zinc-950`}>
          {visual && (
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-gradient-to-b from-brand-50 to-brand-100 text-brand-700 ring-1 ring-inset ring-brand-200/70">
              <Icon size={18} strokeWidth={1.75} aria-hidden="true" />
            </span>
          )}
          {title}
        </h2>
        <p className="mt-2 text-[15px] leading-relaxed text-zinc-600">{description}</p>

        {(chips.length > 0 || (visual && badge)) && (
          <ul className="mt-5 flex flex-wrap items-center gap-2">
            {visual && badge && <li>{badge}</li>}
            {chips.map((chip) => (
              <li key={chip} className="rounded-full bg-zinc-100 px-2.5 py-1 text-xs font-medium text-zinc-600">
                {chip}
              </li>
            ))}
          </ul>
        )}

        <span className="mt-auto flex items-center gap-1.5 pt-8 text-sm font-semibold text-brand-700">
          {cta}
          <ArrowRight
            size={16}
            aria-hidden="true"
            className="transition duration-300 ease-out-expo group-hover:translate-x-1"
          />
        </span>
      </Spotlight>
    </Reveal>
  );
}

/* -------------------------------------------------------- auth layout */

// Split screen: brand panel on the left (desktop), form on the right.
export function AuthLayout({ title, subtitle, children, footer, backTo = "/", backLabel = "Back", aside }) {
  return (
    <div className="grid min-h-screen lg:grid-cols-[minmax(0,1fr)_minmax(0,1.05fr)]">
      {/* Brand panel */}
      <aside className="relative hidden overflow-hidden bg-zinc-950 text-white lg:block">
        <div className="pointer-events-none absolute -left-24 -top-24 h-[28rem] w-[28rem] rounded-full bg-brand-600/40 blur-[110px] animate-drift" />
        <div className="pointer-events-none absolute -bottom-32 right-[-6rem] h-[26rem] w-[26rem] rounded-full bg-gold-500/20 blur-[120px] animate-drift [animation-delay:-8s]" />
        <div className="bg-grid pointer-events-none absolute inset-0 opacity-30 invert" />

        <div className="relative flex h-full flex-col justify-between p-12 xl:p-16">
          <Link to="/" className="flex items-center gap-3">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-white/95 shadow-card">
              <LogoMark size={30} />
            </span>
            <span className="text-[15px] font-semibold tracking-[-0.02em]">Holy Infant College</span>
          </Link>

          <div className="max-w-md">
            {aside?.eyebrow && <p className="eyebrow !text-brand-300">{aside.eyebrow}</p>}
            <h2 className="mt-3 text-4xl font-semibold leading-[1.1] tracking-[-0.03em] text-white">
              {aside?.heading}
            </h2>
            {aside?.points && (
              <ul className="mt-8 space-y-4">
                {aside.points.map(({ icon: PointIcon, text }) => (
                  <li key={text} className="flex items-start gap-3 text-[15px] leading-relaxed text-zinc-300">
                    <span className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-white/10 text-brand-300 ring-1 ring-inset ring-white/10">
                      <PointIcon size={15} aria-hidden="true" />
                    </span>
                    {text}
                  </li>
                ))}
              </ul>
            )}
          </div>

          <p className="text-xs text-zinc-500">Tacloban City · Since 1924</p>
        </div>
      </aside>

      {/* Form column */}
      <main className="relative flex flex-col bg-page px-5 py-8 sm:px-10">
        <div className="mx-auto w-full max-w-[26rem] flex-1">
          <Link
            to={backTo}
            className="inline-flex items-center gap-1.5 rounded-lg py-1 text-sm font-medium text-zinc-500 transition hover:text-zinc-900"
          >
            <ArrowLeft size={15} aria-hidden="true" /> {backLabel}
          </Link>

          <Reveal className="flex min-h-[calc(100%-3rem)] flex-col justify-center py-8">
            <LogoMark size={44} className="lg:hidden" />
            <h1 className="mt-5 text-[28px] font-semibold leading-tight text-zinc-950 lg:mt-0">{title}</h1>
            {subtitle && <p className="mt-2 text-[15px] leading-relaxed text-zinc-600">{subtitle}</p>}
            <div className="mt-7 space-y-4">{children}</div>
            {footer && <p className="mt-7 text-sm text-zinc-600">{footer}</p>}
          </Reveal>
        </div>
      </main>
    </div>
  );
}
