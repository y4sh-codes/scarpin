"use client";

import { useGSAP } from "@gsap/react";
import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import Lenis from "lenis";
import {
  AnimatePresence,
  MotionConfig,
  motion,
  useMotionValue,
  useMotionValueEvent,
  useScroll,
  useTransform,
} from "motion/react";
import Image from "next/image";
import Link from "next/link";
import {
  type CSSProperties,
  type ReactNode,
  type RefObject,
  useEffect,
  useRef,
  useState,
} from "react";
import { initLandingAnime } from "@/lib/landingAnime";
import {
  adaptDuration,
  isLowEndDevice,
  motionTokens,
} from "@/lib/motionTokens";
import { Arrival } from "./arrival";
import { useArrivalStatus } from "./arrival-navigation";
import { CelestialDial } from "./celestial-dial";
import { Companion } from "./companion";
import {
  faqs,
  keepers,
  milestones,
  navigation,
  previousChapters,
  rewards,
  socialLinks,
  tracks,
} from "./landing-content";
import { stageChapters } from "./story-motion";
import { WandCursor } from "./wand-cursor";

const figmaAsset = "/innofusion/figma";
const atmosphereAsset = "/innofusion/atmosphere";
const registrationLink = "#registration";

function useLowEndDevice() {
  const [lowEnd, setLowEnd] = useState(false);

  useEffect(() => {
    setLowEnd(isLowEndDevice());
  }, []);

  return lowEnd;
}

function useAdaptedDurations(lowEnd: boolean) {
  return {
    fastDuration: adaptDuration(motionTokens.duration.fast, false, lowEnd),
    normalDuration: adaptDuration(motionTokens.duration.normal, false, lowEnd),
    slowDuration: adaptDuration(motionTokens.duration.slow, false, lowEnd),
  };
}

function useFocusTrap(ref: RefObject<HTMLDivElement | null>, active: boolean) {
  useEffect(() => {
    if (!active || !ref.current) return;
    const el = ref.current;
    const focusable = el.querySelectorAll<HTMLElement>(
      'button, [href], input, select, textarea, [tabindex]:not([tabindex="-1"])',
    );
    const first = focusable[0];
    const last = focusable[focusable.length - 1];

    function handleKey(event: KeyboardEvent) {
      if (event.key !== "Tab") return;
      if (event.shiftKey && document.activeElement === first) {
        event.preventDefault();
        last?.focus();
      } else if (!event.shiftKey && document.activeElement === last) {
        event.preventDefault();
        first?.focus();
      }
    }

    el.addEventListener("keydown", handleKey);
    first?.focus();
    return () => el.removeEventListener("keydown", handleKey);
  }, [active, ref]);
}

function useScrollLock(active: boolean) {
  useEffect(() => {
    if (!active) return;
    const prev = document.body.style.overflow;
    document.body.style.overflow = "hidden";
    return () => {
      document.body.style.overflow = prev;
    };
  }, [active]);
}

function Arrow({
  direction = "right",
}: {
  direction?: "right" | "down" | "out";
}) {
  const glyph = { right: "→", down: "↓", out: "↗" }[direction];
  return (
    <span aria-hidden="true" className="arrow">
      {glyph}
    </span>
  );
}

function Wordmark() {
  return (
    <a className="brand" href="#home" aria-label="InnoFusion 4.0 home">
      <Image
        src={`${figmaAsset}/if-logo.png`}
        width={88}
        height={88}
        alt=""
        priority
      />
      <span>
        INNOFUSION <b>4.0</b>
      </span>
    </a>
  );
}

function Header({
  active,
  lowEnd,
  showRegister,
}: {
  active: string;
  lowEnd: boolean;
  showRegister: boolean;
}) {
  const [expanded, setExpanded] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const toggle = useRef<HTMLButtonElement>(null);
  const navRef = useRef<HTMLElement>(null);
  const { fastDuration, normalDuration } = useAdaptedDurations(lowEnd);

  useEffect(() => {
    const onScroll = () => setCollapsed(window.scrollY > 90);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  useEffect(() => {
    if (!expanded) return;
    navRef.current?.querySelector("a")?.focus();
    const onKey = (event: KeyboardEvent) => {
      if (event.key !== "Escape") return;
      setExpanded(false);
      toggle.current?.focus();
    };
    const dismissOutside = (event: Event) => {
      if (
        event.target instanceof Node &&
        !navRef.current?.contains(event.target) &&
        !toggle.current?.contains(event.target)
      )
        setExpanded(false);
    };
    window.addEventListener("keydown", onKey);
    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("focusin", dismissOutside);
    return () => {
      window.removeEventListener("keydown", onKey);
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("focusin", dismissOutside);
    };
  }, [expanded]);

  return (
    <motion.header
      className="site-header"
      data-collapsed={collapsed}
      data-menu-open={expanded}
      initial={{ opacity: 0, y: -12 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.65,
        ease: motionTokens.easing.smooth,
      }}
    >
      <div className="header-inner">
        <Wordmark />
        <nav
          className="desktop-nav"
          aria-label="Main navigation"
          inert={collapsed}
        >
          {navigation.map(([id, label]) => {
            const isActive = active === id;
            return (
              <a
                aria-current={isActive ? "location" : undefined}
                href={`#${id}`}
                key={id}
              >
                <span>{label}</span>
              </a>
            );
          })}
        </nav>
        <div className="header-cta-slot">
          <Link className="header-sign-in" href="/sign-in">
            Sign in
          </Link>
          <AnimatePresence>
            {showRegister && (
              <motion.a
                key="header-register"
                className="button button--gold header-register"
                href={registrationLink}
                initial={{ opacity: 0, y: -6, scale: 0.96 }}
                animate={{ opacity: 1, y: 0, scale: 1 }}
                exit={{ opacity: 0, y: -6, scale: 0.96 }}
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.smooth,
                }}
              >
                Register <Arrow direction="out" />
              </motion.a>
            )}
          </AnimatePresence>
        </div>
        <motion.button
          type="button"
          className="menu-toggle"
          ref={toggle}
          aria-expanded={expanded}
          aria-controls={expanded ? "mobile-nav" : undefined}
          whileTap={{ scale: 0.97 }}
          transition={{
            duration: fastDuration,
            ease: motionTokens.easing.sharp,
          }}
          onClick={() => setExpanded(!expanded)}
        >
          <span>{expanded ? "Close" : "Menu"}</span>
          <span className="menu-toggle-icon" aria-hidden="true">
            {expanded ? "×" : "☰"}
          </span>
        </motion.button>
      </div>
      <AnimatePresence mode="wait" initial={false}>
        {expanded && (
          <motion.nav
            key="mobile-nav"
            className="mobile-nav"
            id="mobile-nav"
            data-lenis-prevent
            aria-label="Mobile navigation"
            ref={navRef}
            initial={{ opacity: 0, y: -motionTokens.distance.sm }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -motionTokens.distance.sm }}
            transition={{
              duration: normalDuration,
              ease: motionTokens.easing.smooth,
            }}
          >
            {navigation.map(([id, label]) => (
              <a
                href={`#${id}`}
                key={id}
                onClick={() => setExpanded(false)}
                aria-current={active === id ? "location" : undefined}
              >
                {label}
                <Arrow />
              </a>
            ))}
            <Link href="/sign-in" onClick={() => setExpanded(false)}>
              Sign in <Arrow />
            </Link>
            <a
              className="button button--gold"
              href={registrationLink}
              onClick={() => setExpanded(false)}
            >
              Register <Arrow direction="out" />
            </a>
          </motion.nav>
        )}
      </AnimatePresence>
    </motion.header>
  );
}

function Heading({
  id,
  eyebrow,
  first,
  accent,
  children,
}: {
  id: string;
  eyebrow?: string;
  first: string;
  accent: string;
  children?: ReactNode;
}) {
  return (
    <div className="section-heading">
      {eyebrow && <p className="eyebrow">{eyebrow}</p>}
      <h2 id={id}>
        {first}
        <br />
        <em>{accent}</em>
      </h2>
      {children && <p className="section-intro">{children}</p>}
    </div>
  );
}

