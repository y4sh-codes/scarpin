import gsap from "gsap";
import { guideSpark } from "./story-spark";
import { traceTimeline } from "./timeline-trail";

function camera(trigger: string) {
  return passage(trigger, "top top", "bottom bottom");
}

function passage(trigger: string, start = "top bottom", end = "bottom top") {
  return gsap.timeline({
    defaults: { ease: "none" },
    scrollTrigger: {
      trigger,
      start,
      end,
      scrub: true,
      invalidateOnRefresh: true,
    },
  });
}

// Scrub the 16 poses rendered from the intro eagle's Fly clip. A stationary
// page does no work, and scrolling backwards rewinds the delivery.
function deliverLetters(root: HTMLElement) {
  const wings = root.querySelector<HTMLElement>(".eagle-flight");
  const grid = root.querySelector<HTMLElement>(".reward-grid");
  if (!wings || !grid) return;
  const cycle = { frame: 0 };
  const destination = () => grid.offsetWidth * 0.5;
  const from = () => -grid.getBoundingClientRect().left - wings.offsetWidth;
  const to = () =>
    window.innerWidth - grid.getBoundingClientRect().left + wings.offsetWidth;
  passage(".reward-grid", "top 116%", "top 20%")
    .set(".eagle-delivery", { autoAlpha: 1, xPercent: -30, yPercent: -82 }, 0)
    .fromTo(
      ".eagle-delivery",
      { x: from, rotation: 9, scale: 0.58, y: -65 },
      {
        x: destination,
        rotation: -2,
        scale: 1,
        y: 15,
        duration: 0.59,
        ease: "power1.out",
      },
      0,
    )
    .to(
      ".eagle-delivery",
      {
        x: to,
        y: -145,
        rotation: -24,
        scale: 0.7,
        duration: 0.41,
        ease: "power1.in",
      },
      0.59,
    )
    .to(
      cycle,
      {
        frame: 48,
        duration: 1,
        onUpdate() {
          const pose = Math.floor(cycle.frame) % 16;
          wings.style.backgroundPosition = `${((pose % 4) * 100) / 3}% ${(Math.floor(pose / 4) * 100) / 3}%`;
        },
      },
      0,
    )
    .fromTo(
      ".eagle-letter",
      { rotation: 15 },
      { rotation: -15, duration: 0.26, repeat: 1, yoyo: true },
      0,
    )
    .to(
      ".eagle-letter",
      {
        yPercent: 100,
        rotation: 14,
        scale: 1.3,
        opacity: 0,
        duration: 0.12,
        ease: "power1.in",
      },
      0.54,
    );

  gsap.utils.toArray<HTMLElement>(".reward-card", root).forEach((card, i) => {
    gsap.from(card, {
      y: 56,
      rotation: (i - 1) * -8,
      scale: 0.82,
      ease: "power1.out",
      scrollTrigger: {
        trigger: card,
        start: "top 88%",
        end: "top 50%",
        scrub: true,
      },
    });
  });
}

