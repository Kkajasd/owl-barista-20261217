// Brewed to Perfection: a 1024x1024 storybook PNG of a tiny sleepy owl
// barista standing on the cafe counter in a teal apron, one eye half-shut,
// feathers ruffled, pouring steamed milk from a steel pitcher into a mug
// nearly as tall as she is -- revealing a hilariously crooked heart.
// Pure Node stdlib: a tiny supersampling rasterizer (ellipses, polygons,
// capsules, rounded rects, arcs) plus a PNG encoder over zlib.
import { mkdirSync, writeFileSync } from "node:fs";
import { deflateSync } from "node:zlib";

const SS = 2; // supersample factor
const W = 1024 * SS;
const buf = new Uint8Array(W * W * 3);

type RGB = [number, number, number];
const C = {
  wall: [246, 227, 197] as RGB,
  wallLow: [238, 211, 174] as RGB,
  glow: [252, 238, 205] as RGB,
  sky: [251, 205, 150] as RGB,
  skyLow: [248, 172, 122] as RGB,
  sun: [255, 224, 130] as RGB,
  hill: [196, 138, 96] as RGB,
  wood: [146, 94, 54] as RGB,
  woodTop: [172, 116, 68] as RGB,
  woodDark: [116, 72, 40] as RGB,
  woodLine: [96, 58, 32] as RGB,
  teal: [38, 122, 112] as RGB,
  tealDark: [26, 92, 84] as RGB,
  tealLight: [64, 150, 138] as RGB,
  terra: [200, 85, 61] as RGB,
  terraDark: [164, 62, 44] as RGB,
  cream: [250, 240, 220] as RGB,
  coffee: [110, 66, 38] as RGB,
  coffeeDark: [84, 48, 27] as RGB,
  milk: [255, 252, 244] as RGB,
  steel: [196, 204, 210] as RGB,
  steelDark: [140, 152, 160] as RGB,
  steelLight: [228, 234, 238] as RGB,
  owl: [138, 90, 59] as RGB,
  owlDark: [107, 66, 38] as RGB,
  owlLine: [82, 50, 30] as RGB,
  face: [243, 221, 186] as RGB,
  belly: [247, 230, 198] as RGB,
  lid: [232, 201, 158] as RGB,
  ink: [52, 36, 28] as RGB,
  beak: [238, 140, 52] as RGB,
  pink: [242, 150, 140] as RGB,
  white: [255, 255, 255] as RGB,
  chalk: [70, 84, 78] as RGB,
  chalkLine: [214, 226, 214] as RGB,
  gold: [240, 196, 64] as RGB,
  red: [198, 70, 60] as RGB,
  leaf: [96, 150, 92] as RGB,
};

function px(x: number, y: number, c: RGB) {
  if (x < 0 || y < 0 || x >= W || y >= W) return;
  const i = (y * W + x) * 3;
  buf[i] = c[0]; buf[i + 1] = c[1]; buf[i + 2] = c[2];
}

function rect(x0: number, y0: number, x1: number, y1: number, c: RGB) {
  for (let y = Math.floor(y0 * SS); y < y1 * SS; y++)
    for (let x = Math.floor(x0 * SS); x < x1 * SS; x++) px(x, y, c);
}

function ellipse(cx: number, cy: number, rx: number, ry: number, c: RGB, rot = 0) {
  const cos = Math.cos(rot), sin = Math.sin(rot);
  const R = Math.max(rx, ry) + 2;
  for (let y = Math.floor((cy - R) * SS); y < (cy + R) * SS; y++)
    for (let x = Math.floor((cx - R) * SS); x < (cx + R) * SS; x++) {
      const dx = x / SS - cx, dy = y / SS - cy;
      const u = (dx * cos + dy * sin) / rx, v = (-dx * sin + dy * cos) / ry;
      if (u * u + v * v <= 1) px(x, y, c);
    }
}

function rrect(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB) {
  for (let y = Math.floor(y0 * SS); y < y1 * SS; y++)
    for (let x = Math.floor(x0 * SS); x < x1 * SS; x++) {
      const xx = x / SS, yy = y / SS;
      const qx = Math.max(x0 + r - xx, xx - (x1 - r), 0);
      const qy = Math.max(y0 + r - yy, yy - (y1 - r), 0);
      if (qx * qx + qy * qy <= r * r) px(x, y, c);
    }
}

