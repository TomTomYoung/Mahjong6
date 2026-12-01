// Deterministic fast players exercise the same public command validator as the UI.
import {
  createMatch,
  applyAction,
  ensureIntegrity,
  legalActions,
} from "../src/engine.js";
const total = Number(process.argv[2] || 10000),
  first = Number(process.argv[3] || 0);
let wins = 0,
  calls = 0,
  kans = 0,
  riichi = 0;
for (let seed = first; seed < first + total; seed++) {
  const s = createMatch({ seed, mode: "single" });
  let guard = 0;
  while (s.phase !== "result") {
    if (++guard > 700) throw Error("no progress " + seed);
    const seat =
      s.phase === "turn"
        ? s.turn
        : [0, 1, 2, 3].find((i) => i !== s.pending.from && !(i in s.answers));
    const list = legalActions(s, seat);
    const a =
      list.find((x) =>
        ["ron", "tsumo", "kan", "openKan", "riichi", "pon", "chi"].includes(
          x.type,
        ),
      ) ||
      list.find((x) => x.type === "pass") ||
      list.find((x) => x.id === s.p[seat].drawn) ||
      list[0];
    if (!applyAction(s, seat, a)) throw Error("rejected " + seed);
    if (["pon", "chi", "openKan"].includes(a.type)) calls++;
    if (["openKan", "kan"].includes(a.type)) kans++;
    if (a.type === "riichi") riichi++;
    ensureIntegrity(s);
  }
  if (s.result.winner !== null) wins++;
}
console.log(JSON.stringify({ first, total, wins, calls, kans, riichi }));
