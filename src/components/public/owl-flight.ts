import {
  ACESFilmicToneMapping,
  AnimationMixer,
  Box3,
  CatmullRomCurve3,
  DirectionalLight,
  DoubleSide,
  Euler,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  Texture,
  Vector3,
  WebGLRenderer,
} from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const entrances = [
  { x: -0.18, y: 0.24, depth: -0.45, side: 1 },
  { x: 1.18, y: 0.69, depth: 0.18, side: -1 },
  { x: 0.32, y: 1.23, depth: 0.21, side: -1 },
  { x: 0.77, y: -0.21, depth: -0.33, side: 1 },
];

function chooseEntrance() {
  const key = "innofusion.owl-entrance";
  let previous = -1;
  try {
    const value = sessionStorage.getItem(key);
    if (value !== null) previous = Number(value);
  } catch {
    // The flight can still run when browser storage is blocked.
  }
  const choices = entrances.filter((_, index) => index !== previous);
  const entrance = choices[Math.floor(Math.random() * choices.length)];
  try {
    sessionStorage.setItem(key, String(entrances.indexOf(entrance)));
  } catch {
    // Leave the chosen path in memory for this visit.
  }
  return entrance;
}

export async function createFlight(
  canvas: HTMLCanvasElement,
  perch: HTMLElement,
) {
  const measure = document.createElement("canvas").getContext("2d");
  if (!measure) throw new Error("Canvas unavailable");

  const renderer = new WebGLRenderer({
    canvas,
    alpha: true,
    antialias: true,
    powerPreference: "low-power",
  });
  renderer.setPixelRatio(Math.min(devicePixelRatio, 1.5));
  renderer.toneMapping = ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.22;
  const geometries = new Set<Mesh["geometry"]>();
  const flightMaterials = new Set<MeshStandardMaterial>();
  const perchMaterials = new Set<MeshStandardMaterial>();
  const textures = new Set<Texture>();
  let mixer: AnimationMixer | undefined;
  const release = () => {
    mixer?.stopAllAction();
    for (const texture of textures) texture.dispose();
    for (const material of flightMaterials) material.dispose();
    for (const material of perchMaterials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
    renderer.dispose();
  };

  try {
    const loader = new GLTFLoader();
    const [flyGltf, perchGltf] = await Promise.all([
      loader.loadAsync("/innofusion/loader/flying-owl.glb"),
      loader.loadAsync("/innofusion/loader/barn-owl.glb"),
      document.fonts.load('138px "Harry P"'),
    ]);
    const scene = new Scene();
    const distance = 850;
    const camera = new PerspectiveCamera(38, 1, 1, 2300);
    camera.position.z = distance;
    scene.add(new HemisphereLight(0xe0b8ff, 0x3c1a77, 1.85));
    const key = new DirectionalLight(0xdec6ff, 3.15);
    key.position.set(-240, 500, 360);
    scene.add(key);
    const rim = new DirectionalLight(0xa065ff, 4.4);
    rim.position.set(190, 100, -420);
    scene.add(rim);
    const fill = new DirectionalLight(0x8fb8ff, 1.1);
    fill.position.set(240, -60, 220);
    scene.add(fill);

    const collect = (root: Group, materials: Set<MeshStandardMaterial>) => {
      root.traverse((object) => {
        if (!(object instanceof Mesh)) return;
        object.frustumCulled = false;
        geometries.add(object.geometry);
        object.geometry.computeVertexNormals();
        for (const material of [object.material].flat()) {
          if (!(material instanceof MeshStandardMaterial)) continue;
          materials.add(material);
          for (const value of Object.values(material)) {
            if (value instanceof Texture) textures.add(value);
          }
          material.side = DoubleSide;
          material.flatShading = false;
          material.transparent = true;
          material.emissive.set(0x451198);
          material.emissiveIntensity = 0.14;
        }
      });
    };

    const bird = new Group();
    bird.add(flyGltf.scene);
    scene.add(bird);
    collect(flyGltf.scene, flightMaterials);

    const perched = new Group();
    perched.add(perchGltf.scene);
    perched.visible = false;
    scene.add(perched);
    collect(perchGltf.scene, perchMaterials);

    const animation = new AnimationMixer(flyGltf.scene);
    mixer = animation;
    const flapClip =
      flyGltf.animations.find((clip) => clip.name === "owl_flyA") ??
      flyGltf.animations[0];
    if (!flapClip) throw new Error("Missing owl animation");
    const flap = animation.clipAction(flapClip).play();

    // The owl's shape lives entirely in morph targets, so measure the flap
    // envelope instead of the collapsed base mesh.
    const flightBounds = new Box3();
    for (const phase of [0, 0.25, 0.5, 0.75]) {
      flap.time = flapClip.duration * phase;
      animation.update(0);
      flyGltf.scene.updateMatrixWorld(true);
      flightBounds.union(new Box3().setFromObject(flyGltf.scene, true));
    }
    const ground = flightBounds.min.y;
    const wingspan = flightBounds.getSize(new Vector3()).x;

    perchGltf.scene.updateMatrixWorld(true);
    const perchBounds = new Box3().setFromObject(perchGltf.scene, true);
    const perchGround = perchBounds.min.y;
    const perchStanding = perchBounds.max.y - perchGround;

    const entrance = chooseEntrance();
    let width = 0;
    let height = 0;
    let progress = 0;
    let route = new CatmullRomCurve3([]);
    const perchWorld = new Vector3();
    const point = new Vector3();
    const heading = new Vector3();
    const ahead = new Vector3();
    const orientation = new Quaternion();
    const bankedPose = new Euler(0, 0, 0, "YXZ");
    const finalPose = new Quaternion().setFromEuler(new Euler(0, 0.42, 0));

    function draw(value: number) {
      progress = value;
      const t = MathUtils.clamp(value / 100, 0, 1);
      const touchdown = MathUtils.smootherstep(t, 0.77, 1);
      const landed = MathUtils.smootherstep(t, 0.9, 0.97);

      // Flap through the flight, then settle into the wings-down pose.
      const phase = MathUtils.lerp((t * 9.2) % 1, 0.5, touchdown);
      flap.time = phase * flapClip.duration;
      animation.update(0);

      route.getPoint(t, point);
      route.getTangent(t, heading);
      route.getTangent(Math.min(t + 0.055, 1), ahead);
      const turn = heading.x * ahead.y - heading.y * ahead.x;
      bankedPose.set(
        -MathUtils.clamp(heading.y * 0.65, -0.6, 0.6),
        Math.atan2(heading.x, Math.max(0.28, heading.z + 0.45)),
        MathUtils.clamp(turn * 1.85, -0.68, 0.68),
      );
      orientation.setFromEuler(bankedPose);
      bird.quaternion.copy(orientation).slerp(finalPose, touchdown);

      const flightSpan = Math.min(width * 0.42, height * 0.37, 280);
      const scale = MathUtils.lerp(flightSpan / wingspan, 1, touchdown);
      // Cross-fade at a shared anchor while the last wing beat settles.
      point.lerp(perchWorld, landed);
      bird.scale.setScalar(scale);
      bird.position.copy(point);
      bird.position.y -= ground * scale;
      bird.visible = landed < 1;
      for (const material of flightMaterials) material.opacity = 1 - landed;

      const perchHeight = Math.min(width * 0.14, height * 0.1, 82);
      const perchScale = perchHeight / perchStanding;
      perched.visible = landed > 0;
      for (const material of perchMaterials) material.opacity = landed;
      perched.scale.setScalar(perchScale);
      perched.position.copy(point);
      perched.position.y -=
        perchGround * perchScale - Math.sin(t * Math.PI * 14) * 1.4 * landed;
      perched.rotation.y = -0.18;

      renderer.render(scene, camera);
    }

    function resize() {
      width = canvas.clientWidth;
      height = canvas.clientHeight;
      if (!width || !height) return;
      renderer.setSize(width, height, false);
      camera.aspect = width / height;
      camera.fov = MathUtils.radToDeg(2 * Math.atan(height / (2 * distance)));
      camera.updateProjectionMatrix();

      const rect = perch.getBoundingClientRect();
      const style = getComputedStyle(perch);
      if (!measure) return;
      measure.font = `${style.fontSize} ${style.fontFamily}`;
      const baseline =
        perch.querySelector("i")?.getBoundingClientRect().top ?? rect.bottom;
      const glyph = measure.measureText("a");
      const anchorX = rect.left + glyph.actualBoundingBoxRight * 0.52;
      const anchorY = baseline - glyph.actualBoundingBoxAscent + 4;
      const toWorld = (x: number, y: number, z: number) => {
        const depth = z * distance;
        const projection = (distance - depth) / distance;
        return new Vector3(
          (x - width / 2) * projection,
          (height / 2 - y) * projection,
          depth,
        );
      };
      perchWorld.copy(toWorld(anchorX, anchorY, 0));
      const side = entrance.side;
      route = new CatmullRomCurve3([
        toWorld(entrance.x * width, entrance.y * height, entrance.depth),
        toWorld((0.5 - side * 0.26) * width, height * 0.31, -0.32),
        toWorld((0.5 + side * 0.31) * width, height * 0.24, -0.12),
        toWorld((0.5 + side * 0.26) * width, height * 0.66, 0.29),
        toWorld((0.5 - side * 0.19) * width, height * 0.58, 0.18),
        toWorld(anchorX - side * width * 0.1, anchorY - height * 0.16, 0.08),
        toWorld(anchorX, anchorY, 0),
      ]);
      draw(progress);
    }

    resize();
    window.addEventListener("resize", resize);
    return {
      draw,
      dispose() {
        window.removeEventListener("resize", resize);
        animation.uncacheRoot(flyGltf.scene);
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
