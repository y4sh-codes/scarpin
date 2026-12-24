import { ScrollTrigger } from "gsap/ScrollTrigger";
import { isLowEndDevice } from "@/lib/motionTokens";

type Cue = [scroll: number, x: number, y: number, light: number];

// Measure once per refresh. Coordinates are relative to the viewport, so the
// flight can cross the seam between two independently sticky scenes.
function flightPath(root: HTMLElement) {
  const element = (selector: string) => {
    const node = root.querySelector<HTMLElement>(selector);
    if (!node) throw new Error(`Missing story section ${selector}`);
    return node;
  };
  const top = (node: HTMLElement) =>
    node.getBoundingClientRect().top + window.scrollY;
  const w = document.documentElement.clientWidth;
  const h = window.innerHeight;
  const compact = matchMedia("(max-width: 760px)").matches;
  const home = element("#home");
  const hero = top(home) + home.offsetHeight - h;
  const hall = element(".hall-section");
  const hallStart = top(hall);
  const hallSpan = hall.offsetHeight - h;
  const cues: Cue[] = [];
  const fly = (at: number, x: number, y: number, light = 1) =>
    cues.push([at, x * w, y * h, light]);

  const full = !compact && !matchMedia("(max-height: 680px)").matches;
  const landing = full ? hallStart + hallSpan * 0.35 : hero;
  fly(0, 0.57, compact ? 0.38 : 0.64, compact ? 0 : 0.6);
  fly(hero * 0.13, 0.62, compact ? 0.35 : 0.54);
  fly(hero * 0.29, 0.47, 0.28);
  fly(hero * 0.41, 0.39, 0.4, 0.76);
  fly(hero * 0.6, 0.53, 0.56);
  fly(hero * 0.76, 0.57, 0.64);
  fly(hero * 0.9, 0.52, 0.45);
  fly(landing, 0.5, full ? 0.49 : 0.28, 1.25);
  if (full) {
    fly(hallStart + hallSpan * 0.43, 0.58, 0.38);
    fly(hallStart + hallSpan * 0.55, 0.78, 0.42);
    fly(hallStart + hallSpan * 0.7, 0.7, 0.54, 0.72);
    fly(hallStart + hallSpan * 0.79, 0.75, 0.39, 0);
  } else {
    fly(landing + h * 0.15, 0.58, 0.39, 0);
  }

  const tracks = element("#tracks");
  const timeline = element("#timeline");
  fly(top(tracks) - h * 0.6, 0.45, 0.82, 0);
  fly(top(tracks), 0.21, 0.52, compact ? 0 : 0.85);
  fly(top(timeline) - h, 0.34, 0.45, 0);
  const grounds = element("#grounds");
  const rig = element(".grounds-scroll-rig").getBoundingClientRect();
  const seam = (rig.left + rig.width / 2) / w;
  const end = top(grounds) + grounds.offsetHeight - h;
  fly(top(grounds) - h * 0.88, 0.52, 0.8, 0);
  fly(top(grounds) - h * 0.34, seam - 0.08, 0.73);
  fly(top(grounds), seam, 0.5);
  fly(top(grounds) + h * 0.11, seam, 0.51, 0);
  fly(end - h * 0.18, seam, 0.5, 0);
  fly(end, seam, 0.44);
  fly(top(element("#faq")) - h * 0.5, 0.045, 0.63);
  const book = element(".spellbook-art");
  const bookX = (book.getBoundingClientRect().left + book.offsetWidth / 2) / w;
  const bookY = top(book) + book.offsetHeight / 2;
  fly(bookY - h * 0.68, bookX - 0.1, 0.68);
  fly(bookY - h * 0.5, bookX + 0.07, 0.44);
  fly(bookY - h * 0.31, bookX, 0.31, 0);
  return {
    cues: cues.sort((a, b) => a[0] - b[0]),
    pickup: hero * 0.76,
    landing,
  };
}

// Interpolate through each cue with a continuous tangent. Sample the tail
// from the same path so it also works on reverse scroll and direct hash jumps.
function spline(a: number, b: number, c: number, d: number, t: number) {
  return (
    b +
    0.5 *
      t *
      (c - a + t * (2 * a - 5 * b + 4 * c - d + t * (3 * (b - c) + d - a)))
  );
}

function sample(path: Cue[], scroll: number, out: Cue) {
  let i = 0;
  while (i < path.length - 2 && path[i + 1][0] < scroll) i++;
  const a = path[Math.max(0, i - 1)];
  const b = path[i];
  const c = path[i + 1];
  const d = path[Math.min(path.length - 1, i + 2)];
  const t = Math.max(
    0,
    Math.min(1, (scroll - b[0]) / Math.max(1, c[0] - b[0])),
  );
  out[1] = spline(a[1], b[1], c[1], d[1], t);
  out[2] = spline(a[2], b[2], c[2], d[2], t);
  out[3] = b[3] + (c[3] - b[3]) * t;
}