function enchantChapters(root: HTMLElement, full: boolean) {
  const chamber = passage(
    ".hall-section",
    full ? "top top" : "top bottom",
    full ? "bottom bottom" : "top -42%",
  );
  chamber
    .fromTo(
      ".hall-candles span",
      {
        yPercent: (i) => 180 + (i % 4) * 48,
        scale: 0.4,
        opacity: 0,
      },
      {
        yPercent: 0,
        scale: 1,
        opacity: 1,
        stagger: { amount: 0.1, from: "center" },
        duration: 0.25,
        ease: "power2.out",
      },
      full ? 0.09 : 0.45,
    )
    .to(
      ".hall-candles span",
      {
        yPercent: (i) => -(110 + (i % 5) * 42),
        xPercent: (i) => (i < 7 ? -48 : 48),
        duration: 0.54,
      },
      0.46,
    );
  if (!full) {
    passage(".hall-section", "top 65%", "top -10%").from(
      ".hall-book-art--spellbook",
      { scale: 0.68, rotation: -12, y: 60, ease: "power2.out" },
    );
  }

  // Keep the catalogue and its controls in normal document flow.
  passage(".discipline-stage", "top 92%", "top 20%")
    .from(
      ".sorting-hat",
      { rotation: 24, scale: 0.48, y: 80, duration: 0.7, ease: "power2.out" },
      0,
    )
    .to(".sorting-hat", { rotation: -9, duration: 0.3 }, 0.7)
    .from(
      ".gallery-pennant .track-banner-art",
      {
        scaleY: 0.18,
        transformOrigin: "top center",
        duration: 0.58,
        ease: "power2.out",
      },
      0.4,
    );
  deliverLetters(root);

  passage(".spellbook-stage", "top bottom", "bottom top")
    .fromTo(
      ".winged-key",
      { xPercent: 170, yPercent: -55, scale: 0.45, rotation: -34 },
      {
        xPercent: 0,
        yPercent: 0,
        scale: 1,
        rotation: 18,
        duration: 0.46,
        ease: "sine.inOut",
      },
      0,
    )
    .to(
      ".winged-key",
      { xPercent: 63, yPercent: 52, scale: 0.55, rotation: 75, duration: 0.23 },
      0.46,
    )
    .to(
      ".winged-key",
      {
        xPercent: 230,
        yPercent: -90,
        opacity: 0,
        rotation: 20,
        duration: 0.31,
      },
      0.69,
    )
    .fromTo(
      ".spellbook-glow",
      { scale: 0.66, opacity: 0.3 },
      { scale: 1.1, opacity: 1, duration: 0.31 },
      0.38,
    );
  passage(".sponsors-band").from(".castle-return", { scale: 1.32 });
}

export function stageChapters(root: HTMLElement, full: boolean) {
  camera(".hero-section")
    .to(".bridge-view", { scale: 1.14, duration: 0.4 })
    .to(".bridge-view", {
      scale: full ? 2.2 : 1.62,
      duration: 0.6,
      ease: "power1.in",
    })
    .to(
      ".bridge-weather--valley",
      { xPercent: 12, opacity: 0.7, duration: 1 },
      0,
    );

  traceTimeline(root, full);
  if (full) {
    camera(".hall-section")
      .from(".hall-chamber-base", { scale: 1.16, duration: 0.4 }, 0)
      .from(
        ".hall-book-art--spellbook",
        { scale: 0.42, rotation: -12, duration: 0.17, ease: "power2.out" },
        0.2,
      )
      .to(
        ".hall-book-art--spellbook",
        {
          x: () => window.innerWidth * 0.245,
          duration: 0.15,
          ease: "power2.inOut",
        },
        0.39,
      )
      .from(".hall-scrim-right", { opacity: 0, duration: 0.12 }, 0.4)
      .to(
        ".hall-chamber-base",
        {
          scale: 1.35,
          transformOrigin: "50% 34%",
          duration: 0.25,
          ease: "power1.in",
        },
        0.75,
      );

    // Leave a resting interval at each stop so the descriptions stay still.
    const journey = camera(".timeline-section");
    const count = root.querySelectorAll(".timeline-item").length;
    for (let i = 1; i < count; i++) {
      const start = (i - 0.8) / (count - 1);
      const duration = 0.6 / (count - 1);
      journey.to(
        ".timeline-list",
        { xPercent: (-100 * i) / count, duration, ease: "power1.inOut" },
        start,
      );
    }
    journey.to(
      ".timeline-illustration svg",
      { rotation: 72, transformOrigin: "center", duration: 1 },
      0,
    );
  }

  gsap.from(".track-slot", {
    x: 32,
    opacity: 0,
    stagger: 0.055,
    duration: 0.5,
    ease: "power2.out",
    scrollTrigger: { trigger: ".track-grid", start: "top 90%", once: true },
  });
  enchantChapters(root, full);
  return guideSpark(root);
}
