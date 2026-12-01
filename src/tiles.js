import Shoupai from "../vendor/majiang/shoupai.js";
import analysis from "../vendor/majiang/xiangting.js";
export { Shoupai };
export const { xiangting, tingpai } = analysis;
export const winds = ["東", "南", "西", "北"];
export const honors = [...winds, "白", "發", "中"];
export const kinds = ["m", "p", "s", "z"].flatMap((s) =>
  Array.from({ length: s === "z" ? 7 : 9 }, (_, i) => s + (i + 1)),
);
export function code(id) {
  const k = Math.floor(id / 4),
    tile = kinds[k];
  return k < 27 && tile[1] === "5" && id % 4 === 0 ? tile[0] + "0" : tile;
}
export const normal = (p) => p.replace("0", "5");
export function tileName(p) {
  if (typeof p === "number") p = code(p);
  if (p[0] === "z") return honors[Number(p[1]) - 1];
  return (
    (p[1] === "0" ? "赤五" : "一二三四五六七八九"[Number(p[1]) - 1]) +
    { m: "萬", p: "筒", s: "索" }[p[0]]
  );
}
export function handModel(player) {
  const h = new Shoupai(player.hand.map(code));
  h._fulou = player.melds.map((m) => m.code);
  h._zimo = player.drawn !== null ? code(player.drawn) : player.afterCall;
  h._lizhi = Boolean(player.riichi);
  return h;
}
export function waits(h) {
  if (xiangting(h) !== 0) return [];
  const owned = h._fulou.flatMap((m) =>
    [...m.matchAll(/\d/g)].map((x) => normal(m[0] + x[0])),
  );
  return (tingpai(h) || []).filter(
    (p) =>
      h._bingpai[p[0]][Number(p[1])] + owned.filter((t) => t === p).length < 4,
  );
}
export function random(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return (t ^ (t >>> 14)) >>> 0;
  };
}
export function shuffle(seed) {
  const deck = Array.from({ length: 136 }, (_, i) => i),
    next = random(seed);
  for (let i = 135; i > 0; i--) {
    const n = i + 1,
      limit = 0x100000000 - (0x100000000 % n);
    let v;
    do {
      v = next();
    } while (v >= limit);
    const j = v % n;
    [deck[i], deck[j]] = [deck[j], deck[i]];
  }
  return deck;
}
export function sortHand(p) {
  return [...p.hand].sort((a, b) =>
    a === p.drawn ? 1 : b === p.drawn ? -1 : a - b,
  );
}