function Hero({ lowEnd }: { lowEnd: boolean }) {
  const heroRef = useRef<HTMLElement>(null);
  const { fastDuration } = useAdaptedDurations(lowEnd);
  const { scrollYProgress } = useScroll({
    target: heroRef,
    offset: ["start start", "end end"],
  });
  const progress = useTransform(() => scrollYProgress.get());
  const titleOpacity = useTransform(progress, [0.02, 0.17], [1, 0]);
  const titleY = useTransform(progress, [0, 0.17], [0, 46]);
  const copyOpacity = useTransform(progress, [0.04, 0.19], [1, 0]);
  const copyY = useTransform(progress, [0, 0.19], [0, 28]);
  const footerOpacity = useTransform(progress, [0, 0.12], [1, 0]);
  const footerY = useTransform(progress, [0, 0.12], [0, 14]);
  const nextChapterOpacity = useTransform(
    progress,
    [0.2, 0.31, 0.47, 0.57],
    [0, 1, 1, 0],
  );
  const nextChapterY = useTransform(
    progress,
    [0.2, 0.31, 0.47, 0.57],
    [32, 0, 0, -24],
  );
  const wallsOpacity = useTransform(
    progress,
    [0.57, 0.68, 0.78, 0.87],
    [0, 1, 1, 0],
  );
  const wallsY = useTransform(progress, [0.57, 0.68], [30, 0]);
  const stageOpacity = useTransform(progress, [0.82, 0.98], [1, 0]);
  const [chapter, setChapter] = useState("home");
  useMotionValueEvent(progress, "change", (p) => {
    setChapter(
      p < 0.18
        ? "home"
        : p >= 0.22 && p < 0.56
          ? "next"
          : p >= 0.59 && p < 0.86
            ? "walls"
            : "",
    );
  });
  const heroInteractive = chapter === "home";
  const footerInteractive = heroInteractive;
  const nextChapterInteractive = chapter === "next";
  const wallsInteractive = chapter === "walls";
  const stageInteractive = chapter !== "";
  return (
    <section
      ref={heroRef}
      className="hero-section"
      id="home"
      aria-labelledby="home-title"
    >
      <motion.div
        className="hero-stage"
        style={{
          opacity: stageOpacity,
          pointerEvents: stageInteractive ? "auto" : "none",
        }}
      >
        <div className="bridge-view" aria-hidden="true">
          <Image
            src="/innofusion/scenes/bridge.webp"
            width={1672}
            height={941}
            alt=""
            priority
            unoptimized
          />
          <div className="bridge-weather bridge-weather--sky">
            <span className="bridge-clouds" />
            <span className="bridge-clouds bridge-clouds--far" />
            <span className="bridge-lightning" />
            <span className="bridge-flash" />
          </div>
          <div className="bridge-weather bridge-weather--valley">
            <span className="bridge-mist" />
            <span className="bridge-mist bridge-mist--far" />
          </div>
        </div>
        <div className="bridge-shade" aria-hidden="true" />
        <div className="hero-content">
          <motion.div
            className="hero-companion"
            style={{ opacity: titleOpacity }}
            inert={!heroInteractive}
          >
            <Companion id="harry" className="companion--hero" />
          </motion.div>
          <div className="hero-opening" inert={!heroInteractive}>
            <motion.div
              className="hero-title"
              style={{
                opacity: titleOpacity,
                y: titleY,
              }}
            >
              <p className="eyebrow eyebrow--lined" data-hero-eyebrow>
                UEM Kolkata presents
              </p>
              <h1 id="home-title" data-hero-wordmark>
                <Image
                  src={`${figmaAsset}/wordmark-gold.png`}
                  alt="InnoFusion 4.0"
                  width={866}
                  height={288}
                  priority
                />
              </h1>
            </motion.div>

            <motion.div
              className="hero-copy"
              style={{
                opacity: copyOpacity,
                y: copyY,
                pointerEvents: heroInteractive ? "auto" : "none",
              }}
            >
              <p className="hero-copy-desc" data-hero-desc>
                30-hour India&apos;s premier Software + Hardware Hackathon where
                brilliant minds come together to transform ambitious ideas into
                meaningful innovations.
              </p>
              <div className="hero-actions">
                <motion.a
                  className="button button--gold"
                  data-hero-cta
                  href={registrationLink}
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{
                    duration: fastDuration,
                    ease: motionTokens.easing.sharp,
                  }}
                >
                  Register <Arrow direction="out" />
                </motion.a>
                <motion.a
                  className="button button--quiet"
                  data-hero-cta
                  href="#about"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{
                    duration: fastDuration,
                    ease: motionTokens.easing.sharp,
                  }}
                >
                  Explore the experience <Arrow />
                </motion.a>
              </div>
            </motion.div>

            <motion.p
              className="hero-tagline"
              style={{
                opacity: copyOpacity,
                y: copyY,
              }}
            >
              <span data-hero-tagline>
                Clash with Codes, Conquer with Vision!~
              </span>
            </motion.p>
          </div>
          <motion.div
            className="hero-next-chapter"
            inert={!nextChapterInteractive}
            style={{
              opacity: nextChapterOpacity,
              y: nextChapterY,
              pointerEvents: nextChapterInteractive ? "auto" : "none",
            }}
          >
            <div className="hero-next-left">
              <p className="eyebrow">01 / The next chapter</p>
              <h2>
                Great ideas begin
                <br />
                beyond the ordinary.
              </h2>
              <p className="hero-next-tagline">Imagine. Build. Transform.</p>
            </div>
            <div className="hero-next-right">
              <p>
                Bring software and hardware together. Turn a spark of
                imagination into something real.
              </p>
              <a className="hero-next-link" href="#about">
                Discover InnoFusion <Arrow direction="down" />
              </a>
            </div>
          </motion.div>

          <motion.div
            className="hero-walls-chapter"
            inert={!wallsInteractive}
            style={{
              opacity: wallsOpacity,
              y: wallsY,
              pointerEvents: wallsInteractive ? "auto" : "none",
            }}
          >
            <h2 className="hero-walls-title">Beyond the castle walls.</h2>
            <div className="hero-walls-bar">
              <div className="hero-walls-meta">
                <span>01 / The Great Hall</span>
                <span>01 — 06</span>
              </div>
              <div className="hero-walls-actions">
                <a className="hero-walls-skip" href="#about">
                  Skip motion
                </a>
                <motion.a
                  className="button button--quiet"
                  href="#about"
                  whileHover={{ scale: 1.02 }}
                  whileTap={{ scale: 0.97 }}
                  transition={{
                    duration: fastDuration,
                    ease: motionTokens.easing.sharp,
                  }}
                >
                  Continue the journey <Arrow />
                </motion.a>
              </div>
            </div>
          </motion.div>

          <motion.div
            className="hero-footer"
            inert={!footerInteractive}
            style={{
              opacity: footerOpacity,
              y: footerY,
              pointerEvents: footerInteractive ? "auto" : "none",
            }}
          >
            <div className="hero-footer-top" data-hero-meta>
              <span className="hero-dates">Dates to be announced</span>
              <motion.a
                className="hero-scroll-cta"
                href="#about"
                animate={{ y: [0, 4, 0] }}
                transition={{
                  duration: 2.4,
                  repeat: Infinity,
                  ease: "easeInOut",
                }}
              >
                Scroll to discover <Arrow direction="down" />
              </motion.a>
            </div>
            <div className="hero-footer-hairline" />
            <div className="hero-footer-bottom" data-hero-meta>
              <span>Software + Hardware · One extraordinary world.</span>
              <span>Kolkata, India</span>
            </div>
            <p className="hero-mobile-meta" data-hero-meta>
              UEM, KOLKATA / Dates to be announced
            </p>
          </motion.div>
        </div>
      </motion.div>
    </section>
  );
}

// Positions and heights in the chamber, from near pillars to distant rafters.
const candles = [
  [5, 63, 25],
  [11, 26, 15],
  [17, 48, 10],
  [22, 12, 8],
  [27, 36, 12],
  [33, 20, 6],
  [39, 42, 5],
  [61, 35, 6],
  [68, 22, 8],
  [74, 46, 11],
  [80, 15, 9],
  [86, 34, 16],
  [90, 58, 12],
  [96, 27, 24],
];

