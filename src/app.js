import { readPractice, target } from "./practice.js";
import { setup, guide, comparison } from "./lesson-ui.js";
import {
  createMatch,
  applyAction,
  legalActions,
  projectView,
  roundName,
  ranking,
  indicators,
  furiten,
  doraOf,
  VERSION,
} from "./engine.js";
import {
  code,
  normal,
  tileName,
  sortHand,
  handModel,
  xiangting,
  waits,
} from "./tiles.js";
import { choose } from "./cpu.js";
import { tile } from "./art.js";
import { sound, voice, unlock, background } from "./audio.js";
import {
  getMeta,
  setMeta,
  loadSessions,
  resumeSlot,
  listGames,
  saveGame,
  restore,
  replay,
} from "./storage.js";
import {
  names,
  modes,
  fmt,
  signed,
  el,
  btn,
  lobby,
  board,
  waitValue,
  doraText,
} from "./views.js";

const app = document.querySelector("#app"),
  dialog = document.querySelector("#dialog"),
  dialogBody = document.querySelector("#dialog-body");
const opts = {
  difficulty: "standard",
  volume: 65,
  voice: false,
  bgm: false,
  speed: "normal",
  oneTap: false,
  reduce: matchMedia("(prefers-reduced-motion: reduce)").matches,
  red: true,
  fabric: false,
  goal: "門前三色",
};
let resultScrolled = "",
  ambientMode = "";
let screen = "home",
  state = null,
  record = null,
  selected = null,
  declaring = false,
  review = null,
  sessions = {},
  books = {},
  history = [],
  timer = 0,
  token = 0,
  phaseTime = 0,
  phaseKey = "",
  stageTimer = 0,
  flashTimer = 0,
  readyTone = false,
  worker = null,
  saveQueue = Promise.resolve(),
  lastError = "",
  pointStage = false;
const allYaku =
  "立直 ダブル立直 一発 門前清自摸和 平和 一盃口 断幺九 場風 自風 翻牌 海底摸月 河底撈魚 嶺上開花 槍槓 七対子 対々和 三暗刻 三槓子 三色同刻 混老頭 小三元 三色同順 一気通貫 混全帯幺九 二盃口 純全帯幺九 混一色 清一色 天和 地和 国士無双 四暗刻 大三元 小四喜 大四喜 字一色 緑一色 清老頭 九蓮宝燈 四槓子".split(
    " ",
  );
