"use client";

import { useEffect, useRef, useState } from "react";
import { ARRIVAL_COMPLETE_EVENT } from "@/lib/motionTokens";
import { createFlight } from "./owl-flight";

export function Arrival() {
  const canvas = useRef<HTMLCanvasElement>(null);
  const perch = useRef<HTMLSpanElement>(null);
  const bar = useRef<HTMLDivElement>(null);
  const number = useRef<HTMLOutputElement>(null);
  const [visible, setVisible] = useState(true);
  const [leaving, setLeaving] = useState(false);
  const [showPerchedFallback, setShowPerchedFallback] = useState(false);
  const announced = useRef(false);

  // Let the hero intro start as the overlay begins to fade instead of
  // finishing unseen behind it.
  useEffect(() => {
    if (visible && !leaving) return;
    if (announced.current) return;
    announced.current = true;
    window.dispatchEvent(new Event(ARRIVAL_COMPLETE_EVENT));
  }, [leaving, visible]);

  useEffect(() => {
    if (!visible || !canvas.current || !perch.current) return;
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: Awaited<ReturnType<typeof createFlight>> | undefined;
    let disposed = false;
    let startTime: number | undefined;
    let frame = 0;
    let hold = 0;
    let progress = 0;
    const flightDuration = reduced ? 250 : 3350;
    const settlingDuration = reduced ? 0 : 950;
    const call = new Audio("/innofusion/loader/owl-hoot.mp3");
    call.preload = "auto";
    call.volume = 0.55;
    let callStarted = false;
    let callTriggered = false;
    const playCall = () => {
      if (!callTriggered || callStarted) return;
      void call
        .play()
        .then(() => {
          callStarted = true;
          window.removeEventListener("pointerdown", playCall);
          window.removeEventListener("keydown", playCall);
        })
        .catch(() => {});
    };
    // Autoplay may be blocked until the visitor interacts; retry on the first gesture.
    window.addEventListener("pointerdown", playCall);
    window.addEventListener("keydown", playCall);
    const update = (next: number) => {
      progress = next;
      const value = Math.floor(progress);
      if (number.current) number.current.value = `${value}%`;
      if (bar.current) {
        bar.current.style.setProperty("--progress", String(progress / 100));
        bar.current.setAttribute("aria-valuenow", String(value));
      }
      if (!reduced) renderer?.draw(progress);
      if (!callTriggered && progress >= 45) {
        callTriggered = true;
        playCall();
      }
    };
    const tick = (now: number) => {
      if (startTime === undefined || disposed) return;
      const elapsed = now - startTime;
      if (elapsed < flightDuration) {
        update(85 * (elapsed / flightDuration));
      } else {
        const settling = settlingDuration
          ? Math.min(1, (elapsed - flightDuration) / settlingDuration)
          : 1;
        update(100 - 15 * (1 - settling) ** 2);
        if (settling === 1) {
          hold = window.setTimeout(() => setLeaving(true), reduced ? 100 : 900);
          return;
        }
      }
      frame = window.requestAnimationFrame(tick);
    };
    const start = () => {
      if (startTime !== undefined || disposed) return;
      startTime = performance.now();
      frame = window.requestAnimationFrame(tick);
    };
    // Use elapsed time so dropped frames do not postpone touchdown.
    const watchdog = window.setTimeout(() => {
      if (!disposed) setLeaving(true);
    }, 9000);
    const assetTimeout = window.setTimeout(start, 2500);
    // Wait a tick so React's development double-mount doesn't create two
    // WebGL renderers racing on the same canvas.
    const canvasEl = canvas.current;
    const perchEl = perch.current;
    const flightMount = window.setTimeout(() => {
      if (disposed) return;
      createFlight(canvasEl, perchEl)
        .then((result) => {
          if (disposed) {
            result.dispose();
            return;
          }
          renderer = result;
          clearTimeout(assetTimeout);
          renderer.draw(reduced ? 100 : progress);
          start();
        })
        .catch(() => {
          if (!disposed) setShowPerchedFallback(true);
          clearTimeout(assetTimeout);
          start();
        });
    }, 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisible(false);
    };
    const onPageShow = (event: PageTransitionEvent) => {
      if (!event.persisted) return;
      // A cached document resumes the existing renderer and clock.
      stopArrival();
      setVisible(false);
    };
    function stopArrival() {
      if (disposed) return;
      disposed = true;
      clearTimeout(flightMount);
      window.cancelAnimationFrame(frame);
      clearTimeout(assetTimeout);
      clearTimeout(watchdog);
      renderer?.dispose();
      clearTimeout(hold);
      call.pause();
      window.removeEventListener("pointerdown", playCall);
      window.removeEventListener("keydown", playCall);
      window.removeEventListener("keydown", onKeyDown);
      window.removeEventListener("pageshow", onPageShow);
    }
    window.addEventListener("keydown", onKeyDown);
    window.addEventListener("pageshow", onPageShow);
    return stopArrival;
  }, [visible]);

  if (!visible) return null;
  return (
    <div
      className="arrival"
      data-leaving={leaving}
      onTransitionEnd={(event) => {
        if (event.target === event.currentTarget && leaving) setVisible(false);
      }}
    >
      <canvas
        className="arrival-owl"
        ref={canvas}
        tabIndex={-1}
        aria-hidden="true"
      />
      <div className="arrival-content">
        <div className="arrival-word" role="img" aria-label="Loading">
          <span className="arrival-glyph" aria-hidden="true">
            Lo
          </span>
          <span
            className="arrival-glyph arrival-perch"
            ref={perch}
            aria-hidden="true"
          >
            a
            <i className="arrival-baseline" />
            {showPerchedFallback && <i className="arrival-owl-fallback" />}
          </span>
          <span className="arrival-glyph" aria-hidden="true">
            ding
          </span>
        </div>
        <div
          className="arrival-progress"
          role="progressbar"
          aria-label="Loading InnoFusion"
          aria-valuemin={0}
          aria-valuemax={100}
          aria-valuenow={0}
          ref={bar}
        >
          <span className="arrival-progress-bar" />
        </div>
        <output
          ref={number}
          className="arrival-number"
          aria-label="Loading progress"
        >
          0%
        </output>
      </div>
      <a
        className="arrival-credit"
        href="/innofusion/loader/CREDITS.txt"
        target="_blank"
        rel="noreferrer"
      >
        Owl credit
      </a>
      <button type="button" onClick={() => setVisible(false)}>
        Skip intro
      </button>
    </div>
  );
}
