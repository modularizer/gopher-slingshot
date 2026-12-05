/** Dry-country medic jeep and grassland tractor rescue choreography. */
import {
  BoxGeometry,
  CylinderGeometry,
  Group,
  Mesh,
  MeshStandardMaterial,
  SphereGeometry,
  Vector3,
} from "three";
import type { RescueAct } from "./terrainRescueKit";

const paint = (color: number) => new MeshStandardMaterial({ color, roughness: 0.8 });
const rubber = paint(0x232222);
const steel = paint(0x685e51);
const lamp = new MeshStandardMaterial({
  color: 0xffeab7,
  emissive: 0xffbf65,
  emissiveIntensity: 1.1,
});
const red = paint(0xd53830);
const white = paint(0xffecd1);
const smooth = (v: number) => {
  const t = Math.min(1, Math.max(0, v));
  return t * t * (3 - 2 * t);
};
const phase = (t: number, start: number, end: number) => smooth((t - start) / (end - start));

function box(
  parent: Group,
  material: MeshStandardMaterial,
  x: number,
  y: number,
  z: number,
  w: number,
  h: number,
  d: number,
) {
  const mesh = new Mesh(new BoxGeometry(w, h, d), material);
  mesh.position.set(x, y, z);
  parent.add(mesh);
  return mesh;
}

function wheel(
  parent: Group,
  x: number,
  y: number,
  z: number,
  radius: number,
  width: number,
  hub: MeshStandardMaterial,
) {
  const spin = new Group();
  spin.position.set(x, y, z);
  parent.add(spin);
  const tire = new Mesh(new CylinderGeometry(radius, radius, width, 16), rubber);
  tire.rotation.x = Math.PI / 2;
  spin.add(tire);
  const cap = new Mesh(new CylinderGeometry(radius * 0.53, radius * 0.53, width + 0.025, 12), hub);
  cap.rotation.x = Math.PI / 2;
  spin.add(cap);
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const tread = box(
      spin,
      rubber,
      radius * Math.cos(angle),
      radius * Math.sin(angle),
      0,
      radius * 0.19,
      0.045,
      width * 0.97,
    );
    tread.rotation.z = angle + Math.PI / 2;
  }
  return { spin, radius };
}

function driver(parent: Group, x: number, y: number, uniform: MeshStandardMaterial) {
  const body = new Group();
  body.name = "rescue-driver";
  body.position.set(x, y, 0);
  parent.add(body);
  const fur = paint(0x9a623d);
  const muzzle = paint(0xe5b885);
  function oval(
    mat: MeshStandardMaterial,
    x: number,
    y: number,
    z: number,
    sx: number,
    sy: number,
    sz: number,
  ) {
    const mesh = new Mesh(new SphereGeometry(1, 9, 7), mat);
    mesh.position.set(x, y, z);
    mesh.scale.set(sx, sy, sz);
    body.add(mesh);
  }
  oval(uniform, 0, 0, 0, 0.13, 0.19, 0.15);
  oval(fur, 0.025, 0.21, 0, 0.13, 0.135, 0.146);
  oval(muzzle, 0.13, 0.17, 0, 0.095, 0.067, 0.105);
  oval(rubber, 0.207, 0.19, 0, 0.021, 0.024, 0.03);
  for (const z of [-0.108, 0.108]) {
    oval(fur, -0.016, 0.33, z, 0.036, 0.057, 0.039);
    oval(rubber, 0.096, 0.238, z, 0.018, 0.022, 0.017);
    oval(uniform, 0.11, 0.0, z, 0.132, 0.045, 0.048);
  }
  oval(uniform, 0.028, 0.308, 0, 0.122, 0.049, 0.149);
}

