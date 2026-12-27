// Draws the joint on the start page: a beam (core) with a slot for each
// plugin, and the pieces that lie in them. It writes the drawing between the
// markers in public/index.html, and the sample kigumi.yml that people without
// JavaScript see. Run it after changing either:
//   node tools/page.mjs
import { readFileSync, writeFileSync } from "node:fs";
import { compose } from "../public/compose.js";

const U = 36, C = Math.cos(Math.PI / 6), n = (v) => +v.toFixed(1);
// x runs to the lower right, y to the upper right, z up.
const at = (x, y, z) => [n((x + y) * C * U), n((x - y) * 0.5 * U - z * U)];
const face = (cls, pts) => `<path class="${cls}" d="M${pts.map((p) => at(...p).join(" ")).join("L")}Z"/>`;
// A box's three faces that show: its top, its long side and its end.
const box = (k, x0, x1, y0, y1, z0, z1) => [
  face(`${k}-top`, [[x0, y0, z1], [x0, y1, z1], [x1, y1, z1], [x1, y0, z1]]),
  face(`${k}-front`, [[x0, y0, z0], [x0, y0, z1], [x1, y0, z1], [x1, y0, z0]]),
  face(`${k}-side`, [[x1, y0, z0], [x1, y0, z1], [x1, y1, z1], [x1, y1, z0]]),
].join("");
const line = (cls, a, b) => `<path class="${cls}" d="M${at(...a).join(" ")}L${at(...b).join(" ")}"/>`;

const beam = { len: 11.6, w: 2.3, h: 1.9, floor: 0.95 };
const slot = { w: 1.35, first: 1.15, step: 2.6 };
const piece = { y0: -1.5, y1: 4.7, h: 1.4 };
const names = ["auth-oidc", "catalog", "workflow-dagu", "notify-email"];

const out = [
  face("shade", [[0.5, -0.9, 0], [0.5, beam.w, 0], [beam.len + 0.5, beam.w, 0], [beam.len + 0.5, -0.9, 0]]),
  box("beam", 0, beam.len, 0, beam.w, 0, beam.floor),
];
let x = 0;
names.forEach((name, i) => {
  const s = slot.first + i * slot.step, e = s + slot.w;
  out.push(box("beam", x, s, 0, beam.w, beam.floor, beam.h));
  const z = beam.floor + piece.h;
  const grain = [0.14, 0.3, 1.2].map((g, j) =>
    line("grain", [s + g, piece.y0 + 0.2 + j * 0.5, z], [s + g, piece.y1 - 0.3 - j * 0.7, z])).join("");
  const [tx, ty] = at(s + slot.w * 0.66, piece.y0 + 0.35, z);
  out.push(`<g class="piece" data-slot="${i}" style="--i:${i}">${box("piece", s, e, piece.y0, piece.y1, beam.floor, z)}${grain}` +
    `<text transform="matrix(${n(C * 10) / 10} -.5 ${n(C * 10) / 10} .5 ${tx} ${ty})">${name}</text></g>`);
  x = e;
});
out.push(box("beam", x, beam.len, 0, beam.w, beam.floor, beam.h));
// Core's name goes on the beam's end, the one face no piece covers.
["kigumi", "core"].forEach((word, i) => {
  const [cx, cy] = at(beam.len, 0.27, beam.h - 0.82 - i * 0.62);
  out.push(`<text class="core" transform="matrix(.87 -.5 0 1 ${cx} ${cy})">${word}</text>`);
});

const [left] = at(0, 0, 0), [right] = at(slot.first + 3 * slot.step + slot.w, piece.y1, 0);
const top = at(slot.first, piece.y1, beam.floor + piece.h)[1] - 12, bottom = at(beam.len, 0, 0)[1] + 8;
const svg = `<svg viewBox="${n(left - 22)} ${n(top)} ${n(right - left + 30)} ${n(bottom - top)}" role="img" aria-label="A beam named kigumi core with four plugins slotted into it: ${names.join(", ")}">\n${out.join("\n")}\n</svg>`;

const file = new URL("../public/index.html", import.meta.url);
const html = readFileSync(file, "utf8");
const marks = /(<!-- joint -->)[\s\S]*?(<!-- \/joint -->)/;
if (!marks.test(html)) throw new Error("public/index.html has no joint markers");
const yaml = compose({ auth: "oidc", from: "git", with: ["workflows"] });
writeFileSync(file, html
  .replace(marks, (_, a, b) => `${a}\n${svg}\n${b}`)
  .replace(/(<!-- yaml -->)[\s\S]*?(<!-- \/yaml -->)/, (_, a, b) => a + yaml.replace(/</g, "&lt;") + b));
