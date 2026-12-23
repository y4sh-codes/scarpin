import { ScrollTrigger } from "gsap/ScrollTrigger";

// Both the drawn stroke and the wand tip use the SVG's arc length. Keep the
// curve in CSS pixels so the ornaments stay circular at every aspect ratio.
export function traceTimeline(root: HTMLElement, horizontal: boolean) {
  const trail = root.querySelector<HTMLElement>(".timeline-trail");
  const path = trail?.querySelector<SVGPathElement>(".enchanted-path");
  const tip = trail?.querySelector<HTMLElement>(".timeline-tip");
  if (!trail || !path || !tip) return;
  const points = Array.from(trail.querySelectorAll("i"));
  const items = Array.from(
    root.querySelectorAll<HTMLElement>(".timeline-item"),
  );
  let length = 0;
  let stops: number[] = [];

  function measure() {
    if (!trail || !path) return;
    const width = trail.offsetWidth;
    const height = trail.offsetHeight;
    const nodes = points.map((point, i) => {
      const offset = i % 2 ? 0.12 : 0.88;
      const item = items[i];
      const x = horizontal ? (width * i) / (points.length - 1) : width * offset;
      const y = horizontal
        ? height * offset
        : item.offsetTop + item.offsetHeight / 2;
      point.style.transform = `translate(${x}px,${y}px) rotate(45deg)`;
      return { x, y };
    });
    stops = nodes.map(({ x, y }) => (horizontal ? x : y));
    if (!horizontal) {
      nodes.unshift({ x: width / 2, y: 0 });
      nodes.push({ x: width / 2, y: height });
    }
    let d = `M${nodes[0].x} ${nodes[0].y}`;
    for (let i = 1; i < nodes.length; i++) {
      const a = nodes[i - 1];
      const b = nodes[i];
      const x = (a.x + b.x) / 2;
      const y = (a.y + b.y) / 2;
      d += horizontal
        ? ` C${x} ${a.y} ${x} ${b.y} ${b.x} ${b.y}`
        : ` C${a.x} ${y} ${b.x} ${y} ${b.x} ${b.y}`;
    }
    for (const line of trail.querySelectorAll("path"))
      line.setAttribute("d", d);
    length = path.getTotalLength();
  }

  function draw({ progress }: ScrollTrigger) {
    if (!path || !tip || !length) return;
    const { x, y } = path.getPointAtLength(length * progress);
    path.style.strokeDashoffset = String(1 - progress);
    tip.style.transform = `translate3d(${x}px,${y}px,0) rotate(${horizontal ? -66 + 15 * Math.sin(progress * 4 * Math.PI) : -123}deg)`;
    points.forEach((point, i) => {
      point.classList.toggle("is-lit", (horizontal ? x : y) >= stops[i] - 1);
    });
  }

  ScrollTrigger.create({
    trigger: horizontal ? ".timeline-section" : ".timeline-list",
    start: horizontal ? "top top" : "top center",
    end: horizontal ? "bottom bottom" : "bottom center",
    onRefresh(self) {
      measure();
      draw(self);
    },
    onUpdate: draw,
  });
}
