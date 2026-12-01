import { code, normal } from "./tiles.js";
// Use the scorer's winning decomposition, including the actual winning tile and melds.
export function yakuTiles(
  result,
  player,
  id,
  wind,
  round,
  front,
  under,
  doraOf,
) {
  const closed = [...player.hand];
  if (!closed.includes(id)) closed.push(id);
  const open = player.melds.map((m) => ({
    key: m.code.replace(/0/g, "5"),
    ids: [...m.ids],
  }));
  const groups = result.decomposition.map((raw) => {
    const c = raw[0],
      digits = raw.match(/\d/g) || [],
      key = c + digits.join("");
    const meld = open.find((m) => m.ids.length && m.key === raw);
    if (meld) {
      const ids = meld.ids;
      meld.ids = [];
      return { key, ids };
    }
    const ids = [];
    for (const match of raw.matchAll(/(\d)([+=\-_]?)(!?)/g)) {
      let i = match[3]
        ? closed.indexOf(id)
        : closed.findIndex((x) => x !== id && normal(code(x)) === c + match[1]);
      if (i < 0) i = closed.findIndex((x) => normal(code(x)) === c + match[1]);
      if (i >= 0) ids.push(closed.splice(i, 1)[0]);
    }
    return { key, ids };
  });
  const all = [
    ...player.hand,
    ...player.melds.flatMap((m) => m.ids),
    id,
  ].filter((x, i, a) => a.indexOf(x) === i);
  const sets = groups.filter((g) => g.key.length >= 4),
    runs = sets.filter((g) => g.key[1] !== g.key[2]),
    triplets = sets.filter((g) => g.key[1] === g.key[2]);
  const matched = {};
  for (const { name } of result.hupai) {
    let subset = groups;
    if (name === "三色同順" || name === "三色同刻") {
      const pool = name === "三色同順" ? runs : triplets;
      const same = pool.find(
        (g) =>
          new Set(
            pool
              .filter((x) => x.key.slice(1, 4) === g.key.slice(1, 4))
              .map((x) => x.key[0]),
          ).size === 3,
      );
      subset = pool.filter(
        (g) => same && g.key.slice(1, 4) === same.key.slice(1, 4),
      );
    } else if (name === "大三元" || name === "小三元")
      subset = groups.filter((g) => /^z[567]/.test(g.key));
    else if (name === "小四喜" || name === "大四喜")
      subset = groups.filter((g) => /^z[1234]/.test(g.key));
    else if (name.startsWith("翻牌"))
      subset = triplets.filter((g) =>
        g.key.startsWith("z" + ("白發中".indexOf(name.at(-1)) + 5)),
      );
    else if (name.startsWith("場風") || name.startsWith("自風"))
      subset = triplets.filter((g) =>
        g.key.startsWith(
          "z" + (name.startsWith("場風") ? round + 1 : wind + 1),
        ),
      );
    else if (name === "一気通貫") {
      const suit = "mps"
        .split("")
        .find((s) =>
          ["123", "456", "789"].every((nums) =>
            runs.some((g) => g.key === s + nums),
          ),
        );
      subset = runs.filter(
        (g) =>
          g.key[0] === suit && ["123", "456", "789"].includes(g.key.slice(1)),
      );
    } else if (name === "一盃口" || name === "二盃口")
      subset = runs.filter((g) => runs.some((h) => h !== g && h.key === g.key));
    else if (name === "三槓子" || name === "四槓子")
      subset = sets.filter((g) => g.key.length === 5);
    else if (name === "対々和") subset = triplets;
    else if (name === "赤ドラ") {
      matched[name] = all.filter((i) => code(i)[1] === "0");
      continue;
    } else if (name === "ドラ" || name === "裏ドラ") {
      const kinds = (name === "ドラ" ? front : under).map((x) =>
        normal(doraOf(code(x))),
      );
      matched[name] = all.filter((i) => kinds.includes(normal(code(i))));
      continue;
    } else if (
      [
        "一発",
        "槍槓",
        "河底撈魚",
        "海底摸月",
        "嶺上開花",
        "門前清自摸和",
      ].includes(name)
    ) {
      matched[name] = [id];
      continue;
    }
    matched[name] = subset.flatMap((g) => g.ids);
  }
  return matched;
}
