import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { ArrowLeft, ArrowRight, Check, X } from "lucide-react";

/**
 * Spotlight tour. Instead of a wall of text, each step dims the page, cuts
 * a highlighted hole around the real control being taught and points a
 * short callout at it.
 *
 * steps: [{ target: "[data-tour='x']", title, text, placement?, onEnter?, onLeave? }]
 *   - A step without a target (or whose target is not on screen) is shown
 *     as a centred callout, so a missing element never breaks the tour.
 *   - `onEnter` runs before the step is measured (use it to open a mobile
 *     menu that contains the target); `onLeave` runs when the tour ends.
 *
 * Replay from anywhere with replayTour(storageKey).
 */

export const replayTour = (storageKey) =>
  window.dispatchEvent(new CustomEvent("hic:replay-tour", { detail: storageKey }));

const PAD = 8;
const GAP = 14;
const CARD_W = 320;

function findTarget(selector) {
  if (!selector) return null;
  const candidates = Array.from(document.querySelectorAll(selector));
  return (
    candidates.find((el) => {
      const r = el.getBoundingClientRect();
      return r.width > 0 && r.height > 0;
    }) || null
  );
}

function place(rect, cardH, preferred) {
  const vw = window.innerWidth;
  const vh = window.innerHeight;
  const w = Math.min(CARD_W, vw - 24);
  const clampX = (x) => Math.max(12, Math.min(x, vw - w - 12));
  const clampY = (y) => Math.max(12, Math.min(y, vh - cardH - 12));

  const fits = {
    right: rect.right + PAD + GAP + w <= vw - 8,
    left: rect.left - PAD - GAP - w >= 8,
    bottom: rect.bottom + PAD + GAP + cardH <= vh - 8,
    top: rect.top - PAD - GAP - cardH >= 8,
  };
  const order = [preferred, "bottom", "right", "top", "left"].filter(Boolean);
  const side = order.find((s) => fits[s]) || "bottom";

  let left;
  let top;
  if (side === "right") {
    left = rect.right + PAD + GAP;
    top = clampY(rect.top + rect.height / 2 - cardH / 2);
  } else if (side === "left") {
    left = rect.left - PAD - GAP - w;
    top = clampY(rect.top + rect.height / 2 - cardH / 2);
  } else if (side === "bottom") {
    top = rect.bottom + PAD + GAP;
    left = clampX(rect.left + rect.width / 2 - w / 2);
  } else {
    top = rect.top - PAD - GAP - cardH;
    left = clampX(rect.left + rect.width / 2 - w / 2);
  }

  // Where the arrow sits along the card edge so it points at the target centre.
  const arrow =
    side === "left" || side === "right"
      ? Math.max(18, Math.min(cardH - 18, rect.top + rect.height / 2 - top))
      : Math.max(18, Math.min(w - 18, rect.left + rect.width / 2 - left));

  return { side, left, top, width: w, arrow };
}