function poly(pts: [number, number][], c: RGB) {
  const ys = pts.map((p) => p[1]);
  const y0 = Math.floor(Math.min(...ys)), y1 = Math.ceil(Math.max(...ys));
  for (let y = y0 * SS; y < y1 * SS; y++) {
    const yy = y / SS;
    const xs: number[] = [];
    for (let i = 0; i < pts.length; i++) {
      const [ax, ay] = pts[i], [bx, by] = pts[(i + 1) % pts.length];
      if ((ay <= yy && by > yy) || (by <= yy && ay > yy))
        xs.push(ax + ((yy - ay) / (by - ay)) * (bx - ax));
    }
    xs.sort((a, b) => a - b);
    for (let i = 0; i + 1 < xs.length; i += 2)
      for (let x = Math.floor(xs[i] * SS); x < xs[i + 1] * SS; x++) px(x, y, c);
  }
}

function capsule(x0: number, y0: number, x1: number, y1: number, r: number, c: RGB) {
  const steps = Math.max(1, Math.ceil(Math.hypot(x1 - x0, y1 - y0) * SS));
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    ellipse(x0 + (x1 - x0) * t, y0 + (y1 - y0) * t, r, r, c);
  }
}

// thick arc: centre, radii, angle range in radians, stroke radius
function arc(cx: number, cy: number, rx: number, ry: number,
             a0: number, a1: number, r: number, c: RGB) {
  const steps = Math.max(8, Math.ceil(Math.abs(a1 - a0) * Math.max(rx, ry) * SS));
  for (let i = 0; i <= steps; i++) {
    const a = a0 + ((a1 - a0) * i) / steps;
    ellipse(cx + rx * Math.cos(a), cy + ry * Math.sin(a), r, r, c);
  }
}

// parametric heart, deliberately lopsided: left lobe fat, right lobe
// pinched, whole shape rotated and sheared so the tail bends sideways.
// squash/shear/rot are tunable: the coffee heart is flattened for the
// surface perspective, small badges stay near-upright so they still read.
function crookedHeart(cx: number, cy: number, s: number, c: RGB,
                      squash = 0.55, shearK = 0.26, rot = -0.2) {
  const pts: [number, number][] = [];
  for (let i = 0; i < 90; i++) {
    const t = (i / 90) * Math.PI * 2;
    let x = 16 * Math.pow(Math.sin(t), 3);
    const y = 13 * Math.cos(t) - 5 * Math.cos(2 * t) - 2 * Math.cos(3 * t) - Math.cos(4 * t);
    x *= x < 0 ? 1.26 : 0.74;              // one lobe much bigger
    const yy = -y * squash;
    const shear = x + yy * shearK;           // tail leans sideways
    const cos = Math.cos(rot), sin = Math.sin(rot);
    pts.push([cx + (shear * cos - yy * sin) * s, cy + (shear * sin + yy * cos) * s]);
  }
  poly(pts, c);
}

function sparkle(cx: number, cy: number, s: number, c: RGB) {
  poly([[cx, cy - s], [cx + s * 0.22, cy - s * 0.22], [cx + s, cy],
        [cx + s * 0.22, cy + s * 0.22], [cx, cy + s],
        [cx - s * 0.22, cy + s * 0.22], [cx - s, cy],
        [cx - s * 0.22, cy - s * 0.22]], c);
}

function bean(cx: number, cy: number, rot: number) {
  ellipse(cx, cy, 15, 10, C.coffeeDark, rot);
  const cos = Math.cos(rot), sin = Math.sin(rot);
  capsule(cx - 11 * cos, cy - 11 * sin, cx + 11 * cos, cy + 11 * sin, 2.2, C.coffee);
}

// ---- cafe backdrop ----
rect(0, 0, 1024, 1024, C.wall);
rect(0, 560, 1024, 1024, C.wallLow);
ellipse(512, 430, 560, 380, C.glow);

