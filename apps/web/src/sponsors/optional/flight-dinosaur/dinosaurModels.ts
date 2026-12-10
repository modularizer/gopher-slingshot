/** Load CC0 textured geometry only when a dinosaur replay is likely to play. */
import { Group, Mesh, MeshStandardMaterial, type Object3D } from "three";
import { GLTFLoader } from "three/addons/loaders/GLTFLoader.js";

const dinosaurIds = ["pteranodon", "tyrannosaurus-rex", "triceratops"] as const;
type DinosaurId = (typeof dinosaurIds)[number];
const source = new Map<DinosaurId, Object3D>();
let warming: Promise<void> | undefined;

export function warmDinosaurModels(): Promise<void> {
  if (source.size === dinosaurIds.length) return Promise.resolve();
  warming ??= Promise.all(
    dinosaurIds.map(async (id) => {
      if (source.has(id)) return;
      const url = import.meta.env.BASE_URL + `gag-models/dinosaurs/${id}.glb`;
      source.set(id, (await new GLTFLoader().loadAsync(url)).scene);
    }),
  )
    .then(() => undefined)
    .finally(() => {
      warming = undefined;
    });
  return warming;
}

const wingDeformation = `
  float wing = smoothstep(.085,.58,abs(position.x));
  float angle = dinoPose.x * wing;
  float span = max(0.0,abs(position.x)-.09);
  transformed.x = sign(position.x)*(.09+span*cos(angle))*wing + position.x*(1.0-wing);
  transformed.y += span*sin(angle);
  transformed.z -= .16*dinoPose.x*dinoPose.x*wing;
`;

const groundDeformation = `
  float phase = dinoPose.x + (position.x > 0.0 ? 3.14159 : 0.0);
  if (position.z > .18 && dinoPose.z > .5) phase += 3.14159;
  float sole = 1.0 - smoothstep(-.57,-.18,position.y);
  transformed.y += max(0.0,sin(phase))*.105*sole*dinoPose.y;
  transformed.z += cos(phase)*.15*sole*dinoPose.y;
  float head = smoothstep(.16,.81,position.z)*smoothstep(-.15,.30,position.y);
  transformed.y += sin(dinoPose.w*3.6)*.043*head;
  transformed.x += sin(dinoPose.w*2.2)*.041*head;
`;

export function spawnDinosaur(id: DinosaurId, scale: number, floor: number) {
  const template = source.get(id);
  if (!template) throw new Error(`Missing prepared dinosaur: ${id}`);
  const root = new Group();
  const art = template.clone(true);
  const materials: MeshStandardMaterial[] = [];
  const wing = id === "pteranodon";
  const pose = { value: [0, 0, Number(id === "triceratops"), 0] };
  root.add(art);
  art.scale.setScalar(scale);
  art.position.y = floor * scale;
  art.traverse((node) => {
    if (!(node instanceof Mesh) || !(node.material instanceof MeshStandardMaterial)) return;
    // Source geometry and textures are immutable and shared. Each actor owns only its material
    // clones and pose uniforms, so destroying an instance leaves later replays intact.
    const material = node.material.clone();
    materials.push(material);
    material.customProgramCacheKey = () => (wing ? "dino-cc0-wing" : "dino-cc0-ground");
    material.onBeforeCompile = (shader) => {
      shader.uniforms.dinoPose = pose;
      shader.vertexShader =
        "uniform vec4 dinoPose;\n" +
        shader.vertexShader.replace(
          "#include <begin_vertex>",
          "#include <begin_vertex>\n" + (wing ? wingDeformation : groundDeformation),
        );
    };
    node.material = material;
    // The bounds of the imported mesh do not include shader wing displacement.
    node.frustumCulled = false;
  });
  return {
    root,
    pose(first: number, second: number, seconds: number): void {
      pose.value[0] = first;
      pose.value[1] = second;
      pose.value[3] = seconds;
    },
    dispose(): void {
      root.removeFromParent();
      for (const material of materials) material.dispose();
    },
  };
}
