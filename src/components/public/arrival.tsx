"use client";

import { animate } from "animejs";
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
    if (location.hash) {
      setVisible(false);
      return;
    }
    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    let renderer: Awaited<ReturnType<typeof createFlight>> | undefined;
    const clock = { progress: 0 };
    let disposed = false;
    let landing: ReturnType<typeof animate> | undefined;
    let hold = 0;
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
    const update = () => {
      const value = Math.floor(clock.progress);
      if (number.current) number.current.value = `${value}%`;
      if (bar.current) {
        bar.current.style.setProperty(
          "--progress",
          String(clock.progress / 100),
        );
        bar.current.setAttribute("aria-valuenow", String(value));
      }
      renderer?.draw(reduced ? 100 : clock.progress);
      if (!callTriggered && clock.progress >= 45) {
        callTriggered = true;
        playCall();
      }
    };
    const finish = () => {
      if (disposed || landing) return;
      landing = animate(clock, {
        progress: 100,
        duration: reduced ? 0 : 950,
        ease: "outQuad",
        onUpdate: update,
        onComplete: () => {
          update();
          hold = window.setTimeout(() => setLeaving(true), reduced ? 100 : 900);
        },
      });
    };
    update();
    const flight = animate(clock, {
      autoplay: false,
      progress: 85,
      duration: reduced ? 250 : 3350,
      ease: "linear",
      onUpdate: update,
      onComplete: finish,
    });
    // If the 3D asset stalls the main thread, never let the intro hold the
    // landing page hostage: fade out and announce completion anyway.
    const watchdog = window.setTimeout(() => {
      if (!disposed) setLeaving(true);
    }, 9000);
    // Start after the model and font are ready; a failed asset cannot trap the page.
    const assetTimeout = window.setTimeout(() => flight.play(), 2500);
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
          update();
          flight.play();
        })
        .catch(() => {
          if (!disposed) setShowPerchedFallback(true);
          clearTimeout(assetTimeout);
          flight.play();
        });
    }, 0);
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === "Escape") setVisible(false);
    };
    window.addEventListener("keydown", onKeyDown);
    return () => {
      disposed = true;
      clearTimeout(flightMount);
      flight.cancel();
      clearTimeout(assetTimeout);
      clearTimeout(watchdog);
      renderer?.dispose();
      landing?.cancel();
      clearTimeout(hold);
      call.pause();
      window.removeEventListener("pointerdown", playCall);
      window.removeEventListener("keydown", playCall);
      window.removeEventListener("keydown", onKeyDown);
    };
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