// arched sunrise window, top left
rrect(56, 150, 300, 470, 26, C.wood);
ellipse(178, 150, 122, 122, C.wood);
rrect(74, 168, 282, 452, 18, C.sky);
ellipse(178, 168, 104, 104, C.sky);
rect(74, 330, 282, 452, C.skyLow);
ellipse(178, 330, 104, 40, C.skyLow);
ellipse(178, 300, 52, 52, C.sun);
ellipse(132, 452, 62, 40, C.hill);
ellipse(238, 458, 52, 44, C.hill);
capsule(178, 70, 178, 452, 7, C.wood);
capsule(74, 300, 282, 300, 7, C.wood);
rrect(44, 452, 312, 478, 10, C.woodTop);
// little plant on the sill
poly([[238, 452], [286, 452], [278, 416], [246, 416]], C.terra);
ellipse(262, 398, 13, 26, C.leaf, -0.4);
ellipse(240, 406, 11, 22, C.leaf, -0.9);
ellipse(284, 406, 11, 22, C.leaf, 0.9);

// bunting across the top
arc(512, -330, 620, 420, Math.PI * 0.28, Math.PI * 0.72, 3, C.woodLine);
const flagCols = [C.terra, C.teal, C.gold, C.pink, C.tealLight, C.red, C.gold, C.teal];
for (let i = 0; i < 8; i++) {
  const a = Math.PI * (0.315 + i * 0.053);
  const x = 512 + 620 * Math.cos(a), y = -330 + 420 * Math.sin(a);
  poly([[x - 26, y], [x + 26, y + 4], [x, y + 52]], flagCols[i]);
}

// pendant lamps
for (const lx of [430, 800]) {
  capsule(lx, 0, lx, 96, 3, C.ink);
  poly([[lx - 52, 150], [lx + 52, 150], [lx + 20, 92], [lx - 20, 92]], C.tealDark);
  ellipse(lx, 158, 20, 14, C.sun);
  ellipse(lx, 210, 86, 40, C.glow);
}

// shelf with jars, top right
rrect(726, 238, 986, 258, 8, C.wood);
for (const [jx, jc] of [[762, C.terra], [828, C.teal], [894, C.gold]] as [number, RGB][]) {
  rrect(jx - 26, 172, jx + 26, 238, 10, jc);
  rrect(jx - 28, 160, jx + 28, 176, 6, C.woodDark);
  ellipse(jx, 205, 13, 16, C.cream);
}
rrect(936, 196, 978, 238, 8, C.cream);
arc(982, 216, 14, 14, -Math.PI / 2, Math.PI / 2, 5, C.cream);

// chalkboard menu with a chalk crooked heart, mid right
rrect(768, 300, 982, 500, 12, C.wood);
rrect(784, 316, 966, 484, 8, C.chalk);
crookedHeart(875, 382, 2.3, C.chalkLine, 0.95, 0.3, -0.28);
capsule(820, 442, 930, 442, 4, C.chalkLine);
capsule(842, 464, 908, 464, 4, C.chalkLine);

// ---- counter ----
rect(0, 806, 1024, 852, C.woodTop);
rect(0, 806, 1024, 820, C.wood);
for (let x = 90; x < 1024; x += 150) capsule(x, 824, x - 26, 848, 3, C.woodLine);
rect(0, 852, 1024, 1024, C.woodDark);
for (let x = 60; x < 1024; x += 190) {
  rrect(x, 884, x + 140, 992, 12, C.wood);
  rrect(x + 14, 898, x + 126, 978, 10, C.woodDark);
}
// hanging towel on the counter front, folded over a rail
capsule(84, 864, 216, 864, 6, C.steelDark);
rrect(96, 864, 204, 968, 8, C.cream);
rect(96, 864, 204, 884, C.teal);
capsule(96, 928, 204, 928, 5, C.tealLight);
capsule(96, 948, 204, 948, 5, C.tealLight);

// croissant plate, far left of the counter
ellipse(128, 800, 92, 20, C.cream);
ellipse(128, 794, 92, 20, C.white);
arc(128, 786, 56, 30, Math.PI * 1.05, Math.PI * 1.95, 17, [222, 160, 84]);
arc(128, 786, 34, 18, Math.PI * 1.1, Math.PI * 1.9, 13, [196, 128, 58]);
capsule(96, 758, 108, 782, 4, C.woodLine);
capsule(128, 752, 128, 780, 4, C.woodLine);
capsule(160, 758, 148, 782, 4, C.woodLine);

