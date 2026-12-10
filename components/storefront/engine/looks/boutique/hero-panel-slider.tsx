"use client";

import Image from "next/image";
import { ChevronLeft, ChevronRight, Pause, Play } from "lucide-react";
import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { cn } from "@/lib/utils";

export type PanelPicture = { src: string; alt: string };

const REDUCED = "(prefers-reduced-motion: reduce)";
const subscribeReducedMotion = (onChange: () => void) => {
  const q = window.matchMedia(REDUCED);
  q.addEventListener("change", onChange);
  return () => q.removeEventListener("change", onChange);
};
const reducedMotionNow = () => window.matchMedia(REDUCED).matches;

const mod = (n: number, m: number) => ((n % m) + m) % m;

const ROUND = "grid size-10 place-items-center rounded-full bg-black/35 text-white backdrop-blur-sm transition-colors hover:bg-black/55 focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-white";

/**
 * The picture panel of the Maison hero when the merchant added two or more hero slides: the pictures cross-fade one after
 * the other. It moves by itself (when `autoplay` is on) but never while the pointer or keyboard focus is on it, never for a
 * visitor who prefers reduced motion, and the visitor can always pause it, step with the arrows, jump with a dot or swipe.
 */
export function HeroPanelSlider({ pictures, seconds, autoplay }: { pictures: PanelPicture[]; seconds: number; autoplay: boolean }) {
  const count = pictures.length;
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [paused, setPaused] = useState(false);
  const reduced = useSyncExternalStore(subscribeReducedMotion, reducedMotionNow, () => false);
  const running = autoplay && !paused && !held && !reduced && count > 1;
  const go = useCallback((to: number) => setIndex(mod(to, count)), [count]);

  // One timer per picture: it restarts whenever the picture changes (by itself or by the visitor), so a click is never followed by an instant jump.
  useEffect(() => {
    if (!running) return;
    const id = window.setTimeout(() => setIndex((i) => mod(i + 1, count)), Math.max(2, seconds) * 1000);
    return () => window.clearTimeout(id);
  }, [running, index, count, seconds]);

  const start = useRef<{ x: number; y: number } | null>(null);
  const shown = mod(index, count);

  return (
    <div
      role="group"
      aria-roledescription="carousel"
      aria-label="Pictures"
      className="group/slider relative aspect-[3/4] touch-pan-y overflow-hidden rounded-[22px] bg-white/5 select-none sm:aspect-[4/3] lg:aspect-auto lg:min-h-[30rem]"
      onPointerEnter={(e) => e.pointerType === "mouse" && setHeld(true)}
      onPointerLeave={() => setHeld(false)}
      onFocusCapture={() => setHeld(true)}
      onBlurCapture={() => setHeld(false)}
      onPointerDown={(e) => {
        start.current = { x: e.clientX, y: e.clientY };
      }}
      onPointerUp={(e) => {
        const s = start.current;
        start.current = null;
        if (!s) return;
        const dx = e.clientX - s.x;
        // A clear sideways swipe steps the picture; a tap or a vertical scroll does nothing.
        if (Math.abs(dx) > 48 && Math.abs(dx) > Math.abs(e.clientY - s.y) * 1.5) go(shown + (dx < 0 ? 1 : -1));
      }}
      onKeyDown={(e) => {
        if (e.key === "ArrowLeft") go(shown - 1);
        else if (e.key === "ArrowRight") go(shown + 1);
      }}
    >
      {pictures.map((p, i) => (
        <div key={i} role="group" aria-roledescription="slide" aria-label={`${i + 1} of ${count}`} aria-hidden={i !== shown} className={cn("absolute inset-0 transition-opacity duration-700 ease-out motion-reduce:transition-none", i === shown ? "opacity-100" : "pointer-events-none opacity-0")}>
          <Image src={p.src} alt={p.alt} fill priority={i === 0} sizes="(min-width: 1024px) 45vw, 100vw" className="object-cover" draggable={false} />
        </div>
      ))}

      <div className="absolute inset-x-0 bottom-0 flex items-center justify-between gap-3 bg-gradient-to-t from-black/45 to-transparent p-3 pt-10 sm:p-4 sm:pt-12">
        <div className="flex items-center gap-1" role="group" aria-label="Choose a picture">
          {pictures.map((_, i) => (
            // The dot is a 24px target around a small mark, so it is easy to hit and still quiet to look at.
            <button key={i} type="button" aria-label={`Show picture ${i + 1} of ${count}`} aria-current={i === shown} onClick={() => go(i)} className="group/dot grid h-6 w-6 place-items-center rounded-full focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-1 focus-visible:outline-white">
              <span className={cn("block h-1.5 rounded-full bg-white transition-all duration-300 motion-reduce:transition-none", i === shown ? "w-6 opacity-100" : "w-1.5 opacity-55 group-hover/dot:opacity-90")} />
            </button>
          ))}
        </div>
        <div className="flex items-center gap-2">
          {autoplay && !reduced ? (
            <button type="button" aria-label={paused ? "Play the slideshow" : "Pause the slideshow"} aria-pressed={paused} onClick={() => setPaused((v) => !v)} className={ROUND}>
              {paused ? <Play className="size-4" aria-hidden /> : <Pause className="size-4" aria-hidden />}
            </button>
          ) : null}
          <button type="button" aria-label="Previous picture" onClick={() => go(shown - 1)} className={ROUND}>
            <ChevronLeft className="size-5" aria-hidden />
          </button>
          <button type="button" aria-label="Next picture" onClick={() => go(shown + 1)} className={ROUND}>
            <ChevronRight className="size-5" aria-hidden />
          </button>
        </div>
      </div>
      <span className="sr-only" aria-live={running ? "off" : "polite"}>{`Picture ${shown + 1} of ${count}`}</span>
    </div>
  );
}