function medicJeep(vehicle: Group) {
  vehicle.name = "dry-rescue-medic-jeep";
  const tan = paint(0xbe802d);
  const shade = paint(0x393a32);
  const canvas = paint(0xe9cf88);
  box(vehicle, steel, 0, 0.3, 0, 2.28, 0.26, 1.0);
  box(vehicle, tan, 0, 0.51, 0, 2.2, 0.25, 1.08);
  box(vehicle, tan, 0.75, 0.77, 0, 0.69, 0.33, 1.04);
  box(vehicle, shade, 1.1, 0.72, 0, 0.035, 0.23, 0.72);
  for (let i = -2; i <= 2; i++) box(vehicle, steel, 1.13, 0.72, i * 0.105, 0.016, 0.16, 0.035);
  for (const z of [-0.47, 0.47]) {
    box(vehicle, lamp, 1.117, 0.8, z, 0.065, 0.145, 0.158);
    box(vehicle, red, -1.12, 0.56, z, 0.046, 0.11, 0.15);
  }
  for (const z of [-0.48, 0.48]) {
    box(vehicle, tan, -0.06, 0.77, z, 0.82, 0.22, 0.11);
    const markZ = z * 1.13;
    box(vehicle, white, -0.01, 0.78, markZ, 0.24, 0.18, 0.01);
    box(vehicle, red, -0.01, 0.78, markZ * 1.015, 0.15, 0.034, 0.01);
    box(vehicle, red, -0.01, 0.78, markZ * 1.015, 0.035, 0.13, 0.01);
    const windscreen = box(vehicle, steel, 0.36, 1.13, z, 0.05, 0.52, 0.05);
    windscreen.rotation.z = 0.22;
    box(vehicle, steel, -0.3, 1.1, z, 0.055, 0.6, 0.055);
  }
  box(vehicle, canvas, 0.01, 1.41, 0, 0.86, 0.08, 1.08);
  box(vehicle, steel, 0.29, 1.35, 0, 0.06, 0.064, 1);
  box(vehicle, shade, 0.16, 0.93, 0, 0.22, 0.35, 0.66);
  box(vehicle, canvas, -0.75, 0.66, 0, 0.66, 0.11, 0.72).name = "dry-rescue-padded-bed";
  box(vehicle, steel, -0.98, 0.74, -0.52, 0.29, 0.28, 0.2);
  box(vehicle, white, -0.98, 0.89, -0.52, 0.18, 0.03, 0.14);
  driver(vehicle, -0.13, 0.97, red);
  const beacon = new MeshStandardMaterial({
    color: 0xffc034,
    emissive: 0xff760e,
    emissiveIntensity: 1,
  });
  box(vehicle, shade, 0.0, 1.46, 0, 0.23, 0.044, 0.31);
  box(vehicle, beacon, 0.0, 1.53, 0, 0.19, 0.12, 0.27).name = "dry-rescue-flashing-beacon";
  const wheels = [-0.78, 0.76].flatMap((x) =>
    [-0.58, 0.58].map((z) => wheel(vehicle, x, 0.3, z, 0.34, 0.22, steel)),
  );
  return {
    wheels,
    seat: new Vector3(-0.75, 0.575, 0.05),
    signal: (t: number) => {
      beacon.emissiveIntensity = 0.25 + 3.5 * Math.pow(Math.max(0, Math.cos(t * 12)), 6);
    },
  };
}

function farmTractor(vehicle: Group) {
  vehicle.name = "open-rescue-farm-tractor";
  const green = paint(0x568e37);
  const trim = paint(0xf2bf37);
  const wood = paint(0x9a542d);
  const ochre = paint(0xd0a844);
  const hay = [ochre, paint(0xe3bd59), paint(0xe9c572)];
  box(vehicle, steel, 0.34, 0.42, 0, 1.68, 0.22, 0.7);
  box(vehicle, green, 0.83, 0.8, 0, 0.95, 0.56, 0.74);
  box(vehicle, trim, 0.83, 1.1, 0, 0.95, 0.051, 0.76);
  for (let i = 0; i < 4; i++) box(vehicle, rubber, 1.31, 0.69 + i * 0.086, 0, 0.019, 0.044, 0.45);
  for (const z of [-0.31, 0.31]) {
    box(vehicle, lamp, 1.32, 0.97, z, 0.05, 0.13, 0.15);
    box(vehicle, green, -0.37, 1.03, z * 1.66, 0.64, 0.077, 0.29);
    box(vehicle, steel, -0.29, 1.34, z, 0.05, 1.0, 0.055);
  }
  box(vehicle, green, -0.04, 1.86, 0, 0.75, 0.1, 0.83);
  box(vehicle, rubber, -0.21, 0.88, 0, 0.3, 0.13, 0.41);
  box(vehicle, rubber, -0.36, 1.01, 0, 0.1, 0.27, 0.41);
  box(vehicle, steel, 0.68, 1.31, -0.22, 0.095, 0.52, 0.095);
  box(vehicle, steel, 0.73, 1.56, -0.22, 0.2, 0.08, 0.095);
  driver(vehicle, -0.2, 1.08, green);
  const cart = new Group();
  cart.name = "open-rescue-hay-cart";
  cart.position.x = -1.68;
  vehicle.add(cart);
  box(cart, steel, 0.66, 0.31, 0, 0.82, 0.08, 0.1);
  box(cart, wood, 0, 0.39, 0, 1.54, 0.16, 1.02);
  for (const z of [-0.48, 0.48]) {
    box(cart, wood, 0, 0.58, z, 1.52, 0.11, 0.05);
    for (const x of [-0.71, 0.72]) box(cart, wood, x, 0.51, z, 0.07, 0.3, 0.07);
  }
  for (let i = 0; i < 8; i++) {
    // Keep the center clear for the passenger; loose hay softens the outline.
    const bale = box(
      cart,
      hay[i % 3] ?? ochre,
      ((i % 4) - 1.5) * 0.3,
      0.5,
      i < 4 ? -0.26 : 0.26,
      0.33,
      0.14,
      0.47,
    );
    bale.rotation.y = Math.sin(i * 15) * 0.1;
  }
  for (let i = 0; i < 16; i++) {
    const straw = box(
      cart,
      hay[i % 3] ?? ochre,
      0.63 * Math.sin(i * 2.4),
      0.585,
      0.42 * Math.sin(i * 3.1),
      0.13,
      0.012,
      0.022,
    );
    straw.rotation.y = i * 1.1;
  }
  const wheels = [
    ...[-1, 1].flatMap((s) => [
      wheel(vehicle, -0.4, 0.48, s * 0.51, 0.5, 0.29, trim),
      wheel(vehicle, 0.94, 0.27, s * 0.47, 0.28, 0.16, trim),
      wheel(cart, -0.14, 0.25, s * 0.59, 0.26, 0.16, steel),
    ]),
  ];
  return { wheels, seat: new Vector3(-1.78, 0.433, 0.02), signal: () => {} };
}

