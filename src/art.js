import { code, tileName, honors } from "./tiles.js";
const cache = new Map(),
  ink = "#233943",
  jade = "#166750",
  red = "#b63337",
  navy = "#264865";
const arrangements = {
  1: [[50, 58]],
  2: [
    [50, 36],
    [50, 81],
  ],
  3: [
    [33, 31],
    [50, 58],
    [67, 85],
  ],
  4: [
    [32, 36],
    [68, 36],
    [32, 80],
    [68, 80],
  ],
  5: [
    [30, 29],
    [70, 29],
    [50, 58],
    [30, 87],
    [70, 87],
  ],
  6: [
    [32, 28],
    [68, 28],
    [32, 58],
    [68, 58],
    [32, 88],
    [68, 88],
  ],
  7: [
    [31, 24],
    [50, 37],
    [69, 50],
    [31, 68],
    [69, 68],
    [31, 91],
    [69, 91],
  ],
  8: [
    [33, 21],
    [67, 21],
    [33, 45],
    [67, 45],
    [33, 70],
    [67, 70],
    [33, 94],
    [67, 94],
  ],
  9: [
    [24, 28],
    [50, 28],
    [76, 28],
    [24, 58],
    [50, 58],
    [76, 58],
    [24, 88],
    [50, 88],
    [76, 88],
  ],
};
function circle(c, x, y, r, color) {
  c.beginPath();
  c.arc(x, y, r, 0, Math.PI * 2);
  c.fillStyle = color;
  c.fill();
}
function glyph(c, text, x, y, size, color) {
  c.fillStyle = color;
  c.font =
    "900 " +
    size +
    'px "Yu Mincho","Noto Serif CJK JP","Hiragino Mincho ProN",serif';
  c.textAlign = "center";
  c.textBaseline = "middle";
  c.fillText(text, x, y);
}
function bamboo(c, x, y, scale, color) {
  c.save();
  c.translate(x, y);
  c.scale(scale, scale);
  c.strokeStyle = color;
  c.lineWidth = 7;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(-2, 11);
  c.lineTo(2, -11);
  c.stroke();
  c.lineWidth = 3;
  for (const v of [-8, 0, 8]) {
    c.beginPath();
    c.moveTo(-5, v);
    c.lineTo(4, v + 1.5);
    c.stroke();
  }
  c.restore();
}
function bird(c) {
  c.strokeStyle = jade;
  c.lineWidth = 4;
  c.lineCap = "round";
  c.beginPath();
  c.moveTo(24, 91);
  c.quadraticCurveTo(55, 97, 78, 86);
  c.stroke();
  c.fillStyle = jade;
  c.beginPath();
  c.moveTo(25, 80);
  c.bezierCurveTo(52, 62, 40, 37, 58, 33);
  c.bezierCurveTo(71, 27, 77, 40, 70, 45);
  c.bezierCurveTo(65, 58, 65, 74, 44, 79);
  c.lineTo(17, 91);
  c.closePath();
  c.fill();
  c.fillStyle = navy;
  c.beginPath();
  c.moveTo(56, 49);
  c.quadraticCurveTo(59, 71, 28, 80);
  c.quadraticCurveTo(48, 56, 56, 49);
  c.fill();
  c.strokeStyle = ink;
  c.lineWidth = 2;
  for (const x of [51, 57]) {
    c.beginPath();
    c.moveTo(x, 76);
    c.lineTo(x - 3, 91);
    c.stroke();
  }
  circle(c, 65, 38, 2, "#fff4cf");
  c.fillStyle = red;
  c.beginPath();
  c.moveTo(71, 38);
  c.lineTo(82, 42);
  c.lineTo(70, 44);
  c.fill();
}
export function face(p) {
  if (cache.has(p)) return cache.get(p);
  const canvas = document.createElement("canvas");
  canvas.width = 200;
  canvas.height = 240;
  const c = canvas.getContext("2d");
  c.scale(2, 2);
  const suit = p[0],
    n = Number(p[1]) || 5;
  if (suit === "m") {
    glyph(c, "一二三四五六七八九"[n - 1], 50, 39, 53, p[1] === "0" ? red : ink);
    glyph(c, "萬", 50, 86, 49, red);
  } else if (suit === "z") {
    if (n === 5) {
      c.strokeStyle = navy;
      c.lineWidth = 4;
      c.strokeRect(20, 18, 60, 83);
      c.lineWidth = 1;
      c.strokeRect(24, 22, 52, 75);
    } else
      glyph(
        c,
        honors[n - 1],
        50,
        61,
        n === 6 ? 70 : 76,
        n === 7 ? red : n === 6 ? jade : ink,
      );
  } else if (suit === "s" && n === 1) bird(c);
  else {
    for (const [i, [x, y]] of arrangements[n].entries()) {
      const color =
        p[1] === "0"
          ? red
          : suit === "s"
            ? n >= 5 && i === 2
              ? red
              : jade
            : n === 1
              ? jade
              : n === 2
                ? i
                  ? navy
                  : jade
                : n === 5 && i === 2
                  ? red
                  : n === 3
                    ? [jade, red, navy][i]
                    : n === 9
                      ? [jade, red, navy][Math.floor(i / 3)]
                      : navy;
      if (suit === "s") bamboo(c, x, y, n <= 4 ? 1.24 : 0.88, color);
      else {
        const r = n === 1 ? 29 : n <= 4 ? 14 : n === 5 ? 12 : 10.7;
        circle(c, x, y, r, color);
        circle(c, x, y, r * 0.73, "#f5eacb");
        circle(c, x, y, r * 0.57, color);
        circle(c, x, y, r * 0.21, "#f5eacb");
        if (n === 1)
          for (let a = 0; a < 8; a++)
            circle(
              c,
              x + Math.cos((a * Math.PI) / 4) * 13,
              y + Math.sin((a * Math.PI) / 4) * 13,
              2,
              "#f5eacb",
            );
      }
    }
  }
  const variable = "--face-" + p;
  document.documentElement.style.setProperty(
    variable,
    "url(" + canvas.toDataURL() + ")",
  );
  const reference = "var(" + variable + ")";
  cache.set(p, reference);
  return reference;
}
export function tile(id, cls = "", button = false) {
  const p = typeof id === "number" ? code(id) : id,
    node = document.createElement(button ? "button" : "span");
  node.className = "tile " + cls + (p[1] === "0" ? " red-five" : "");
  node.setAttribute("aria-label", tileName(p));
  node.title = tileName(p);
  node.style.setProperty("--face", face(p));
  if (button) node.type = "button";
  return node;
}
