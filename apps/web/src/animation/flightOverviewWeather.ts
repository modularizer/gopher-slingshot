/** Give each atmospheric chapter an identifiable little 3D landmark. */
import {
  BoxGeometry,
  BufferGeometry,
  CapsuleGeometry,
  DoubleSide,
  Float32BufferAttribute,
  Group,
  IcosahedronGeometry,
  LineBasicMaterial,
  LineSegments,
  Mesh,
  MeshBasicMaterial,
  MeshStandardMaterial,
  Points,
  PointsMaterial,
  Shape,
  ShapeGeometry,
  TorusGeometry,
  Vector3,
  type Material,
} from "three";
import type { FlightOverviewLayout, OverviewChapterId } from "./flightOverviewRoute";

function at(layout: FlightOverviewLayout, id: OverviewChapterId): Vector3 | undefined {
  return layout.markers.find((entry) => entry.id === id)?.position.clone();
}

function put<G extends BufferGeometry, M extends Material>(
  root: Group,
  geometry: G,
  material: M,
  pos: Vector3,
): Mesh<G, M> {
  const result = new Mesh(geometry, material);
  result.position.copy(pos);
  root.add(result);
  return result;
}

function cloud(root: Group, position: Vector3, storm: boolean): void {
  const cloud = new Group();
  cloud.position.copy(position);
  const lobe = new IcosahedronGeometry(1, 2);
  const top = new MeshStandardMaterial({
    color: storm ? 0x514f73 : 0xd4ecf1,
    roughness: 1,
    flatShading: true,
  });
  const base = new MeshStandardMaterial({
    color: storm ? 0x353449 : 0x96b7c3,
    roughness: 1,
    flatShading: true,
  });
  for (const [x, y, z, size] of [
    [-0.91, 0, 0.09, 0.43],
    [-0.47, 0.23, -0.08, 0.62],
    [0.01, 0.4, 0.01, 0.69],
    [0.53, 0.12, 0.12, 0.52],
    [0.91, 0.01, -0.05, 0.43],
    [-0.02, -0.27, 0.14, 0.6],
  ] as const) {
    const piece = put(cloud, lobe, y < 0 ? base : top, new Vector3(x, y, z));
    piece.scale.set(size * 1.12, size * (storm ? 0.81 : 0.75), size * 0.82);
  }
  root.add(cloud);
}

function thunder(root: Group, position: Vector3): void {
  const rain = new BufferGeometry();
  const verts: number[] = [];
  for (let i = 0; i < 22; i++) {
    const x = Math.sin(i * 4.73) * 0.97;
    const z = Math.cos(i * 5.11) * 0.51;
    const y = -0.27 - (i % 4) * 0.096;
    verts.push(x, y, z, x - 0.11, y - 0.29 - (i % 3) * 0.08, z);
  }
  rain.setAttribute("position", new Float32BufferAttribute(verts, 3));
  const lanes = new LineSegments(
    rain,
    new LineBasicMaterial({
      color: 0xbad3f4,
      transparent: true,
      opacity: 0.58,
    }),
  );
  lanes.position.copy(position);
  root.add(lanes);

  const slash = new Shape();
  slash.moveTo(0.19, 0.02);
  slash.lineTo(-0.08, -0.57);
  slash.lineTo(0.15, -0.48);
  slash.lineTo(-0.15, -1.03);
  slash.lineTo(-0.01, -0.6);
  slash.lineTo(-0.25, -0.67);
  slash.lineTo(0.05, 0.02);
  slash.closePath();
  put(
    root,
    new ShapeGeometry(slash),
    new MeshBasicMaterial({ color: 0xffe6a2, side: DoubleSide }),
    position.clone().add(new Vector3(0.28, -0.06, 0.45)),
  );
}

function atmosphere(root: Group, anchor: Vector3): void {
  const geometry = new BufferGeometry();
  const starlight: number[] = [];
  for (let i = 0; i < 62; i++) {
    const x = Math.cos(i * 7.571) * (0.48 + (i % 11) * 0.16);
    const y = Math.sin(i * 2.876) * 0.51 + 0.27 + Math.sin(i * 4.1) * 0.43;
    const z = -0.49 + Math.cos(i * 4.413) * 0.52;
    starlight.push(x, y, z);
  }
  geometry.setAttribute("position", new Float32BufferAttribute(starlight, 3));
  const stars = new Points(
    geometry,
    new PointsMaterial({
      color: 0xd0f4ff,
      size: 0.035,
      sizeAttenuation: true,
      opacity: 0.75,
      transparent: true,
    }),
  );
  stars.position.copy(anchor).add(new Vector3(0.11, 0.19, -0.87));
  root.add(stars);
  for (const [scale, tint, strength] of [
    [1.45, 0x7ce4f1, 0.38],
    [1.59, 0x79b8dc, 0.18],
  ] as const) {
    const band = put(
      root,
      new TorusGeometry(scale, 0.013, 6, 70, Math.PI * 1.35),
      new MeshBasicMaterial({
        color: tint,
        transparent: true,
        opacity: strength,
      }),
      anchor.clone().add(new Vector3(0.13, -0.08, -0.75)),
    );
    band.rotation.set(-0.32, 0.18, -0.58);
    band.scale.y = 0.49;
  }
}