function GreatHall({ lowEnd }: { lowEnd: boolean }) {
  const hallRef = useRef<HTMLElement>(null);
  const [unfoldInteractive, setUnfoldInteractive] = useState(false);
  const [storyInteractive, setStoryInteractive] = useState(false);
  const [storyPhase, setStoryPhase] = useState<"03" | "04">("03");

  const stageOpacity = useMotionValue(1);
  const chamberY = useMotionValue(16);
  const chamberScale = useMotionValue(1.04);
  const bookY = useMotionValue(24);
  const bookScale = useMotionValue(0.92);
  const bookRotate = useMotionValue(-1.8);
  const bookOpacity = useMotionValue(0);
  const unfoldOpacity = useMotionValue(0);
  const unfoldY = useMotionValue(22);
  const storyOpacity = useMotionValue(0);
  const hallY = useMotionValue(22);
  const para2Opacity = useMotionValue(0);
  const para2Y = useMotionValue(16);

  useEffect(() => {
    const hallEl = hallRef.current;
    if (!hallEl) return;

    let rafId = 0;

    const syncHallProgress = () => {
      rafId = 0;
      if (matchMedia("(max-width: 760px), (max-height: 680px)").matches) {
        stageOpacity.set(1);
        chamberY.set(0);
        chamberScale.set(1);
        bookY.set(0);
        bookScale.set(1);
        bookRotate.set(0);
        bookOpacity.set(1);
        unfoldOpacity.set(0);
        storyOpacity.set(1);
        hallY.set(0);
        para2Opacity.set(1);
        para2Y.set(0);
        setUnfoldInteractive(false);
        setStoryInteractive(true);
        setStoryPhase("04");
        return;
      }

      const rect = hallEl.getBoundingClientRect();
      const scrollable = Math.max(1, hallEl.offsetHeight - window.innerHeight);
      const p = Math.min(1, Math.max(0, -rect.top / scrollable));

      // The empty Gothic chamber pans & breathes independently in the background before dissolving into Tracks
      stageOpacity.set(1 - rangeProgress(p, 0.84, 0.96));
      chamberY.set(16 - 30 * rangeProgress(p, 0, 0.92));
      chamberScale.set(
        1.04 -
          0.04 * rangeProgress(p, 0, 0.45) +
          0.03 * rangeProgress(p, 0.65, 0.96),
      );

      // Separated transparent spellbook fades in, drifts gracefully above the horizon line, and fades out cleanly
      const bookIn = rangeProgress(p, 0.21, 0.35);
      const bookOut = 1 - rangeProgress(p, 0.74, 0.84);
      const bookExit = rangeProgress(p, 0.74, 0.84);
      bookY.set(24 * (1 - bookIn) - 18 * bookExit);
      bookScale.set(0.92 + 0.08 * bookIn - 0.04 * bookExit);
      bookRotate.set(-1.8 * (1 - bookIn) + 1.2 * bookExit);
      bookOpacity.set(Math.min(bookIn, bookOut));

      // Beat 1 (02 — 06): "A new chapter unfolds." over the illuminated open book
      const uIn = rangeProgress(p, 0.26, 0.35);
      const uOut = 1 - rangeProgress(p, 0.39, 0.46);
      const uFade = Math.min(uIn, uOut);
      unfoldOpacity.set(uFade);
      unfoldY.set(22 * (1 - uIn) - 12 * rangeProgress(p, 0.39, 0.46));

      // Beat 2 (03 — 06): Heading + first paragraph reveal after Beat 1 fades out
      const sIn = rangeProgress(p, 0.47, 0.56);
      const sOut = 1 - rangeProgress(p, 0.74, 0.84);
      const sFade = Math.min(sIn, sOut);
      storyOpacity.set(sFade);
      hallY.set(22 * (1 - sIn) - 10 * rangeProgress(p, 0.74, 0.84));

      // Beat 3 (04 — 06): Second paragraph eases in cleanly on continued scroll
      const p2In = rangeProgress(p, 0.6, 0.66);
      para2Opacity.set(p2In * sOut);
      para2Y.set(16 * (1 - p2In));

      const nextUnfold = uFade > 0.12;
      const nextStory = sFade > 0.12;
      const nextPhase = p >= 0.61 ? "04" : "03";
      setUnfoldInteractive((prev) => (prev === nextUnfold ? prev : nextUnfold));
      setStoryInteractive((prev) => (prev === nextStory ? prev : nextStory));
      setStoryPhase((prev) => (prev === nextPhase ? prev : nextPhase));
    };

    const scheduleSync = () => {
      if (rafId !== 0) return;
      rafId = window.requestAnimationFrame(syncHallProgress);
    };

    syncHallProgress();
    window.addEventListener("scroll", scheduleSync, { passive: true });
    window.addEventListener("resize", scheduleSync);
    const observer = new ResizeObserver(scheduleSync);
    observer.observe(hallEl);

    return () => {
      if (rafId !== 0) window.cancelAnimationFrame(rafId);
      window.removeEventListener("scroll", scheduleSync);
      window.removeEventListener("resize", scheduleSync);
      observer.disconnect();
    };
  }, [
    bookOpacity,
    bookRotate,
    bookScale,
    bookY,
    chamberScale,
    chamberY,
    hallY,
    para2Opacity,
    para2Y,
    stageOpacity,
    storyOpacity,
    unfoldOpacity,
    unfoldY,
  ]);

  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section
      ref={hallRef}
      className="hall-section"
      aria-labelledby="about-title"
    >
      <div id="about" className="hall-reading-anchor" />
      <motion.div className="hall-stage" style={{ opacity: stageOpacity }}>
        <div className="hall-backdrop" aria-hidden="true">
          <motion.div
            className="hall-chamber-wrap"
            style={{
              y: chamberY,
              scale: chamberScale,
            }}
          >
            <Image
              className="hall-book-art hall-chamber-base"
              src="/innofusion/scenes/hall.webp"
              unoptimized
              width={1672}
              height={941}
              alt=""
            />
          </motion.div>
          <div className="hall-candles">
            {candles.map(([left, top, height]) => (
              <span
                key={left}
                style={{
                  left: `${left}%`,
                  top: `${top}%`,
                  height: `${height}%`,
                }}
              />
            ))}
          </div>
          <motion.div
            className="hall-book-layer"
            style={{
              y: bookY,
              scale: bookScale,
              rotate: bookRotate,
              opacity: bookOpacity,
              transformOrigin: "50% 58%",
            }}
          >
            <motion.div
              className="hall-book-float"
              animate={
                lowEnd
                  ? undefined
                  : { y: [0, -10, 0], rotate: [-0.5, 0.7, -0.5] }
              }
              transition={{
                duration: 7.5,
                repeat: Infinity,
                ease: "easeInOut",
              }}
            >
              <Image
                className="hall-book-art--spellbook"
                src={`${figmaAsset}/great-hall-spellbook.png`}
                width={747}
                height={651}
                alt=""
              />
            </motion.div>
          </motion.div>
          <div className="hall-scrim-bottom" />
          <div className="hall-scrim-right" />
          <motion.div
            className="hall-motes"
            animate={{ y: [0, -12, 0] }}
            transition={{
              duration: 12,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Image
              src={`${figmaAsset}/great-hall-motes.svg`}
              width={1440}
              height={900}
              unoptimized
              alt=""
            />
          </motion.div>
        </div>

        <motion.div
          className="hall-unfold"
          inert={!unfoldInteractive}
          style={{
            opacity: unfoldOpacity,
            pointerEvents: unfoldInteractive ? "auto" : "none",
          }}
        >
          <p className="eyebrow hall-unfold-eyebrow">
            01 / Beyond the ordinary
          </p>
          <motion.div className="hall-unfold-body" style={{ y: unfoldY }}>
            <h2 className="hall-unfold-title">A new chapter unfolds.</h2>
          </motion.div>
          <div className="chapter-horizon hall-unfold-horizon">
            <div className="hall-horizon-meta">
              <span>01 / The Great Hall</span>
              <span>02 — 06</span>
            </div>
            <div className="hall-horizon-actions">
              <a className="hero-walls-skip" href="#tracks">
                Skip motion
              </a>
              <motion.a
                className="button button--quiet"
                href="#tracks"
                whileHover={{ scale: 1.02 }}
                whileTap={{ scale: 0.97 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.sharp,
                }}
              >
                Continue the journey <Arrow />
              </motion.a>
            </div>
          </div>
        </motion.div>

        <motion.div
          className="hall-grid"
          style={{
            opacity: storyOpacity,
            y: hallY,
            pointerEvents: storyInteractive ? "auto" : "none",
          }}
        >
          <p className="hall-caption">A gathering of curious minds</p>
          <div className="hall-copy">
            <Heading
              id="about-title"
              eyebrow="01 / Beyond the ordinary"
              first="The Story of"
              accent="The Great Hall"
            />
            <p>
              InnoFusion is a <strong>30-hour hackathon</strong> hosted by the
              University of Engineering and Management (UEM), Kolkata, bringing
              students from across the country together to devise innovative
              solutions for real-world problems. This event provides a
              collaborative space for students to showcase their skills, gain
              hands-on experience with new technologies, and create projects
              with societal impact.
            </p>
            <motion.p style={{ opacity: para2Opacity, y: para2Y }}>
              Established in 2014 and located in New Town, Kolkata, UEM offers
              students significant industry exposure due to its proximity to top
              corporates and the Netaji Subhash International Airport. Ranked
              among India&apos;s top 10 institutes by the NPTEL program, the IEM
              UEM group is recognized for its industry-focused education,
              fostering a culture of{" "}
              <span className="highlight-lavender">
                innovation, discipline, and excellence
              </span>
              . With robust placement support, the group ensures promising
              career starts, consistently securing 1 to 2 job offers per
              student.
            </motion.p>
          </div>
        </motion.div>

        <motion.div
          className="chapter-horizon"
          inert={!storyInteractive}
          style={{
            opacity: storyOpacity,
            pointerEvents: storyInteractive ? "auto" : "none",
          }}
        >
          <div className="hall-horizon-meta">
            <span>01 / The Great Hall</span>
            <span>{storyPhase === "04" ? "04 — 06" : "03 — 06"}</span>
          </div>
          <div className="hall-horizon-actions">
            {storyPhase === "04" ? (
              <span>Editorial Narrative</span>
            ) : (
              <a className="hero-walls-skip" href="#tracks">
                Skip motion
              </a>
            )}
            <motion.a
              className="button button--quiet"
              href="#tracks"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{
                duration: fastDuration,
                ease: motionTokens.easing.sharp,
              }}
            >
              Continue the journey <Arrow />
            </motion.a>
          </div>
        </motion.div>
      </motion.div>
    </section>
  );
}

