import {
  ACESFilmicToneMapping,
  CatmullRomCurve3,
  Euler,
  MathUtils,
  OrthographicCamera,
  Quaternion,
  Scene,
  Vector3,
  WebGLRenderer,
} from "three";
import { createSnowyOwl, lightSnowyOwl } from "./snowy-owl";

function positionPerch(perch: HTMLElement) {
  const rect = perch.getBoundingClientRect();
  const marker = perch.querySelector(".arrival-baseline");
  const baseline =
    (marker?.getBoundingClientRect().top ?? rect.bottom) - rect.top;
  const { fontFamily, fontSize } = getComputedStyle(perch);
  const size = Number.parseFloat(fontSize);
  const scan = document.createElement("canvas");
  scan.width = Math.ceil(rect.width) + 8;
  scan.height = Math.ceil(size * 2);
  const context = scan.getContext("2d", { willReadFrequently: true });
  let x = rect.width / 2;
  let y = baseline - size * 0.6;
  if (context) {
    context.font = `${fontSize} ${fontFamily}`;
    context.fillText("a", 4, size);
    const { data } = context.getImageData(0, 0, scan.width, scan.height);
    // Find the first stroke wide enough to support both feet. Using the
    // glyph's highest pixel alone tends to land the owl on a pointed serif.
    const footing = Math.max(5, Math.round(size * 0.11));
    search: for (let row = 0; row < size; row++) {
      let opaque = 0;
      for (let col = 4; col < scan.width; col++) {
        opaque = data[(row * scan.width + col) * 4 + 3] > 160 ? opaque + 1 : 0;
        if (opaque < footing) continue;
        x = col - 4 - (opaque - 1) / 2;
        y = baseline + row - size;
        break search;
      }
    }
  }
  const height = Math.min(size * 0.68, window.innerHeight * 0.115, 86);
  perch.style.setProperty("--owl-perch-x", `${x}px`);
  perch.style.setProperty("--owl-perch-y", `${y}px`);
  perch.style.setProperty("--owl-perch-height", `${height}px`);
  return { x: rect.left + x, y: rect.top + y, height };
}

export async function createFlight(
  canvas: HTMLCanvasElement,
  perch: HTMLElement,
) {
  const { fontSize, fontFamily } = getComputedStyle(perch);
  await document.fonts.load(`${fontSize} ${fontFamily}`, "a").catch(() => []);
  positionPerch(perch);
  const scene = new Scene();
  // Render only around the bird. The composited canvas follows a projected
  // flight path, so WebGL never has to paint a viewport-sized buffer.
  const tileSpan = 4.1;
  const tileCenterY = tileSpan * 0.18; // The CSS origin is 68% down the tile.
  const camera = new OrthographicCamera(
    -tileSpan / 2,
    tileSpan / 2,
    tileCenterY + tileSpan / 2,
    tileCenterY - tileSpan / 2,
    0.1,
    40,
  );
  camera.position.z = 12;
  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  const tileSize = canvas.clientWidth;
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.25));
  renderer.setSize(tileSize, tileSize, false);
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 0.94;
  lightSnowyOwl(scene);
  const owl = createSnowyOwl();
  scene.add(owl.root);
  const point = new Vector3();
  const heading = new Vector3();
  const ahead = new Vector3();
  const flightPose = new Euler(0, 0, 0, "YXZ");
  const settledPose = new Quaternion().setFromEuler(new Euler(0, 0.13, 0));
  const distance = 850;
  let path: CatmullRomCurve3 | undefined;
  let width = 0;
  let height = 0;
  let perchScale = 1;
  let progress = 0;

  function draw(value: number) {
    progress = value;
    if (!path) return;
    const t = MathUtils.clamp(value / 100, 0, 1);
    const approach = MathUtils.smootherstep(t, 0.77, 0.97);
    const fold = MathUtils.smootherstep(t, 0.88, 1);
    const travel = Math.min(t / 0.975, 1);
    path.getPoint(travel, point);
    path.getTangent(travel, heading);
    path.getTangent(Math.min(1, travel + 0.055), ahead);

    const turn = heading.x * ahead.y - heading.y * ahead.x;
    flightPose.set(
      -MathUtils.clamp(heading.y * 0.55, -0.36, 0.36),
      Math.atan2(heading.x, Math.max(0.28, heading.z + 0.45)),
      MathUtils.clamp(turn * 1.7, -0.61, 0.61),
    );
    owl.root.quaternion.setFromEuler(flightPose).slerp(settledPose, approach);
    owl.pose(t * 9.2, approach, fold);

    const projection = distance / (distance - point.z);
    const x = width / 2 + point.x * projection;
    const y = height / 2 - point.y * projection;
    const flightScale = Math.min(width * 0.42, height * 0.37, 280) / 3.12;
    const scale =
      (tileSpan / tileSize) *
      MathUtils.lerp(flightScale * projection, perchScale, approach);
    canvas.style.transform = `translate3d(${x - tileSize * 0.5}px, ${y - tileSize * 0.68}px, 0) scale(${scale})`;
    renderer.render(scene, camera);
  }

  function resize() {
    const bounds = canvas.parentElement?.getBoundingClientRect();
    if (!bounds?.width || !bounds.height) return;
    ({ width, height } = bounds);
    const anchor = positionPerch(perch);
    perchScale = anchor.height / 1.27;
    const x = anchor.x - bounds.left;
    const y = anchor.y - bounds.top;
    const world = (screenX: number, screenY: number, depth: number) =>
      new Vector3(
        (screenX - width / 2) * (1 - depth),
        (height / 2 - screenY) * (1 - depth),
        depth * distance,
      );

    // The previous loader's left entrance, broad pass and bank back toward
    // the wordmark, with the last point at the snowy owl's talon contact.
    path = new CatmullRomCurve3([
      world(-width * 0.18, height * 0.24, -0.45),
      world(width * 0.24, height * 0.31, -0.32),
      world(width * 0.81, height * 0.24, -0.12),
      world(width * 0.76, height * 0.66, 0.29),
      world(width * 0.31, height * 0.58, 0.18),
      world(x - width * 0.1, y - height * 0.16, 0.08),
      world(x, y, 0),
    ]);
    draw(progress);
  }

  try {
    resize();
    window.addEventListener("resize", resize);
    return {
      draw,
      dispose() {
        window.removeEventListener("resize", resize);
        owl.dispose();
        renderer.dispose();
      },
    };
  } catch (error) {
    owl.dispose();
    renderer.dispose();
    throw error;
  }
}