function airplane(root: Group, point: Vector3): void {
  const aircraft = new Group();
  aircraft.position.copy(point);
  aircraft.rotation.set(0.09, -0.43, 0.27);
  const pearl = new MeshStandardMaterial({ color: 0xf7e6c8, roughness: 0.78 });
  const blue = new MeshStandardMaterial({ color: 0x6aa7c2, roughness: 0.66 });
  const hull = put(aircraft, new CapsuleGeometry(0.093, 0.8, 5, 12), pearl, new Vector3());
  hull.rotation.z = -Math.PI / 2;
  put(aircraft, new BoxGeometry(0.21, 0.033, 1.05), pearl, new Vector3(-0.05, 0.002, 0));
  put(aircraft, new BoxGeometry(0.135, 0.033, 0.47), blue, new Vector3(-0.36, 0.03, 0));
  const stabilizer = put(
    aircraft,
    new BoxGeometry(0.17, 0.23, 0.047),
    blue,
    new Vector3(-0.39, 0.13, 0),
  );
  stabilizer.rotation.z = 0.24;
  put(aircraft, new BoxGeometry(0.087, 0.045, 0.04), blue, new Vector3(0.33, 0.059, 0.055));
  const traces = new BufferGeometry().setFromPoints([
    new Vector3(-0.67, 0, -0.25),
    new Vector3(-1.73, 0.06, -0.33),
    new Vector3(-0.67, 0, 0.25),
    new Vector3(-1.73, 0.06, 0.33),
  ]);
  aircraft.add(
    new LineSegments(
      traces,
      new LineBasicMaterial({
        color: 0xc3e3ed,
        transparent: true,
        opacity: 0.44,
      }),
    ),
  );
  root.add(aircraft);
}

function birds(root: Group, point: Vector3): void {
  const planform = new BufferGeometry();
  planform.setAttribute(
    "position",
    new Float32BufferAttribute(
      [
        0.11, 0.0, 0, -0.03, 0.07, -0.19, -0.09, -0.008, -0.08, 0.11, 0.0, 0, -0.09, -0.008, 0.08,
        -0.03, 0.07, 0.19, 0.11, 0.0, 0, -0.09, -0.008, -0.08, -0.09, -0.008, 0.08,
      ],
      3,
    ),
  );
  planform.computeVertexNormals();
  const feathers = new MeshStandardMaterial({
    color: 0xffe5b9,
    roughness: 0.93,
    flatShading: true,
    side: DoubleSide,
  });
  for (let i = 0; i < 6; i++) {
    const bird = put(
      root,
      planform,
      feathers,
      point.clone().add(new Vector3(i * 0.28, Math.sin(i * 7.7) * 0.16, (i % 3) * 0.27)),
    );
    bird.scale.setScalar(0.66 + (i % 3) * 0.18);
    bird.rotation.set(Math.sin(i * 2.0) * 0.32, -0.36, 0.12);
  }
}

export function addOverviewWeather(root: Group, layout: FlightOverviewLayout): void {
  const clouds = at(layout, "cloud")?.add(new Vector3(-0.14, 0.02, -1.24));
  if (clouds) {
    cloud(root, clouds, false);
    cloud(root, clouds.clone().add(new Vector3(-0.62, -0.15, -0.5)), false);
  }
  const storm = at(layout, "storm")?.add(new Vector3(0.37, 0.18, -1.1));
  if (storm) {
    cloud(root, storm, true);
    thunder(root, storm);
  }
  const upper = at(layout, "high");
  if (upper) atmosphere(root, upper);
  const returning = at(layout, "descent");
  if (returning) cloud(root, returning.add(new Vector3(-0.22, -0.46, -1.39)), false);
  const plane = at(layout, "plane");
  if (plane) airplane(root, plane.add(new Vector3(0.19, 0.24, -0.72)));
  const flock = at(layout, "birds");
  if (flock) birds(root, flock.add(new Vector3(-0.58, 0.3, 0.61)));
}
