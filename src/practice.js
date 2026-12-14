import { code } from "./tiles.js";
import { applyAction, createMatch, legalActions, projectView } from "./engine.js";
import { choose } from "./cpu.js";

export const variants = ["high", "high-direct", "low", "low-direct"];
export const target = (variant) => ({
  tile: variant.startsWith("low") ? "s2" : "s5",
  source: variant.endsWith("-direct") ? 3 : 2,
});

export function readPractice(search) {
  const params = new URLSearchParams(search);
  const variant = params.get("practice");
  if (!variants.includes(variant)) return null;
  return { variant, reach: params.get("reach") !== "0" };
}

// Only suggest actions while the player follows the example. The normal
// controls remain available, including choosing the other declaration.
export function lessonStep(s, reach) {
  if (s.mode !== "practice" || s.result || s.drillDraws > s.drillUntil)
    return null;
  const p = s.p[0];
  if (p.melds.length) return null;
  const actions = legalActions(s, 0);
  if (s.seq === 0) {
    const type = reach ? "riichi" : "discard";
    return actions.find((a) => a.type === type && code(a.id) === "m9");
  }
  if (!p.river[5] || code(p.river[5].id) !== "m9") return null;
  if (s.drillDraws === 4 && s.turn === 0 && p.drawn !== null)
    return actions.find((a) => a.type === "discard" && a.id === p.drawn);
  if (s.drillDraws === s.drillUntil && p.river[6] && code(p.river[6].id) === "z4")
    return actions.find((a) => a.type === "ron");
  return null;
}

// Score each comparison with the same actions, draw order and settlement as
// on the table. These simulations never write a record or touch the live game.
export function example(variant, reach) {
  const s = createMatch({ seed: 142, mode: "practice", variant });
  while (!s.result && s.seq < 50) {
    const seat = s.phase === "turn" ? s.turn :
      [0, 1, 2, 3].find((i) => s.pending.from !== i && !(i in s.answers));
    const view = projectView(s, seat);
    const action = seat === 0
      ? lessonStep(s, reach) ?? view.actions.find((a) => a.type === "pass")
      : choose(view);
    if (!action || !applyAction(s, seat, action)) break;
  }
  if (s.result?.winner !== 0) throw Error("局面練習の手順を確認してください");
  return s;
}
