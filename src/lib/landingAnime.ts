import {
  createScope,
  createTimeline,
  cubicBezier,
  spring,
  stagger,
  utils,
} from "animejs";
import { ARRIVAL_COMPLETE_EVENT, prefersReducedMotion } from "./motionTokens";

const heroIntroStarted = new WeakSet<HTMLElement>();

export function initLandingAnime(
  root: HTMLElement,
  lowEnd: boolean,
): () => void {
  if (prefersReducedMotion()) return () => {};
  const ease = cubicBezier(0.22, 1, 0.36, 1);
  const popSpring = spring({ mass: 1.05, stiffness: 88, damping: 15 });
  const dur = (ms: number) => (lowEnd ? Math.min(ms, 300) : ms);

  const scope = createScope({ root }).add(() => {
    const observers: IntersectionObserver[] = [];

    const observeOnce = (
      triggerEl: Element | null,
      prep: () => void,
      play: () => void,
      threshold = 0.12,
      rootMargin = "0px 0px -48px 0px",
    ) => {
      if (!triggerEl) return;

      const rect = triggerEl.getBoundingClientRect();
      if (rect.top < window.innerHeight * 0.92 && rect.bottom > 0) {
        play();
        return;
      }

      prep();
      const io = new IntersectionObserver(
        (entries) => {
          for (const entry of entries) {
            if (!entry.isIntersecting) continue;
            io.disconnect();
            play();
            break;
          }
        },
        { threshold, rootMargin },
      );
      io.observe(triggerEl);
      observers.push(io);
    };

    // Hero opening orchestration, held until the Arrival intro stops covering it.
    const startHeroIntro = () => {
      if (heroIntroStarted.has(root)) return;
      heroIntroStarted.add(root);
      createTimeline({ defaults: { ease, duration: dur(820) } })
        .add("[data-hero-eyebrow]", { opacity: [0, 1], translateY: [14, 0] })
        .add(
          "[data-hero-wordmark]",
          { opacity: [0, 1], translateY: [28, 0], scale: [0.95, 1] },
          "-=580",
        )
        .add(
          "[data-hero-desc]",
          { opacity: [0, 1], translateY: [20, 0] },
          "-=540",
        )
        .add(
          "[data-hero-cta]",
          {
            opacity: [0, 1],
            translateY: [18, 0],
            scale: [0.96, 1],
            delay: stagger(95),
          },
          "-=520",
        )
        .add(
          "[data-hero-tagline]",
          { opacity: [0, 1], translateX: [-16, 0] },
          "-=480",
        )
        .add(
          "[data-hero-meta]",
          { opacity: [0, 1], translateY: [12, 0], delay: stagger(80) },
          "-=480",
        );
    };

    let removeArrivalListener: (() => void) | undefined;
    if (root.querySelector(".arrival")) {
      const onArrivalComplete = () => startHeroIntro();
      window.addEventListener(ARRIVAL_COMPLETE_EVENT, onArrivalComplete, {
        once: true,
      });
      removeArrivalListener = () =>
        window.removeEventListener(ARRIVAL_COMPLETE_EVENT, onArrivalComplete);
    } else {
      startHeroIntro();
    }

    // The hall has its own choreography, while timeline text stays static.
    for (const heading of root.querySelectorAll(".section-heading")) {
      if (heading.closest(".hall-section, .timeline-section")) continue;
      const eyebrow = heading.querySelector(".eyebrow");
      const title = heading.querySelector("h2");
      const intro = heading.querySelector(".section-intro");
      const targets = [eyebrow, title, intro].filter(Boolean) as Element[];

      observeOnce(
        heading,
        () => {
          utils.set(targets, { opacity: 0, translateY: 28, scale: 0.98 });
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (eyebrow) {
            tl.add(eyebrow, {
              opacity: [0, 1],
              translateY: [16, 0],
              scale: [0.98, 1],
              duration: dur(640),
            });
          }
          if (title) {
            tl.add(
              title,
              {
                opacity: [0, 1],
                translateY: [32, 0],
                scale: [0.97, 1],
                duration: dur(860),
              },
              "-=440",
            );
          }
          if (intro) {
            tl.add(
              intro,
              {
                opacity: [0, 1],
                translateY: [22, 0],
                scale: [0.98, 1],
                duration: dur(740),
              },
              "-=540",
            );
          }
        },
      );
    }

    for (const horizon of root.querySelectorAll(".chapter-horizon")) {
      if (horizon.closest(".hall-section, .timeline-section")) continue;
      const triggerEl = horizon.closest(".grounds-stage") ?? horizon;
      observeOnce(
        triggerEl,
        () => utils.set(horizon, { opacity: 0, translateY: 16 }),
        () => {
          createTimeline({ defaults: { ease, duration: dur(720) } }).add(
            horizon,
            { opacity: [0, 1], translateY: [16, 0] },
          );
        },
        0,
        "0px",
      );
    }

    for (const { grid, item, distance, scale, duration, delay } of [
      {
        grid: ".track-grid",
        item: ".track-slot",
        distance: 54,
        scale: 0.91,
        duration: 900,
        delay: 110,
      },
      {
        grid: ".reward-grid",
        item: ".reward-card",
        distance: 56,
        scale: 0.88,
        duration: 940,
        delay: 145,
      },
    ]) {
      const container = root.querySelector(grid);
      const items = container?.querySelectorAll(item);
      if (!items?.length) continue;

      observeOnce(
        container,
        () => utils.set(items, { opacity: 0, translateY: distance, scale }),
        () => {
          createTimeline().add(items, {
            opacity: [0, 1],
            translateY: [distance, 0],
            scale: [scale, 1],
            ease: popSpring,
            duration: dur(duration),
            delay: stagger(delay),
          });
        },
        0.08,
      );
    }

    // Chapter 06: The Scrolls of Knowledge (floating tome + staggered FAQ parchment cascade)
    const knowledgeGrid = root.querySelector("#faq .knowledge-grid");
    if (knowledgeGrid) {
      const spellbook = knowledgeGrid.querySelector(".spellbook-stage");
      const faqItems = knowledgeGrid.querySelectorAll(".faq-item");

      observeOnce(
        knowledgeGrid,
        () => {
          if (spellbook) {
            utils.set(spellbook, {
              opacity: 0,
              translateY: 40,
              scale: 0.92,
              rotate: -1.5,
            });
          }
          if (faqItems.length > 0) {
            utils.set(faqItems, { opacity: 0, translateX: 26, translateY: 12 });
          }
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (spellbook) {
            tl.add(spellbook, {
              opacity: [0, 1],
              translateY: [40, 0],
              scale: [0.92, 1],
              rotate: [-1.5, 0],
              duration: dur(900),
            });
          }
          if (faqItems.length > 0) {
            tl.add(
              faqItems,
              {
                opacity: [0, 1],
                translateX: [26, 0],
                translateY: [12, 0],
                duration: dur(700),
                delay: stagger(85),
              },
              "-=620",
            );
          }
        },
        0.08,
      );
    }

    // Sponsors & Registration opposed portal reveal
    const sponsorsGrid = root.querySelector(".sponsors-grid");
    if (sponsorsGrid) {
      const sponsorsPanel = sponsorsGrid.querySelector(".sponsors-panel");
      const regCard = sponsorsGrid.querySelector(".registration-card");

      observeOnce(
        sponsorsGrid,
        () => {
          if (sponsorsPanel) {
            utils.set(sponsorsPanel, {
              opacity: 0,
              translateX: -34,
              scale: 0.97,
            });
          }
          if (regCard) {
            utils.set(regCard, {
              opacity: 0,
              translateX: 34,
              scale: 0.97,
            });
          }
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (sponsorsPanel) {
            tl.add(sponsorsPanel, {
              opacity: [0, 1],
              translateX: [-34, 0],
              scale: [0.97, 1],
              duration: dur(860),
            });
          }
          if (regCard) {
            tl.add(
              regCard,
              {
                opacity: [0, 1],
                translateX: [34, 0],
                scale: [0.97, 1],
                duration: dur(860),
              },
              "-=680",
            );
          }
        },
      );
    }

    // Great Hall Archives Footer finale
    const footerInner = root.querySelector(".archives-inner");
    if (footerInner) {
      const topRule = footerInner.querySelector(".archives-top-rule");
      const wings = footerInner.querySelectorAll(".archives-ornament-wing");
      const diamond = footerInner.querySelector(".archives-ornament-diamond");
      const header = footerInner.querySelector(".archives-header");
      const columns = footerInner.querySelectorAll(".archives-col");
      const bottom = footerInner.querySelector(".archives-bottom");

      observeOnce(
        footerInner,
        () => {
          if (topRule) utils.set(topRule, { scaleX: 0, opacity: 0 });
          if (wings.length > 0) utils.set(wings, { scaleX: 0 });
          if (diamond) utils.set(diamond, { scale: 0, opacity: 0 });
          if (header) utils.set(header, { opacity: 0, translateY: 24 });
          if (columns.length > 0) {
            utils.set(columns, { opacity: 0, translateY: 32 });
          }
          if (bottom) utils.set(bottom, { opacity: 0, translateY: 16 });
        },
        () => {
          const tl = createTimeline({ defaults: { ease } });
          if (topRule) {
            tl.add(topRule, {
              scaleX: [0, 1],
              opacity: [0, 1],
              duration: dur(820),
            });
          }
          if (wings.length > 0) {
            tl.add(wings, { scaleX: [0, 1], duration: dur(640) }, "-=580");
          }
          if (diamond) {
            tl.add(
              diamond,
              { scale: [0, 1], opacity: [0, 1], duration: dur(520) },
              "-=540",
            );
          }
          if (header) {
            tl.add(
              header,
              { opacity: [0, 1], translateY: [24, 0], duration: dur(780) },
              "-=460",
            );
          }
          if (columns.length > 0) {
            tl.add(
              columns,
              {
                opacity: [0, 1],
                translateY: [32, 0],
                duration: dur(780),
                delay: stagger(105),
              },
              "-=540",
            );
          }
          if (bottom) {
            tl.add(
              bottom,
              { opacity: [0, 1], translateY: [16, 0], duration: dur(680) },
              "-=440",
            );
          }
        },
        0.06,
      );
    }

    return () => {
      removeArrivalListener?.();
      for (const io of observers) io.disconnect();
    };
  });

  return () => scope.revert();
}
