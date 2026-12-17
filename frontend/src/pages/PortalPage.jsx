import { useEffect, useRef, useState } from "react";
import { Link } from "react-router-dom";
import { GraduationCap, ShieldCheck, Star } from "lucide-react";

import { admissionService } from "../services/admissionService";
import {
  Badge,
  Button,
  ChoiceCard,
  PublicFooter,
  PublicNav,
  Skeleton,
} from "../components/ui";

/**
 * Parallax background. Each layer moves at its own speed as the page scrolls
 * (and drifts slightly with the pointer). Values are written straight to CSS
 * variables, so scrolling never triggers a React re-render.
 */
function ParallaxBackground() {
  const rootRef = useRef(null);

  useEffect(() => {
    const el = rootRef.current;
    if (!el) return;

    const reduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    if (reduced) return;

    let frame = 0;
    let mouseX = 0;
    let mouseY = 0;

    const update = () => {
      frame = 0;
      el.style.setProperty("--scroll", String(window.scrollY));
      el.style.setProperty("--mx", String(mouseX));
      el.style.setProperty("--my", String(mouseY));
    };
    const schedule = () => {
      if (!frame) frame = requestAnimationFrame(update);
    };
    const onMouse = (e) => {
      mouseX = e.clientX / window.innerWidth - 0.5;
      mouseY = e.clientY / window.innerHeight - 0.5;
      schedule();
    };

    update();
    window.addEventListener("scroll", schedule, { passive: true });
    window.addEventListener("mousemove", onMouse, { passive: true });
    return () => {
      window.removeEventListener("scroll", schedule);
      window.removeEventListener("mousemove", onMouse);
      if (frame) cancelAnimationFrame(frame);
    };
  }, []);

  // speed = scroll multiplier, depth = pointer drift in px
  const layer = (speed, depth) => ({
    transform: `translate3d(calc(var(--mx, 0) * ${depth}px), calc(var(--scroll, 0) * ${speed} * 1px + var(--my, 0) * ${depth}px), 0)`,
    willChange: "transform",
  });

  return (
    <div
      ref={rootRef}
      className="pointer-events-none fixed inset-0 z-0 overflow-hidden"
      aria-hidden="true"
    >
      {/* Far layer: faint grid, barely moves */}
      <div
        className="bg-grid absolute inset-x-0 -top-40 h-[70rem] opacity-60"
        style={layer(-0.05, 6)}
      />

      {/* Mid layer: large soft glow */}
      <div
        className="absolute left-1/2 top-10 h-[28rem] w-[44rem] max-w-[140vw] -ml-[22rem] rounded-full bg-brand-300/25 blur-[130px]"
        style={layer(-0.18, 24)}
      />

      {/* Near layer: smaller accent glow, moves fastest */}
      <div
        className="absolute -right-24 top-[34rem] h-80 w-80 rounded-full bg-brand-200/30 blur-[100px]"
        style={layer(-0.35, 44)}
      />
      <div
        className="absolute -left-32 top-[52rem] h-72 w-72 rounded-full bg-brand-100/40 blur-[90px]"
        style={layer(-0.28, 36)}
      />
    </div>
  );
}

/**
 * The front door of the system. Visitors pick what they came to do; each
 * choice leads to its own area (teacher evaluation or online admission).
 */
export default function PortalPage() {
  // null = still loading, [] = nothing open
  const [openPeriods, setOpenPeriods] = useState(null);

  useEffect(() => {
    let cancelled = false;

    admissionService
      .getSetup()
      .then((setup) => !cancelled && setOpenPeriods(setup.periods))
      .catch(() => !cancelled && setOpenPeriods([]));

    return () => {
      cancelled = true;
    };
  }, []);

  const admissionBadge =
    openPeriods === null ? (
      <Skeleton className="h-6 w-28 !rounded-full" />
    ) : openPeriods.length > 0 ? (
      <Badge tone="brand" dot>
        Applications open
      </Badge>
    ) : (
      <Badge tone="neutral">Currently closed</Badge>
    );

  return (
    <div className="relative flex min-h-screen flex-col bg-page">
      <ParallaxBackground />

      <div className="relative z-10 flex min-h-screen flex-col">
        <PublicNav
          right={
            <Button as={Link} to="/login" variant="ghost" size="sm" icon={ShieldCheck}>
              Staff sign in
            </Button>
          }
        />

        <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-5 pb-24 pt-16 sm:px-8 sm:pt-24">
          <div className="mx-auto max-w-2xl text-center">
            <Badge tone="neutral" className="bg-white/70 shadow-card backdrop-blur">
              Holy Infant College of Tacloban
            </Badge>

            <h1 className="mt-7 text-5xl font-semibold leading-[1.02] tracking-[-0.045em] text-zinc-950 sm:text-6xl">
              What would you like
              <br className="hidden sm:block" /> to do today?
            </h1>

            <p className="mx-auto mt-5 max-w-md text-lg leading-relaxed text-zinc-600">
              Share feedback about your teachers, or start your journey as a new student.
            </p>
          </div>

          <div className="mt-16 grid gap-5 md:grid-cols-2 md:gap-6">
            <ChoiceCard
              to="/evaluate"
              icon={Star}
              title="Evaluate a teacher"
              description="Tell us how your teachers are doing this semester. Your feedback helps improve teaching across the school."
              chips={["Enrolled students", "About 3 minutes"]}
              cta="Start evaluation"
            />

            <ChoiceCard
              to="/admission"
              icon={GraduationCap}
              title="Apply for admission"
              description="Create an account, complete your application, upload your documents, and follow its progress online."
              chips={["New students", "Transferees"]}
              cta="Start application"
              badge={admissionBadge}
            />
          </div>
        </main>

        <PublicFooter />
      </div>
    </div>
  );
}