function TrackDialogContent({
  selected,
  track,
  onSelect,
  close,
  fastDuration,
}: {
  selected: number;
  track: (typeof tracks)[number];
  onSelect: (index: number) => void;
  close: () => void;
  fastDuration: number;
}) {
  const [activeThemeIndex, setActiveThemeIndex] = useState(0);
  const [copied, setCopied] = useState(false);

  const activeSpark = track.sparks[activeThemeIndex] ?? track.sparks[0] ?? null;

  const copyTrackBrief = async () => {
    if (!activeSpark) return;
    const summary = [
      `InnoFusion 4.0 — ${track.title} (${track.subtitle})`,
      track.brief,
      `Focus Area: ${activeSpark.theme}`,
      `Challenge Spark: ${activeSpark.prompt}`,
      `Suggested Deliverable: ${activeSpark.deliverable}`,
    ].join("\n");
    try {
      await navigator.clipboard.writeText(summary);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div className="track-dialog-shell">
      <div className="track-dialog-visual">
        <div className="track-dialog-media" aria-hidden="true">
          <TrackBanner track={track} />
        </div>
        <div className="track-dialog-visual-veil" aria-hidden="true" />
        <div className="track-dialog-visual-top">
          <span className="track-badge">
            Discipline {String(selected + 1).padStart(2, "0")} /{" "}
            {String(tracks.length).padStart(2, "0")}
          </span>
        </div>
        <div className="track-dialog-visual-bottom">
          <p className="eyebrow">Magical Discipline</p>
          <p className="track-dialog-subtitle">{track.subtitle}</p>
          <div className="track-spec-pills">
            <span className="track-spec-pill">30-Hour Build</span>
            <span className="track-spec-pill">1–4 Builders</span>
            <span className="track-spec-pill">Live Demo</span>
          </div>
        </div>
      </div>

      <div className="track-dialog-content">
        <button
          type="button"
          className="dialog-close"
          onClick={close}
          aria-label="Close track details"
        >
          <span className="dialog-close-glyph" aria-hidden="true">
            ×
          </span>
        </button>

        <motion.div
          key={track.title}
          className="track-dialog-body"
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{
            duration: fastDuration,
            ease: motionTokens.easing.smooth,
          }}
        >
          <p className="eyebrow">
            Track {String(selected + 1).padStart(2, "0")} · Overview
          </p>
          <h3 id="track-dialog-title">{track.title}</h3>
          <p className="track-dialog-brief">{track.brief}</p>

          <div className="track-interactive-block">
            <div className="track-block-header">
              <span className="eyebrow">
                Focus Areas &amp; Challenge Sparks
              </span>
              <span className="track-block-hint">Select a focus</span>
            </div>
            <div
              className="track-theme-tabs"
              role="tablist"
              aria-label="Track focus areas"
            >
              {track.sparks.map((spark, index) => {
                const isSelected = index === activeThemeIndex;
                return (
                  <button
                    key={spark.theme}
                    type="button"
                    role="tab"
                    aria-selected={isSelected}
                    className={`track-theme-tab ${isSelected ? "is-active" : ""}`}
                    onClick={() => setActiveThemeIndex(index)}
                  >
                    {spark.theme}
                  </button>
                );
              })}
            </div>

            {activeSpark && (
              <motion.div
                key={`${track.title}-${activeSpark.theme}`}
                role="tabpanel"
                className="track-spark-card"
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{
                  duration: fastDuration,
                  ease: motionTokens.easing.smooth,
                }}
              >
                <p className="track-spark-prompt">{activeSpark.prompt}</p>
                <p className="track-spark-deliverable">
                  <span className="track-spark-label">Target deliverable:</span>{" "}
                  {activeSpark.deliverable}
                </p>
              </motion.div>
            )}
          </div>

          <div className="track-dialog-columns">
            <div className="track-info-col">
              <p className="eyebrow">Judging Criteria</p>
              <ul className="track-pillar-list">
                {track.pillars.map((pillar) => (
                  <li key={pillar}>{pillar}</li>
                ))}
              </ul>
            </div>
            <div className="track-info-col">
              <p className="eyebrow">Suggested Tooling</p>
              <div className="track-stack-list">
                {track.stack.map((item) => (
                  <span key={item} className="track-stack-chip">
                    {item}
                  </span>
                ))}
              </div>
            </div>
          </div>
        </motion.div>

        <div className="track-dialog-footer">
          <div className="track-nav-cluster">
            <motion.button
              type="button"
              className="track-nav-btn"
              aria-label="Previous track"
              whileTap={{ scale: 0.94 }}
              onClick={() =>
                onSelect((selected - 1 + tracks.length) % tracks.length)
              }
            >
              ←
            </motion.button>
            <fieldset className="track-dots" aria-label="Jump to track">
              {tracks.map((item, idx) => (
                <button
                  key={item.title}
                  type="button"
                  className={`track-dot ${idx === selected ? "is-active" : ""}`}
                  aria-label={`View Track ${idx + 1}: ${item.title}`}
                  aria-current={idx === selected ? "true" : undefined}
                  onClick={() => onSelect(idx)}
                />
              ))}
            </fieldset>
            <motion.button
              type="button"
              className="track-nav-btn"
              aria-label="Next track"
              whileTap={{ scale: 0.94 }}
              onClick={() => onSelect((selected + 1) % tracks.length)}
            >
              →
            </motion.button>
          </div>

          <div className="track-cta-cluster">
            <motion.button
              type="button"
              className="button button--quiet track-copy-btn"
              whileTap={{ scale: 0.96 }}
              onClick={copyTrackBrief}
            >
              {copied ? "Brief copied ✓" : "Copy brief"}
            </motion.button>
            <motion.a
              className="button button--gold track-register-btn"
              href={registrationLink}
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              onClick={close}
            >
              Build in this track <Arrow direction="out" />
            </motion.a>
          </div>
        </div>
      </div>
    </div>
  );
}

