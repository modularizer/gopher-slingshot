/** Ground compass with a map face and a pedestal rim marked for the viewer’s heading. */
import {
  BoxGeometry,
  CanvasTexture,
  CylinderGeometry,
  Group,
  Mesh,
  MeshBasicMaterial,
  PlaneGeometry,
  SRGBColorSpace,
  Vector3,
  type PerspectiveCamera,
  type Scene,
} from "three";

const size = 512;
const mid = size / 2;
const rad = Math.PI / 180;
const plateSize = 4.5;
const rimRadius = (224 / size) * plateSize;
const rimHeight = 0.28;
const dialHeight = 0.346;
const headings = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"] as const;

export interface CompassReading {
  bearing: number;
  elevation: number;
  /** Straight-line map direction to where the shot lands, when known. */
  mapBearing?: number | undefined;
  /** Which needles to draw; the heading needle is the default. */
  show?: "heading" | "map" | "both" | undefined;
  /**
   * Preview of a manual calibration: degrees clockwise (seen from above) the whole pedestal is
   * turned away from the sensor's north. A marker stays at the old north so the gap is visible.
   */
  trim?: number | undefined;
}

/** Degrees of calibration preview turn; only sensor-aligned worlds show one. */
function podiumTurn(reading: CompassReading, worldAligned: boolean): number {
  return worldAligned ? (reading.trim ?? 0) : 0;
}

const oldNorthColor = "#ff5fd2";

/** A fixed marker and dial line at the sensor's own north, kept still while the podium turns. */
function createOldNorth() {
  const group = new Group();
  group.name = "Old north";
  const material = new MeshBasicMaterial({ color: oldNorthColor, toneMapped: false });
  const post = new Mesh(new BoxGeometry(0.14, 0.62, 0.14), material);
  post.position.set(0, 0.5, -rimRadius - 0.1);
  const line = new Mesh(new PlaneGeometry(0.06, rimRadius), material);
  line.rotation.x = -Math.PI / 2;
  line.position.set(0, dialHeight + 0.012, -rimRadius / 2);
  group.add(post, line);
  group.visible = false;
  return {
    group,
    dispose(): void {
      post.geometry.dispose();
      line.geometry.dispose();
      material.dispose();
    },
  };
}

function compassPlate(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(0, 0, size, size);
  ctx.save();
  ctx.translate(mid, mid);
  ctx.beginPath();
  ctx.arc(0, 0, 224, 0, Math.PI * 2);
  ctx.fillStyle = "#1427217d";
  ctx.fill();
  ctx.strokeStyle = "#e9e6bce8";
  ctx.lineWidth = 4;
  ctx.stroke();
  for (let i = 0; i < 36; i++) {
    const angle = (i * Math.PI) / 18;
    const start = i % 9 === 0 ? 199 : 213;
    ctx.beginPath();
    ctx.moveTo(Math.sin(angle) * start, -Math.cos(angle) * start);
    ctx.lineTo(Math.sin(angle) * 224, -Math.cos(angle) * 224);
    ctx.stroke();
  }
  ctx.fillStyle = "#fff6d8";
  ctx.font = "bold 42px system-ui, sans-serif";
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.fillText("N", 0, -177);
  ctx.fillText("E", 177, 0);
  ctx.fillText("S", 0, 177);
  ctx.fillText("W", -177, 0);
  ctx.restore();
}

