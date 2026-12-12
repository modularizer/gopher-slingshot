/** Bulky cast-concrete booties that track the animated hind paw anchors. */
import {
  BoxGeometry,
  ExtrudeGeometry,
  Group,
  IcosahedronGeometry,
  Mesh,
  MeshStandardMaterial,
  Quaternion,
  Shape,
  Vector3,
  type Object3D,
} from "three";
import { disposeTurntableArt } from "./disposeTurntableArt";

function bootShape(): Shape {
  const profile = new Shape();
  profile.moveTo(-0.111, -0.088);
  profile.lineTo(0.176, -0.088);
  profile.quadraticCurveTo(0.218, -0.085, 0.205, -0.043);
  profile.lineTo(0.183, 0.008);
  profile.quadraticCurveTo(0.172, 0.034, 0.127, 0.04);
  profile.lineTo(0.066, 0.044);
  profile.lineTo(0.058, 0.144);
  profile.quadraticCurveTo(0.053, 0.169, 0.031, 0.172);
  profile.lineTo(-0.085, 0.169);
  profile.quadraticCurveTo(-0.116, 0.159, -0.113, 0.124);
  profile.lineTo(-0.11, 0.013);
  profile.quadraticCurveTo(-0.124, -0.048, -0.111, -0.088);
  return profile;
}

function sculpture(sided: number): Group {
  const cast = new Group();
  const concrete = new MeshStandardMaterial({ color: 0x89938e, roughness: 0.84 });
  const seal = new MeshStandardMaterial({ color: 0x515955, roughness: 0.91 });
  const chip = new MeshStandardMaterial({ color: 0xb6b9a8, roughness: 0.83 });
  const geometry = new ExtrudeGeometry(bootShape(), {
    steps: 1,
    depth: 0.19,
    bevelEnabled: true,
    bevelThickness: 0.019,
    bevelSize: 0.022,
    bevelSegments: 2,
    curveSegments: 5,
  })
    .translate(0, 0, -0.095)
    .rotateY(-Math.PI / 2);
  const body = new Mesh(geometry, concrete);
  cast.add(body);
  const sole = new Mesh(new BoxGeometry(0.222, 0.043, 0.342), seal);
  sole.position.set(0, -0.082, 0.043);
  cast.add(sole);
  const texture = new IcosahedronGeometry(1, 0);
  for (let i = 0; i < 18; i++) {
    const aggregate = new Mesh(texture, i % 3 === 0 ? chip : seal);
    aggregate.scale.set(0.009 + (i % 3) * 0.003, 0.005 + (i % 5) * 0.002, 0.008 + (i % 4) * 0.003);
    aggregate.position.set(
      sided * (0.1 + (i % 3) * 0.008),
      -0.054 + (i % 7) * 0.016,
      -0.077 + i * 0.015,
    );
    aggregate.rotation.z = i * 2.39;
    cast.add(aggregate);
  }
  return cast;
}

function bone(root: Group, side: string): Object3D | undefined {
  return root.getObjectByName("Leg." + side) ?? root.getObjectByName("Leg" + side);
}

export function makeCementBoots() {
  const boots = new Group();
  boots.name = "Concrete boots";
  const left = sculpture(-1);
  const right = sculpture(1);
  const inverse = new Quaternion();
  const rotation = new Quaternion();
  const point = new Vector3();
  const size = new Vector3();
  const up = new Vector3(0, 1, 0);
  const outward = new Quaternion();
  const fit = (root: Group, model: Group, side: string, direction: number) => {
    const paw = bone(root, side);
    if (paw) {
      root.worldToLocal(paw.getWorldPosition(point));
      paw.getWorldQuaternion(rotation).premultiply(inverse);
    } else {
      point.set(direction * 0.15, 0.1, 0.07);
      rotation.identity();
    }
    model.position.copy(point).add(size.set(0, -0.068, 0.068).applyQuaternion(rotation));
    model.position.x += direction * 0.028;
    model.quaternion.copy(rotation).multiply(outward.setFromAxisAngle(up, direction * 0.21));
    model.scale.set(0.84, 0.93, 0.9);
  };
  boots.add(left, right);
  return {
    root: boots,
    pose(rider: Group): void {
      if (boots.parent !== rider) rider.add(boots);
      rider.getWorldQuaternion(inverse).invert();
      fit(rider, left, "L", -1);
      fit(rider, right, "R", 1);
    },
    dispose(): void {
      boots.removeFromParent();
      disposeTurntableArt(boots);
    },
  };
}
