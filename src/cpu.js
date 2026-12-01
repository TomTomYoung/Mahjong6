import {
  code,
  normal,
  kinds,
  handModel,
  xiangting,
  tingpai,
  random,
} from "./tiles.js";
import { doraOf, RULE } from "./engine.js";
import scoring from "../vendor/majiang/hule.js";

export function unseen(v) {
  const counts = Object.fromEntries(kinds.map((k) => [k, 4]));
  const exposed = new Set([...v.players[v.seat].hand, ...v.indicators]);
  for (const p of v.players) {
    for (const t of p.river) exposed.add(t.id);
    for (const m of p.melds) for (const id of m.ids) exposed.add(id);
  }
  for (const id of exposed) counts[normal(code(id))]--;
  return counts;
}
function possibleYaku(h, wind, round) {
  const honors = [5, 6, 7, wind + 1, Math.floor(round / 4) + 1];
  if (
    h.menqian ||
    honors.some(
      (n) =>
        h._bingpai.z[n] >= 2 ||
        h._fulou.some((m) => m.startsWith("z" + String(n).repeat(3))),
    )
  )
    return true;
  const groups = h._fulou.map((m) => m.replaceAll("0", "5"));
  return (
    groups.every((m) => m[0] !== "z" && !/[19]/.test(m.slice(1))) ||
    ["m", "p", "s"].some((s) => groups.every((m) => m[0] === s || m[0] === "z"))
  );
}
export function choose(v) {
  const { actions, players, seat } = v,
    p = players[seat],
    h = handModel(p);
  if (!actions.length) return null;
  if (actions.length === 1) return actions[0];
  if (v.scripted && seat !== 0)
    return (
      actions.find((a) => a.type === "pass") ??
      actions.find((a) => a.type === "discard" && a.id === p.drawn) ??
      actions[0]
    );
  const win = actions.find((a) => a.type === "ron" || a.type === "tsumo");
  if (win) return win;
  const counts = unseen(v),
    wind = (seat - v.dealer + 4) % 4;
  const threats = players.filter((q, i) => i !== seat && q.riichi);
  if (v.phase === "response") {
    const now = xiangting(h);
    for (const a of actions.filter((a) =>
      ["openKan", "pon", "chi"].includes(a.type),
    )) {
      const next = h.clone().fulou(a.meld);
      if (!possibleYaku(next, wind, v.round) || (threats.length && now > 0))
        continue;
      if (a.type === "openKan") return a;
      if (
        (next.get_dapai() || []).some(
          (c) => xiangting(next.clone().dapai(c)) < now,
        )
      )
        return a;
    }
    return actions.find((a) => a.type === "pass");
  }
  const kan = actions.find((a) => a.type === "kan");
  if (kan && !threats.length) return kan;
  const options = actions.filter((a) => a.type === "discard"),
    evaluated = new Map();
  for (const a of options) {
    const c = code(a.id);
    if (evaluated.has(c)) continue;
    const next = h.clone().dapai(c),
      sh = xiangting(next);
    evaluated.set(c, { c, sh, next, action: a });
  }
  const min = Math.min(...Array.from(evaluated.values(), (x) => x.sh));
  const basic = v.difficulty === "easy",
    fold = !basic && threats.length && min >= 2;
  const rng = random(v.seedAI),
    dora = v.indicators.map((id) => normal(doraOf(code(id))));
  let best = -Infinity,
    choice = options[0];
  for (const e of evaluated.values()) {
    const { c, sh, next } = e,
      safe = threats.filter((q) =>
        q.river.some((t) => normal(code(t.id)) === normal(c)),
      ).length;
    if (sh > min && !fold) continue;
    const eff = tingpai(next) || [],
      uke = eff.reduce((n, k) => n + counts[k], 0);
    let value = -sh * 100 + uke;
    if (!basic) {
      value += safe * (fold ? 350 : sh === 1 ? 14 : 3);
      if (c[1] === "0" || dora.includes(normal(c))) value -= 5;
      if (
        c[0] === "z" &&
        [wind + 1, Math.floor(v.round / 4) + 1, 5, 6, 7].includes(+c[1]) &&
        next._bingpai.z[c[1]] === 1
      )
        value -= 3;
    }
    if (v.difficulty === "hard" && sh === min) {
      const pool = kinds.flatMap((k) => Array(counts[k]).fill(k));
      let future = 0;
      for (let i = 0; pool.length && i < 20; i++) {
        const sample = pool[rng() % pool.length];
        if (!eff.includes(sample)) continue;
        const drawn = next.clone().zimo(sample);
        if (sh === 0) {
          const result = scoring.hule(
            drawn,
            null,
            scoring.hule_param({
              rule: RULE,
              menfeng: wind,
              zhuangfeng: Math.floor(v.round / 4),
              lizhi: drawn.menqian ? 1 : 0,
              baopai: v.indicators.map(code),
            }),
          );
          if (!result?.hupai) continue;
          future += 1 + Math.min(5, result.defen / 4000);
          if (v.round % 4 === 3) {
            const before = v.scores.filter((x) => x > v.scores[seat]).length;
            const projected = v.scores.map(
              (x, j) => x + result.fenpei[(j - v.dealer + 4) % 4],
            );
            future +=
              (before - projected.filter((x) => x > projected[seat]).length) *
              2;
          }
        } else {
          let bestFollow = 0;
          for (const d of new Set(
            drawn.get_dapai().map((x) => x.slice(0, 2)),
          )) {
            const follow = drawn.clone().dapai(d);
            if (xiangting(follow) !== sh - 1) continue;
            const tiles = tingpai(follow) || [];
            bestFollow = Math.max(
              bestFollow,
              tiles.reduce(
                (n, k) => n + Math.max(0, counts[k] - (k === sample ? 1 : 0)),
                0,
              ),
            );
          }
          future += 1 + Math.min(3, bestFollow / 12);
        }
      }
      value += future * 0.35;
      if (
        v.round % 4 === 3 &&
        v.scores[seat] < Math.max(...v.scores) &&
        dora.includes(normal(c))
      )
        value -= 4;
    }
    if (value > best) {
      best = value;
      choice = e.action;
    }
  }
  return (
    actions.find((a) => a.type === "riichi" && a.id === choice.id) ?? choice
  );
}