export function buildDryOpenRescue(terrain: "dry" | "open"): RescueAct {
  const root = new Group();
  root.name = terrain === "dry" ? "dry-medic-rescue" : "open-farm-rescue";
  const vehicle = new Group();
  // Touchdown is y=0 for the rider. The tires intersect the invisible floor very slightly.
  vehicle.position.y = -0.17;
  root.add(vehicle);
  const dry = terrain === "dry";
  const { wheels, seat, signal } = dry ? medicJeep(vehicle) : farmTractor(vehicle);
  const dust = Array.from({ length: dry ? 12 : 5 }, (_, i) => {
    const material = new MeshStandardMaterial({
      color: dry ? 0xdca768 : 0xbfa67f,
      transparent: true,
      opacity: 0,
      depthWrite: false,
    });
    const cloud = new Mesh(new SphereGeometry(1, 8, 6), material);
    cloud.name = dry ? "desert-medic-dust" : "farm-track-dust";
    cloud.position.z = 0;
    cloud.renderOrder = 1 + i;
    root.add(cloud);
    return cloud;
  });
  const mounted = new Vector3();
  const impactPosition = new Vector3();
  const impactRotation = new Vector3();
  let captured = false;

  function updateDust(elapsed: number, speed: number, z: number) {
    for (const [i, cloud] of dust.entries()) {
      const drift = (elapsed * 1.38 + i * 0.207) % 1;
      const size = 0.12 + drift * (dry ? 0.44 : 0.28);
      cloud.visible = vehicle.visible && speed > 0.008;
      cloud.position.set(
        vehicle.position.x - (dry ? 0.9 : 1.92) - 1.55 * drift,
        -0.12 + drift * 0.31,
        z + Math.sin(i * 2.399) * 0.79,
      );
      cloud.scale.set(size * 1.6, size * 0.73, size);
      cloud.material.opacity = speed * (1 - drift) * (dry ? 0.23 : 0.11);
    }
  }

  function update(elapsed: number, rider: Group) {
    if (elapsed < 2.45 || !captured) {
      impactPosition.copy(rider.position);
      impactRotation.set(rider.rotation.x, rider.rotation.y, rider.rotation.z);
      captured = true;
    }
    const approach = phase(elapsed, 0.65, 2.4);
    const pickup = phase(elapsed, 2.45, 3.35);
    const exit = phase(elapsed, 3.35, 6);
    // Approach from the left in a separate lane, then stop alongside the gopher.
    const dx = (approach - 1) * (dry ? 5.8 : 6.8) + (dry ? 7.8 : 7.0) * exit;
    const z = -0.83 - (1 - approach) * 0.46 - 2.9 * exit ** 2;
    const yaw = 0.1 * (1 - approach) + 0.38 * exit;
    const speed = Math.sin(Math.PI * approach) + 0.8 * Math.sin(Math.PI * exit);
    vehicle.visible = elapsed >= 0.65;
    vehicle.position.set(-seat.x + dx, -0.17 + Math.sin(elapsed * 27) * 0.035 * speed, z);
    vehicle.rotation.set(0, yaw, Math.sin(elapsed * 16) * 0.03 * speed);
    signal(elapsed);
    for (const { spin, radius } of wheels) spin.rotation.z = -dx / radius;

    updateDust(elapsed, speed, z);

    if (pickup > 0) {
      mounted.copy(seat).applyEuler(vehicle.rotation).add(vehicle.position);
      // A little hop reads as getting onto the low bed or cart, rather than clipping sideways.
      rider.position.copy(impactPosition).lerp(mounted, pickup);
      rider.position.y += 0.46 * Math.sin(Math.PI * pickup);
      rider.rotation.set(
        impactRotation.x * (1 - pickup),
        impactRotation.y * (1 - pickup) + (Math.PI / 2 + yaw) * pickup,
        impactRotation.z * (1 - pickup) - 0.15 * Math.sin(Math.PI * pickup),
      );
    }
  }
  return { root, update };
}
