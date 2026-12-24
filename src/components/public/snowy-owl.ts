import {
  BufferGeometry,
  Color,
  DirectionalLight,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  HemisphereLight,
  MathUtils,
  Mesh,
  MeshStandardMaterial,
  type Scene,
  SphereGeometry,
} from "three";
import { mergeGeometries } from "three/addons/utils/BufferGeometryUtils.js";

const TAU = Math.PI * 2;

export function lightSnowyOwl(scene: Scene) {
  scene.add(new HemisphereLight(0xeeeaff, 0x807893, 2.05));
  const key = new DirectionalLight(0xffe9cb, 2.15);
  key.position.set(-3, 5, 5);
  scene.add(key);
  const rim = new DirectionalLight(0xc4d6ff, 2.4);
  rim.position.set(3, 2, -4);
  scene.add(rim);
}

export function createSnowyOwl() {
  const root = new Group();
  const trunk = new Group();
  trunk.position.y = 0.49;
  root.add(trunk);

  const geometries = new Set<BufferGeometry>();
  const materials = new Set<MeshStandardMaterial>();
  const material = (color: number, roughness = 0.86) => {
    const result = new MeshStandardMaterial({ color, roughness });
    materials.add(result);
    return result;
  };
  const cream = material(0xeee8da);
  const white = material(0xf9f6ec);
  const down = material(0xd6d4ce);
  const dark = material(0x342e2d);
  const iris = material(0xd8a52e, 0.46);
  const pupil = material(0x120f14, 0.22);
  const glint = material(0xfff6dc, 0.32);
  const barring = material(0x60524b);
  barring.side = DoubleSide;
  const quills = material(0xffffff);
  quills.side = DoubleSide;
  quills.vertexColors = true;

  const sphere = new SphereGeometry(1, 24, 16);
  geometries.add(sphere);
  function oval(
    parent: Group,
    surface: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) {
    const mesh = new Mesh(sphere, surface);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    parent.add(mesh);
    return mesh;
  }

  // Tapered feathers have a raised shaft, a rounded end, and grey-brown bars.
  function feather(length: number, width: number, bars: number) {
    const positions: number[] = [];
    const colors: number[] = [];
    const indices: number[] = [];
    const pale = new Color(0xf0ebdf);
    const brown = new Color(0x534944);
    const tint = new Color();
    const steps = 36;
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const profile = 0.11 + 0.89 * Math.sin(Math.PI * t ** 1.9) ** 0.7;
      for (const edge of [-1, 0, 1]) {
        positions.push(
          width * edge * profile + Math.sin((t * Math.PI) / 2) * width * 0.22,
          -length * t,
          (1 - Math.abs(edge)) * width * 0.16 +
            Math.sin(t * Math.PI) * width * 0.22,
        );
        const band =
          bars > 0 && t > 0.27 && (t * bars + edge * 0.14) % 1 > 0.74;
        colors.push(
          ...tint
            .copy(pale)
            .lerp(brown, band ? 0.85 : Math.abs(edge) * 0.12)
            .toArray(),
        );
      }
      if (i < steps) {
        const j = i * 3;
        indices.push(j, j + 3, j + 1, j + 1, j + 3, j + 4);
        indices.push(j + 1, j + 4, j + 2, j + 2, j + 4, j + 5);
      }
    }
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(positions, 3));
    geometry.setAttribute("color", new Float32BufferAttribute(colors, 3));
    geometry.setIndex(indices);
    geometry.computeVertexNormals();
    return geometry;
  }

  const primary = feather(0.68, 0.104, 4);
  const secondary = feather(0.53, 0.105, 3);
  const covert = feather(0.34, 0.09, 0);
  function addFeathers(parent: Group, feathers: Mesh[]) {
    const geometry = mergeGeometries(
      feathers.map((piece) => {
        piece.updateMatrix();
        return piece.geometry.clone().applyMatrix4(piece.matrix);
      }),
    );
    geometries.add(geometry);
    parent.add(new Mesh(geometry, quills));
  }

  function wing(side: number) {
    const socket = new Group();
    socket.position.set(side * 0.22, 0.22, -0.065);
    const shoulder = new Group();
    socket.add(shoulder);
    const wrist = new Group();
    wrist.position.set(side * 0.65, 0.025, -0.025);
    shoulder.add(wrist);
    trunk.add(socket);

    const arm: Mesh[] = [];
    const outer: Mesh[] = [];
    for (let i = 0; i < 8; i++) {
      const f = new Mesh(secondary);
      f.position.set(
        side * (0.04 + i * 0.088),
        -0.04 + Math.sin(i * 0.35) * 0.035,
        -i * 0.011,
      );
      f.rotation.set(0.3, side * 0.14, side * (0.12 + i * 0.035));
      f.scale.y = 0.8 + i * 0.038;
      arm.push(f);
      const c = new Mesh(covert);
      c.position.copy(f.position);
      c.position.y += 0.08;
      c.position.z += 0.047;
      c.rotation.z = f.rotation.z;
      arm.push(c);
    }
    for (let i = 0; i < 9; i++) {
      const f = new Mesh(primary);
      f.position.set(side * (0.015 + i * 0.027), 0.015 - i * 0.009, -i * 0.016);
      f.rotation.set(0.22, side * 0.11, side * (0.55 + i * 0.138));
      f.scale.y = 0.81 + Math.sin((i * Math.PI) / 13) * 0.24;
      outer.push(f);
      const c = new Mesh(covert);
      c.position.copy(f.position);
      c.position.z += 0.058;
      c.rotation.copy(f.rotation);
      outer.push(c);
    }
    oval(
      shoulder,
      cream,
      side * 0.28,
      -0.022,
      0,
      0.37,
      0.099,
      0.071,
    ).rotation.z = side * 0.09;
    oval(
      wrist,
      down,
      side * 0.13,
      -0.015,
      -0.034,
      0.219,
      0.069,
      0.054,
    ).rotation.z = -side * 0.14;
    addFeathers(shoulder, arm);
    addFeathers(wrist, outer);
    return { side, socket, shoulder, wrist };
  }
  const wings = [wing(-1), wing(1)];

  const tail = new Group();
  tail.position.set(0, -0.3, -0.16);
  trunk.add(tail);
  addFeathers(
    tail,
    Array.from({ length: 7 }, (_, i) => {
      const f = new Mesh(secondary);
      f.position.set(
        (i - 3) * 0.04,
        i % 2 === 0 ? 0 : -0.016,
        -Math.abs(i - 3) * 0.009,
      );
      f.rotation.z = (i - 3) * 0.096;
      f.scale.set(0.69, 0.7 + (3 - Math.abs(i - 3)) * 0.066, 1);
      return f;
    }),
  );
  primary.dispose();
  secondary.dispose();
  covert.dispose();

  oval(trunk, cream, 0, 0.01, 0, 0.305, 0.455, 0.283);
  oval(trunk, white, 0, 0.045, 0.085, 0.263, 0.39, 0.221);
  const head = new Group();
  head.position.set(0, 0.49, 0.115);
  trunk.add(head);
  oval(trunk, cream, 0, 0.25, 0.045, 0.275, 0.245, 0.25);
  oval(head, cream, 0, 0, 0, 0.313, 0.289, 0.274);
  oval(head, white, 0, -0.02, 0.091, 0.289, 0.23, 0.2);

  // Small chevrons conform to the curved chest and crown instead of floating
  // above the plumage when the owl turns.
  function speckle(
    parent: Group,
    center: [number, number, number],
    radii: [number, number, number],
    rows: number[],
    count: number,
    width: number,
  ) {
    const vertices: number[] = [];
    const [cx, cy, cz] = center;
    const [rx, ry, rz] = radii;
    rows.forEach((v, row) => {
      for (let col = 0; col < count; col++) {
        const u = (col - (count - 1) / 2) * 0.24 + (row % 2) * 0.12;
        const jitter = Math.sin(row * 14 + col * 27);
        const size = width * (0.9 + jitter * 0.35);
        for (const [dx, dy] of [
          [-size, 0],
          [0, -0.019],
          [size, 0.01],
          [size, 0.01],
          [0, -0.038],
          [-size, 0],
        ]) {
          const phi = v + dy + jitter * 0.035;
          const theta = u + dx;
          vertices.push(
            cx + rx * Math.sin(theta) * Math.cos(phi),
            cy + ry * Math.sin(phi),
            cz + (rz + 0.0025) * Math.cos(theta) * Math.cos(phi),
          );
        }
      }
    });
    const geometry = new BufferGeometry();
    geometry.setAttribute("position", new Float32BufferAttribute(vertices, 3));
    geometry.computeVertexNormals();
    geometries.add(geometry);
    parent.add(new Mesh(geometry, barring));
  }
  speckle(
    trunk,
    [0, 0.045, 0.085],
    [0.263, 0.39, 0.221],
    [-0.76, -0.58, -0.39, -0.19, -0.005, 0.18, 0.38],
    10,
    0.09,
  );
  speckle(
    head,
    [0, 0, 0],
    [0.313, 0.289, 0.274],
    [0.84, 1.03, 1.22, 1.36],
    9,
    0.11,
  );

  for (const side of [-1, 1]) {
    const eye = new Group();
    eye.position.set(side * 0.123, 0.026, 0.262);
    eye.rotation.y = side * 0.24;
    head.add(eye);
    oval(eye, down, 0, -0.003, -0.008, 0.086, 0.074, 0.034);
    oval(eye, dark, 0, 0, 0.012, 0.048, 0.041, 0.025);
    oval(eye, iris, 0, 0, 0.029, 0.04, 0.033, 0.016);
    oval(eye, pupil, 0, 0, 0.042, 0.021, 0.02, 0.011);
    oval(eye, glint, -0.01, 0.012, 0.051, 0.008, 0.008, 0.004);
    oval(
      eye,
      white,
      side * 0.013,
      0.049,
      0.009,
      0.066,
      0.015,
      0.031,
    ).rotation.z = side * 0.16;
  }
  oval(head, dark, 0, -0.071, 0.285, 0.031, 0.048, 0.034).rotation.x = -0.35;
  oval(head, white, -0.044, -0.048, 0.272, 0.05, 0.061, 0.035);
  oval(head, white, 0.044, -0.048, 0.272, 0.05, 0.061, 0.035);

  const feet = [-1, 1].map((side) => {
    const foot = new Group();
    foot.position.x = side * 0.12;
    foot.rotation.y = side * 0.07;
    root.add(foot);
    oval(foot, cream, 0, 0.099, -0.025, 0.061, 0.138, 0.063);
    for (let i = -1; i <= 1; i++) {
      const toe = new Group();
      toe.position.set(i * 0.024, 0.032, 0.005);
      toe.rotation.y = i * 0.38;
      foot.add(toe);
      oval(toe, cream, 0, 0, 0.047, 0.022, 0.026, 0.072);
      oval(toe, dark, 0, -0.015, 0.109, 0.012, 0.026, 0.019).rotation.x = 0.49;
    }
    oval(foot, dark, 0.018 * side, 0.016, -0.067, 0.015, 0.025, 0.04);
    return foot;
  });

  function pose(cycles: number, approach: number, fold: number) {
    const beat = cycles * TAU;
    const lift = Math.cos(beat);
    const flightMotion = 1 - fold;
    trunk.position.y = 0.49 + Math.sin(beat) * 0.042 * flightMotion;
    trunk.rotation.x = MathUtils.lerp(0.88, 0.035, approach);
    head.rotation.x = -trunk.rotation.x * 0.83;
    head.rotation.y = -0.12 * flightMotion;
    tail.rotation.x = MathUtils.lerp(0.46, 0.56, approach);
    tail.scale.y = MathUtils.lerp(1, 0.33, fold);
    for (const { side, socket, shoulder, wrist } of wings) {
      socket.rotation.x = -trunk.rotation.x * 0.85;
      shoulder.rotation.order = "YZX";
      const spread = 0.15 + lift * 0.94 + approach * 0.26;
      shoulder.rotation.z = side * MathUtils.lerp(spread, -0.92, fold);
      shoulder.scale.setScalar(MathUtils.lerp(1, 0.57, fold));
      shoulder.rotation.y =
        side * MathUtils.lerp(0.06 + 0.12 * Math.sin(beat), 1.66, fold);
      shoulder.rotation.x = 0.09 * Math.sin(beat) * flightMotion;
      wrist.scale.setScalar(MathUtils.lerp(1, 0.68, fold));
      wrist.rotation.z =
        side * MathUtils.lerp(0.42 * Math.cos(beat - 0.84), -0.18, fold);
      wrist.rotation.y =
        side * MathUtils.lerp(0.13 + 0.12 * Math.sin(beat - 0.5), 0.58, fold);
    }
    for (const foot of feet) {
      foot.position.y = MathUtils.lerp(0.245, 0, approach);
      foot.position.z = MathUtils.lerp(-0.2, -0.075, approach);
      foot.rotation.x = MathUtils.lerp(0.68, 0, approach);
    }
  }

  return {
    root,
    pose,
    dispose() {
      for (const geometry of geometries) geometry.dispose();
      for (const surface of materials) surface.dispose();
    },
  };
}
