/* Copyright 2026 Cutcrow. Licensed under the Functional Source License,
 * Version 1.1, ALv2 Future License (FSL-1.1-ALv2). See LICENSE-FSL.md. */

// Cutcrow's own (not from Diffusion Studio): Cutcrow's crow, ported from the cutcrow.com FAQ's
// crow (website/assets/js/crow.js in Cutcrow 2's site). Pixel art in sunglasses, seen from the
// side, holding up a clapperboard that points at what it says. It's drawn from simple shapes laid
// onto a pixel grid (with a one-pixel outline and a sheen added), then written out as crisp SVG.
// Four frames: beak shut or open, clapper shut or open.

import { For, createEffect, createSignal, on, onCleanup } from "solid-js";

import { cx } from "@/lib/cva";

// Cutcrow's palette: the editor's neutral greys, with its orange for the accents.
const PAL: Record<string, string> = {
  K: "#060607", // outline
  D: "#1b1b1e", // deep feathers
  B: "#26262a", // feathers
  M: "#303035", // wing
  H: "#45454d", // sheen
  L: "#6a6a74", // rim light, where the light catches the edge
  N: "#55555e", // beak
  n: "#7a7a85", // beak, top edge
  R: "#ff4d2e", // inside the beak
  F: "#7a7a85", // legs and feet
  S: "rgba(0, 0, 0, 0.45)", // shadow
  W: "#ffffff", // glint
  1: "#4a4a52", // lens, top
  2: "#202024", // lens
  3: "#0c0c0e", // lens, bottom
  o: "#18181b", // clapperboard
  w: "#f4f4f5", // clapperboard white
  g: "#8b8b94", // chalk lines
  a: "#ff4d2e", // Cutcrow orange (the shades' frame, the scene number)
  A: "#c23a22", // orange, shaded
};

type Shape =
  | { t: "ell"; cx: number; cy: number; rx: number; ry: number; rot?: number } & Paint
  | { t: "poly"; p: [number, number][]; cx?: number; cy?: number; rx?: number; ry?: number } & Paint
  | { t: "rect"; x: number; y: number; w: number; h: number } & Paint
  | { t: "px"; p: [number, number, string?][]; c?: string; flat?: boolean };

type Paint = {
  c: string;
  flat?: boolean;
  sheen?: [string, number, string?, number?];
  shade?: [string, number];
  edge?: string;
  edgeOn?: string;
};

type Grid = (string | null)[][];

// ------------------------------------------------------------------------------- the rasteriser

const inEllipse = (s: { cx: number; cy: number; rx: number; ry: number; rot?: number }, x: number, y: number) => {
  const c = Math.cos(-(s.rot ?? 0));
  const n = Math.sin(-(s.rot ?? 0));
  const dx = x - s.cx;
  const dy = y - s.cy;
  const u = (dx * c - dy * n) / s.rx;
  const v = (dx * n + dy * c) / s.ry;
  return u * u + v * v <= 1;
};

const inPoly = (pts: [number, number][], x: number, y: number) => {
  let inside = false;
  for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
    const [xi, yi] = pts[i]!;
    const [xj, yj] = pts[j]!;
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
};

const inside = (s: Exclude<Shape, { t: "px" }>, x: number, y: number) =>
  s.t === "ell" ? inEllipse(s, x, y) : s.t === "poly" ? inPoly(s.p, x, y) : x >= s.x && x < s.x + s.w && y >= s.y && y < s.y + s.h;

/**
 * Shapes onto a w×h grid, in order. `sheen` lightens the side towards the light (up and to the
 * left), `shade` darkens the other side, `edge` draws the shape's own border on the sides in
 * `edgeOn`. Everything not marked `flat` gets a one-pixel outline.
 */