function TrackDialog({
  selected,
  onSelect,
  close,
  lowEnd,
}: {
  selected: number | null;
  onSelect: (index: number) => void;
  close: () => void;
  lowEnd: boolean;
}) {
  const panelRef = useRef<HTMLDivElement>(null);

  const track = selected === null ? null : tracks[selected];
  const open = Boolean(track && selected !== null);
  const { fastDuration, normalDuration: modalDuration } =
    useAdaptedDurations(lowEnd);

  useFocusTrap(panelRef, open);
  useScrollLock(open);

  useEffect(() => {
    if (!open || selected === null) return;
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") {
        close();
        return;
      }
      if (event.key === "ArrowRight") {
        event.preventDefault();
        onSelect((selected + 1) % tracks.length);
        return;
      }
      if (event.key === "ArrowLeft") {
        event.preventDefault();
        onSelect((selected - 1 + tracks.length) % tracks.length);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [open, selected, onSelect, close]);

  return (
    <AnimatePresence>
      {track && selected !== null && (
        <motion.div
          key="track-dialog"
          className="track-dialog-backdrop"
          initial={{ opacity: 0 }}
          animate={{ opacity: 1 }}
          exit={{ opacity: 0 }}
          transition={{ duration: fastDuration }}
          onClick={(event) => {
            if (event.target === event.currentTarget) close();
          }}
        >
          <motion.div
            ref={panelRef}
            role="dialog"
            aria-modal="true"
            aria-labelledby="track-dialog-title"
            className="track-dialog"
            data-lenis-prevent
            initial={{
              opacity: 0,
              scale: 0.94,
              y: motionTokens.distance.md,
            }}
            animate={{ opacity: 1, scale: 1, y: 0 }}
            transition={{
              duration: modalDuration,
              ease: motionTokens.easing.smooth,
            }}
          >
            <TrackDialogContent
              key={selected}
              selected={selected}
              track={track}
              onSelect={onSelect}
              close={close}
              fastDuration={fastDuration}
            />
          </motion.div>
        </motion.div>
      )}
    </AnimatePresence>
  );
}

function TrackBanner({ track }: { track: (typeof tracks)[number] }) {
  return (
    <span className="track-banner-art" aria-hidden="true">
      <Image
        src={`${atmosphereAsset}/mounted-pennant-${track.pennant}.webp`}
        alt=""
        width={286}
        height={700}
        sizes="(max-width: 760px) 50px, 240px"
      />
    </span>
  );
}

function Tracks({ lowEnd }: { lowEnd: boolean }) {
  const [selected, setSelected] = useState<number | null>(null);
  const [preview, setPreview] = useState(0);
  const openButton = useRef<HTMLButtonElement | null>(null);
  const { fastDuration } = useAdaptedDurations(lowEnd);
  const close = () => {
    setSelected(null);
    requestAnimationFrame(() =>
      openButton.current?.focus({ preventScroll: true }),
    );
  };

  return (
    <>
      <section
        id="tracks"
        className="disciplines"
        aria-labelledby="tracks-title"
      >
        <div className="discipline-stage">
          <Heading id="tracks-title" first="Seven Magical" accent="Disciplines">
            Choose a banner to explore its challenges.
          </Heading>

          <div className="sorting-hat" aria-hidden="true" />
          <div className="banner-gallery" aria-hidden="true">
            {tracks.map((track, index) => {
              const offset = index - preview;
              const distance =
                offset === tracks.length - 1
                  ? -1
                  : offset === 1 - tracks.length
                    ? 1
                    : offset;
              return (
                <motion.span
                  className="gallery-pennant"
                  key={track.title}
                  initial={false}
                  animate={{
                    x: `${distance * 72}%`,
                    scale: distance === 0 ? 1 : 0.74,
                    y: distance === 0 ? 0 : 8,
                    rotate: distance * 5,
                    opacity:
                      distance === 0 ? 1 : Math.abs(distance) === 1 ? 0.48 : 0,
                  }}
                  transition={{ type: "spring", stiffness: 135, damping: 23 }}
                  style={{ zIndex: tracks.length - Math.abs(distance) }}
                >
                  <TrackBanner track={track} />
                </motion.span>
              );
            })}
          </div>
        </div>
        <div className="track-grid">
          {tracks.map((track, index) => (
            <div className="track-slot" key={track.title}>
              <motion.button
                className="track-card"
                type="button"
                onHoverStart={() => setPreview(index)}
                onFocus={() => setPreview(index)}
                data-current={index === preview}
                whileHover={{ x: 6 }}
                whileTap={{ scale: 0.985 }}
                transition={{ duration: fastDuration }}
                aria-haspopup="dialog"
                onClick={(event) => {
                  setPreview(index);
                  openButton.current = event.currentTarget;
                  setSelected(index);
                }}
              >
                <TrackBanner track={track} />
                <span
                  className={
                    track.title.length > 18
                      ? "track-name track-name--long"
                      : "track-name"
                  }
                >
                  {track.title}
                </span>
                <Arrow direction="out" />
              </motion.button>
            </div>
          ))}
        </div>

        <Companion id="hermione" className="companion--tracks" />
        <div className="chapter-horizon">
          <span>02 / Seven Magical Disciplines</span>
        </div>
      </section>
      <TrackDialog
        selected={selected}
        onSelect={setSelected}
        close={close}
        lowEnd={lowEnd}
      />
    </>
  );
}

function Timeline() {
  return (
    <section
      id="timeline"
      className="timeline-section"
      aria-labelledby="timeline-title"
    >
      <div className="timeline-stage">
        <Heading
          id="timeline-title"
          eyebrow="03 / The journey begins"
          first="The Enchanted"
          accent="Timeline"
        >
          Every great journey has a beginning. Follow the path to innovation.
        </Heading>
        <p className="timeline-submeta" style={{ textAlign: "center" }}>
          Scroll to guide the spark along the path
        </p>

        <div className="timeline-route">
          <div className="timeline-journey">
            <ol className="timeline-list">
              {milestones.map((step, index) => (
                <li key={step.label} className="timeline-item">
                  <div className="timeline-illustration" aria-hidden="true">
                    <CelestialDial />
                    {step.artifact ? (
                      <Image
                        className="timeline-artifact"
                        src={`${atmosphereAsset}/${step.artifact.file}`}
                        width={step.artifact.width}
                        height={step.artifact.height}
                        alt=""
                      />
                    ) : (
                      <Image
                        className="timeline-artifact"
                        src={
                          index === 1
                            ? `${figmaAsset}/great-hall-spellbook.png`
                            : `${figmaAsset}/footer-quill.png`
                        }
                        width={320}
                        height={280}
                        alt=""
                      />
                    )}
                  </div>
                  <div className="timeline-card">
                    <p className="eyebrow">{step.label}</p>
                    <h3>{step.title}</h3>
                    <p className="eyebrow">{step.dateAndTime}</p>
                    <p className="timeline-desc">{step.description}</p>
                  </div>
                </li>
              ))}
            </ol>
          </div>
          <div className="timeline-trail" aria-hidden="true">
            <svg width="100%" height="100%" fill="none" aria-hidden="true">
              <path stroke="var(--gold)" strokeDasharray="2 5" />
              <path
                className="enchanted-path"
                pathLength="1"
                stroke="var(--gold-light)"
                strokeWidth="1.7"
                strokeDasharray="1"
              />
            </svg>
            {milestones.map((step) => (
              <i key={step.label} />
            ))}
            <span className="timeline-tip">
              <span className="hat-art" />
            </span>
          </div>
        </div>
        <Companion
          id="ron"
          className="companion--stacked companion--timeline"
        />
        <div className="chapter-horizon">
          <span>03 / The Enchanted Timeline</span>
          <span>InnoFusion 4.0</span>
        </div>
      </div>
    </section>
  );
}

function Rewards() {
  const releaseDelay = 860;
  const [letter, setLetter] = useState<{
    title: string;
    phase: "straining" | "open";
  } | null>(null);
  const [lightning, setLightning] = useState(0);
  const timer = useRef(0);

  useEffect(() => () => window.clearTimeout(timer.current), []);

  function toggleLetter(title: string) {
    if (letter?.phase === "straining") return;
    if (letter?.title === title) {
      setLetter(null);
      return;
    }

    const reduced = matchMedia("(prefers-reduced-motion: reduce)").matches;
    const reveal = () => {
      setLetter({ title, phase: "open" });
      if (!reduced) setLightning((previous) => previous + 1);
    };
    if (reduced) {
      reveal();
      return;
    }
    setLetter({ title, phase: "straining" });
    timer.current = window.setTimeout(reveal, releaseDelay);
  }

  return (
    <section
      id="prizes"
      className="rewards"
      aria-labelledby="prizes-title"
      style={{ "--seal-release": `${releaseDelay}ms` } as CSSProperties}
    >
      <Heading id="prizes-title" first="The Chamber" accent="of Rewards">
        Break a seal to read the announcement.
      </Heading>
      {lightning > 0 && (
        <div key={lightning} className="reward-lightning" aria-hidden="true" />
      )}
      <div className="reward-grid">
        {rewards.map((reward, index) => {
          const phase =
            letter?.title === reward.title ? letter.phase : "sealed";
          const open = phase === "open";
          const detailsId = `reward-${index}`;

          return (
            <button
              key={reward.title}
              type="button"
              className="reward-card"
              data-phase={phase}
              style={{ "--reward-accent": reward.accent } as CSSProperties}
              aria-label={`${open ? "Close" : "Open"} ${reward.title.toLowerCase()} letter`}
              aria-expanded={open}
              aria-busy={phase === "straining"}
              aria-controls={detailsId}
              aria-describedby={open ? detailsId : undefined}
              onClick={() => toggleLetter(reward.title)}
            >
              <span className="reward-letter-stage">
                <span className="reward-envelope-back" aria-hidden="true" />
                <span className="reward-envelope-front" aria-hidden="true" />
                <span className="reward-envelope-flap" aria-hidden="true">
                  <span className="reward-seal">
                    <Image
                      src={`${figmaAsset}/if-logo.png`}
                      width={88}
                      height={88}
                      alt=""
                    />
                  </span>
                </span>
                <span
                  className="reward-parchment"
                  id={detailsId}
                  hidden={!open}
                >
                  <span className="reward-announcement">
                    Prizes to be announced soon.
                  </span>
                </span>
              </span>
              <span className="reward-place">{reward.title}</span>
              <span className="reward-tap-cue">
                {open ? "Close letter" : "Open letter"}
              </span>
            </button>
          );
        })}
        <div className="owl-delivery" aria-hidden="true">
          <span className="owl-letter" />
          <span className="owl-flight" />
          <span className="owl-feathers">
            <i />
            <i />
            <i />
          </span>
        </div>
      </div>
    </section>
  );
}

function ThemeMusic() {
  const audio = useRef<HTMLAudioElement>(null);
  const pausedByUser = useRef(false);
  const [playing, setPlaying] = useState(false);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    const player = audio.current;
    if (!player) return;
    player.volume = 0.4;

    let started = false;
    let lastTry = 0;
    const removeListeners = () => {
      window.removeEventListener("pointerdown", start);
      window.removeEventListener("keydown", start);
      window.removeEventListener("touchstart", start);
      window.removeEventListener("wheel", start);
      window.removeEventListener("touchmove", start);
      window.removeEventListener("scroll", start);
    };
    const start = (event?: Event) => {
      if (started || pausedByUser.current) return;
      if (
        event?.target instanceof Element &&
        event.target.closest(".theme-music")
      )
        return;
      const now = Date.now();
      if (now - lastTry < 400) return;
      lastTry = now;
      setFailed(false);
      void player
        .play()
        .then(() => {
          started = true;
          removeListeners();
        })
        .catch(() => {});
    };

    // Try immediately; browsers that block audible autoplay fall back to the
    // first interaction.
    start();
    window.addEventListener("pointerdown", start);
    window.addEventListener("keydown", start);
    window.addEventListener("touchstart", start, { passive: true });
    window.addEventListener("wheel", start, { passive: true });
    window.addEventListener("touchmove", start, { passive: true });
    window.addEventListener("scroll", start, { passive: true });

    return removeListeners;
  }, []);

  async function toggleMusic() {
    const player = audio.current;
    if (!player) return;
    if (!player.paused) {
      pausedByUser.current = true;
      player.pause();
      return;
    }

    pausedByUser.current = false;
    try {
      setFailed(false);
      await player.play();
    } catch (error) {
      if (!(error instanceof DOMException && error.name === "AbortError")) {
        setFailed(true);
      }
    }
  }

  return (
    <div className="theme-music">
      {/* biome-ignore lint/a11y/useMediaCaption: audio-only instrumental music */}
      <audio
        ref={audio}
        src={`${atmosphereAsset}/hedwigs-theme.mp3`}
        preload="none"
        loop
        onPlaying={() => setPlaying(true)}
        onPause={() => setPlaying(false)}
        onError={() => {
          setPlaying(false);
          setFailed(true);
        }}
      />
      {failed && (
        <span className="theme-music-status" role="status">
          Music unavailable
        </span>
      )}
      <button
        type="button"
        className="theme-music-toggle"
        aria-label={playing ? "Pause theme music" : "Play theme music"}
        title={playing ? "Pause theme music" : "Play theme music"}
        onClick={toggleMusic}
      >
        <svg viewBox="0 0 24 24" fill="none" aria-hidden="true">
          <path d="M3 9v6h4l5 4V5L7 9H3Z" />
          {playing ? (
            <path d="M16 9a4 4 0 0 1 0 6m2.5-8.5a7.5 7.5 0 0 1 0 11" />
          ) : (
            <path d="m16 10 5 5m0-5-5 5" />
          )}
        </svg>
      </button>
    </div>
  );
}

