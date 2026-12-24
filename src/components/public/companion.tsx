"use client";

import { AnimatePresence, motion, useReducedMotion } from "motion/react";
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
}: {
  id: CompanionId;
  className?: string;
}) {
  const companion = companions[id];
  const reduced = useReducedMotion();
  const tipId = useId();
  const [open, setOpen] = useState(true);
  const [artFailed, setArtFailed] = useState(false);
  const portrait = useRef<HTMLButtonElement>(null);
  const [entered, setEntered] = useState(false);
  const typed = useTypewriter(
    companion.line,
    open && entered,
    Boolean(reduced),
  );
  const typing = typed.length < companion.line.length;

  return (
    <div
      className={`companion companion--${companion.side}${className ? ` ${className}` : ""}`}
    >
      <motion.button
        ref={portrait}
        type="button"
        className="companion-portrait"
        aria-label={`Toggle tip from ${companion.name}`}
        aria-expanded={open}
        aria-controls={tipId}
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
        viewport={{ once: true, amount: 0.3 }}
        onViewportEnter={() => setEntered(true)}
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
      <span id={tipId} className="sr-only" hidden={!open}>
        {companion.line}
      </span>
      <AnimatePresence>
        {open && entered && (
          <motion.div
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
            <span className="companion-name" aria-hidden="true">
              {companion.name}
            </span>
            <p aria-hidden="true">
              {typed}
              {typing && <span className="companion-caret" />}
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
