/** Standalone, deterministic review player; the running game never mounts these ads. */
import "./review.css";

interface Commercial {
  duration: number;
  draw(seconds: number): void;
  dispose(): void;
}
interface ReviewWindow extends Window {
  commercial?: {
    duration: number;
    seek(seconds: number): void;
  };
}
const modules = import.meta.glob<{
  mountApexCameo?: Mount;
  mountSneakerCameo?: Mount;
  mountRescueCameo?: Mount;
}>(["./apex/mountApexCameo.ts", "./sneakers/sneakerCameo.ts", "./rescue/mountRescueCameo.ts"]);

type Mount = (canvas: HTMLCanvasElement) => Promise<Commercial>;
const clips = {
  apex: {
    title: "Burrow Bar",
    location: "The weightless replay",
    module: "./apex/mountApexCameo.ts",
    export: "mountApexCameo",
  },
  sneakers: {
    title: "Moon Loam",
    location: "The lobby turntable",
    module: "./sneakers/sneakerCameo.ts",
    export: "mountSneakerCameo",
  },
  rescue: {
    title: "Sub Aquatic",
    location: "The ocean rescue",
    module: "./rescue/mountRescueCameo.ts",
    export: "mountRescueCameo",
  },
} as const;

async function mount(id: keyof typeof clips, canvas: HTMLCanvasElement): Promise<Commercial> {
  const clip = clips[id];
  const load = modules[clip.module];
  if (!load) throw Error("Missing commercial: " + id);
  const entry = (await load())[clip.export];
  if (!entry) throw Error("Missing commercial mount: " + id);
  return entry(canvas);
}

function element(selector: string): HTMLElement {
  const found = document.querySelector<HTMLElement>(selector);
  if (!found) throw new Error("Missing review player element: " + selector);
  return found;
}
function selected(input: string | null): keyof typeof clips {
  return input === "sneakers" || input === "rescue" ? input : "apex";
}

const qs = new URLSearchParams(location.search);
const id = selected(qs.get("clip"));
const capture = qs.has("capture");
const canvas = element("canvas");
if (!(canvas instanceof HTMLCanvasElement)) throw Error("Expected a 3D canvas");
const status = element("#status");
function button(selector: string): HTMLButtonElement {
  const found = element(selector);
  if (!(found instanceof HTMLButtonElement)) throw Error("Expected review control: " + selector);
  return found;
}
const play = button("#play");
const replay = button("#replay");
const nav = element("nav");
const clip = clips[id];
if (capture) document.documentElement.dataset.capture = "";
for (const [key, entry] of Object.entries(clips)) {
  const link = document.createElement("a");
  link.href = "?clip=" + key;
  link.textContent = entry.title;
  if (key === id) link.setAttribute("aria-current", "page");
  nav.append(link);
}
element("#clip-title").textContent = clip.title;
element("#clip-location").textContent = clip.location;
document.title = "Commercial tests: " + clip.title;

function colorStory(): void {
  document.documentElement.dataset.clip = id;
}

function playCommercial(commercial: Commercial): void {
  let elapsed = 0;
  let frame = 0;
  let last = performance.now();
  let paused = capture || matchMedia("(prefers-reduced-motion: reduce)").matches;
  function tick(now: number): void {
    if (!paused && !document.hidden) {
      elapsed = Math.min(commercial.duration, elapsed + Math.min(0.075, (now - last) / 1000));
      commercial.draw(elapsed);
      if (elapsed === commercial.duration) {
        paused = true;
        play.textContent = "Play";
      }
    }
    last = now;
    frame = requestAnimationFrame(tick);
  }
  (window as ReviewWindow).commercial = {
    duration: commercial.duration,
    seek(seconds: number): void {
      commercial.draw(Math.max(0, Math.min(commercial.duration, seconds)));
    },
  };
  commercial.draw(0);
  status.hidden = true;
  if (!capture) {
    play.disabled = replay.disabled = false;
    play.textContent = paused ? "Play" : "Pause";
    play.addEventListener("click", () => {
      if (elapsed === commercial.duration) elapsed = 0;
      paused = !paused;
      play.textContent = paused ? "Play" : "Pause";
    });
    replay.addEventListener("click", () => {
      elapsed = 0;
      paused = false;
      play.textContent = "Pause";
    });
    frame = requestAnimationFrame(tick);
  }
  window.addEventListener(
    "pagehide",
    () => {
      cancelAnimationFrame(frame);
      commercial.dispose();
    },
    { once: true },
  );
}

colorStory();
void mount(id, canvas)
  .then(playCommercial)
  .catch((error: unknown) => {
    console.error(error);
    status.textContent = "Couldn’t load this commercial preview.";
    status.dataset.failed = "true";
  });