function raster(w: number, h: number, shapes: Shape[]): Grid {
  const g: Grid = Array.from({ length: h }, () => Array<string | null>(w).fill(null));
  const body = Array.from({ length: h }, () => Array<boolean>(w).fill(false));
  for (const s of shapes) {
    if (s.t === "px") {
      for (const [x, y, c] of s.p) {
        if (x >= 0 && y >= 0 && x < w && y < h) {
          g[y]![x] = c ?? s.c ?? null;
          body[y]![x] ||= !s.flat;
        }
      }
      continue;
    }
    const mine: [number, number][] = [];
    for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) if (inside(s, x + 0.5, y + 0.5)) mine.push([x, y]);
    const own = new Set(mine.map(([x, y]) => y * w + x));
    for (const [x, y] of mine) {
      let c = s.c;
      if (s.sheen || s.shade) {
        const box = s as { cx?: number; cy?: number; rx?: number; ry?: number; x?: number; y?: number; w?: number; h?: number };
        const cx = box.cx ?? box.x! + box.w! / 2;
        const cy = box.cy ?? box.y! + box.h! / 2;
        const k = -(((x + 0.5 - cx) / (box.rx ?? box.w! / 2)) * 0.55 + ((y + 0.5 - cy) / (box.ry ?? box.h! / 2)) * 0.85);
        if (s.shade && k < s.shade[1]) c = s.shade[0];
        if (s.sheen && k > s.sheen[1]) c = s.sheen[0];
        if (s.sheen?.[2] && k > (s.sheen[3] ?? Infinity)) c = s.sheen[2];
      }
      if (s.edge) {
        const sides: Record<string, [number, number]> = { l: [-1, 0], r: [1, 0], t: [0, -1], b: [0, 1] };
        if (Object.entries(sides).some(([side, [dx, dy]]) => (!s.edgeOn || s.edgeOn.includes(side)) && !own.has((y + dy) * w + (x + dx)))) c = s.edge;
      }
      g[y]![x] = c;
      if (!s.flat) body[y]![x] = true;
    }
  }
  // Cutcrow: the light comes from up and to the left, so the feathers' top and left edges catch it.
  const feather = (c: string | null) => c === "D" || c === "B" || c === "M" || c === "H";
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!body[y]![x] || !feather(g[y]![x])) continue;
      if ((y > 0 && !body[y - 1]![x]) || (x > 0 && !body[y]![x - 1])) g[y]![x] = "L";
    }
  }
  for (let y = 0; y < h; y++) {
    for (let x = 0; x < w; x++) {
      if (!body[y]![x] && g[y]![x] === null && ((x > 0 && body[y]![x - 1]) || (x < w - 1 && body[y]![x + 1]) || (y > 0 && body[y - 1]![x]) || (y < h - 1 && body[y + 1]![x]))) {
        g[y]![x] = "K";
      }
    }
  }
  return g;
}

/** A grid as runs of one colour along a row: [x, y, width, colour]. */
function runs(g: Grid): [number, number, number, string][] {
  const out: [number, number, number, string][] = [];
  g.forEach((row, y) => {
    for (let x = 0; x < row.length; ) {
      const c = row[x];
      let n = 1;
      while (x + n < row.length && row[x + n] === c) n++;
      if (c) out.push([x, y, n, PAL[c] ?? c]);
      x += n;
    }
  });
  return out;
}

// ----------------------------------------------------------------------------------- the crow

// Room above the crow for the clapperboard, and in front of it.
const PAD_Y = 13;
const W = 54;
const H = 53;

/** The clapperboard's striped stick: hinged at its lower left, shut or swung open. */
function stick(open: boolean): [number, number, string][] {
  const px: [number, number, string][] = [];
  const hx = 35;
  const hy = -1; // the hinge
  const a = open ? -0.26 : 0;
  const c = Math.cos(a);
  const s = Math.sin(a);
  for (let y = -12; y < 4; y++) {
    for (let x = 33; x < 54; x++) {
      // Where this pixel sits along the stick (u) and across it (v).
      const dx = x + 0.5 - hx;
      const dy = y + 0.5 - hy;
      const u = dx * c + dy * s;
      const v = -dx * s + dy * c;
      if (u < 0 || u > 14 || v < -4.4 || v > 0) continue;
      // A black edge along both sides, slanted stripes between.
      const rim = v > -0.95 || v < -3.45;
      px.push([x, y, rim || Math.floor((u - v) / 2.6) % 2 ? "K" : "w"]);
    }
  }
  return px;
}

