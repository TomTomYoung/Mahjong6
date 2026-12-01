import { test } from "node:test";
import assert from "node:assert/strict";
import {
  createMatch,
  applyAction,
  legalActions,
  score,
  ensureIntegrity,
  ranking,
  projectView,
  indicators,
  furiten,
} from "../src/engine.js";
import { choose, unseen } from "../src/cpu.js";
import { code, normal, shuffle, handModel, waits } from "../src/tiles.js";
const list = (text) =>
  [...text.matchAll(/([mpsz])(\d+)/g)].flatMap(([, s, nums]) =>
    [...nums].map((d) => s + d),
  );
function fixture(
  hands,
  { dealer = 3, front = "z5", under = "z6", draw, river = {}, seat = 0 } = {},
) {
  const s = createMatch({ seed: 100, mode: "single" }),
    deck = shuffle(53);
  function take(p) {
    const i = deck.findIndex((x) => code(x) === p);
    assert.notEqual(i, -1, p);
    return deck.splice(i, 1)[0];
  }
  s.dealer = dealer;
  s.round = 0;
  s.origin = dealer;
  s.turn = seat;
  s.opening = false;
  s.phase = "turn";
  for (const p of s.p) {
    p.hand = [];
    p.drawn = null;
    p.melds = [];
    p.river = [];
    p.draws = 4;
  }
  const a = take(front),
    b = take(under);
  for (const [i, hand] of Object.entries(hands))
    s.p[i].hand = list(hand).map(take);
  for (const [i, values] of Object.entries(river))
    s.p[i].river = list(values).map((c) => ({
      id: take(c),
      called: null,
      riichi: false,
    }));
  if (draw) {
    const id = take(draw);
    s.p[seat].hand.push(id);
    s.p[seat].drawn = id;
  }
  for (let i = 0; i < 4; i++)
    if (!(i in hands)) s.p[i].hand.unshift(...deck.splice(0, 13));
  s.dead = deck.splice(0, 12);
  s.dead.splice(4, 0, a, b);
  s.live = deck;
  return s;
}
function go(s, i, a) {
  assert.ok(applyAction(s, i, a), JSON.stringify(a));
  ensureIntegrity(s);
}
function respond(s, choices = {}) {
  const from = s.pending.from;
  for (const i of [0, 1, 2, 3].filter((i) => i !== from)) {
    const a = legalActions(s, i).find((x) => x.type === (choices[i] || "pass"));
    assert.ok(a);
    go(s, i, a);
  }
}
function drill(variant, declare = true) {
  const s = createMatch({ seed: 142, mode: "practice", variant });
  let n = 0;
  while (s.phase !== "result" && ++n < 100) {
    const i =
      s.phase === "turn"
        ? s.turn
        : [0, 1, 2, 3].find((i) => s.pending.from !== i && !(i in s.answers));
    const view = projectView(s, i);
    let a = choose(view);
    if (i === 0)
      a =
        view.actions.find((x) => x.type === "ron") ??
        view.actions.find(
          (x) =>
            x.type === (declare ? "riichi" : "discard") && code(x.id) === "m9",
        ) ??
        view.actions.find((x) => x.type === "pass") ??
        view.actions.find((x) => x.type === "discard" && x.id === s.p[0].drawn);
    go(s, i, a);
  }
  return s;
}
test("配牌・王牌・赤五・公開情報の分離", () => {
  for (let seed = 0; seed < 32; seed++) {
    const s = createMatch({ seed });
    assert.equal(s.live.length, 69);
    assert.equal(s.p[s.dealer].hand.length, 14);
    assert.equal(s.dead.length, 14);
    assert.equal(shuffle(seed).filter((i) => code(i)[1] === "0").length, 3);
    ensureIntegrity(s);
    const v = projectView(s, 0);
    assert.equal(v.players[1].hand, undefined);
    assert.equal(v.live, undefined);
    assert.equal(v.seed, undefined);
    assert.deepEqual(shuffle(seed), shuffle(seed));
  }
});
for (const [variant, declare, points, rank] of [
  ["low", true, 29000, 2],
  ["high", true, 34700, 1],
  ["high", false, 30900, 2],
]) {
  test("南四局 " + variant + " " + (declare ? "リーチ" : "ダマ"), () => {
    const s = drill(variant, declare);
    assert.equal(s.scores[0], points);
    assert.equal(ranking(s).indexOf(0) + 1, rank);
    assert.equal(s.pot, 0);
    assert.equal(s.result.source, 2);
    if (variant === "high")
      assert.equal(s.result.r.groups["三色同順"].length, 9);
    go(s, 0, { type: "next" });
    assert.equal(s.phase, "finished");
  });
}
test("平和ツモ・七対子・親満貫の本場払い", () => {
  let s = fixture({ 0: "m123456p22456s34" }, { draw: "s5" });
  let r = score(s, 0);
  assert.equal(r.fu, 20);
  assert.equal(r.fanshu, 2);
  assert.deepEqual(r.fenpei, [-700, 1500, -400, -400]);
  s = fixture({ 0: "m1122p3344s66z115" });
  const white = s.live
    .concat(s.dead, ...s.p.slice(1).map((p) => p.hand))
    .find((id) => code(id) === "z5");
  r = score(s, 0, 2, white);
  assert.equal(r.fu, 25);
  assert.equal(r.defen, 1600);
  s = fixture({ 0: "m345p22345s34789" }, { dealer: 0, draw: "s5" });
  s.p[0].riichi = 1;
  s.honba = 1;
  r = score(s, 0);
  assert.equal(r.defen, 12000);
  assert.deepEqual(r.fenpei, [12300, -4100, -4100, -4100]);
});
test("捨て牌の片側がフリテンなら全待ちへのロンを制限", () => {
  const s = fixture({ 0: "m345p22345s34789" }, { river: { 0: "s2" } });
  assert.deepEqual(waits(handModel(s.p[0])), ["s2", "s5"]);
  assert.equal(furiten(s, 0).type, "river");
  const id =
    s.live.find((i) => code(i) === "s5") ??
    s.dead.find((i) => code(i) === "s5") ??
    s.p
      .slice(1)
      .flatMap((p) => p.hand)
      .find((i) => code(i) === "s5");
  s.pending = { type: "discard", from: 1, id };
  s.phase = "response";
  assert.ok(!legalActions(s, 0).some((a) => a.type === "ron"));
});
test("宣言牌に頭ハネのロンが入ると新たな供託を取らない", () => {
  const s = fixture(
    { 0: "m345p22345s34789", 1: "m123p123s12334z55", 2: "m456p456s34456z33" },
    { draw: "s5" },
  );
  const id = s.p[0].drawn;
  go(s, 0, { type: "riichi", id });
  respond(s, { 1: "ron", 2: "ron" });
  assert.equal(s.result.winner, 1);
  assert.equal(s.pot, 0);
  assert.equal(s.result.keepPot, 0);
  assert.equal(s.p[0].riichi, 0);
});
test("チーは上家限定、筋喰い替え禁止、河の参照は未見枚数で重複しない", () => {
  const s = fixture({ 0: "m456789p23468s12" }, { seat: 3, draw: "m3" });
  go(s, 3, { type: "discard", id: s.p[3].drawn });
  const chi = legalActions(s, 0).find(
    (a) => a.type === "chi" && a.meld === "m3-45",
  );
  assert.ok(chi);
  go(s, 0, chi);
  go(s, 1, { type: "pass" });
  go(s, 2, { type: "pass" });
  assert.equal(s.turn, 0);
  assert.equal(s.p[3].river.at(-1).called, 0);
  assert.ok(
    !legalActions(s, 0).some((a) => a.id !== undefined && code(a.id) === "m6"),
  );
  const visible = unseen(projectView(s, 0));
  assert.equal(visible.m3, 3);
});
test("暗槓の成立時だけ嶺上・ドラ・山末尾を更新する", () => {
  const s = fixture({ 0: "m111234p123s456z1" }, { draw: "m1" });
  const prev = s.live.length,
    dead = s.dead[0];
  const a = legalActions(s, 0).find((a) => a.type === "kan");
  go(s, 0, a);
  assert.equal(indicators(s).length, 1);
  respond(s);
  assert.equal(indicators(s).length, 2);
  assert.equal(s.p[0].drawn, dead);
  assert.equal(s.live.length, prev - 1);
  assert.equal(s.dead.length, 14);
});
test("国士無双が暗槓を搶槓した場合は嶺上を取らず新ドラも開かない", () => {
  const s = fixture(
    { 0: "m111234p234s456z2", 1: "m9p19s19z11234567" },
    { draw: "m1", front: "p8", under: "s8" },
  );
  go(
    s,
    0,
    legalActions(s, 0).find((a) => a.type === "kan"),
  );
  respond(s, { 1: "ron" });
  assert.equal(s.kans, 0);
  assert.equal(s.result.r.damanguan, 1);
  assert.equal(indicators(s).length, 1);
});
test("古い入力は無効で、同じ入力列から状態を完全再現できる", () => {
  const a = createMatch({ seed: 981, mode: "single", difficulty: "hard" }),
    b = structuredClone(a);
  let limit = 0;
  while (a.phase !== "result" && ++limit < 600) {
    const seat =
      a.phase === "turn"
        ? a.turn
        : [0, 1, 2, 3].find((i) => i !== a.pending.from && !(i in a.answers));
    const action = choose(projectView(a, seat)),
      seq = a.seq;
    go(a, seat, action);
    assert.equal(applyAction(a, seat, action, seq), false);
    go(b, seat, action);
  }
  assert.equal(a.phase, "result");
  assert.deepEqual(a, b);
});
test("役なしは赤・表ドラを足してもロンできない", () => {
  const s = fixture({ 0: "m123456p123s4611" }, { front: "s4", under: "z6" });
  const id = [
    ...s.live,
    ...s.dead,
    ...s.p.slice(1).flatMap((p) => p.hand),
  ].find((i) => code(i) === "s0");
  // Open m123, leaving a kanchan wait and no qualifying yaku.
  const p = s.p[0],
    ids = ["m1", "m2", "m3"].map((k) => p.hand.find((i) => code(i) === k));
  p.hand = p.hand.filter((i) => !ids.includes(i));
  p.melds = [{ code: "m1-23", ids, from: 3 }];
  assert.equal(score(s, 0, 2, id), null);
});
test("同巡内の見送りは自摸で消え、リーチ後の見送りは自摸後も続く", () => {
  for (const ready of [0, 1]) {
    const s = fixture({ 0: "m345p22345s34789" }, { seat: 3, draw: "s5" });
    s.p[0].riichi = ready;
    go(s, 3, { type: "discard", id: s.p[3].drawn });
    assert.ok(legalActions(s, 0).some((x) => x.type === "ron"));
    go(s, 0, { type: "pass" });
    assert.equal(s.p[0].miss.type, ready ? "riichi" : "temporary");
    go(s, 1, { type: "pass" });
    go(s, 2, { type: "pass" });
    assert.equal(s.turn, 0);
    assert.equal(s.p[0].miss?.type, ready ? "riichi" : undefined);
  }
});
test("ポンがチーに優先し、赤を使うチー候補は通常五と区別する", () => {
  const s = fixture(
    { 0: "m405678p234s1267", 1: "m33p123678s234z11" },
    { seat: 3, draw: "m3" },
  );
  go(s, 3, { type: "discard", id: s.p[3].drawn });
  const cs = legalActions(s, 0).filter((a) => a.type === "chi");
  assert.ok(cs.some((a) => a.meld === "m3-40"));
  assert.ok(cs.some((a) => a.meld === "m3-45"));
  go(s, 0, cs[0]);
  go(
    s,
    1,
    legalActions(s, 1).find((a) => a.type === "pon"),
  );
  go(s, 2, { type: "pass" });
  assert.equal(s.turn, 1);
  assert.equal(s.p[0].melds.length, 0);
});
test("加槓への搶槓は新表示牌を出さず、元のポンを保持", () => {
  const s = fixture(
    { 0: "m111234p123s456z1", 1: "m23p123456s789z22" },
    { draw: "m1" },
  );
  const p = s.p[0],
    ids = p.hand.filter((id) => code(id) === "m1" && id !== p.drawn);
  p.hand = p.hand.filter((i) => !ids.includes(i));
  p.melds.push({ code: "m111+", ids, from: 1 });
  go(
    s,
    0,
    legalActions(s, 0).find((a) => a.type === "kan"),
  );
  respond(s, { 1: "ron" });
  assert.equal(s.kans, 0);
  assert.equal(s.p[0].melds[0].code, "m111+");
  assert.ok(s.result.r.hupai.some((x) => x.name === "槍槓"));
});
test("空の通常山と四槓成立後には次の槓を提示しない", () => {
  const s = fixture({ 0: "m111234p123s456z1" }, { draw: "m1" });
  s.kans = 4;
  assert.ok(!legalActions(s, 0).some((a) => a.type === "kan"));
  s.kans = 0;
  s.live = [];
  assert.ok(
    !legalActions(s, 0).some((a) => ["kan", "riichi"].includes(a.type)),
  );
  const id = s.p[0].drawn;
  applyAction(s, 0, { type: "discard", id });
  for (const seat of [1, 2, 3])
    assert.ok(
      legalActions(s, seat).every((a) => ["ron", "pass"].includes(a.type)),
    );
});
test("一局戦の全員テンパイ流局では残供託を同点の起家へ支給", () => {
  const s = fixture(
    {
      0: "m345p22345s34789",
      1: "m111p111s111234z1",
      2: "m666p666s666789z2",
      3: "m789p789s123z3344",
    },
    { seat: 3, draw: "z7" },
  );
  s.scores = [24000, 25000, 25000, 25000];
  s.pot = 1;
  s.live = [];
  const d = s.p[3].drawn;
  applyAction(s, 3, { type: "discard", id: d });
  for (const i of [0, 1, 2]) applyAction(s, i, { type: "pass" });
  assert.equal(s.result.finished, true);
  assert.ok(s.result.tenpai.every(Boolean));
  assert.equal(s.scores[3], 26000);
  assert.equal(s.pot, 0);
});
test("東風戦と半荘戦は連荘・親流れを経て最後の予定局で終局", () => {
  for (const [mode, last] of [
    ["east", 3],
    ["south", 7],
  ]) {
    const s = createMatch({ seed: 86, mode });
    let rounds = 0;
    while (s.phase !== "finished" && rounds++ < 40) {
      while (s.phase !== "result") {
        const i =
          s.phase === "turn"
            ? s.turn
            : [0, 1, 2, 3].find(
                (j) => s.pending.from !== j && !(j in s.answers),
              );
        const a = choose(projectView(s, i));
        go(s, i, a);
      }
      const ended = s.result.finished,
        prev = s.round,
        repeat = s.result.repeat;
      go(s, 0, { type: "next" });
      if (!ended) assert.equal(s.round, prev + (repeat ? 0 : 1));
    }
    assert.equal(s.phase, "finished");
    assert.ok(s.round === last || Math.min(...s.scores) < 0);
  }
});