function needle(ctx: CanvasRenderingContext2D, bearing: number): void {
  ctx.save();
  ctx.translate(mid, mid);
  ctx.rotate(bearing * rad);
  ctx.beginPath();
  ctx.moveTo(0, -136);
  ctx.lineTo(26, -80);
  ctx.lineTo(10, -86);
  ctx.lineTo(10, 104);
  ctx.lineTo(-10, 104);
  ctx.lineTo(-10, -86);
  ctx.lineTo(-26, -80);
  ctx.closePath();
  ctx.fillStyle = "#ffd36c";
  ctx.strokeStyle = "#203028";
  ctx.lineWidth = 6;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

/** The second, slimmer needle: where the landing sits on a flat map, with its own readout. */
function mapNeedle(ctx: CanvasRenderingContext2D, bearing: number): void {
  ctx.save();
  ctx.translate(mid, mid);
  ctx.rotate(bearing * rad);
  ctx.beginPath();
  ctx.moveTo(0, -172);
  ctx.lineTo(17, -128);
  ctx.lineTo(5, -134);
  ctx.lineTo(5, -30);
  ctx.lineTo(-5, -30);
  ctx.lineTo(-5, -134);
  ctx.lineTo(-17, -128);
  ctx.closePath();
  ctx.fillStyle = "#7fe3ff";
  ctx.strokeStyle = "#203028";
  ctx.lineWidth = 5;
  ctx.stroke();
  ctx.fill();
  ctx.restore();
}

function readouts(
  ctx: CanvasRenderingContext2D,
  launch: number | undefined,
  map: number | undefined,
): void {
  const rows: { text: string; color: string }[] = [];
  if (launch !== undefined) rows.push({ text: `Launch ${launch.toString()}°`, color: "#ffd36c" });
  if (map !== undefined) rows.push({ text: `Map ${map.toString()}°`, color: "#7fe3ff" });
  if (!rows.length) return;
  ctx.save();
  ctx.translate(mid, mid);
  ctx.fillStyle = "#132924e6";
  ctx.fillRect(-92, 128, 184, 6 + rows.length * 34);
  ctx.textAlign = "center";
  ctx.textBaseline = "middle";
  ctx.font = "bold 28px system-ui, sans-serif";
  rows.forEach((row, i) => {
    ctx.fillStyle = row.color;
    ctx.fillText(row.text, 0, 148 + i * 34);
  });
  ctx.restore();
}

/** The whole degrees to draw for each needle; undefined hides it. */
function needleAngles(reading: CompassReading): { launch?: number; map?: number } {
  const show = reading.show ?? "heading";
  const whole = (degrees: number): number => ((Math.round(degrees) % 360) + 360) % 360;
  return {
    ...(show !== "map" && { launch: whole(reading.bearing) }),
    ...(show !== "heading" &&
      reading.mapBearing !== undefined && { map: whole(reading.mapBearing) }),
  };
}

function makeRimLabel(label: string, color: string) {
  const image = document.createElement("canvas");
  image.width = 192;
  image.height = 80;
  const ctx = image.getContext("2d");
  if (ctx) {
    ctx.font = "800 70px system-ui, sans-serif";
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = color;
    ctx.fillText(label, image.width / 2, image.height / 2 + 1);
  }
  const texture = new CanvasTexture(image);
  texture.colorSpace = SRGBColorSpace;
  return { texture };
}

function pedestalBand(
  parent: Group,
  upper: number,
  lower: number,
  height: number,
  bottom: number,
  color: string,
) {
  const band = new Mesh(
    new CylinderGeometry(upper, lower, height, 96),
    new MeshBasicMaterial({ color, toneMapped: false }),
  );
  band.position.y = bottom + height / 2;
  parent.add(band);
  return band;
}

function createPedestal() {
  const root = new Group();
  root.name = "Ground compass";
  const bands = [
    pedestalBand(root, rimRadius, rimRadius * 0.98, 0.035, 0.004, "#6e6247"),
    pedestalBand(root, rimRadius, rimRadius, rimHeight, 0.039, "#20382f"),
    pedestalBand(root, rimRadius * 0.987, rimRadius, 0.023, 0.319, "#9e8b5c"),
  ];
  const labelGeometry = new PlaneGeometry(0.54, 0.225);
  // The camera is on the opposite side of the heading it is looking toward.
  // So the north-facing view reads N under the dial's south mark.
  function row(color: string, parent: Group) {
    return headings.map((heading, i) => {
      const angle = (i * Math.PI) / 4;
      const radius = rimRadius + 0.004;
      const mesh = new Mesh(
        labelGeometry,
        new MeshBasicMaterial({
          map: makeRimLabel(heading, color).texture,
          alphaTest: 0.42,
          toneMapped: false,
        }),
      );
      mesh.name = `Facing ${heading}`;
      mesh.position.set(-Math.sin(angle) * radius, 0.179, Math.cos(angle) * radius);
      mesh.rotation.y = -angle;
      parent.add(mesh);
      return mesh;
    });
  }
  // Two rows: the heading ring, and the map ring twisted away from it by the exact gap.
  const ring = new Group();
  root.add(ring);
  const top = row("#fff1cb", root);
  const bottom = row("#7fe3ff", ring);
  for (const mesh of bottom) mesh.visible = false;
  let rowsKey = "";
  return {
    root,
    showRows(launch: number | undefined, map: number | undefined): void {
      const both = launch !== undefined && map !== undefined;
      const key = `${String(launch)}|${String(map)}`;
      if (key === rowsKey) return;
      rowsKey = key;
      ring.rotation.y = both ? (map - launch) * rad : 0;
      for (const mesh of top) {
        mesh.scale.setScalar(both ? 0.58 : 1);
        mesh.position.y = both ? 0.244 : 0.179;
      }
      for (const mesh of bottom) {
        mesh.visible = both;
        mesh.scale.setScalar(0.58);
        mesh.position.y = 0.102;
      }
    },
    dispose(): void {
      labelGeometry.dispose();
      for (const mesh of [...top, ...bottom]) {
        mesh.material.map?.dispose();
        mesh.material.dispose();
      }
      for (const band of bands) {
        band.geometry.dispose();
        band.material.dispose();
      }
    },
  };
}

export function createGroundCompass() {
  const image = document.createElement("canvas");
  image.width = image.height = size;
  const ctx = image.getContext("2d");
  const texture = new CanvasTexture(image);
  texture.colorSpace = SRGBColorSpace;
  const decal = new Mesh(
    new PlaneGeometry(plateSize, plateSize),
    new MeshBasicMaterial({
      map: texture,
      transparent: true,
      depthWrite: false,
      toneMapped: false,
    }),
  );
  decal.name = "Compass dial";
  decal.rotation.x = -Math.PI / 2;
  decal.position.y = dialHeight;
  const pedestal = createPedestal();
  const oldNorth = createOldNorth();
  const { root } = pedestal;
  root.add(decal);
  let lastDrawn = "";
  const centre = new Vector3();
  const edge = new Vector3();
  return {
    /**
     * Publish where the pedestal's rim sits on screen, as fractions of the canvas
     * (`x,y,radius-of-width`), so a drag on it can be told from a drag on the scene.
     */
    publishRing(camera: PerspectiveCamera, canvas: HTMLCanvasElement): void {
      if (!root.parent) {
        delete canvas.dataset.compassRing;
        return;
      }
      camera.updateMatrixWorld();
      root.getWorldPosition(centre);
      centre.y += dialHeight;
      edge.setFromMatrixColumn(camera.matrixWorld, 0).multiplyScalar(rimRadius).add(centre);
      centre.project(camera);
      edge.project(camera);
      const x = (centre.x + 1) / 2;
      const y = (1 - centre.y) / 2;
      const radius = Math.abs(edge.x - centre.x) / 2;
      canvas.dataset.compassRing = [x, y, radius].map((n) => n.toFixed(3)).join(",");
    },
    update(scene: Scene, reading: CompassReading | undefined, worldAligned: boolean): void {
      if (!reading || !ctx) {
        root.removeFromParent();
        oldNorth.group.removeFromParent();
        return;
      }
      if (root.parent !== scene) scene.add(root);
      if (oldNorth.group.parent !== scene) scene.add(oldNorth.group);
      // In sensor mode the rig stays scene-forward, so only a calibration trim turns the podium
      // (three.js turns counter-clockwise for positive angles, hence the sign).
      const trim = podiumTurn(reading, worldAligned);
      root.rotation.y = worldAligned ? -trim * rad : reading.bearing * rad;
      oldNorth.group.visible = Math.abs(trim) >= 0.5;
      const { launch, map } = needleAngles(reading);
      const drawn = `${String(launch)}|${String(map)}`;
      if (drawn === lastDrawn) return;
      lastDrawn = drawn;
      compassPlate(ctx);
      if (launch !== undefined) needle(ctx, launch);
      if (map !== undefined) mapNeedle(ctx, map);
      readouts(ctx, launch, map);
      pedestal.showRows(launch, map);
      texture.needsUpdate = true;
    },
    dispose(): void {
      root.removeFromParent();
      oldNorth.group.removeFromParent();
      oldNorth.dispose();
      pedestal.dispose();
      texture.dispose();
      decal.geometry.dispose();
      decal.material.dispose();
    },
  };
}
