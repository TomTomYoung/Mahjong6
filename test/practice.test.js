import { test } from "node:test";
import assert from "node:assert/strict";
import { code } from "../src/tiles.js";
import { createMatch, ensureIntegrity, ranking } from "../src/engine.js";
import { readPractice, example, lessonStep } from "../src/practice.js";
import { resumeSlot } from "../src/storage.js";

for (const [variant, source, tile, points, gaps] of [
  ["high", 2, "s5", [3900, 7700], [-1600, 2200]],
  ["high-direct", 3, "s5", [3900, 7700], [2300, 9900]],
  ["low", 2, "s2", [1000, 2000], [-4500, -3500]],
  ["low-direct", 3, "s2", [1000, 2000], [-3500, -1500]],
]) {
  for (const reach of [false, true]) {
    test("南四局の案内 " + variant + (reach ? " リーチ" : " ダマ"), () => {
      const link = "?practice=" + variant + "&reach=" + Number(reach);
      assert.deepEqual(readPractice(link), { variant, reach });
      const s = example(variant, reach);
      ensureIntegrity(s);
      assert.equal(s.result.source, source);
      assert.equal(code(s.result.id), tile);
      assert.equal(s.result.r.defen, points[+reach]);
      assert.equal(s.scores[0] - s.roundScores[0], points[+reach]);
      assert.equal(s.scores[0] - s.scores[3], gaps[+reach]);
      assert.equal(ranking(s)[0], gaps[+reach] > 0 ? 0 : 3);
      assert.equal(s.pot, 0);
      assert.equal(s.result.keepPot, Number(reach));
      assert.equal(s.result.r.fu, 30);
      assert.equal(s.result.r.hupai.some((y) => y.name === "一発"), false);
    });
  }
}

test("直撃に切り替えても配牌、河、王牌は同じで、途中の自摸も共通", () => {
  for (const variant of ["high", "low"]) {
    const config = { mode: "practice", seed: 142, variant };
    const a = createMatch(config);
    const b = createMatch({ ...config, variant: variant + "-direct" });
    assert.deepEqual(a.p, b.p);
    assert.deepEqual(a.dead, b.dead);
    assert.deepEqual(a.live.slice(0, 5), b.live.slice(0, 5));
    assert.equal(a.live[5], b.live[6]);
    assert.equal(a.live.length, b.live.length);
    ensureIntegrity(b);
  }
});

test("無関係なURLと通常卓には案内を出さず、分岐と練習は通常の再開欄を使わない", () => {
  for (const query of ["", "?reach=1", "?practice=bad", "?practice=constructor"])
    assert.equal(readPractice(query), null);
  assert.equal(lessonStep(createMatch({ seed: 50 }), true), null);
  for (const mode of ["single", "east", "south"]) {
    assert.equal(resumeSlot({ config: { mode } }), "active");
    assert.equal(resumeSlot({ config: { mode }, branch: true }), "training");
  }
  assert.equal(resumeSlot({ config: { mode: "practice" } }), "training");
});