function rangeProgress(value: number, start: number, end: number): number {
  if (end <= start) return value >= end ? 1 : 0;
  return Math.min(1, Math.max(0, (value - start) / (end - start)));
}

function Grounds({ lowEnd }: { lowEnd: boolean }) {
  const groundsRef = useRef<HTMLElement>(null);
  const [destInteractive, setDestInteractive] = useState(false);
  const { scrollYProgress } = useScroll({
    target: groundsRef,
    offset: ["start start", "end end"],
  });

  // Keep the seam, labels and rollers on one clock. A mix of native
  // scroll timelines and JS layout updates can show two prompts at once.
  const unfurl = useTransform(() => scrollYProgress.get());
  const apertureWidth = useTransform(unfurl, [0.06, 0.52], ["0%", "100%"]);
  const trailClip = useTransform(
    unfurl,
    [0.43, 0.61],
    ["inset(0% 100% 0% 0%)", "inset(0% 0% 0% 0%)"],
  );
  const markerOpacity = useTransform(unfurl, [0.58, 0.64], [0, 1]);
  const seamOpacity = useTransform(unfurl, [0.03, 0.11], [1, 0]);
  const cylShadowOpacity = useTransform(unfurl, [0.06, 0.18], [0, 1]);
  const mapOverlayOpacity = useTransform(unfurl, [0.43, 0.57], [0, 1]);
  const promptOpacity = useTransform(unfurl, [0.03, 0.13], [1, 0]);
  const awaitOpacity = useTransform(
    unfurl,
    [0.14, 0.24, 0.42, 0.52],
    [0, 1, 1, 0],
  );
  const destOpacity = useTransform(unfurl, [0.52, 0.64], [0, 1]);
  const destY = useTransform(unfurl, [0.52, 0.64], [22, 0]);
  const chamberFade = useTransform(unfurl, [0.85, 1], [1, 0.72]);

  useMotionValueEvent(scrollYProgress, "change", (progress) => {
    setDestInteractive(progress >= 0.52 && progress <= 0.88);
  });

  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section
      ref={groundsRef}
      id="grounds"
      className="grounds-section"
      aria-labelledby="grounds-title"
    >
      <div className="grounds-stage">
        <motion.div
          className="grounds-heading"
          style={{ opacity: chamberFade }}
        >
          <Heading
            id="grounds-title"
            eyebrow="05 / Find your way"
            first="The Enchanted"
            accent="Grounds of UEM"
          >
            Every great adventure has a destination. Discover where your magical
            journey begins.
          </Heading>
        </motion.div>

        <motion.div
          className="grounds-scroll-rig"
          style={{ opacity: chamberFade }}
        >
          <motion.div
            className="grounds-seam"
            style={{ opacity: seamOpacity }}
            aria-hidden="true"
          />
          <div
            className="grounds-roller grounds-roller--left"
            aria-hidden="true"
          >
            <Image
              src={`${figmaAsset}/grounds-roller.png`}
              width={768}
              height={1376}
              alt=""
            />
          </div>
          <motion.div
            className="grounds-aperture"
            style={{ width: apertureWidth }}
          >
            <div className="grounds-map-inner">
              <Image
                className="grounds-parchment"
                src={`${figmaAsset}/grounds-parchment.png`}
                width={1376}
                height={768}
                alt="Illustrated parchment map of the UEM Kolkata campus"
              />
              <motion.div
                className="grounds-map-overlay"
                style={{ opacity: mapOverlayOpacity }}
              >
                <motion.div
                  style={{ clipPath: trailClip }}
                  className="grounds-route"
                >
                  <Image
                    className="grounds-trail"
                    src={`${figmaAsset}/grounds-trail.svg`}
                    width={394}
                    height={147}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                </motion.div>
                <motion.span
                  style={{ opacity: markerOpacity }}
                  className="grounds-marker"
                  aria-hidden="true"
                  animate={{ scale: [1, 1.1, 1] }}
                  transition={{
                    duration: 2.6,
                    repeat: Infinity,
                    ease: "easeInOut",
                  }}
                >
                  <Image
                    src={`${figmaAsset}/grounds-marker.svg`}
                    width={50}
                    height={56}
                    unoptimized
                    alt=""
                  />
                </motion.span>
                <span className="grounds-map-label">UEM Kolkata</span>
                <span className="grounds-map-sub">
                  Illustrative map · Not to scale
                </span>
              </motion.div>
            </div>
            <motion.div
              className="grounds-cyl-shadow grounds-cyl-shadow--left"
              style={{ opacity: cylShadowOpacity }}
              aria-hidden="true"
            />
            <motion.div
              className="grounds-cyl-shadow grounds-cyl-shadow--right"
              style={{ opacity: cylShadowOpacity }}
              aria-hidden="true"
            />
          </motion.div>
          <div
            className="grounds-roller grounds-roller--right"
            aria-hidden="true"
          >
            <Image
              src={`${figmaAsset}/grounds-roller.png`}
              width={768}
              height={1376}
              alt=""
            />
          </div>
        </motion.div>

        <motion.div
          className="grounds-reveal-slot"
          style={{ opacity: chamberFade }}
        >
          <motion.div
            className="grounds-unfurl-prompt"
            style={{ opacity: promptOpacity }}
          >
            <p className="eyebrow">Scroll to unfurl the map</p>
            <p>Some places are worth discovering slowly.</p>
          </motion.div>

          <motion.div
            className="grounds-await-prompt"
            style={{ opacity: awaitOpacity }}
          >
            <p className="eyebrow">A little further. The grounds await.</p>
          </motion.div>

          <motion.div
            className="destination-card"
            inert={!destInteractive}
            style={{
              opacity: destOpacity,
              y: destY,
              pointerEvents: destInteractive ? "auto" : "none",
            }}
          >
            <div>
              <p className="eyebrow">The destination</p>
              <h3>University of Engineering and Management (UEM)</h3>
              <p className="destination-address">
                New Town, Kolkata, West Bengal, India.
              </p>
            </div>
            <motion.a
              className="button button--quiet"
              href="https://www.google.com/maps/search/?api=1&query=University+of+Engineering+and+Management+Kolkata+Plot+III-B%2F5+Action+Area+III+New+Town"
              target="_blank"
              rel="noreferrer"
              whileHover={{ scale: 1.02 }}
              whileTap={{ scale: 0.97 }}
              transition={{
                duration: fastDuration,
                ease: motionTokens.easing.sharp,
              }}
            >
              Open in Google Maps <Arrow direction="out" />
            </motion.a>
          </motion.div>
        </motion.div>

        <div className="chapter-horizon">
          <span>05 / The Enchanted Grounds of UEM</span>
          <span className="chapter-horizon-accent">The magic continues...</span>
        </div>
      </div>
    </section>
  );
}

