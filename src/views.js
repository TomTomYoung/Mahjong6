import { tile } from "./art.js";
import {
  code,
  normal,
  tileName,
  winds,
  sortHand,
  handModel,
  waits,
  xiangting,
  tingpai,
} from "./tiles.js";
import {
  roundName,
  ranking,
  seatWind,
  indicators,
  furiten,
  doraOf,
  legalActions,
  projectView,
  score,
} from "./engine.js";
import { unseen } from "./cpu.js";

export const names = ["あなた", "千歳", "蒼井", "椿"];
export const modes = {
  east: "東風戦",
  south: "半荘戦",
  single: "一局勝負",
  practice: "局面練習",
};
export const fmt = (n) => n.toLocaleString("ja-JP"),
  signed = (n) => (n > 0 ? "＋" : n < 0 ? "−" : "") + fmt(Math.abs(n));
export function el(tag, cls = "", text = "") {
  const e = document.createElement(tag);
  if (cls) e.className = cls;
  if (text !== "") e.textContent = text;
  return e;
}
export function btn(text, fn, cls = "") {
  const b = el("button", cls, text);
  b.type = "button";
  b.onclick = fn;
  return b;
}
export function chips(parent, ...texts) {
  texts.forEach((t) => parent.append(el("span", "chip", t)));
}
function stamp(c, t) {
  const n = el("span", c, t);
  n.setAttribute("aria-hidden", "true");
  return n;
}
export function lobby(app, { start, resume, active, training, settings, history }) {
  app.innerHTML = "";
  const heading = el("div", "section-heading");
  heading.append(el("h1", "", "対局室"), el("span", "section-sub", "LOUNGE"));
  app.append(heading);
  const feature = el("section", "feature");
  const content = el("div", "feature-copy");
  const kicker = el("div", "feature-kicker");
  const current = active?.state;
  kicker.append(stamp("status-dot", ""), el("span", "", current ? "中断中の対局" : "標準卓"));
  content.append(
    kicker,
    el("h2", "", current ? modes[current.mode] : "東風戦"),
    el("p", "", current
      ? roundName(current) + "　" + current.honba + "本場　残り " + current.live.length + " 枚"
      : "東一局から東四局まで。三人のCPUと打つ、四人打ちリーチ麻雀。"),
  );
  const tags = el("div", "hero-tags");
  if (current)
    chips(tags, fmt(current.scores[0]) + "点", (ranking(current).indexOf(0) + 1) + "位");
  else chips(tags, "四人打ち", "赤五あり", "25,000点持ち");
  content.append(tags);
  const go = btn(
    active ? roundName(active.state) + "から再開" : "東風戦を始める",
    active ? () => resume(active) : () => start("east"),
    "play-cta",
  );
  go.append(stamp("cta-arrow", "↗︎"));
  content.append(go);
  feature.append(content);
  const art = el("div", "hero-art");
  art.setAttribute("aria-hidden", "true");
  art.innerHTML =
    '<i class="ring ring-a"></i><i class="ring ring-b"></i><i class="ring ring-c"></i><i class="compass-needle"></i>';
  [
    ["m3", "show-tile first"],
    ["s1", "show-tile second"],
    ["p5", "show-tile third"],
  ].forEach(([p, cls]) => art.append(tile(p, cls)));
  feature.append(art);
  app.append(feature);
  if (training) {
    const title = training.branch ? "分岐練習" : "局面練習";
    app.append(btn(title + "を再開　" + roundName(training.state) + "　›",
      () => resume(training), "secondary resume-training"));
  }
  const row = el("div", "section-heading lower");
  row.append(
    el("h2", "", "対局を選ぶ"),
    el("span", "section-sub", "GAME MODES"),
  );
  app.append(row);
  const grid = el("div", "mode-grid");
  for (const [mode, symbol, desc] of [
    ["east", "東", "東場を一周する標準ルール"],
    ["south", "南", "東場と南場で競う長期戦"],
    ["single", "一", "一局の点棒移動で決着"],
    ["practice", "索", "南四局を8通りで打ち比べ"],
  ]) {
    const b = btn("", () => start(mode), "mode-card " + mode);
    const emblem = el("div", "mode-emblem");
    if (mode === "practice") emblem.append(tile("s3", "mini-face"));
    else emblem.append(stamp("mode-character", symbol));
    b.append(
      emblem,
      el("strong", "", modes[mode]),
      el("span", "mode-desc", desc),
      stamp("mode-arrow", "↗︎"),
    );
    grid.append(b);
  }
  app.append(grid);
  const bottom = el("div", "lobby-shortcuts");
  bottom.append(btn("卓の設定　›", settings), btn("保存した牌譜　›", history));
  app.append(bottom);
}
function river(p, side, last) {
  const area = el("div", "river river-" + side);
  for (const t of p.river) {
    const n = tile(
      t.id,
      "river-tile" +
        (t.riichi ? " sideways" : "") +
        (t.called !== null ? " taken" : "") +
        (last === t.id ? " latest" : ""),
    );
    if (t.called !== null) {
      n.title += "・" + names[t.called] + "が副露";
      n.dataset.called = "↗";
    }
    area.append(n);
  }
  return area;
}
function meldRow(p) {
  const row = el("div", "meld-row");
  for (const m of p.melds) {
    const group = el("div", "meld");
    const ids = [...m.ids].sort((a, b) => a - b);
    ids.forEach((id, i) =>
      group.append(
        !/[+=-]/.test(m.code) && (i === 0 || i === ids.length - 1)
          ? el("span", "back")
          : tile(id, "meld-tile" + (id === m.called ? " sideways" : "")),
      ),
    );
    row.append(group);
  }
  return row;
}
export function board(app, s, ui) {
  app.innerHTML = "";
  const replay = Boolean(ui.review),
    heading = el("div", "game-heading");
  heading.append(
    btn("‹　対局室", ui.exit, "quiet"),
    el("h1", "", replay ? "牌譜再生" : modes[s.mode]),
    el("span", "game-kind", replay ? "REPLAY" : "対局中"),
  );
  app.append(heading);
  const table = el("section", "table");
  if (ui.fabric) table.classList.add("alternate-felt");
  for (const [i, side] of [
    [2, "north"],
    [3, "west"],
    [1, "east"],
    [0, "south"],
  ]) {
    const p = s.p[i],
      panel = el("div", "seat seat-" + side + (s.turn === i ? " active" : ""));
    const head = btn("", () => ui.info(i), "seat-head");
    head.append(
      el("b", "seat-wind", winds[seatWind(s, i)]),
      el("span", "seat-name", names[i]),
      el("strong", "points", fmt(s.scores[i])),
    );
    panel.append(head);
    if (p.riichi) panel.append(el("span", "riichi-stick", "リーチ"));
    if (i !== 0) {
      const backs = el("div", "backs");
      if (replay && ui.reveal)
        sortHand(p).forEach((id) => backs.append(tile(id, "revealed")));
      else
        for (let n = 0; n < p.hand.length; n++) backs.append(el("i", "back"));
      panel.append(backs);
    }
    panel.append(meldRow(p));
    table.append(panel);
    table.append(river(p, side, s.lastDiscard));
  }
  const center = el("div", "center");
  center.append(
    el("strong", "", roundName(s)),
    el("span", "remaining", "残り " + s.live.length + " 枚"),
    el("small", "", s.honba + "本場　供託 " + s.pot),
  );
  table.append(center);
  const dora = btn("", ui.dora, "dora");
  dora.append(el("span", "", "ドラ表示"));
  indicators(s).forEach((id) => dora.append(tile(id, "indicator")));
  table.append(dora);
  app.append(table);
  const controls = el("section", "rack"),
    line = el("div", "rack-line");
  let status = replay
    ? "記録を再生中"
    : s.phase === "result"
      ? "局終了"
      : s.phase === "finished"
        ? "対局終了"
        : s.phase === "turn" && s.turn === 0
          ? "あなたの打牌"
          : s.phase === "response" && s.pending?.from !== 0 && !(0 in s.answers)
            ? "他家の宣言に応答"
            : names[s.turn] + "の手番";
  if (ui.riichiMode) status = "リーチ宣言牌を選択";
  line.append(el("b", "", status));
  if (s.p[0].riichi) line.append(el("span", "tag", "立直"));
  const h = handModel(s.p[0]);
  if (h._zimo === null && furiten(s, 0, h))
    line.append(btn("フリテン", ui.furi, "tag"));
  if (
    !replay &&
    s.phase === "turn" &&
    s.turn === 0 &&
    !ui.riichiMode &&
    !ui.oneTap
  )
    line.append(
      el(
        "span",
        "rack-note",
        ui.selected !== null ? "同じ牌をもう一度押して打牌" : "切る牌を選択",
      ),
    );
  controls.append(line);
  const hand = el("div", "hand"),
    actions = replay ? [] : legalActions(s, 0);
  const ids = sortHand(s.p[0]);
  for (const id of ids) {
    const legal = actions.some(
      (a) => a.id === id && a.type === (ui.riichiMode ? "riichi" : "discard"),
    );
    const n = tile(
      id,
      "hand-tile" +
        (id === s.p[0].drawn ? " drawn" : "") +
        (ui.selected === id ? " selected" : ""),
      true,
    );
    n.dataset.id = id;
    n.setAttribute("aria-pressed", String(ui.selected === id));
    n.setAttribute("aria-disabled", String(!legal));
    n.onclick = () => ui.select(id, legal);
    if (ui.riichiMode && !legal) n.classList.add("dim");
    hand.append(n);
  }
  controls.append(hand);
  if (ui.bindHand) ui.bindHand(hand);
  const buttons = el("div", "action-bar");
  if (!replay) {
    if (actions.some((a) => a.type === "riichi"))
      buttons.append(
        btn(
          ui.riichiMode ? "リーチ選択を戻す" : "リーチ",
          ui.toggleRiichi,
          "action accent",
        ),
      );
    const label = {
      tsumo: "ツモ",
      ron: "ロン",
      chi: "チー",
      pon: "ポン",
      openKan: "大明槓",
      kan: "槓",
      pass: "見送り",
    };
    for (const a of actions.filter((x) => label[x.type])) {
      const b = btn(
        label[a.type],
        () => ui.act(a),
        "action " + (["ron", "tsumo"].includes(a.type) ? "win-button" : ""),
      );
      if (a.meld) {
        const mini = el("span", "call-tiles");
        for (const d of a.meld.match(/\d/g))
          mini.append(tile(a.meld[0] + d, "call-tile"));
        b.append(mini);
      }
      buttons.append(b);
    }
    if (ui.selected !== null && actions.some((a) => a.id === ui.selected))
      buttons.append(
        btn(tileName(ui.selected) + "を切る", ui.confirm, "action confirm"),
      );
  }
  controls.append(buttons);
  if (
    (s.mode === "practice" || ui.riichiMode) &&
    ui.selected !== null &&
    s.phase === "turn" &&
    s.turn === 0 &&
    h._zimo
  ) {
    const next = h.clone().dapai(code(ui.selected)),
      sh = xiangting(next),
      eff = sh === 0 ? waits(next) : tingpai(next) || [],
      count = unseen(projectView(s, 0));
    const hints = el("div", "hints");
    hints.append(el("b", "", sh === 0 ? "待ち" : "受け入れ · " + sh + "向聴"));
    for (const k of eff) {
      const b = btn("", () => ui.hint(k, ui.selected), "hint-tile");
      b.append(tile(k), el("small", "", "未見" + count[k]));
      hints.append(b);
    }
    controls.append(hints);
  }
  app.append(controls);
}
export function waitValue(s, k, discard, riichi = false) {
  const copy = structuredClone(s),
    p = copy.p[0];
  p.hand.splice(p.hand.indexOf(discard), 1);
  p.drawn = null;
  p.afterCall = null;
  p.ippatsu = false;
  p.riichi = riichi ? 1 : 0;
  const index = (["m", "p", "s", "z"].indexOf(k[0]) * 9 + Number(k[1]) - 1) * 4;
  return score(copy, 0, 2, index + (k[1] === "5" && k[0] !== "z" ? 1 : 0), {
    fubaopai: null,
    haidi: 0,
  });
}
export function doraText(s) {
  return indicators(s)
    .map((id) => tileName(code(id)) + " → " + tileName(doraOf(code(id))))
    .join("、");
}