export default function GuidedTour({ storageKey, steps, accent = "brand", title, description }) {
  const green = accent === "green";
  const solid = green ? "bg-green-700 hover:bg-green-800" : "bg-brand-700 hover:bg-brand-800";
  const ring = green ? "ring-green-400" : "ring-brand-400";
  const dot = green ? "bg-green-600" : "bg-brand-600";

  const [open, setOpen] = useState(() => {
    try {
      return localStorage.getItem(storageKey) !== "done";
    } catch {
      return false;
    }
  });
  const [index, setIndex] = useState(0);
  const [rect, setRect] = useState(null);
  const [cardH, setCardH] = useState(150);
  const cardRef = useRef(null);
  const stepsRef = useRef([]);

  // The first step is a short centred welcome built from title/description.
  const all = title ? [{ title, text: description }, ...steps] : steps;
  stepsRef.current = all;
  const step = all[index];
  const last = index === all.length - 1;

  const finish = useCallback(() => {
    try {
      localStorage.setItem(storageKey, "done");
    } catch {
      /* storage may be disabled */
    }
    stepsRef.current.forEach((s) => s.onLeave?.());
    setOpen(false);
    setIndex(0);
  }, [storageKey]);

  useEffect(() => {
    const onReplay = (event) => {
      if (event.detail !== storageKey) return;
      try {
        localStorage.removeItem(storageKey);
      } catch {
        /* ignore */
      }
      setIndex(0);
      setOpen(true);
    };
    window.addEventListener("hic:replay-tour", onReplay);
    return () => window.removeEventListener("hic:replay-tour", onReplay);
  }, [storageKey]);

  // Measure the target, and again after layout settles (e.g. a menu sliding in).
  useLayoutEffect(() => {
    if (!open) return undefined;
    stepsRef.current[index]?.onEnter?.();

    const selector = stepsRef.current[index]?.target;
    let frame = 0;

    const measure = () => {
      const el = findTarget(selector);
      if (!el) {
        setRect(null);
        return;
      }
      const r = el.getBoundingClientRect();
      setRect({
        top: r.top,
        left: r.left,
        right: r.right,
        bottom: r.bottom,
        width: r.width,
        height: r.height,
      });
    };
    const schedule = () => {
      cancelAnimationFrame(frame);
      frame = requestAnimationFrame(measure);
    };

    const el = findTarget(selector);
    if (el) {
      const r = el.getBoundingClientRect();
      if (r.top < 70 || r.bottom > window.innerHeight - 20) {
        el.scrollIntoView({ block: "center", behavior: "auto" });
      }
    }
    measure();

    const settle = [120, 350, 700].map((ms) => setTimeout(measure, ms));
    window.addEventListener("resize", schedule);
    window.addEventListener("scroll", schedule, true);
    return () => {
      cancelAnimationFrame(frame);
      settle.forEach(clearTimeout);
      window.removeEventListener("resize", schedule);
      window.removeEventListener("scroll", schedule, true);
    };
  }, [open, index]);

  useLayoutEffect(() => {
    if (open && cardRef.current) setCardH(cardRef.current.offsetHeight);
  }, [open, index, rect]);

  useEffect(() => {
    if (!open) return undefined;
    const onKey = (e) => {
      if (e.key === "Escape") finish();
      else if (e.key === "ArrowRight") setIndex((i) => Math.min(i + 1, stepsRef.current.length - 1));
      else if (e.key === "ArrowLeft") setIndex((i) => Math.max(i - 1, 0));
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, finish]);

  if (!open || !step) return null;

  const w = Math.min(CARD_W, window.innerWidth - 24);
  const pos = rect ? place(rect, cardH, step.placement) : null;

  const cardStyle = pos
    ? { left: pos.left, top: pos.top, width: pos.width }
    : { left: "50%", top: "50%", width: w, transform: "translate(-50%, -50%)" };

  let arrowStyle = null;
  if (pos) {
    if (pos.side === "right") arrowStyle = { left: -6, top: pos.arrow - 6 };
    else if (pos.side === "left") arrowStyle = { right: -6, top: pos.arrow - 6 };
    else if (pos.side === "bottom") arrowStyle = { top: -6, left: pos.arrow - 6 };
    else arrowStyle = { bottom: -6, left: pos.arrow - 6 };
  }

  const hole = rect && {
    top: rect.top - PAD,
    left: rect.left - PAD,
    width: rect.width + PAD * 2,
    height: rect.height + PAD * 2,
  };

  return (
    <div className="fixed inset-0 z-[100]" role="dialog" aria-modal="true" aria-label="Guided tour">
      {/* Swallows clicks so the page underneath cannot be used mid-tour. */}
      <div className="absolute inset-0" />

      {rect ? (
        <>
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed rounded-xl ring-2 ${ring} transition-all duration-300 ease-out`}
            style={{ ...hole, boxShadow: "0 0 0 9999px rgba(9, 20, 15, 0.66)" }}
          />
          <div
            aria-hidden="true"
            className={`pointer-events-none fixed animate-ping rounded-xl ring-2 ${ring} opacity-60`}
            style={{ ...hole, animationDuration: "1.8s" }}
          />
        </>
      ) : (
        <div className="pointer-events-none fixed inset-0 bg-[rgba(9,20,15,0.66)]" aria-hidden="true" />
      )}

      <div
        ref={cardRef}
        className="fixed rounded-2xl bg-white p-4 shadow-2xl transition-[left,top] duration-300 ease-out"
        style={cardStyle}
      >
        {arrowStyle && (
          <span aria-hidden="true" className="absolute h-3 w-3 rotate-45 bg-white" style={arrowStyle} />
        )}

        <button
          type="button"
          onClick={finish}
          aria-label="Skip tour"
          className="absolute right-2.5 top-2.5 flex h-7 w-7 items-center justify-center rounded-full text-zinc-400 hover:bg-zinc-100 hover:text-zinc-700"
        >
          <X size={15} />
        </button>

        <p className="pr-7 text-[15px] font-semibold tracking-[-0.01em] text-zinc-950">{step.title}</p>
        {step.text && <p className="mt-1 text-[13.5px] leading-5 text-zinc-600">{step.text}</p>}

        <div className="mt-4 flex items-center justify-between gap-3">
          <div className="flex items-center gap-1" role="img" aria-label={`Step ${index + 1} of ${all.length}`}>
            {all.map((s, i) => (
              <span
                key={s.title}
                className={`h-1.5 rounded-full transition-all ${i === index ? `w-5 ${dot}` : "w-1.5 bg-zinc-200"}`}
              />
            ))}
          </div>

          <div className="flex items-center gap-1.5">
            {index > 0 && (
              <button
                type="button"
                onClick={() => setIndex((i) => i - 1)}
                aria-label="Previous step"
                className="flex h-9 w-9 items-center justify-center rounded-lg border border-zinc-200 text-zinc-600 hover:bg-zinc-50"
              >
                <ArrowLeft size={16} />
              </button>
            )}
            <button
              type="button"
              onClick={() => (last ? finish() : setIndex((i) => i + 1))}
              className={`inline-flex h-9 items-center gap-1.5 rounded-lg px-3.5 text-[13px] font-semibold text-white ${solid}`}
            >
              {last ? (
                <>
                  <Check size={15} /> Done
                </>
              ) : (
                <>
                  Next <ArrowRight size={15} />
                </>
              )}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