function notify(message) {
  const n = document.querySelector("#notice");
  n.textContent = message;
  clearTimeout(flashTimer);
  flashTimer = setTimeout(() => (n.textContent = ""), 2600);
}
function stop() {
  clearTimeout(timer);
  clearTimeout(stageTimer);
  token++;
}
function nav(screenName) {
  document
    .querySelectorAll("[data-nav]")
    .forEach((b) =>
      b.classList.toggle("current", b.dataset.nav === screenName),
    );
}
function showDialog(title, build) {
  dialogBody.replaceChildren(el("h2", "", title));
  build(dialogBody);
  if (!dialog.open) dialog.showModal();
}
function close() {
  dialog.close();
}
document.querySelector("#close-dialog").onclick = close;
dialog.addEventListener("close", () => {
  if (screen === "game" && !review) pump();
});
function preferences() {
  document.body.classList.toggle("reduce-motion", opts.reduce);
  document.body.classList.toggle("hide-red", !opts.red);
}
function savePrefs() {
  preferences();
  background(opts.bgm && screen === "game", opts.volume / 100);
  setMeta("prefs", opts).catch(() => notify("設定を保存できませんでした"));
}
function settings() {
  stop();
  showDialog("卓の設定", (body) => {
    const select = (label, key, entries) => {
      const row = el("label", "", label),
        s = el("select");
      for (const [v, t] of entries) {
        const o = el("option", "", t);
        o.value = v;
        s.append(o);
      }
      s.value = opts[key];
      s.onchange = () => {
        opts[key] = s.value;
        savePrefs();
      };
      row.append(s);
      body.append(row);
    };
    select("次の対局のCPU", "difficulty", [
      ["easy", "初級"],
      ["standard", "標準"],
      ["hard", "上級"],
    ]);
    select("打牌速度", "speed", [
      ["normal", "標準"],
      ["fast", "高速"],
    ]);
    const volume = el("label", "", "効果音量"),
      range = el("input");
    range.type = "range";
    range.min = 0;
    range.max = 100;
    range.value = opts.volume;
    range.oninput = () => {
      opts.volume = Number(range.value);
      savePrefs();
    };
    volume.append(range);
    body.append(volume);
    const flags = [
      ["oneTap", "ワンタップで打牌"],
      ["voice", "リーチ・和了の発声"],
      ["bgm", "卓の環境音"],
      ["reduce", "動きを抑える"],
      ["red", "赤五に文字印を表示"],
    ];
    if (Object.keys(books).length >= 5) flags.push(["fabric", "藍色の卓布"]);
    for (const [key, label] of flags) {
      const row = el("label", "", label),
        check = el("input");
      check.type = "checkbox";
      check.checked = opts[key];
      check.onchange = () => {
        opts[key] = check.checked;
        savePrefs();
      };
      row.append(check);
      body.append(row);
    }
    select("次に狙う目標", "goal", [
      ["門前三色", "三色同順を門前で和了"],
      ["ダマ満貫", "ダマで満貫以上を和了"],
      ["逆転", "最終局で2位から逆転"],
    ]);
  });
}
document.querySelector("#options").onclick = () => {
  unlock();
  settings();
};
function enqueue() {
  const snapshot = {
    version: VERSION,
    config: { ...record.config },
    actions: record.actions.slice(),
    marks: record.marks.slice(),
    outcomes: structuredClone(record.outcomes),
    branch: record.branch || false,
    updated: Date.now(),
    state: structuredClone(state),
  };
  sessions[resumeSlot(snapshot)] = state.phase === "finished" ? null : snapshot;
  saveQueue = saveQueue
    .then(() => saveGame(snapshot))
    .catch((e) => {
      if (lastError !== e.message) {
        lastError = e.message;
        notify("対局は継続中です。保存できませんでした。");
      }
    });
}
function page(name) {
  stop();
  review = null;
  screen = name;
  nav(name);
  background(false, 0);
  window.scrollTo(0, 0);
  if (name === "home")
    lobby(app, {
      start: requestStart,
      resume: loadMatch,
      ...sessions,
      settings,
      history: () => page("archive"),
    });
  if (name === "archive") archive();
  if (name === "book") book();
}
document.querySelectorAll("[data-nav]").forEach(
  (b) =>
    (b.onclick = () => {
      if (screen === "game" && !review && record) enqueue();
      page(b.dataset.nav);
    }),
);
function begin(mode, variant = "high", reach = true) {
  if (dialog.open) close();
  unlock();
  stop();
  const seed =
    mode === "practice" ? 142 : crypto.getRandomValues(new Uint32Array(1))[0];
  const config = {
    mode,
    variant,
    ...(mode === "practice" ? { reach } : {}),
    difficulty: opts.difficulty,
    seed,
    id: globalThis.crypto.randomUUID?.() ?? Date.now() + "-" + seed,
  };
  state = createMatch(config);
  record = {
    version: VERSION,
    config,
    actions: [],
    marks: [],
    outcomes: [],
    branch: false,
  };
  phaseKey = "";
  phaseTime = 0;
  resetInput();
  review = null;
  screen = "game";
  nav("home");
  window.scrollTo(0, 0);
  enqueue();
  background(opts.bgm, opts.volume / 100);
  pump();
}
function practiceSetup(options) {
  showDialog("南四局の逆転", (body) =>
    setup(body, (variant, reach) => begin("practice", variant, reach), options),
  );
}
function requestStart(mode) {
  unlock();
  if (mode === "practice") practiceSetup();
  else begin(mode);
}
function loadMatch(r) {
  try {
    state = restore(r);
  } catch {
    notify("保存した局面の復元に失敗しました");
    return;
  }
  record = {
    ...r,
    actions: r.actions.slice(),
    marks: r.marks.slice(),
    outcomes: r.outcomes.slice(),
  };
  review = null;
  resetInput();
  screen = "game";
  nav("home");
  phaseKey = "";
  phaseTime = 0;
  window.scrollTo(0, 0);
  enqueue();
  background(opts.bgm, opts.volume / 100);
  pump();
}
function resetInput() {
  selected = null;
  declaring = false;
}
function noteOutcome() {
  const r = state.result,
    before = state.roundScores;
  const order = before
    .map((x, i) => i)
    .sort(
      (a, b) =>
        before[b] - before[a] ||
        ((a - state.origin + 4) % 4) - ((b - state.origin + 4) % 4),
    );
  const lastDecision = record.marks
    .filter(
      (m) =>
        m.seat === 0 &&
        m.serial === state.serial &&
        m.strategic &&
        m.index < record.actions.length,
    )
    .at(-1);
  const roles = r.r?.hupai || [],
    take = r.winner === 0,
    normalGame = !record.branch && state.mode !== "practice";
  const achieved =
    take &&
    (opts.goal === "門前三色"
      ? roles.some((y) => y.name === "三色同順" && y.fanshu === 2)
      : opts.goal === "ダマ満貫"
        ? state.p[0].riichi === 0 &&
          r.r.defen >= (state.dealer === 0 ? 12000 : 8000)
        : state.round === (state.mode === "east" ? 3 : 7) &&
          order[0] !== 0 &&
          order[1] === 0 &&
          r.after[0] === 0);
  record.outcomes.push({
    index: record.actions.length,
    decision: lastDecision?.index ?? 0,
    serial: state.serial,
    label: r.label,
    relevant: take || r.source === 0,
    rankChange: Math.abs(order.indexOf(0) - r.after.indexOf(0)),
    delta: state.scores[0] - before[0],
    achievement: normalGame && achieved ? opts.goal : null,
  });
  if (take && normalGame) {
    for (const y of roles) {
      if (y.name.includes("ドラ")) continue;
      const key = y.name
        .split(" ")[0]
        .replace("国士無双十三面", "国士無双")
        .replace("四暗刻単騎", "四暗刻")
        .replace("純正九蓮宝燈", "九蓮宝燈");
      if (!books[key])
        books[key] = {
          mode: state.mode,
          turn: state.p[0].draws,
          hand: [
            ...sortHand(state.p[0]).filter((id) => id !== r.id),
            ...state.p[0].melds.flatMap((m) => m.ids),
            r.id,
          ],
          label: r.label,
          points: r.r.defen,
          win: r.id,
        };
    }
    setMeta("book", books).catch(() => notify("役図鑑を保存できませんでした"));
  }
}
function command(seat, a, automatic = false) {
  if (review || screen !== "game" || !a) return false;
  const seq = state.seq,
    was = state.phase,
    serial = state.serial;
  const ownChoices = seat === 0 && was === "turn" ? legalActions(state, 0) : [];
  const strategic =
    seat === 0 &&
    (["chi", "pon", "kan", "openKan", "riichi"].includes(a.type) ||
      (a.type === "discard" &&
        new Set(
          ownChoices.filter((x) => x.type === "discard").map((x) => code(x.id)),
        ).size > 1));
  const drawnDiscard = a.type === "discard" && a.id === state.p[seat].drawn;
  const mark =
    was === "turn" || a.type === "ron" || a.meld || a.type === "next";
  if (!applyAction(state, seat, a, seq)) return false;
  if (mark)
    record.marks.push({
      index: seq,
      seat,
      serial,
      strategic,
      type: a.type,
      label: roundName(state),
    });
  record.actions.push([seat, { ...a }]);
  if (a.type === "discard" || a.type === "riichi")
    sound(
      a.type === "riichi" ? "riichi" : drawnDiscard ? "tsumogiri" : "discard",
      opts,
    );
  if (["chi", "pon", "kan", "openKan"].includes(a.type)) sound("call", opts);
  if (a.type === "riichi") voice("リーチ", opts);
  if (seat === 0 && !automatic) {
    resetInput();
  }
  if (state.phase === "result" && was !== "result") {
    noteOutcome();
    phaseTime = performance.now();
    phaseKey = state.id + ":" + state.serial;
    pointStage = false;
    sound(
      state.result.r
        ? state.result.r.defen >=
          (state.result.winner === state.dealer ? 12000 : 8000)
          ? "limit"
          : "win"
        : "drawgame",
      opts,
    );
    if (state.result.r)
      voice(state.result.source === null ? "ツモ" : "ロン", opts);
  }
  if (
    state.phase === "response" &&
    state.pending.from === 0 &&
    state.pending.type === "discard"
  ) {
    const ten = xiangting(handModel(state.p[0])) === 0;
    if (ten && !readyTone) sound("ready", opts);
    readyTone = ten;
  }
  if (a.type === "next") readyTone = false;
  enqueue();
  return true;
}
function getWorker() {
  if (!worker) {
    try {
      worker = new Worker(new URL("./worker.js", import.meta.url), {
        type: "module",
      });
    } catch {}
  }
  return worker;
}
function askCPU(seat, view, stamp, delay) {
  const execute = (a) => {
    if (stamp !== token || screen !== "game" || review || dialog.open) return;
    timer = setTimeout(() => {
      if (stamp !== token || state.seq !== view.seq) return;
      command(seat, a, true);
      pump();
    }, delay);
  };
  const w = getWorker();
  if (!w) {
    execute(choose(view));
    return;
  }
  w.onmessage = (e) => {
    if (e.data.token === stamp) execute(e.data.action);
  };
  w.onerror = () => {
    w.terminate();
    worker = null;
    execute(choose(view));
  };
  w.postMessage({ token: stamp, view });
}
function pump() {
  stop();
  if (screen !== "game" || review || dialog.open) return;
  // Resolve seats with only a pass before presenting the next genuine decision.
  while (state.phase === "response") {
    const waiting = [0, 1, 2, 3].filter(
      (i) => i !== state.pending.from && !(i in state.answers),
    );
    const forced = waiting.find((i) => legalActions(state, i).length === 1);
    if (forced === undefined) break;
    command(forced, { type: "pass" }, true);
  }
  const ambiance =
    opts.bgm + ":" + opts.volume + ":" + state.p.some((p) => p.ippatsu);
  if (ambientMode !== ambiance) {
    ambientMode = ambiance;
    background(
      opts.bgm,
      (opts.volume / 100) * (state.p.some((p) => p.ippatsu) ? 0.32 : 1),
    );
  }
  render();
  if (["result", "finished"].includes(state.phase)) return;
  const seat =
    state.phase === "turn"
      ? state.turn
      : [0, 1, 2, 3].find(
          (i) => i !== state.pending.from && !(i in state.answers),
        );
  if (seat === 0) return;
  const view = projectView(state, seat),
    delay = state.phase === "response" ? 25 : opts.speed === "fast" ? 195 : 380;
  askCPU(seat, view, token, delay);
}
function userAction(a) {
  if (command(0, a)) {
    unlock();
    pump();
  }
}
function select(id, legal) {
  if (!legal || review) return;
  if (selected === id || opts.oneTap) {
    userAction({ type: declaring ? "riichi" : "discard", id });
    return;
  }
  selected = id;
  sound("select", opts);
  render();
}
function bindHand(hand) {
  let start = null,
    moved = false,
    preview = null,
    current = null;
  hand.addEventListener("pointerdown", (e) => {
    if (e.pointerType === "mouse" || review) return;
    start = { x: e.clientX, y: e.clientY };
    moved = false;
  });
  hand.addEventListener("pointermove", (e) => {
    if (!start || (Math.abs(e.clientX - start.x) < 5 && !moved)) return;
    moved = true;
    const n = document
      .elementFromPoint(e.clientX, start.y)
      ?.closest("[data-id]");
    if (!n) return;
    current = Number(n.dataset.id);
    preview?.remove();
    preview = tile(current, "floating-tile");
    preview.style.left = e.clientX + "px";
    preview.style.top = start.y - 8 + "px";
    document.body.append(preview);
  });
  const finish = (e) => {
    preview?.remove();
    preview = null;
    start = null;
    if (moved && current !== null) {
      e.preventDefault();
      if (legalActions(state, 0).some((a) => a.id === current)) {
        selected = current;
        render();
      }
    }
  };
  hand.addEventListener("pointerup", finish);
  hand.addEventListener("pointercancel", () => {
    preview?.remove();
    start = null;
  });
  hand.addEventListener(
    "click",
    (e) => {
      if (moved) {
        e.preventDefault();
        e.stopImmediatePropagation();
      }
    },
    true,
  );
}
function info(i) {
  const s = review?.state ?? state;
  showDialog(names[i] + "の点数", (body) => {
    for (const j of ranking(s))
      body.append(
        el(
          "p",
          "",
          names[j] +
            "　" +
            fmt(s.scores[j]) +
            "点　" +
            (i === j ? "本人" : "点差 " + signed(s.scores[i] - s.scores[j])),
        ),
      );
  });
}
function explainWait(k, id) {
  showDialog(tileName(k) + "の待ち", (body) => {
    const s = review?.state ?? state,
      hand = el("div", "winning-hand");
    const r = waitValue(s, k, id, declaring);
    const triple =
      r?.hupai.some((y) => y.name === "三色同順") && s.mode === "practice";
    for (const t of [...sortHand(s.p[0]).filter((t) => t !== id), k]) {
      const p = typeof t === "number" ? code(t) : t;
      hand.append(
        tile(t, triple && "345".includes(p[1]) ? "lit highlight-tile" : ""),
      );
    }
    body.append(
      hand,
      el(
        "p",
        "",
        r
          ? r.hupai.map((x) => x.name).join("・") +
              "　ロン " +
              fmt(r.defen) +
              "点（裏ドラを除く）"
          : "この一枚で手が進みます。",
      ),
    );
  });
}
function render() {
  const s = review?.state ?? state;
  if (!s) return;
  if (review && !review.record.outcomes.some((o) => o.serial === s.serial))
    review.reveal = false;
  const f = () => {
    const reason = furiten(s, 0);
    notify(
      reason?.type === "river"
        ? "自分の河に " + tileName(reason.id) + " があります"
        : reason?.type === "riichi"
          ? "リーチ後に和了牌を見送りました"
          : "同巡内に和了牌を見送りました",
    );
  };
  board(app, s, {
    review,
    reveal: review?.reveal,
    selected,
    riichiMode: declaring,
    oneTap: opts.oneTap,
    fabric: opts.fabric,
    exit: () => page(review ? "archive" : "home"),
    info,
    dora: () =>
      showDialog("ドラ表示", (b) => b.append(el("p", "", doraText(s)))),
    furi: f,
    select,
    bindHand,
    toggleRiichi: () => {
      declaring = !declaring;
      selected = null;
      render();
    },
    confirm: () => {
      if (selected !== null)
        userAction({ type: declaring ? "riichi" : "discard", id: selected });
    },
    act: userAction,
    hint: explainWait,
  });
  if (!review && s.mode === "practice" && !s.result) {
    const { tile, source } = target(s.variant);
    const plan = { variant: s.variant, reach: record.config.reach ?? true };
    app.querySelector(".game-kind").replaceWith(
      btn(tileName(tile) + "・" + names[source] + "　条件変更", () => practiceSetup(plan), "game-kind lesson-edit"),
    );
    if (selected === null && !declaring) {
      const bar = guide(s, plan.reach, userAction);
      if (bar) app.querySelector(".rack").append(bar);
    }
  }
  if (review) reviewControls();
  if (s.result) resultPanel(s);
}
function metaTitle(name) {
  return name === "国士無双十三面" ? "国士無双" : name;
}
function scoreBand(r, w, dealer) {
  if (!r) return "";
  if (r.damanguan) return (r.damanguan > 1 ? r.damanguan + "倍" : "") + "役満";
  if (r.fanshu >= 13) return "数え役満";
  if (r.fanshu >= 11) return "三倍満";
  if (r.fanshu >= 8) return "倍満";
  if (r.fanshu >= 6) return "跳満";
  if (r.defen >= (w === dealer ? 12000 : 8000)) return "満貫";
  return "";
}
function resultPanel(s) {
  const r = s.result,
    band = scoreBand(r.r, r.winner, s.dealer),
    panel = el("section", "panel result-panel");
  panel.id = "result";
  const elapsed =
    review ||
    opts.reduce ||
    phaseKey !== s.id + ":" + s.serial ||
    s.phase === "finished"
      ? Infinity
      : performance.now() - phaseTime;
  const duration = band.includes("役満") ? 2600 : band ? 1600 : 1050;
  const peek = elapsed >= duration,
    showHand = elapsed >= 170,
    showRoles = elapsed >= 340,
    win = r.winner !== null;
  panel.append(
    el("p", "mini-label", r.label + "　" + r.honba + "本場"),
    el(
      "h2",
      "",
      win
        ? names[r.winner] + "の" + (r.source === null ? "ツモ" : "ロン")
        : "流局",
    ),
  );
  if (win && showHand) {
    const row = el("div", "winning-hand"),
      p = s.p[r.winner],
      ids = [
        ...sortHand(p).filter((id) => id !== r.id),
        ...p.melds.flatMap((m) => m.ids),
        r.id,
      ];
    for (const id of ids) row.append(tile(id, id === r.id ? "win-tile" : ""));
    panel.append(row);
    if (showRoles) {
      const ys = el("div", "yaku-list");
      for (const y of r.r.hupai) {
        const b = btn(
          metaTitle(y.name) +
            " " +
            (typeof y.fanshu === "number" ? y.fanshu + "翻" : "役満"),
          () => {
            const group = r.r.groups?.[y.name] ?? [];
            [...row.children].forEach((tile, i) =>
              tile.classList.toggle("lit", group.includes(ids[i])),
            );
          },
        );
        ys.append(b);
      }
      panel.append(ys);
      const showGroup =
        r.r.groups?.["三色同順"] ?? r.r.groups?.["大三元"] ?? [];
      const suits = [
        ...new Set(
          showGroup.map((id) =>
            r.r.groups?.["三色同順"] ? code(id)[0] : normal(code(id)),
          ),
        ),
      ];
      for (const id of showGroup) {
        const i = ids.indexOf(id),
          group = suits.indexOf(
            r.r.groups?.["三色同順"] ? code(id)[0] : normal(code(id)),
          );
        if (i >= 0 && elapsed >= 340 + group * 140)
          row.children[i].classList.add("lit");
      }
      if (elapsed >= 740)
        for (const id of r.r.groups?.["裏ドラ"] ?? []) {
          const i = ids.indexOf(id);
          if (i >= 0) row.children[i].classList.add("lit");
        }
      if (p.riichi) {
        const strip = el("div", "strip");
        strip.append(el("small", "", "裏ドラ表示"));
        indicators(s, true).forEach((id, i) =>
          strip.append(
            elapsed >= 520 + i * 110 ? tile(id) : el("span", "back"),
          ),
        );
        panel.append(strip);
      }
    }
  }
  if (!review && resultScrolled !== s.id + ":" + s.serial) {
    resultScrolled = s.id + ":" + s.serial;
    requestAnimationFrame(() =>
      document.getElementById("result")?.scrollIntoView({ block: "start", behavior: "instant" }),
    );
  }
  if (!peek) {
    panel.append(btn("演出をスキップ", skip, "secondary"));
    app.append(panel);
    const next =
      [170, 340, 480, 520, 620, 630, 740, 850, 960, duration].find(
        (t) => t > elapsed + 1,
      ) ?? duration;
    stageTimer = setTimeout(render, Math.max(15, next - elapsed));
    return;
  }
  if (win) {
    panel.append(
      el("strong", "result-total", fmt(r.r.defen) + " 点"),
      el(
        "div",
        "",
        band +
          "　" +
          (r.r.fanshu ? r.r.fanshu + "翻 " + (r.r.fu ?? "") + "符" : ""),
      ),
    );
    panel.append(
      el(
        "p",
        "mini-label",
        (r.source === null
          ? "三家からツモ払い"
          : names[r.source] + "からロン") +
          "　供託 " +
          fmt(r.keepPot * 1000) +
          "点",
      ),
    );
  }
  if (r.before[0] !== r.after[0])
    panel.append(el("strong", "gain", names[r.after[0]] + "が首位へ"));
  panel.append(el("p", "mini-label", "局開始時からの増減（供託の精算を含む）"));
  const grid = el("div", "score-grid");
  for (const i of r.after) {
    const change = s.scores[i] - s.roundScores[i];
    const box = el("div");
    box.append(
      el("span", "", String(r.after.indexOf(i) + 1) + "位　" + names[i]),
      el("b", "", fmt(s.scores[i])),
      el(
        "span",
        change >= 0 ? "gain" : "loss",
        signed(change) + (win ? "" : r.tenpai[i] ? "・聴牌" : "・不聴"),
      ),
    );
    grid.append(box);
  }
  panel.append(grid);
  if (!review) {
    const buttons = el("div", "result-buttons");
    if (s.phase === "finished") {
      const achievement = record.outcomes.find((o) => o.achievement);
      if (achievement)
        panel.append(el("p", "gain", "目標達成　" + achievement.achievement));
      buttons.append(
        btn("次の対局", () => begin(s.mode, s.variant, record.config.reach), "solid"),
        btn("決め手を見る", () => highlight(record), "secondary"),
        btn("牌譜", () => page("archive"), "secondary"),
        btn("卓を離れる", () => page("home"), "quiet"),
      );
    } else
      buttons.append(
        btn(
          r.finished ? "最終順位へ" : "次の局へ",
          () => {
            if (command(0, { type: "next" })) {
              phaseKey = "";
              resetInput();
              pump();
            }
          },
          "solid",
        ),
      );
    panel.append(buttons);
    if (s.mode === "practice")
      panel.append(comparison(s, (variant, reach) => {
        if (s.phase === "result" && !command(0, { type: "next" })) return;
        begin("practice", variant, reach);
      }));
  }
  app.append(panel);
  if (!review && !pointStage) {
    pointStage = true;
    if (r.r?.hupai.some((y) => y.name === "裏ドラ")) sound("dora", opts);
  }
}
function skip() {
  phaseTime = -Infinity;
  clearTimeout(stageTimer);
  render();
}
function book() {
  app.replaceChildren();
  const h = el("div", "section-heading");
  h.append(el("h1", "", "役図鑑"), el("span", "section-sub", "YAKU"));
  app.append(h);
  const stat = el("section", "panel");
  stat.append(
    el(
      "h2",
      "",
      "記録した役　" + Object.keys(books).length + " / " + allYaku.length,
    ),
    el(
      "p",
      "empty-note",
      "通常対局で和了した役には、実際の牌姿と打点が残ります。異なる五役で藍色の卓布を選べます。",
    ),
  );
  app.append(stat);
  const grid = el("div", "book-grid");
  for (const y of allYaku) {
    const data = books[y],
      b = btn(
        y,
        () =>
          showDialog(y, (body) => {
            if (!data) {
              body.append(
                el(
                  "p",
                  "",
                  "通常対局でこの役を和了すると、ここに牌姿が記録されます。",
                ),
              );
              return;
            }
            const row = el("div", "winning-hand");
            data.hand.forEach((id) =>
              row.append(tile(id, id === data.win ? "win-tile" : "")),
            );
            body.append(
              row,
              el(
                "p",
                "",
                modes[data.mode] +
                  "・" +
                  data.label +
                  "　" +
                  data.turn +
                  "巡目　" +
                  fmt(data.points) +
                  "点",
              ),
            );
          }),
        data ? "earned" : "",
      );
    b.append(el("small", "", data ? "記録済み" : "未記録"));
    grid.append(b);
  }
  app.append(grid);
}
async function archive() {
  app.replaceChildren();
  const h = el("div", "section-heading");
  h.append(el("h1", "", "牌譜"), el("span", "section-sub", "RECORDS"));
  app.append(h);
  const box = el("div", "panel");
  app.append(box);
  try {
    await saveQueue;
    history = await listGames();
  } catch {
    history = Object.values(sessions).filter(Boolean);
  }
  if (screen !== "archive") return;
  if (history.length) {
    const stats = el("div", "score-grid");
    for (const [mode, label] of Object.entries(modes)) {
      const done = history.filter(
          (g) =>
            g.config.mode === mode && !g.branch && g.state.phase === "finished",
        ),
        wins = done.filter((g) => ranking(g.state)[0] === 0).length;
      const cell = el("div");
      cell.append(
        el("b", "", label),
        el("span", "", done.length + "戦 ・ 首位 " + wins + "回"),
      );
      stats.append(cell);
    }
    box.append(stats);
  }
  if (!history.length) {
    box.append(
      el("p", "empty-note", "対局を始めると、各局の手順がここに保存されます。"),
      btn("対局室へ", () => page("home"), "solid"),
    );
    return;
  }
  for (const g of history) {
    const label = g.config.mode === "practice"
      ? "・" + tileName(target(g.state.variant).tile) + "・" + names[target(g.state.variant).source]
      : "";
    const b = btn("", () => openReplay(g, 0), "record-row"),
      left = el("span");
    left.append(
      el("strong", "", modes[g.config.mode] + label + (g.branch ? "・分岐練習" : "")),
      el(
        "small",
        "",
        new Date(g.updated).toLocaleString("ja-JP") + "　" + roundName(g.state),
      ),
    );
    b.append(
      left,
      el(
        "span",
        "",
        g.state.phase === "finished" ? "終了　›" : "中断・再生　›",
      ),
    );
    box.append(b);
    if (g.state.phase !== "finished")
      box.append(btn("この対局を再開", () => loadMatch(g), "quiet"));
  }
}
function openReplay(g, at) {
  stop();
  resetInput();
  screen = "game";
  nav("archive");
  const list = [
    ...new Set([
      0,
      ...g.marks.map((m) => m.index),
      ...g.outcomes.map((o) => o.index),
      g.actions.length,
    ]),
  ].sort((a, b) => a - b);
  review = {
    record: g,
    steps: list,
    pos: Math.max(0, list.indexOf(at)),
    reveal: false,
    state: replay(g, at),
  };
  render();
  window.scrollTo(0, 0);
}
function highlight(g) {
  const target = g.outcomes
    .filter((o) => o.relevant)
    .sort(
      (a, b) =>
        b.rankChange - a.rankChange ||
        Math.abs(b.delta) - Math.abs(a.delta) ||
        b.serial - a.serial,
    )[0];
  if (target) openReplay(g, target.decision);
  else page("archive");
}
function seek(position) {
  review.pos = Math.max(0, Math.min(review.steps.length - 1, position));
  review.state = replay(review.record, review.steps[review.pos]);
  render();
}
function branch() {
  const g = review.record,
    n = review.steps[review.pos],
    base = structuredClone(review.state);
  if (["result", "finished"].includes(base.phase)) return;
  const id = globalThis.crypto.randomUUID?.() ?? String(Date.now());
  base.id = id;
  record = {
    version: VERSION,
    config: { ...g.config, id },
    actions: g.actions.slice(0, n),
    marks: g.marks.filter((m) => m.index < n),
    outcomes: g.outcomes.filter((o) => o.index <= n),
    branch: true,
  };
  state = base;
  review = null;
  phaseKey = "";
  resetInput();
  screen = "game";
  nav("home");
  enqueue();
  pump();
}
function reviewControls() {
  const v = review,
    row = el("div", "review-tools"),
    slider = el("input");
  slider.type = "range";
  slider.min = 0;
  slider.max = v.steps.length - 1;
  slider.value = v.pos;
  slider.setAttribute("aria-label", "再生位置");
  slider.onchange = () => seek(Number(slider.value));
  row.append(
    btn("← 前", () => seek(v.pos - 1), "secondary"),
    slider,
    btn("次 →", () => seek(v.pos + 1), "secondary"),
    el("span", "", v.pos + " / " + (v.steps.length - 1)),
  );
  // Concealed opponent tiles can be revealed only after the original hand has ended.
  if (v.record.outcomes.some((o) => o.serial === v.state.serial)) {
    row.append(
      btn(
        v.reveal ? "自席視点" : "全手牌を見る",
        () => {
          v.reveal = !v.reveal;
          render();
        },
        "secondary",
      ),
    );
  } else v.reveal = false;
  if (!["result", "finished"].includes(v.state.phase))
    row.append(btn("ここから別の一打", branch, "solid"));
  app.prepend(row);
}
document.addEventListener("keydown", (e) => {
  if (
    dialog.open ||
    screen !== "game" ||
    ["INPUT", "SELECT"].includes(e.target.tagName)
  )
    return;
  if (review) {
    if (e.key === "ArrowRight" || e.key === "ArrowLeft") {
      e.preventDefault();
      seek(review.pos + (e.key === "ArrowRight" ? 1 : -1));
    }
    return;
  }
  if (
    state.phase === "result" &&
    !e.target.closest("button") &&
    e.key === "Enter" &&
    performance.now() - phaseTime < 2600
  ) {
    e.preventDefault();
    skip();
    return;
  }
  if (e.key === "Escape") {
    if (declaring || selected !== null) {
      resetInput();
      render();
    } else if (legalActions(state, 0).some((a) => a.type === "pass"))
      userAction({ type: "pass" });
    return;
  }
  if (e.key === "ArrowLeft" || e.key === "ArrowRight") {
    const allowed = legalActions(state, 0),
      ids = sortHand(state.p[0]).filter((id) =>
        allowed.some(
          (a) => a.id === id && a.type === (declaring ? "riichi" : "discard"),
        ),
      );
    if (!ids.length) return;
    e.preventDefault();
    const idx = ids.indexOf(selected);
    selected =
      ids[
        idx < 0
          ? 0
          : (idx + (e.key === "ArrowRight" ? 1 : -1) + ids.length) % ids.length
      ];
    render();
    return;
  }
  if (e.key === "Enter" && selected === null && !e.target.closest("button")) {
    const first = legalActions(state, 0).find(
      (a) => a.type === (declaring ? "riichi" : "discard"),
    );
    if (first) {
      e.preventDefault();
      selected = first.id;
      render();
      return;
    }
  }
  if (
    e.key === "Enter" &&
    selected !== null &&
    (!e.target.closest("button") || e.target.closest(".hand"))
  ) {
    e.preventDefault();
    userAction({ type: declaring ? "riichi" : "discard", id: selected });
  }
});
window.addEventListener("pointerdown", unlock, { once: true });
async function init() {
  try {
    Object.assign(opts, (await getMeta("prefs")) || {});
    books = (await getMeta("book")) || {};
    sessions = await loadSessions();
  } catch {
    notify("この環境では対局の保存を利用できません");
  }
  preferences();
  page("home");
  const plan = readPractice(location.search);
  if (plan) {
    practiceSetup(plan);
    dialog.addEventListener("close", () => {
      const url = new URL(location.href);
      url.searchParams.delete("practice");
      url.searchParams.delete("reach");
      window.history.replaceState(null, "", url);
    }, { once: true });
  }
}
init();
