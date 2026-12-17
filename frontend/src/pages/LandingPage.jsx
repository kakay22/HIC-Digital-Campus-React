import { Link } from "react-router-dom";
import { GraduationCap, School } from "lucide-react";

import {
  ChoiceCard,
  PublicFooter,
  PublicNav,
  Reveal,
} from "../components/ui";

const divisions = [
  {
    id: "college",
    title: "College",
    description: "Evaluate your college instructors for the current semester.",
    chips: ["Higher education"],
    icon: GraduationCap,
    path: "/college",
  },
  {
    id: "basic-ed",
    title: "Basic Education",
    description: "Evaluate your teachers in elementary and high school.",
    chips: ["Elementary", "Secondary"],
    icon: School,
    path: "/basic-ed",
  },
];

/**
 * Teacher evaluation entry: choose your division. (The system's front door is
 * PortalPage; this page is reached from it at /evaluate.)
 */
export default function LandingPage() {
  return (
    <div className="relative flex min-h-screen flex-col overflow-hidden bg-page">
      <div className="bg-grid pointer-events-none absolute inset-x-0 top-0 h-[40rem]" aria-hidden="true" />

      <PublicNav backTo="/" backLabel="Back to portal" />

      <main className="relative z-10 mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-5 pb-20 pt-14 sm:px-8 sm:pt-20">
        <div className="mx-auto max-w-xl text-center">
          <Reveal>
            <p className="eyebrow">Teacher evaluation</p>
          </Reveal>
          <Reveal delay={70}>
            <h1 className="mt-4 text-4xl font-semibold leading-[1.05] tracking-[-0.04em] text-zinc-950 sm:text-5xl">
              Choose your division
            </h1>
          </Reveal>
          <Reveal delay={140}>
            <p className="mt-4 text-lg leading-relaxed text-zinc-600">
              Select where you study so we show you the right teachers and questions.
            </p>
          </Reveal>
        </div>

        <div className="mt-12 grid gap-5 sm:grid-cols-2 sm:gap-6">
          {divisions.map((division, index) => (
            <ChoiceCard
              key={division.id}
              to={division.path}
              icon={division.icon}
              title={division.title}
              description={division.description}
              chips={division.chips}
              cta="Continue"
              delay={220 + index * 90}
            />
          ))}
        </div>

        <Reveal delay={480} className="mt-10 text-center text-sm text-zinc-500">
          Not a student yet?{" "}
          <Link to="/admission" className="font-medium text-brand-700 underline-offset-4 hover:underline">
            Apply for admission
          </Link>
        </Reveal>
      </main>

      <PublicFooter />
    </div>
  );
}
