import { yakuTiles } from "./yaku.js";
import makeRules from "../vendor/majiang/rule.js";
import scoring from "../vendor/majiang/hule.js";
import Shan from "../vendor/majiang/shan.js";
import {
  code,
  normal,
  random,
  shuffle,
  handModel,
  waits,
  xiangting,
  winds,
} from "./tiles.js";

export const VERSION = 1;
export const RULE = makeRules({
  途中流局あり: false,
  流し満貫あり: false,
  最大同時和了数: 1,
  延長戦方式: 0,
  カンドラ後乗せ: false,
  リーチ後暗槓許可レベル: 1,
  ダブル役満あり: false,
  役満パオあり: false,
});
export const doraOf = Shan.zhenbaopai;
export const seatWind = (s, i) => (i - s.dealer + 4) % 4;
export const roundName = (s) =>
  winds[Math.floor(s.round / 4)] + "一二三四"[s.round % 4] + "局";
export const ranking = (s) =>
  [0, 1, 2, 3].sort(
    (a, b) =>
      s.scores[b] - s.scores[a] ||
      ((a - s.origin + 4) % 4) - ((b - s.origin + 4) % 4),
  );
const direction = (from, to) => "_+=-"[(from - to + 4) % 4];
function player() {
  return {
    hand: [],
    river: [],
    melds: [],
    drawn: null,
    afterCall: null,
    riichi: 0,
    ippatsu: false,
    miss: null,
    draws: 0,
  };
}
export function createMatch({
  seed,
  mode = "east",
  difficulty = "standard",
  variant = "high",
  id = "local",
}) {
  const drill = mode === "practice",
    origin = drill ? 0 : random(seed ^ 0x5d0e32)() % 4;
  const s = {
    version: VERSION,
    id,
    seed: seed >>> 0,
    mode,
    difficulty,
    variant,
    origin,
    round: drill ? 7 : 0,
    serial: 0,
    seq: 0,
    honba: 0,
    pot: 0,
    scores: drill ? [27000, 18500, 22000, 32500] : [25000, 25000, 25000, 25000],
  };
  startRound(s);
  return s;
}
function startRound(s) {
  s.dealer = (s.origin + s.round) % 4;
  const deck = shuffle((s.seed ^ Math.imul(s.serial + 1, 0x9e3779b9)) >>> 0);
  s.p = Array.from({ length: 4 }, player);
  s.opening = true;
  s.kans = 0;
  s.pending = null;
  s.answers = {};
  s.result = null;
  s.lastDiscard = null;
  s.rinshan = false;
  s.roundScores = [...s.scores];
  if (s.mode === "practice" && s.serial === 0) {
    const take = (p) => {
      const i = deck.findIndex((id) => code(id) === p);
      if (i < 0) throw Error("fixture " + p);
      return deck.splice(i, 1)[0];
    };
    const own = [
      "m3",
      "m4",
      "m5",
      "p3",
      "p4",
      "p5",
      "p2",
      "p2",
      "s3",
      "s4",
      "s7",
      "s8",
      "s9",
      "m9",
    ].map(take);
    const direct = s.variant === "high-direct" || s.variant === "low-direct";
    const path = [
      "z1",
      "z2",
      "z3",
      "z4",
      "z5",
      s.variant === "low" || s.variant === "low-direct" ? "s2" : "s5",
    ].map(take);
    const front = take("z5"),
      back = take("z6");
    s.p[0].hand = own;
    s.p[0].drawn = own.at(-1);
    for (let i = 1; i < 4; i++) s.p[i].hand = deck.splice(0, 13);
    for (const p of s.p) {
      p.draws = 6;
      for (let j = 0; j < 5; j++) {
        const index = deck.findIndex(
          (id) => !["s2", "s5"].includes(normal(code(id))),
        );
        p.river.push({
          id: deck.splice(index, 1)[0],
          called: null,
          riichi: false,
        });
      }
    }
    s.dead = deck.splice(0, 12);
    s.dead.splice(4, 0, front, back);
    // Keep the original deals, rivers and indicators identical. Delay the
    // target by one public discard so it comes from the dealer (seat 3).
    if (direct) {
      const filler = deck.findIndex((id) => code(id)[0] === "z");
      path.splice(5, 0, ...deck.splice(filler, 1));
    }
    s.live = [...path, ...deck];
    s.turn = 0;
    s.phase = "turn";
    s.opening = false;
    s.drillUntil = path.length;
    s.drillDraws = 0;
  } else {
    s.dead = deck.splice(-14);
    for (let i = 0; i < 4; i++)
      s.p[(s.dealer + i) % 4].hand = deck.splice(0, 13);
    s.live = deck;
    draw(s, s.dealer, false);
  }
}
function draw(s, seat, rinshan) {
  s.phase = "turn";
  s.turn = seat;
  s.rinshan = rinshan;
  const p = s.p[seat];
  p.afterCall = null;
  const id = rinshan ? s.dead[s.kans - 1] : s.live.shift();
  if (rinshan) s.dead[s.kans - 1] = s.live.pop();
  p.hand.push(id);
  p.drawn = id;
  p.draws++;
  if (p.miss?.type === "temporary") p.miss = null;
  if (s.mode === "practice") s.drillDraws++;
}
export function indicators(s, under = false) {
  return Array.from(
    { length: s.kans + 1 },
    (_, i) => s.dead[4 + i * 2 + (under ? 1 : 0)],
  );
}
export function furiten(s, seat, h = handModel(s.p[seat])) {
  const p = s.p[seat];
  if (p.miss) return p.miss;
  if (h._zimo) return null;
  const w = waits(h);
  const discard = p.river.find((t) => w.includes(normal(code(t.id))));
  return discard ? { type: "river", id: discard.id } : null;
}
export function score(s, seat, from = null, id = null, options = {}) {
  const p = s.p[seat],
    h = handModel(p),
    ron = from !== null;
  const robbed = ron && s.pending?.type === "kan";
  const last = !s.live.length && !s.rinshan && !robbed;
  const flags = scoring.hule_param({
    rule: RULE,
    zhuangfeng: Math.floor(s.round / 4),
    menfeng: seatWind(s, seat),
    lizhi: p.riichi,
    yifa: p.ippatsu,
    qianggang: robbed,
    lingshang: !ron && s.rinshan,
    haidi: last ? (ron ? 2 : 1) : 0,
    tianhu:
      !ron && s.opening && !p.river.length ? (seat === s.dealer ? 1 : 2) : 0,
    baopai: indicators(s).map(code),
    fubaopai: p.riichi ? indicators(s, true).map(code) : null,
    changbang: s.honba,
    lizhibang: s.pot,
    ...options,
  });
  const rong = ron ? code(id) + direction(from, seat) : null;
  const r = scoring.hule(h, rong, flags);
  if (!r?.hupai) return null;
  if (
    robbed &&
    s.pending.concealed &&
    !r.hupai.some((y) => y.name.startsWith("国士無双"))
  )
    return null;
  return r;
}
function canClosedKan(h, m) {
  if (!h.lizhi) return true;
  const before = h.clone().dapai(h._zimo),
    after = h.clone().gang(m),
    a = waits(before),
    b = waits(after);
  if (!a.length || a.join() !== b.join()) return false;
  const kind = normal(m[0] + m[1]),
    triplet = kind[0] + kind[1].repeat(3);
  return a.every((w) =>
    scoring
      .hule_mianzi(before, w + "+")
      .every((parts) => parts.includes(triplet)),
  );
}
function discards(p, h) {
  const allowed = new Set(h.get_dapai() || []);
  return p.hand.filter((id) =>
    allowed.has(code(id) + (id === p.drawn ? "_" : "")),
  );
}
export const actionKey = (a) => a.type + ":" + (a.id ?? a.meld ?? "");
export function legalActions(s, seat) {
  const p = s.p[seat],
    h = handModel(p),
    out = [];
  if (s.phase === "turn" && seat === s.turn) {
    if (p.drawn !== null && xiangting(h) === -1 && score(s, seat))
      out.push({ type: "tsumo" });
    if (s.live.length && s.kans < 4)
      for (const meld of h.get_gang_mianzi() || [])
        if (canClosedKan(h, meld)) out.push({ type: "kan", meld });
    const ids = discards(p, h);
    for (const id of ids) out.push({ type: "discard", id });
    if (
      h.menqian &&
      !p.riichi &&
      p.drawn !== null &&
      s.live.length >= 4 &&
      s.scores[seat] >= 1000 &&
      xiangting(h) <= 0
    ) {
      const values = new Map();
      for (const id of ids) {
        const c = code(id);
        if (!values.has(c)) values.set(c, waits(h.clone().dapai(c)).length > 0);
        if (values.get(c)) out.push({ type: "riichi", id });
      }
    }
  } else if (
    s.phase === "response" &&
    s.pending.from !== seat &&
    !(seat in s.answers)
  ) {
    const { from, id, type } = s.pending,
      c = code(id),
      dir = c + direction(from, seat);
    if (
      !p.miss &&
      !p.hand.includes(id) &&
      xiangting(h.clone().zimo(c, false)) === -1 &&
      !furiten(s, seat, h) &&
      score(s, seat, from, id)
    )
      out.push({ type: "ron" });
    if (type === "discard" && s.live.length) {
      for (const meld of h.get_peng_mianzi(dir) || [])
        out.push({ type: "pon", meld });
      if (s.kans < 4)
        for (const meld of h.get_gang_mianzi(dir) || [])
          out.push({ type: "openKan", meld });
      for (const meld of h.get_chi_mianzi(dir) || [])
        out.push({ type: "chi", meld });
    }
    out.push({ type: "pass" });
  }
  return out;
}
function takeHand(p, id) {
  const i = p.hand.indexOf(id);
  if (i < 0) throw Error("missing tile " + id);
  p.hand.splice(i, 1);
}
function commitKan(s, seat, claim) {
  const p = s.p[seat],
    m = claim.meld;
  if (claim.concealed) {
    const ids = p.hand.filter((id) => normal(code(id)) === normal(m[0] + m[1]));
    ids.forEach((id) => takeHand(p, id));
    p.melds.push({ code: m, ids, from: seat });
  } else {
    const group = p.melds.find((x) => x.code === m.slice(0, 5));
    takeHand(p, claim.id);
    group.code = m;
    group.ids.push(claim.id);
  }
  completeKan(s, seat);
}
function completeKan(s, seat) {
  s.opening = false;
  s.p.forEach((p) => (p.ippatsu = false));
  s.kans++;
  s.pending = null;
  draw(s, seat, true);
}
function settle(s, winner = null, source = null, id = null) {
  const before = ranking({ ...s, scores: s.roundScores }),
    keepPot = s.pot,
    oldScores = [...s.scores];
  let delta = [0, 0, 0, 0],
    r = null,
    tenpai = [],
    repeat;
  if (winner !== null) {
    r = score(s, winner, source, id);
    if (!r) throw Error("invalid win");
    r.groups = yakuTiles(
      r,
      s.p[winner],
      id ?? s.p[winner].drawn,
      seatWind(s, winner),
      Math.floor(s.round / 4),
      indicators(s),
      indicators(s, true),
      doraOf,
    );
    delta = s.p.map((_, i) => r.fenpei[seatWind(s, i)]);
    s.pot = 0;
    repeat = winner === s.dealer;
  } else {
    tenpai = s.p.map((p) => waits(handModel(p)).length > 0);
    const n = tenpai.filter(Boolean).length;
    if (n && n !== 4)
      delta = tenpai.map((t) => (t ? 3000 / n : -3000 / (4 - n)));
    repeat = tenpai[s.dealer];
  }
  s.scores = s.scores.map((x, i) => x + delta[i]);
  const limit = s.mode === "east" ? 3 : 7;
  const finished =
    ["single", "practice"].includes(s.mode) ||
    Math.min(...s.scores) < 0 ||
    (s.round === limit && (!repeat || ranking(s)[0] === s.dealer));
  if (finished && s.pot) {
    const first = ranking(s)[0];
    s.scores[first] += s.pot * 1000;
    delta[first] += s.pot * 1000;
    s.pot = 0;
  }
  s.result = {
    winner,
    source,
    id: winner === null ? null : (id ?? s.p[winner].drawn),
    r,
    tenpai,
    delta,
    before,
    after: ranking(s),
    oldScores,
    keepPot,
    repeat,
    finished,
    label: roundName(s),
    honba: s.honba,
  };
  s.phase = "result";
  s.pending = null;
  s.answers = {};
}
function resolve(s) {
  const claim = s.pending,
    from = claim.from;
  const order = [1, 2, 3].map((n) => (from + n) % 4);
  const winner = order.find((i) => s.answers[i].type === "ron");
  if (winner !== undefined) {
    settle(s, winner, from, claim.id);
    return;
  }
  if (claim.type === "kan") {
    commitKan(s, from, claim);
    return;
  }
  if (claim.riichi) {
    s.p[from].riichi = claim.double ? 2 : 1;
    s.p[from].ippatsu = true;
    s.scores[from] -= 1000;
    s.pot++;
  }
  const caller =
    order.find((i) => ["pon", "openKan"].includes(s.answers[i].type)) ??
    order.find((i) => s.answers[i].type === "chi");
  if (caller !== undefined) {
    const a = s.answers[caller],
      p = s.p[caller],
      m = a.meld,
      ids = [];
    for (const digit of m.match(/\d(?![+=-])/g)) {
      const id = p.hand.find((x) => code(x) === m[0] + digit);
      takeHand(p, id);
      ids.push(id);
    }
    ids.push(claim.id);
    p.melds.push({ code: m, ids, from, called: claim.id });
    s.p[from].river.at(-1).called = caller;
    s.opening = false;
    s.p.forEach((p) => (p.ippatsu = false));
    s.turn = caller;
    s.pending = null;
    s.rinshan = false;
    if (a.type === "openKan") completeKan(s, caller);
    else {
      p.afterCall = m;
      p.drawn = null;
      s.phase = "turn";
    }
  } else if (!s.live.length) settle(s);
  else {
    s.pending = null;
    draw(s, (from + 1) % 4, false);
  }
}
// Commands are validated against the current sequence; a rejected command never mutates the state.
export function applyAction(s, seat, input, seq = s.seq) {
  if (seq !== s.seq) return false;
  if (input.type === "next" && s.phase === "result") {
    if (s.result.finished) s.phase = "finished";
    else {
      s.honba = s.result.winner === null || s.result.repeat ? s.honba + 1 : 0;
      if (!s.result.repeat) s.round++;
      s.serial++;
      startRound(s);
    }
    s.seq++;
    return true;
  }
  const a = legalActions(s, seat).find(
    (x) => actionKey(x) === actionKey(input),
  );
  if (!a) return false;
  const p = s.p[seat];
  s.seq++;
  if (s.phase === "response") {
    if (a.type !== "ron" && !p.miss) {
      const c = code(s.pending.id),
        h = handModel(p);
      if (
        xiangting(h.clone().zimo(c, false)) === -1 &&
        (s.pending.type !== "kan" ||
          !s.pending.concealed ||
          score(s, seat, s.pending.from, s.pending.id))
      )
        p.miss = { type: p.riichi ? "riichi" : "temporary", id: s.pending.id };
    }
    s.answers[seat] = a;
    if (Object.keys(s.answers).length === 3) resolve(s);
  } else if (a.type === "tsumo") settle(s, seat);
  else if (a.type === "kan") {
    const concealed = !/[+=-]/.test(a.meld),
      c = a.meld[0] + a.meld.at(-1);
    const id =
      concealed && p.drawn !== null && normal(code(p.drawn)) === normal(c)
        ? p.drawn
        : p.hand.find((x) => code(x) === c);
    s.pending = { type: "kan", from: seat, id, meld: a.meld, concealed };
    s.phase = "response";
    s.answers = {};
  } else {
    const riichi = a.type === "riichi",
      double = s.opening && !p.river.length;
    takeHand(p, a.id);
    s.lastDiscard = a.id;
    p.river.push({
      id: a.id,
      called: null,
      riichi,
      fromDraw: p.drawn === a.id,
    });
    p.drawn = null;
    p.afterCall = null;
    p.ippatsu = false;
    s.pending = { type: "discard", from: seat, id: a.id, riichi, double };
    s.phase = "response";
    s.answers = {};
  }
  return true;
}
export function projectView(s, seat) {
  const players = s.p.map((p, i) => ({
    river: p.river.map((x) => ({ ...x })),
    melds: structuredClone(p.melds),
    riichi: p.riichi,
    count: p.hand.length,
    ...(i === seat ? { ...structuredClone(p) } : {}),
  }));
  return {
    seat,
    players,
    turn: s.turn,
    phase: s.phase,
    pending: s.pending ? { ...s.pending } : null,
    seq: s.seq,
    seedAI:
      players[seat].hand.reduce(
        (n, id) => Math.imul(n, 31) + id,
        s.seq + seat,
      ) >>> 0,
    dealer: s.dealer,
    round: s.round,
    scores: [...s.scores],
    pot: s.pot,
    honba: s.honba,
    left: s.live.length,
    indicators: indicators(s),
    difficulty: s.difficulty,
    actions: legalActions(s, seat),
    scripted: s.mode === "practice" && s.drillDraws <= s.drillUntil,
  };
}
export function ensureIntegrity(s) {
  const ids = [
    ...s.live,
    ...s.dead,
    ...s.p.flatMap((p) => [
      ...p.hand,
      ...p.melds.flatMap((m) => m.ids),
      ...p.river.filter((x) => x.called === null).map((x) => x.id),
    ]),
  ];
  if (
    ids.length !== 136 ||
    new Set(ids).size !== 136 ||
    ids.some((n) => !Number.isInteger(n) || n < 0 || n > 135) ||
    s.dead.length !== 14
  )
    throw Error("tile conservation");
  if (s.scores.reduce((a, b) => a + b, 0) + s.pot * 1000 !== 100000)
    throw Error("score conservation");
  return true;
}