// ---- the giant mug (right) ----
ellipse(712, 818, 196, 30, C.cream);          // saucer
ellipse(712, 810, 196, 30, C.white);
ellipse(712, 812, 150, 21, [232, 220, 200]);
arc(884, 742, 62, 74, -Math.PI * 0.46, Math.PI * 0.46, 21, C.terraDark); // handle
arc(884, 742, 62, 74, -Math.PI * 0.46, Math.PI * 0.46, 13, C.terra);
poly([[548, 648], [876, 648], [852, 800], [572, 800]], C.terra);          // body
ellipse(712, 800, 140, 26, C.terra);
ellipse(712, 648, 164, 54, C.terraDark);       // rim
ellipse(712, 644, 152, 47, C.cream);
ellipse(712, 644, 140, 41, C.coffee);          // coffee surface
ellipse(660, 632, 60, 15, C.coffeeDark);
// THE crooked heart, big and unmistakable: tan shadow copy underneath
// for definition, then the milk heart leaning drunkenly to one side
crookedHeart(694, 652, 4.25, [222, 196, 160]);
crookedHeart(690, 646, 4.25, C.milk);
ellipse(606, 668, 17, 8, C.milk);              // stray splat
ellipse(828, 624, 12, 6, C.milk);
// milk drip escaping down the mug front
capsule(612, 668, 606, 736, 9, C.milk);
ellipse(606, 744, 13, 16, C.milk);
// painted stripe + tiny heart badge on the mug
capsule(566, 716, 858, 716, 7, C.cream);
crookedHeart(712, 760, 1.5, C.cream, 0.95, 0.3, -0.28);
// steam: gentle S-curve wisps either side of the pour, drawn as many
// short segments along a sine so they curl instead of zigzagging
for (const [sx, sy] of [[566, 606], [852, 596]] as [number, number][]) {
  let px0 = sx, py0 = sy;
  for (let i = 1; i <= 12; i++) {
    const t = i / 12;
    const nx = sx + Math.sin(t * Math.PI * 1.6) * 13;
    const ny = sy - t * 112;
    capsule(px0, py0, nx, ny, 5.5 - t * 2.5, [253, 248, 236]);
    px0 = nx; py0 = ny;
  }
}

// scattered beans
bean(500, 828, 0.5); bean(548, 842, -0.4); bean(916, 836, 0.9); bean(466, 812, 1.2);

// ---- the tiny sleepy owl barista (left, standing on the counter) ----
// tail feathers peeking behind
poly([[268, 760], [196, 824], [252, 838], [300, 790]], C.owlDark);
poly([[300, 786], [238, 846], [292, 850], [330, 800]], C.owl);
// feet
for (const fx of [322, 428]) {
  capsule(fx - 26, 818, fx + 26, 818, 10, C.beak);
  capsule(fx - 24, 818, fx - 34, 806, 7, C.beak);
  capsule(fx + 24, 818, fx + 34, 806, 7, C.beak);
}
// body: one round sleepy blob
ellipse(375, 592, 178, 238, C.owl);
ellipse(375, 592, 178, 238, C.owl);
// ruffled side feathers sticking out
for (const [fx, fy, dx, dy] of [
  [212, 520, -44, -18], [206, 590, -48, 6], [222, 660, -42, 26],
  [538, 520, 40, -26], [546, 600, 46, 2],
] as [number, number, number, number][]) {
  capsule(fx, fy, fx + dx, fy + dy, 13, C.owlDark);
  capsule(fx, fy, fx + dx * 0.8, fy + dy * 0.8, 8, C.owl);
}
// belly
ellipse(375, 668, 118, 148, C.belly);
// chest feather scallops above the apron bib
for (const [sx, sy] of [[322, 566], [375, 578], [428, 566], [348, 596], [402, 596]] as [number, number][])
  arc(sx, sy, 24, 15, Math.PI * 0.12, Math.PI * 0.88, 4, C.lid);