/** The crow, facing right: towards what it says. */
function shapes(beak: "open" | "shut", clap: "open" | "shut"): Shape[] {
  const s: Shape[] = [];
  // Its shadow on the page.
  s.push({ t: "ell", cx: 19, cy: 39.6, rx: 11, ry: 1.3, c: "S", flat: true });
  // Tail, body and neck.
  s.push({ t: "poly", p: [[13, 27], [3, 33], [2, 36], [6, 35.5], [15, 31]], c: "D", edge: "K", edgeOn: "b" });
  s.push({ t: "poly", p: [[12, 29], [5, 36.6], [9, 36], [16, 31]], c: "B" });
  s.push({ t: "ell", cx: 19.5, cy: 25.5, rx: 10.5, ry: 9, rot: -0.3, c: "B", sheen: ["M", 0.45, "H", 0.8], shade: ["D", -0.5] });
  s.push({ t: "ell", cx: 23, cy: 19, rx: 6.2, ry: 5.5, c: "B", sheen: ["M", 0.5] });
  // Legs, each with its toes forward.
  s.push({ t: "rect", x: 17, y: 33, w: 1, h: 5.2, c: "F", flat: true });
  s.push({ t: "rect", x: 21, y: 33, w: 1, h: 5.2, c: "F", flat: true });
  s.push({ t: "rect", x: 16, y: 38, w: 4, h: 1, c: "F", flat: true });
  s.push({ t: "rect", x: 20.6, y: 38, w: 4, h: 1, c: "F", flat: true });
  // Head and beak.
  s.push({ t: "ell", cx: 25.2, cy: 13.4, rx: 8.3, ry: 7.7, c: "B", sheen: ["M", 0.35, "H", 0.72], shade: ["D", -0.7] });
  if (beak === "open") {
    s.push({ t: "poly", p: [[31, 10.6], [39.4, 13.4], [37.6, 14.4], [31, 14.2]], c: "N", sheen: ["n", 0.2], cx: 35, cy: 11, rx: 4, ry: 2, edge: "K", edgeOn: "l" });
    s.push({ t: "poly", p: [[31, 14.2], [37, 15.2], [31, 16.6]], c: "R" });
    s.push({ t: "poly", p: [[31, 16.6], [36.8, 16.9], [31, 18.6]], c: "N" });
  } else {
    s.push({ t: "poly", p: [[31, 11.2], [39.6, 14.6], [31, 17.4]], c: "N", sheen: ["n", 0.35], cx: 34, cy: 13, rx: 4, ry: 3, edge: "K", edgeOn: "l" });
    s.push({ t: "rect", x: 31.6, y: 14.6, w: 5, h: 1, c: "D", flat: true });
  }
  // The wing, raised in front, holding the clapperboard up.
  s.push({ t: "ell", cx: 16.5, cy: 26, rx: 7.5, ry: 4.6, rot: -0.42, c: "M", sheen: ["H", 0.5], edge: "D", edgeOn: "br" });
  s.push({ t: "poly", p: [[18, 24], [21, 20.5], [34, 5.4], [38, 6.4], [36, 9.4], [24, 26.5]], c: "M", sheen: ["H", 0.55], cx: 27, cy: 15, rx: 8, ry: 10, edge: "D", edgeOn: "r" });
  // The clapperboard: its slate, then the striped stick on top.
  s.push({ t: "rect", x: 35, y: -1, w: 15, h: 9, c: "o" });
  s.push({ t: "px", p: stick(clap === "open") });
  return s;
}

