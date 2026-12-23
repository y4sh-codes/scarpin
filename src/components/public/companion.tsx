"use client";

import {
  AnimatePresence,
  motion,
  useInView,
  useReducedMotion,
} from "motion/react";
import Image from "next/image";
import { useEffect, useId, useRef, useState } from "react";
import { motionTokens } from "@/lib/motionTokens";
import { type CompanionId, companions } from "./landing-content";

const TYPE_SPEED = 24;

function useTypewriter(text: string, active: boolean, reduced: boolean) {
  const [count, setCount] = useState(0);

  useEffect(() => {
    if (!active) {
      setCount(0);
      return;
    }
    if (reduced) {
      setCount(text.length);
      return;
    }
    setCount(0);
    let index = 0;
    const timer = window.setInterval(() => {
      index += 1;
      setCount(index);
      if (index >= text.length) window.clearInterval(timer);
    }, TYPE_SPEED);
    return () => window.clearInterval(timer);
  }, [active, reduced, text]);

  return text.slice(0, count);
}

/**
 * A framed portrait guide anchored to one section. The art is decorative;
 * the hint is real text, present in the DOM from mount and only animated
 * visually, so screen readers read it in browse order without an aria-live
 * interruption.
 */
export function Companion({
  id,
  className,
  compactOnPhone = false,
}: {
  id: CompanionId;
  className?: string;
  compactOnPhone?: boolean;
}) {
  const companion = companions[id];
  const reduced = useReducedMotion();
  const bubbleId = useId();
  const [open, setOpen] = useState(true);
  const [artFailed, setArtFailed] = useState(false);
  const portrait = useRef<HTMLButtonElement>(null);
  const root = useRef<HTMLDivElement>(null);
  const inView = useInView(root, { amount: 0.3 });
  const typed = useTypewriter(companion.line, open && inView, Boolean(reduced));
  const typing = typed.length < companion.line.length;

  useEffect(() => {
    if (!compactOnPhone) return;
    if (window.matchMedia("(max-width: 760px)").matches) setOpen(false);
  }, [compactOnPhone]);

  return (
    <div
      ref={root}
      className={`companion companion--${companion.side}${className ? ` ${className}` : ""}`}
    >
      <motion.button
        ref={portrait}
        type="button"
        className="companion-portrait"
        aria-label={`Toggle tip from ${companion.name}`}
        aria-expanded={open}
        aria-controls={bubbleId}
        onClick={() => setOpen((value) => !value)}
        initial={
          reduced
            ? false
            : {
                opacity: 0,
                y: motionTokens.distance.lg,
                scale: 0.5,
                rotate: -5,
              }
        }
        whileInView={{ opacity: 1, y: 0, scale: 1, rotate: 0 }}
        viewport={{ once: false, amount: 0.3 }}
        transition={
          reduced
            ? { duration: 0 }
            : {
                type: "spring",
                stiffness: 260,
                damping: 14,
                mass: 0.8,
              }
        }
      >
        <span className="companion-sparkles" aria-hidden="true" />
        <span className={`companion-frame${open ? " is-speaking" : ""}`}>
          {artFailed ? (
            <span className="companion-initial" aria-hidden="true">
              {companion.name.charAt(0)}
            </span>
          ) : (
            <Image
              src={companion.portrait}
              alt=""
              width={162}
              height={288}
              sizes="(max-width: 760px) 88px, (max-width: 1100px) 124px, 160px"
              onError={() => setArtFailed(true)}
            />
          )}
        </span>
      </motion.button>
      <AnimatePresence>
        {open && inView && (
          <motion.div
            id={bubbleId}
            className="companion-bubble"
            initial={reduced ? false : { opacity: 0, y: 14, scale: 0.7 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={reduced ? { opacity: 0 } : { opacity: 0, y: 10, scale: 0.8 }}
            transition={
              reduced
                ? { duration: 0 }
                : {
                    type: "spring",
                    stiffness: 320,
                    damping: 18,
                    delay: 0.18,
                  }
            }
          >
            <span className="companion-name">{companion.name}</span>
            <p>
              <span aria-hidden="true">
                {typed}
                {typing && <span className="companion-caret" />}
              </span>
              <span className="sr-only">{companion.line}</span>
            </p>
            <button
              type="button"
              className="companion-dismiss"
              aria-label="Hide tip"
              onClick={() => {
                setOpen(false);
                portrait.current?.focus();
              }}
            >
              <span aria-hidden="true">×</span>
            </button>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}