// apron: bib, skirt, straps, pocket, heart patch
capsule(318, 540, 300, 452, 11, C.tealDark);   // neck straps
capsule(432, 540, 450, 452, 11, C.tealDark);
poly([[306, 548], [444, 548], [470, 806], [280, 806]], C.teal);
ellipse(375, 806, 95, 18, C.teal);
capsule(292, 636, 458, 636, 8, C.tealDark);    // waistband
// waist bow at her left side
poly([[292, 636], [238, 606], [246, 664]], C.tealLight);
poly([[292, 636], [244, 676], [282, 686]], C.tealDark);
ellipse(292, 640, 13, 13, C.tealDark);
// pocket with a spoon poking out
rrect(330, 700, 420, 778, 12, C.tealDark);
rrect(338, 708, 412, 770, 10, C.tealLight);
capsule(398, 712, 424, 664, 6, C.steelDark);
ellipse(428, 656, 11, 15, C.steel, 0.5);
// crooked heart patch on the bib (she sewed it herself)
crookedHeart(375, 590, 1.7, C.pink, 0.95, 0.3, -0.28);

// left wing raised in a sleepy wave / proud ta-da: tapered feather
// fan, thick at the shoulder and narrowing to three feather tips
for (let i = 0; i <= 10; i++) {
  const t = i / 10;
  ellipse(238 - 66 * t, 626 - 104 * t, 40 - 17 * t, 40 - 17 * t, C.owlDark);
}
for (let i = 0; i <= 10; i++) {
  const t = i / 10;
  ellipse(240 - 62 * t, 622 - 98 * t, 31 - 13 * t, 31 - 13 * t, C.owl);
}
for (const [tx, ty] of [[146, 478], [172, 466], [200, 480]] as [number, number][])
  capsule(172, 516, tx, ty, 11, C.owlDark);
capsule(196, 560, 172, 520, 4, C.owlLine);     // feather grooves
capsule(222, 584, 192, 536, 4, C.owlLine);

// right wing stretched out, holding the pitcher handle (also tapered)
for (let i = 0; i <= 10; i++) {
  const t = i / 10;
  ellipse(508 + 88 * t, 616 - 88 * t, 40 - 16 * t, 40 - 16 * t, C.owlDark);
}
for (let i = 0; i <= 10; i++) {
  const t = i / 10;
  ellipse(510 + 82 * t, 612 - 82 * t, 31 - 12 * t, 31 - 12 * t, C.owl);
}
capsule(540, 580, 578, 542, 4, C.owlLine);

// face: two cream discs
ellipse(318, 472, 72, 80, C.face);
ellipse(432, 472, 72, 80, C.face);
ellipse(375, 522, 58, 44, C.face);
// ear tufts, thoroughly ruffled: short jagged feather spikes
poly([[254, 404], [222, 322], [276, 362], [268, 314], [322, 368], [314, 400]], C.owlDark);
poly([[496, 404], [528, 318], [474, 360], [482, 310], [428, 366], [436, 400]], C.owlDark);
ellipse(298, 330, 9, 24, C.owlDark, -0.35);    // stray ruffled cowlicks
ellipse(454, 328, 9, 24, C.owlDark, 0.35);
ellipse(366, 322, 10, 26, C.owlDark, -0.3);
ellipse(398, 324, 9, 22, C.owlDark, 0.45);
// sleepy brows
arc(318, 428, 36, 16, Math.PI * 1.15, Math.PI * 1.8, 6, C.owlLine);
arc(432, 424, 36, 16, Math.PI * 1.2, Math.PI * 1.85, 6, C.owlLine);
// LEFT eye: half-shut, lid drooping, lashes
ellipse(318, 478, 34, 38, C.white);
ellipse(326, 492, 17, 19, C.ink);
ellipse(320, 484, 5, 6, C.white);
ellipse(318, 448, 38, 28, C.lid);
arc(318, 466, 36, 22, Math.PI * 0.08, Math.PI * 0.92, 6, C.owlLine);
capsule(288, 486, 274, 496, 5, C.owlLine);
capsule(348, 486, 362, 496, 5, C.owlLine);
// RIGHT eye: wide open, staring down at the pour
ellipse(432, 478, 34, 40, C.white);
ellipse(444, 494, 18, 21, C.ink);
ellipse(438, 486, 6, 7, C.white);
arc(432, 452, 36, 24, Math.PI * 1.08, Math.PI * 1.92, 6, C.owlLine);
// tiny beak, slightly open with concentration
poly([[356, 520], [394, 520], [375, 548]], C.beak);
poly([[364, 536], [386, 536], [375, 552]], [196, 96, 40]);
// blush
ellipse(262, 532, 26, 14, C.pink);
ellipse(488, 532, 26, 14, C.pink);
// one loose feather stuck to her cheek
ellipse(478, 566, 10, 26, C.face, 0.7);

