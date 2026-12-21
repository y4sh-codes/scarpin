import {
  ACESFilmicToneMapping,
  AnimationMixer,
  Box3,
  CatmullRomCurve3,
  DirectionalLight,
  Euler,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  PerspectiveCamera,
  Quaternion,
  Scene,
  SkinnedMesh,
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
  const key = "innofusion.eagle-entrance";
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
  const materials = new Set<MeshStandardMaterial>();
  const textures = new Set<Texture>();
  let mixer: AnimationMixer | undefined;
  const release = () => {
    mixer?.stopAllAction();
    for (const texture of textures) texture.dispose();
    for (const material of materials) material.dispose();
    for (const geometry of geometries) geometry.dispose();
    renderer.dispose();
  };

  try {
    const [gltf] = await Promise.all([
      new GLTFLoader().loadAsync("/innofusion/loader/bald-eagle.glb"),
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

    const bird = new Group();
    bird.add(gltf.scene);
    scene.add(bird);
    gltf.scene.traverse((object) => {
      if (!(object instanceof Mesh)) return;
      geometries.add(object.geometry);
      for (const material of [object.material].flat()) {
        if (!(material instanceof MeshStandardMaterial)) continue;
        materials.add(material);
        for (const value of Object.values(material)) {
          if (value instanceof Texture) textures.add(value);
        }
        material.color.set(0xc29aff);
        material.emissive.set(0x451198);
        material.emissiveIntensity = 0.22;
      }
    });
    const animation = new AnimationMixer(gltf.scene);
    mixer = animation;
    const flyClip = gltf.animations.find((clip) => clip.name === "Fly");
    const glideClip = gltf.animations.find((clip) => clip.name === "Glide");
    const idleClip = gltf.animations.find((clip) => clip.name === "Idle");
    if (!flyClip || !glideClip || !idleClip) {
      throw new Error("Missing eagle animation");
    }

    const fly = animation.clipAction(flyClip).setEffectiveWeight(0).play();
    const glide = animation.clipAction(glideClip).setEffectiveWeight(0).play();
    const idle = animation.clipAction(idleClip).play();
    animation.update(0);
    function poseBounds() {
      gltf.scene.updateMatrixWorld(true);
      gltf.scene.traverse((object) => {
        if (object instanceof SkinnedMesh) object.skeleton.update();
      });
      return new Box3().setFromObject(gltf.scene, true);
    }

    const idleBounds = poseBounds();
    const ground = idleBounds.min.y;
    const standingHeight = idleBounds.max.y - ground;
    idle.setEffectiveWeight(0);
    glide.setEffectiveWeight(1);
    animation.update(0);
    const wingspan = poseBounds().getSize(new Vector3()).x;

    const entrance = chooseEntrance();
    let width = 0;
    let height = 0;
    let progress = 0;
    let route = new CatmullRomCurve3([]);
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
      const coast =
        MathUtils.smootherstep(t, 0.37, 0.47) *
        (1 - MathUtils.smootherstep(t, 0.59, 0.72));
      fly.setEffectiveWeight((1 - touchdown) * (1 - coast));
      glide.setEffectiveWeight((1 - touchdown) * coast);
      idle.setEffectiveWeight(touchdown);
      fly.time = (t * 4.8) % fly.getClip().duration;
      glide.time = t * glide.getClip().duration;
      idle.time = 0;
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
      const perchHeight = Math.min(width * 0.2, height * 0.15, 118);
      const scale = MathUtils.lerp(
        flightSpan / wingspan,
        perchHeight / standingHeight,
        touchdown,
      );
      bird.scale.setScalar(scale);
      bird.position.copy(point);
      bird.position.y -= ground * scale;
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
      const anchorY = baseline - glyph.actualBoundingBoxAscent + 3;
      const toWorld = (x: number, y: number, z: number) => {
        const depth = z * distance;
        const projection = (distance - depth) / distance;
        return new Vector3(
          (x - width / 2) * projection,
          (height / 2 - y) * projection,
          depth,
        );
      };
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
        animation.uncacheRoot(gltf.scene);
        release();
      },
    };
  } catch (error) {
    release();
    throw error;
  }
}