function KnowledgeChamber({ lowEnd }: { lowEnd: boolean }) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);
  const { fastDuration } = useAdaptedDurations(lowEnd);

  return (
    <section id="faq" className="knowledge-section" aria-labelledby="faq-title">
      <Heading
        id="faq-title"
        eyebrow="06 / The Wizard's Knowledge"
        first="The Scrolls of"
        accent="Knowledge"
      >
        Every great adventure begins with a question. Discover everything you
        need to know before your magical journey begins.
      </Heading>

      <div className="knowledge-grid">
        <div className="spellbook-stage">
          <Image
            className="spellbook-glow"
            src={`${figmaAsset}/spellbook-glow.svg`}
            width={570}
            height={560}
            unoptimized
            alt=""
            aria-hidden="true"
          />
          <motion.div
            className="spellbook-art"
            animate={{ y: [0, -7, 0] }}
            transition={{
              duration: 6.5,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Image
              src={`${figmaAsset}/spellbook.png`}
              width={1024}
              height={1024}
              alt="Ancient spellbook and golden quill"
            />
          </motion.div>
          <div className="winged-key" aria-hidden="true" />
          <p className="eyebrow">The Ancient Archives</p>
          <p className="spellbook-caption">
            Seek knowledge, and the answers shall reveal themselves.
          </p>
          <Companion id="luna" className="companion--faq" />
        </div>

        <div className="faq-list">
          {faqs.map((item, index) => {
            const isOpen = openIndex === index;
            const panelId = `faq-answer-${index}`;

            return (
              <button
                key={item.question}
                type="button"
                className="faq-item"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setOpenIndex(isOpen ? null : index)}
              >
                <div className="faq-question-row">
                  <Image
                    className="faq-icon"
                    src={`${figmaAsset}/faq-question.svg`}
                    width={18}
                    height={18}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                  <span className="faq-question-text">{item.question}</span>
                  <Image
                    className="faq-chevron"
                    src={`${figmaAsset}/faq-chevron.svg`}
                    width={16}
                    height={16}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                </div>
                <AnimatePresence initial={false}>
                  {isOpen && (
                    <motion.div
                      id={panelId}
                      className="faq-answer"
                      initial={{ opacity: 0, height: 0 }}
                      animate={{ opacity: 1, height: "auto" }}
                      exit={{ opacity: 0, height: 0 }}
                      transition={{
                        duration: fastDuration,
                        ease: motionTokens.easing.smooth,
                      }}
                    >
                      <p>{item.answer}</p>
                    </motion.div>
                  )}
                </AnimatePresence>
              </button>
            );
          })}
        </div>
      </div>
    </section>
  );
}

function SponsorsAndRegistration() {
  return (
    <section className="sponsors-band" aria-label="Sponsors and Registration">
      <div className="castle-return" aria-hidden="true" />
      <div className="sponsors-grid">
        <div id="sponsors" className="sponsors-panel">
          <p className="eyebrow">Allied Guilds</p>
          <h2>Sponsors</h2>
          <p>Sponsor announcements are coming soon.</p>
        </div>

        <div id="registration" className="registration-card">
          <p className="eyebrow">InnoFusion 4.0 · UEM Kolkata</p>
          <h2>Registration</h2>
          <div className="registration-actions">
            <Link href="/sign-up" className="button button--gold">
              Create an account <Arrow />
            </Link>
            <Link href="/sign-in" className="button button--quiet">
              Sign in <Arrow />
            </Link>
          </div>
          <Link className="registration-challenges" href="/domains">
            Browse challenges <Arrow />
          </Link>
        </div>
      </div>
      <Companion id="dumbledore" className="companion--sponsors" />
    </section>
  );
}