export function guideSpark(root: HTMLElement) {
  const canvas = root.querySelector("canvas.story-spark");
  if (!(canvas instanceof HTMLCanvasElement)) return;
  const ctx = canvas.getContext("2d");
  if (!ctx) return;
  const small = isLowEndDevice() || window.innerWidth <= 760;
  const radius = small ? 136 : 240;
  const ratio = small ? 1 : Math.min(1.5, devicePixelRatio);
  canvas.width = canvas.height = radius * 2 * ratio;
  canvas.style.width = canvas.style.height = `${radius * 2}px`;
  ctx.setTransform(ratio, 0, 0, ratio, radius * ratio, radius * ratio);
  ctx.lineCap = "round";
  const glow = ctx.createRadialGradient(0, 0, 0, 0, 0, 52);
  glow.addColorStop(0, "#fff2d1");
  glow.addColorStop(0.14, "#e7c98fc0");
  glow.addColorStop(0.45, "#c2a16e48");
  glow.addColorStop(1, "#c2a16e00");
  const head: Cue = [0, 0, 0, 0];
  const point: Cue = [0, 0, 0, 0];
  const quill = root.querySelector<HTMLElement>(".story-quill");
  let flight: ReturnType<typeof flightPath>;

  function draw() {
    if (!ctx || !(canvas instanceof HTMLCanvasElement) || !flight) return;
    const scroll = window.scrollY;
    const { cues: path, pickup, landing } = flight;
    sample(path, scroll, head);
    if (quill) {
      const t = (scroll - pickup) / (landing - pickup);
      if (t > 0 && t < 1.22) {
        const size = Math.min(1, t * 4, (1.22 - t) * 4.6);
        quill.style.visibility = "visible";
        quill.style.opacity = String(size);
        quill.style.transform = `translate3d(${head[1]}px,${head[2]}px,0) rotate(${-32 + 19 * Math.cos(t * 7)}deg) scale(${0.35 + 0.65 * size})`;
      } else {
        quill.style.visibility = "hidden";
      }
    }
    if (canvas.hidden !== head[3] <= 0) canvas.hidden = head[3] <= 0;
    if (canvas.hidden) return;
    canvas.style.transform = `translate3d(${head[1] - radius}px,${head[2] - radius}px,0)`;
    ctx.clearRect(-radius, -radius, 2 * radius, 2 * radius);
    let x = 0;
    let y = 0;
    let length = 0;
    ctx.fillStyle = "#fff0ca";
    for (let i = 1; i <= 52; i++) {
      if (scroll < i * 2.8) break;
      sample(path, scroll - i * 2.8, point);
      const dx = point[1] - head[1];
      const dy = point[2] - head[2];
      length += Math.hypot(dx - x, dy - y);
      const fade = (1 - i / 53) * (1 - length / radius);
      if (fade <= 0) break;
      ctx.beginPath();
      ctx.moveTo(x, y);
      ctx.lineTo(dx, dy);
      ctx.globalAlpha = fade * head[3] * 0.24;
      ctx.lineWidth = 10 * fade;
      ctx.strokeStyle = "#d7b77d";
      ctx.stroke();
      ctx.globalAlpha = Math.min(1, fade * head[3]);
      ctx.lineWidth = 2.8 * fade;
      ctx.strokeStyle = "#fff2d1";
      ctx.stroke();
      const spread = 4 + 24 * (1 - fade);
      const size = 0.65 + (i % 3) * fade;
      ctx.fillRect(
        dx + Math.sin(i * 27) * spread,
        dy + Math.cos(i * 7) * spread,
        size,
        size,
      );
      x = dx;
      y = dy;
    }
    ctx.globalAlpha = Math.min(1, head[3]);
    ctx.save();
    const scale = (small ? 0.78 : 1) * (0.45 + head[3] * 0.65);
    ctx.scale(scale, scale);
    ctx.fillStyle = glow;
    ctx.fillRect(-52, -52, 104, 104);
    ctx.fillStyle = "#fff2d1";
    ctx.beginPath();
    ctx.moveTo(-19, 0);
    ctx.quadraticCurveTo(0, -1, 0, -14);
    ctx.quadraticCurveTo(1, 0, 19, 0);
    ctx.quadraticCurveTo(0, 1, 0, 14);
    ctx.quadraticCurveTo(-1, 0, -19, 0);
    ctx.fill();
    ctx.restore();
  }

  ScrollTrigger.create({
    start: 0,
    end: "max",
    onRefresh: () => {
      flight = flightPath(root);
      draw();
    },
    onUpdate: draw,
  });
  return () => {
    canvas.hidden = true;
    if (quill) quill.style.visibility = "hidden";
  };
}
