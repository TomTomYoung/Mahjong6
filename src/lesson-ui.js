import { tile } from "./art.js";
import { code, tileName } from "./tiles.js";
import { el, btn, names, fmt, signed } from "./views.js";
import { variants, target, example, lessonStep } from "./practice.js";

function choice(group, title, options, value) {
  const field = el("fieldset", "lesson-choice");
  field.append(el("legend", "", title));
  for (const [key, label, detail, face] of options) {
    const item = el("label");
    const input = el("input");
    input.type = "radio";
    input.name = group;
    input.value = key;
    input.checked = key === value;
    const text = el("span", "", label);
    text.append(el("small", "", detail));
    item.append(input);
    if (face) item.append(tile(face));
    item.append(text);
    field.append(item);
  }
  return field;
}

export function setup(body, start, { variant = "high", reach = true } = {}) {
  const form = el("form", "lesson-setup");
  const { tile: face, source } = target(variant);
  const go = el("button", "solid", "この条件で始める");
  form.append(
    el("p", "", "あなたは27,000点の2位。首位の椿まであと5,500点。九萬を切って、二索と五索の両方で待ちます。"),
    choice("wait", "和了牌", [
      ["high", "五索", "三色がつく", "s5"],
      ["low", "二索", "三色なし", "s2"],
    ], face === "s5" ? "high" : "low"),
    choice("source", "誰からロンする？", [
      ["2", names[2], "3位　22,000点"],
      ["3", names[3], "首位　32,500点"],
    ], String(source)),
    choice("reach", "最初の一打", [
      ["1", "リーチ", "1翻増やす"],
      ["0", "ダマ", "宣言せず待つ"],
    ], reach ? "1" : "0"),
    go,
    el("small", "", "練習専用の固定牌山です。通常対局はそのまま再開できます。"),
  );
  form.onsubmit = (event) => {
    event.preventDefault();
    const data = new FormData(form);
    start(data.get("wait") + (data.get("source") === "3" ? "-direct" : ""),
      data.get("reach") === "1");
  };
  body.append(form);
}

export function guide(s, reach, act) {
  const action = lessonStep(s, reach);
  if (!action) return;
  const bar = el("div", "lesson-guide");
  const ron = action.type === "ron";
  const id = ron ? s.pending.id : action.id;
  const first = s.seq === 0;
  const label = ron ? names[s.pending.from] + "の" + tileName(id) :
    first ? (reach ? "リーチして九萬を切る" : "九萬を切る（ダマ）") : "北をツモ切り";
  const detail = ron
    ? (code(id) === "s5" ? "三色同順が成立。ロンで精算します。" : "平和でロン。三色同順はつきません。")
    : first ? "二索・五索の両面待ちにします。" : "引いた牌をそのまま切り、待ちを維持します。";
  const text = el("div");
  text.append(el("small", "", "手順 " + (first ? 1 : ron ? 3 : 2) + " / 3"), el("div", "", detail));
  bar.append(tile(id), text);
  if (!ron) bar.append(btn(label, () => act(action), "solid"));
  else bar.append(el("strong", "", label));
  return bar;
}

let examples;
function outcomes() {
  return examples ??= variants.flatMap((variant) =>
    [false, true].map((reach) => {
      const s = example(variant, reach);
      return { variant, reach, points: s.result.r.defen, gap: s.scores[0] - s.scores[3] };
    }),
  );
}

export function comparison(s, play) {
  const panel = el("section", "comparison");
  const gap = s.scores[0] - s.scores[3];
  const r = s.result;
  const match = r.winner === 0 && r.source === target(s.variant).source &&
    code(r.id) === target(s.variant).tile && s.drillDraws === s.drillUntil &&
    code(s.p[0].river[5].id) === "m9" && code(s.p[0].river[6].id) === "z4";
  if (match) {
    const direct = r.source === 3;
    panel.append(
      el("h3", "", "椿との差　−5,500 → " + signed(gap) + "点"),
      el("p", "", (direct ? "椿から直撃。自分が得た分だけ椿の点も減り、" :
        "蒼井からのロン。椿の点は変わらず、") +
        "差が" + fmt(gap + 5500) + "点縮まりました。" +
        (s.p[0].riichi ? "自分が出したリーチ棒は戻ります。" : "")),
    );
  }
  panel.append(el("h3", "", "同じ手牌で打ち比べる"),
    el("p", "", "数字は精算後の椿との点差です。押すとその条件で打てます。"));
  const grid = el("div", "compare-grid");
  grid.append(el("span", "", "和了牌・相手"), el("span", "", "ダマ"), el("span", "", "リーチ"));
  for (const row of outcomes()) {
    const { variant, reach, points, gap } = row;
    const { tile: face, source } = target(variant);
    if (!reach) {
      const title = el("span");
      title.append(tile(face), el("b", "", tileName(face) + "・" + names[source]));
      grid.append(title);
    }
    const b = btn("", () => play(variant, reach));
    if (match && s.variant === variant && !!s.p[0].riichi === reach)
      b.setAttribute("aria-current", "true");
    b.append(el("b", gap > 0 ? "gain" : "loss", signed(gap)),
      el("small", "", fmt(points) + "点ロン"));
    b.setAttribute("aria-label", tileName(face) + "・" + names[source] +
      (reach ? "・リーチ" : "・ダマ") + "で打つ　椿との差 " + signed(gap) + "点");
    grid.append(b);
  }
  panel.append(grid);
  return panel;
}