function GreatHallArchives() {
  return (
    <footer className="archives-footer">
      <Image
        className="archives-nocturne"
        src={`${figmaAsset}/footer-nocturne.png`}
        width={1584}
        height={672}
        alt=""
        aria-hidden="true"
      />
      <div className="archives-inner">
        <div className="archives-top-rule" />
        <div className="archives-ornament" aria-hidden="true">
          <span className="archives-ornament-wing" />
          <span className="archives-ornament-diamond" />
          <span className="archives-ornament-wing" />
        </div>

        <div className="archives-header">
          <div>
            <p className="archives-brand">INNOFUSION 4.0</p>
            <p className="archives-subtitle">The Great Hall Archives</p>
          </div>
          <motion.span
            className="archives-quill"
            aria-hidden="true"
            animate={{ rotate: [1.5, -1.5, 1.5], y: [0, -6, 0] }}
            transition={{
              duration: 12,
              repeat: Infinity,
              ease: "easeInOut",
            }}
          >
            <Image
              src={`${figmaAsset}/footer-quill.png`}
              width={1376}
              height={768}
              alt=""
            />
          </motion.span>
        </div>

        <div className="archives-columns">
          <div className="archives-col">
            <h3>ORGANIZED BY</h3>
            <div className="archives-logos">
              <Image
                src={`${figmaAsset}/logo-uem.png`}
                width={1280}
                height={926}
                alt="UEM Kolkata"
              />
              <Image
                src={`${figmaAsset}/logo-iem.png`}
                width={600}
                height={457}
                alt="IEM Kolkata"
              />
            </div>
            <div className="archives-col-copy">
              <p>University of Engineering and Management, Kolkata.</p>
              <p>Institute of Engineering &amp; Management, Kolkata.</p>
              <p>A celebration of innovation, creativity and technology.</p>
            </div>
          </div>

          <div id="team" className="archives-col">
            <h3>THE KEEPERS OF KNOWLEDGE</h3>
            <div className="archives-keeper-list">
              {keepers.map(({ name, phone }) =>
                phone ? (
                  <a
                    key={name}
                    className="archives-keeper"
                    href={`tel:${phone.replace(/[^+\d]/g, "")}`}
                  >
                    <span className="archives-keeper-name">{name}</span>
                    <span className="archives-keeper-phone">{phone}</span>
                  </a>
                ) : (
                  <span key={name} className="archives-keeper-name">
                    {name}
                  </span>
                ),
              )}
            </div>
          </div>

          <div className="archives-col">
            <h3>FIND US IN THE MAGICAL WORLD</h3>
            <div className="archives-link-list">
              {socialLinks.map((social) => (
                <a
                  key={social.label}
                  className="archives-social"
                  href={social.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Image
                    src={`${figmaAsset}/${social.icon}`}
                    width={22}
                    height={22}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                  <span>{social.label}</span>
                </a>
              ))}
            </div>
          </div>

          <div className="archives-col">
            <h3>PREVIOUS CHAPTERS</h3>
            <div className="archives-link-list">
              {previousChapters.map((chapter) => (
                <a
                  key={chapter.label}
                  className="archives-chapter"
                  href={chapter.href}
                  target="_blank"
                  rel="noreferrer"
                >
                  <span>{chapter.label}</span>
                  <Image
                    src={`${figmaAsset}/arrow-gold.svg`}
                    width={18}
                    height={18}
                    unoptimized
                    alt=""
                    aria-hidden="true"
                  />
                </a>
              ))}
            </div>
          </div>
        </div>

        <div className="archives-bottom">
          <p>© 2026 InnoFusion 4.0. All Rights Reserved.</p>
          <a href={`${atmosphereAsset}/CREDITS.txt`}>Media credits</a>
          <a className="back-to-top" href="#home">
            Back to top ↑
          </a>
        </div>
      </div>
    </footer>
  );
}

export function Landing() {
  const arrivalStatus = useArrivalStatus();
  const root = useRef<HTMLDivElement>(null);
  const [active, setActive] = useState("home");
  const [showNavRegister, setShowNavRegister] = useState(false);
  const lowEnd = useLowEndDevice();
  const chronicleProgress = useMotionValue(0);

  useEffect(() => {
    const syncChronicleAndNav = () => {
      const vh = window.innerHeight;
      const maxScroll = Math.max(1, document.documentElement.scrollHeight - vh);
      chronicleProgress.set(
        Math.min(1, Math.max(0, window.scrollY / maxScroll)),
      );

      const container = root.current;
      if (!container) return;
      const sections = [...container.querySelectorAll<HTMLElement>("[id]")];
      const homeEl = sections.find((item) => item.id === "home");
      if (homeEl) {
        const scrollable = Math.max(1, homeEl.offsetHeight - vh);
        const heroProgress = Math.min(
          1,
          Math.max(0, -homeEl.getBoundingClientRect().top / scrollable),
        );
        setShowNavRegister((prev) => {
          const next = heroProgress >= 0.13;
          return prev === next ? prev : next;
        });
      }
      const navSectionPairs: Array<[string, string]> = [
        ["home", "home"],
        ["about", "about"],
        ["tracks", "tracks"],
        ["timeline", "timeline"],
        ["prizes", "prizes"],
        ["grounds", "prizes"],
        ["faq", "prizes"],
        ["sponsors", "sponsors"],
        ["team", "team"],
      ];
      const threshold = vh * 0.45;
      let nextActive = "home";
      for (const [sectionId, navId] of navSectionPairs) {
        const el = sections.find((item) => item.id === sectionId);
        if (!el) continue;
        const rect = el.getBoundingClientRect();
        if (rect.top <= threshold) {
          nextActive = navId;
        }
      }
      setActive((prev) => (prev === nextActive ? prev : nextActive));
    };

    syncChronicleAndNav();
    window.addEventListener("scroll", syncChronicleAndNav, { passive: true });
    window.addEventListener("resize", syncChronicleAndNav);
    return () => {
      window.removeEventListener("scroll", syncChronicleAndNav);
      window.removeEventListener("resize", syncChronicleAndNav);
    };
  }, [chronicleProgress]);

  useEffect(() => {
    if (!root.current || arrivalStatus === "checking") return;
    return initLandingAnime(root.current, lowEnd);
  }, [arrivalStatus, lowEnd]);

  useGSAP(
    () => {
      gsap.registerPlugin(ScrollTrigger);
      ScrollTrigger.config({ ignoreMobileResize: true });
      const mm = gsap.matchMedia();
      mm.add(
        "(pointer: fine) and (prefers-reduced-motion: no-preference)",
        () => {
          const lenis = new Lenis({
            lerp: 0.052,
            smoothWheel: true,
            wheelMultiplier: 0.56,
            syncTouch: false,
          });
          const tick = (seconds: number) => lenis.raf(seconds * 1000);
          lenis.on("scroll", ScrollTrigger.update);
          gsap.ticker.add(tick);
          return () => {
            gsap.ticker.remove(tick);
            lenis.destroy();
          };
        },
      );
      const container = root.current;
      if (container) {
        mm.add(
          {
            full: "(min-width: 761px) and (min-height: 681px)",
            compact: "(max-width: 760px)",
            animate: "(prefers-reduced-motion: no-preference)",
          },
          (context) => {
            if (context.conditions?.animate)
              return stageChapters(container, Boolean(context.conditions.full));
          },
          container,
        );
      }
      ScrollTrigger.refresh();
      return () => {
        mm.revert();
      };
    },
    { scope: root },
  );

  return (
    <MotionConfig reducedMotion="user">
      <div ref={root} className="landing">
        <WandCursor landing={root} />
        <Image
          className="story-quill"
          src={`${figmaAsset}/footer-quill.png`}
          alt=""
          width={1376}
          height={768}
          sizes="200px"
          aria-hidden="true"
        />
        <canvas
          className="story-spark"
          tabIndex={-1}
          aria-hidden="true"
          hidden
        />
        <motion.div
          className="chronicle-progress"
          aria-hidden="true"
          style={{ scaleX: chronicleProgress }}
        />
        <a className="skip-link" href="#main-content">
          Skip to content
        </a>
        {arrivalStatus === "play" && <Arrival />}
        <Header
          active={active}
          lowEnd={lowEnd}
          showRegister={showNavRegister}
        />
        <main id="main-content">
          <Hero lowEnd={lowEnd} />
          <GreatHall lowEnd={lowEnd} />
          <Tracks lowEnd={lowEnd} />
          <Timeline />
          <Rewards />
          <Grounds lowEnd={lowEnd} />
          <KnowledgeChamber lowEnd={lowEnd} />
          <SponsorsAndRegistration />
        </main>
        <GreatHallArchives />
        <ThemeMusic />
      </div>
    </MotionConfig>
  );
}
