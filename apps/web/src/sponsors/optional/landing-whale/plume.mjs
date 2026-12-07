/** Vertical backlit spout with a dense rising core and far lighter mist at its edges. */
import * as T from "three";
const rand = (i) => {
  const n = Math.sin(i * 71.219 + 2.51) * 78451.18;
  return n - Math.floor(n);
};
const fade = (a, b, x) => {
  const r = T.MathUtils.clamp((x - a) / (b - a), 0, 1);
  return r * r * (3 - 2 * r);
};
export function plume(scene) {
  const p = new T.Object3D();
  const jets = new T.InstancedMesh(
    new T.SphereGeometry(1, 9, 6),
    new T.MeshBasicMaterial({
      color: 0xbcf3ff,
      transparent: true,
      opacity: 0.58,
      depthWrite: false,
    }),
    260,
  );
  const mist = new T.InstancedMesh(
    new T.SphereGeometry(1, 8, 5),
    new T.MeshBasicMaterial({
      color: 0xdaeff1,
      transparent: true,
      opacity: 0.12,
      depthWrite: false,
    }),
    100,
  );
  jets.renderOrder = 10;
  mist.renderOrder = 11;
  jets.frustumCulled = mist.frustumCulled = false;
  scene.add(jets, mist);
  function drop(mesh, index, t, org, spread, seedOffset = 0) {
    const i = index + seedOffset;
    const birth = 4.9 + rand(i * 6 + 77) * 0.78;
    const t0 = (t - birth) * (1.04 + rand(i * 61 + 12) * 0.53);
    const d = Math.min(1, Math.max(0, t0));
    const spin = rand(i * 5 + 57) * 6.283;
    const tall = 0.6 + rand(i * 7 + 5) * 3.4;
    const lift = Math.sin(Math.pow(d, 0.7) * Math.PI) * tall;
    const r = (0.027 + 0.15 * d + 0.31 * spread * d * d) * rand(i * 4 + 81);
    p.position.set(
      org.x + Math.cos(spin) * r + 0.09 * d,
      org.y + lift + Math.sin(spin) * 0.052,
      org.z + Math.sin(spin) * r - 0.15 * d,
    );
    const q = 0.012 + rand(i + 361) * 0.028;
    const scale =
      t0 < 0 || t0 > 1 || lift < 0.1
        ? 0.000002
        : q * (spread > 1 ? 2.55 : 0.82) * (1 + 0.43 * d) * Math.min(1, lift * 4.5);
    p.scale.set(scale, scale * (1.5 + 3.6 * Math.max(0, 1 - d)), scale);
    p.updateMatrix();
    mesh.setMatrixAt(index, p.matrix);
  }
  return (t, origin) => {
    const show = fade(4.86, 4.96, t) * (1 - fade(6.0, 6.41, t));
    jets.visible = mist.visible = show > 0.001;
    if (!jets.visible) return;
    for (let i = 0; i < jets.count; i++) drop(jets, i, t, origin, 1);
    for (let i = 0; i < mist.count; i++) drop(mist, i, t, origin, 2.35, 520);
    jets.instanceMatrix.needsUpdate = mist.instanceMatrix.needsUpdate = true;
    jets.material.opacity = 0.65 * show;
    mist.material.opacity = 0.13 * show;
  };
}