/** Sunglasses and the slate's chalk, painted over the art without changing its outline. */
function details(g: Grid): Grid {
  const at = (rows: string[], x0: number, y0: number) =>
    rows.forEach((row, y) => [...row].forEach((c, x) => {
      if (c !== ".") g[y0 + y]![x0 + x] = c;
    }));
  // Shades: a frame across the face, the arm back over the head, reflections in the lens.
  at(["AAAAaaaaaaaaaa.", ".....aW11111a..", ".....a122222a..", ".....a223333a..", "......a3333a...", ".......aaaa...."], 18, 8 + PAD_Y);
  // Chalk on the slate: two lines of writing and a scene number.
  at(["gggggg.gggg", "...........", "gggg.gggggg", "...........", "a.ggg..gggg"], 37, 1 + PAD_Y);
  return g;
}

/** One frame, facing right. */
function frame(beak: "open" | "shut", clap: "open" | "shut") {
  const shifted = shapes(beak, clap).map((s): Shape => {
    if (s.t === "ell") return { ...s, cy: s.cy + PAD_Y };
    // As the site drew it: a polygon's points move, its sheen's centre stays.
    if (s.t === "poly") return { ...s, p: s.p.map(([x, y]) => [x, y + PAD_Y] as [number, number]) };
    if (s.t === "rect") return { ...s, y: s.y + PAD_Y };
    return { ...s, p: s.p.map(([x, y, c]) => [x, y + PAD_Y, c] as [number, number, string?]) };
  });
  return runs(details(raster(W, H, shifted)));
}

/** The four frames, drawn once. */
const FRAMES = {
  "shut-shut": frame("shut", "shut"),
  "open-shut": frame("open", "shut"),
  "shut-open": frame("shut", "open"),
  "open-open": frame("open", "open"),
} as const;

export type CrowMood = "idle" | "talk" | "happy" | "work";

const reducedMotion = () => window.matchMedia?.("(prefers-reduced-motion: reduce)").matches ?? false;

/**
 * The crow. `say` is what it's saying: each new line gets a clap of the clapperboard, and its
 * beak moves while `mood` is "talk". "happy" claps away; "work" bobs fast.
 */
export function PixelCrow(props: { class?: string; mood?: CrowMood; say?: string }) {
  const [beak, setBeak] = createSignal<"open" | "shut">("shut");
  const [clap, setClap] = createSignal<"open" | "shut">("shut");

  /** One clap: the stick up, then down. */
  let clapTimer: ReturnType<typeof setTimeout> | undefined;
  const snap = (ms = 170) => {
    if (reducedMotion()) return;
    clearTimeout(clapTimer);
    setClap("open");
    clapTimer = setTimeout(() => setClap("shut"), ms);
  };
  onCleanup(() => clearTimeout(clapTimer));

  // A new line: one clap.
  createEffect(on(() => props.say, () => snap(), { defer: true }));

  // Talking: the beak opens and shuts. Happy: claps every so often. Back to rest otherwise.
  createEffect(
    on(
      () => props.mood,
      (mood) => {
        setBeak("shut");
        if (reducedMotion()) return;
        if (mood === "talk") {
          const timer = setInterval(() => setBeak((b) => (b === "open" ? "shut" : "open")), 130);
          onCleanup(() => clearInterval(timer));
        } else if (mood === "happy") {
          snap();
          const timer = setInterval(() => snap(), 700);
          onCleanup(() => clearInterval(timer));
        }
      },
    ),
  );

  const visible = (key: keyof typeof FRAMES) => `${beak()}-${clap()}` === key;

  return (
    <svg
      viewBox={`0 0 ${W} ${H}`}
      shape-rendering="crispEdges"
      class={cx("crow overflow-visible", props.class)}
      data-mood={props.mood ?? "idle"}
      role="img"
      aria-label="Cutcrow's crow, in sunglasses, with a clapperboard"
    >
      <g class="crow-body">
        <For each={Object.keys(FRAMES) as (keyof typeof FRAMES)[]}>
          {(key) => (
            <g display={visible(key) ? "inline" : "none"}>
              <For each={FRAMES[key]}>{([x, y, width, fill]) => <rect x={x} y={y} width={width} height={1} fill={fill} />}</For>
            </g>
          )}
        </For>
      </g>
    </svg>
  );
}
