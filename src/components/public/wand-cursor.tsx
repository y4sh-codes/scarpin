"use client";

import { type RefObject, useEffect, useRef } from "react";

export function WandCursor({
  landing,
}: {
  landing: RefObject<HTMLDivElement | null>;
}) {
  const wand = useRef<HTMLSpanElement>(null);
  const trail = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const surface = landing.current;
    const tip = wand.current;
    const canvas = trail.current;
    const context = canvas?.getContext("2d");
    if (!surface || !tip || !canvas || !context) return;

    const reduced = matchMedia("(prefers-reduced-motion: reduce)");
    const smoke = new Image();
    const puffs: {
      x: number;
      y: number;
      time: number;
      drift: number;
      rise: number;
      turn: number;
      scale: number;
      cell: number;
    }[] = [];
    const lifetime = 980;
    const interval = 60;
    let mouseX = 0;
    let mouseY = 0;
    let lastPuff = -Infinity;
    let smokeLoaded = false;
    let frame = 0;
    let width = 0;
    let height = 0;
    let loaded = false;
    let disposed = false;
    let visible = false;

    const resize = () => {
      width = document.documentElement.clientWidth;
      height = window.innerHeight;
      const dpr = Math.min(devicePixelRatio, 1.5);
      canvas.width = width * dpr;
      canvas.height = height * dpr;
      context.setTransform(dpr, 0, 0, dpr, 0, 0);
      puffs.length = 0;
    };

    const clear = () => {
      visible = false;
      delete surface.dataset.wandActive;
      tip.hidden = true;
      cancelAnimationFrame(frame);
      frame = 0;
      puffs.length = 0;
      lastPuff = -Infinity;
      context.clearRect(0, 0, width, height);
    };

    const emit = (now: number) => {
      lastPuff = now;
      puffs.push({
        x: mouseX - 3,
        y: mouseY,
        time: now,
        drift: 22 + Math.random() * 32,
        rise: 16 + Math.random() * 29,
        turn: (Math.random() - 0.5) * 2.8,
        scale: 0.75 + Math.random() * 0.55,
        cell: Math.random() < 0.5 ? 0 : 1,
      });
      if (puffs.length > 65) puffs.shift();
    };

    const paint = (now: number) => {
      frame = 0;
      context.clearRect(0, 0, width, height);
      while (puffs.length && now - puffs[0].time > lifetime) puffs.shift();
      if (!visible || reduced.matches || !smokeLoaded) return;

      if (now - lastPuff >= interval) emit(now);
      for (const puff of puffs) {
        const age = Math.max(0, now - puff.time) / lifetime;
        const swaying = Math.sin(age * 7 + puff.turn) * age;
        const size = (11 + 76 * age) * puff.scale;
        context.save();
        context.translate(
          puff.x - puff.drift * age + swaying * 9,
          puff.y - puff.rise * age + swaying * 10,
        );
        context.rotate(puff.turn + age * 1.4);
        context.globalAlpha = Math.min(1, age * 11) * (1 - age) ** 1.3 * 0.94;
        context.drawImage(
          smoke,
          puff.cell * 128,
          0,
          128,
          128,
          -size / 2,
          -size / 2,
          size,
          size,
        );
        context.restore();
      }

      frame = requestAnimationFrame(paint);
    };

    const move = (event: PointerEvent) => {
      if (
        !loaded ||
        event.pointerType !== "mouse" ||
        (event.target instanceof Element &&
          event.target.closest(
            ".arrival, input, textarea, select, [contenteditable]",
          ))
      ) {
        if (visible) clear();
        return;
      }
      if (!visible) {
        surface.dataset.wandActive = "true";
        tip.hidden = false;
        visible = true;
      }
      const { clientX: x, clientY: y } = event;
      const distance = Math.hypot(x - mouseX, y - mouseY);
      mouseX = x;
      mouseY = y;
      tip.style.transform = `translate3d(${x}px, ${y}px, 0)`;
      if (reduced.matches || !smokeLoaded) return;
      const now = performance.now();
      if (distance > 5 && now - lastPuff > 22) emit(now);
      if (!frame) frame = requestAnimationFrame(paint);
    };

    smoke.src = "/innofusion/atmosphere/wand-smoke.webp";
    void smoke.decode().then(
      () => {
        if (disposed) return;
        smokeLoaded = true;
        if (visible && !reduced.matches && !frame)
          frame = requestAnimationFrame(paint);
      },
      () => {},
    );

    const image = new Image();
    image.src = "/innofusion/atmosphere/wand-reference.webp";
    void image.decode().then(
      () => {
        if (!disposed) loaded = true;
      },
      () => {},
    );

    resize();
    surface.addEventListener("pointermove", move, { passive: true });
    surface.addEventListener("pointerleave", clear);
    surface.addEventListener("pointercancel", clear);
    surface.addEventListener("pointerdown", move, { passive: true });
    window.addEventListener("blur", clear);
    window.addEventListener("resize", resize);
    document.addEventListener("visibilitychange", clear);
    reduced.addEventListener("change", clear);
    return () => {
      disposed = true;
      clear();
      surface.removeEventListener("pointermove", move);
      surface.removeEventListener("pointerleave", clear);
      surface.removeEventListener("pointercancel", clear);
      surface.removeEventListener("pointerdown", move);
      window.removeEventListener("blur", clear);
      window.removeEventListener("resize", resize);
      document.removeEventListener("visibilitychange", clear);
      reduced.removeEventListener("change", clear);
    };
  }, [landing]);

  return (
    <div className="wand-cursor" aria-hidden="true">
      <canvas ref={trail} className="wand-trail" />
      <span ref={wand} className="wand-tip" hidden>
        <span className="wand-glow" />
        <span className="wand-art" />
      </span>
    </div>
  );
}