// sleepy Zzz drifting up-left
for (const [zx, zy, zs] of [[196, 330, 20], [152, 268, 27], [98, 196, 36]] as [number, number, number][]) {
  capsule(zx - zs / 2, zy - zs / 2, zx + zs / 2, zy - zs / 2, 6, C.teal);
  capsule(zx + zs / 2, zy - zs / 2, zx - zs / 2, zy + zs / 2, 6, C.teal);
  capsule(zx - zs / 2, zy + zs / 2, zx + zs / 2, zy + zs / 2, 6, C.teal);
}

// ---- steel milk pitcher, tilted over the mug ----
// handle gripped by the wing
arc(598, 512, 34, 44, Math.PI * 0.55, Math.PI * 1.5, 11, C.steelDark);
// body: trapezoid leaning toward the mug
poly([[612, 452], [716, 478], [700, 592], [626, 578]], C.steel);
poly([[612, 452], [716, 478], [712, 512], [618, 488]], C.steelLight);
ellipse(664, 464, 56, 17, C.steelDark, 0.24);  // open top
ellipse(664, 462, 46, 12, C.milk, 0.24);       // milk inside
// spout lip pointing down at the coffee
poly([[700, 540], [742, 566], [706, 592]], C.steel);
capsule(626, 500, 634, 566, 7, C.steelLight);  // shine
// wing-tip feathers wrapped on the handle
for (const [tx, ty] of [[584, 492], [576, 520], [584, 548]] as [number, number][])
  capsule(596, 520, tx, ty, 11, C.owlDark);

// the pour: a thin wobbly white stream landing on the heart's edge
capsule(738, 572, 730, 612, 6, C.milk);
capsule(730, 612, 738, 642, 5, C.milk);
ellipse(740, 646, 13, 7, C.milk);              // splash where it lands
ellipse(742, 606, 6, 9, C.milk);               // stray droplets
ellipse(706, 596, 5, 8, C.milk);
ellipse(752, 640, 5, 7, C.milk);

// proud sparkles around the finished (crooked) heart
sparkle(560, 586, 22, C.gold);
sparkle(872, 580, 26, C.gold);
sparkle(812, 690, 16, C.gold);
sparkle(520, 700, 15, C.gold);

// ---- downsample + PNG encode ----
const raw = Buffer.alloc(1024 * (1 + 1024 * 3));
for (let y = 0; y < 1024; y++) {
  raw[y * (1 + 3072)] = 0;
  for (let x = 0; x < 1024; x++) {
    for (let ch = 0; ch < 3; ch++) {
      let s = 0;
      for (let dy = 0; dy < SS; dy++)
        for (let dx = 0; dx < SS; dx++)
          s += buf[((y * SS + dy) * W + x * SS + dx) * 3 + ch];
      raw[y * (1 + 3072) + 1 + x * 3 + ch] = Math.round(s / (SS * SS));
    }
  }
}

const crcTable = new Int32Array(256).map((_, n) => {
  let c = n;
  for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1;
  return c;
});
function crc32(b: Buffer): number {
  let c = -1;
  for (const byte of b) c = crcTable[(c ^ byte) & 0xff] ^ (c >>> 8);
  return (c ^ -1) >>> 0;
}
function chunk(type: string, data: Buffer): Buffer {
  const len = Buffer.alloc(4); len.writeUInt32BE(data.length);
  const body = Buffer.concat([Buffer.from(type, "ascii"), data]);
  const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(body));
  return Buffer.concat([len, body, crc]);
}
const ihdr = Buffer.alloc(13);
ihdr.writeUInt32BE(1024, 0); ihdr.writeUInt32BE(1024, 4);
ihdr[8] = 8; ihdr[9] = 2; // 8-bit RGB
const png = Buffer.concat([
  Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
  chunk("IHDR", ihdr),
  chunk("IDAT", deflateSync(raw, { level: 9 })),
  chunk("IEND", Buffer.alloc(0)),
]);

mkdirSync("/output", { recursive: true });
writeFileSync("/output/entry.png", png);
console.log(`wrote /output/entry.png ${png.length} bytes`);
